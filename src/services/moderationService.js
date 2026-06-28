const prisma = require("../db");

// ---------------------------------------------------------------------------
// Moderation — report filing, automatic escalation, and the enforcement
// check every write-action (posting, listing, messaging) should call
// before allowing the action through.
// ---------------------------------------------------------------------------

// Same-user-reported-N-times-in-window bumps a report's priority so it
// surfaces at the top of the moderator queue without waiting for a human
// to separately notice the pattern across what might look like unrelated
// individual reports.
const ESCALATION_THRESHOLD = 3;
const ESCALATION_WINDOW_HOURS = 24;

async function fileReport({ reporterId, targetType, targetId, targetUserId, reason, detail }) {
  if (reporterId === targetUserId) {
    throw new Error("Cannot report yourself");
  }

  const report = await prisma.report.create({
    data: { reporterId, targetType, targetId, targetUserId, reason, detail },
  });

  await maybeEscalate(targetUserId);

  return report;
}

async function maybeEscalate(targetUserId) {
  const windowStart = new Date(Date.now() - ESCALATION_WINDOW_HOURS * 60 * 60 * 1000);
  const recentReportCount = await prisma.report.count({
    where: { targetUserId, status: "OPEN", createdAt: { gte: windowStart } },
  });

  if (recentReportCount >= ESCALATION_THRESHOLD) {
    // Bump every open report against this user, not just the triggering
    // one — a moderator reviewing any single report should see the
    // pattern, and sorting the queue by priority should surface all of
    // them together.
    await prisma.report.updateMany({
      where: { targetUserId, status: "OPEN" },
      data: { priority: { increment: 1 } },
    });
  }
}

/**
 * Applies a moderator's (or automated rule's) decision: creates the
 * ModerationAction record and, for SUSPENDED/BANNED, updates the user's
 * denormalized standing — the field every write-action actually checks.
 * Wrapped in a transaction so a crash between the two writes can't leave
 * a user banned-in-spirit (action recorded) but not actually locked out
 * (standing field stale), or vice versa.
 */
async function applyModerationAction({
  actionType,
  targetUserId,
  moderatorId = null,
  automatedRule = null,
  reportId = null,
  reasonNote,
  suspensionDays = null,
}) {
  if (!moderatorId && !automatedRule) {
    throw new Error("A moderation action needs either a moderatorId or an automatedRule — neither was given");
  }

  const suspendedUntil =
    actionType === "SUSPENDED" && suspensionDays
      ? new Date(Date.now() + suspensionDays * 24 * 60 * 60 * 1000)
      : null;

  return prisma.$transaction(async (tx) => {
    const action = await tx.moderationAction.create({
      data: {
        actionType,
        targetUserId,
        moderatorId,
        automatedRule,
        reportId,
        reasonNote,
        suspendedUntil,
      },
    });

    if (reportId) {
      await tx.report.update({
        where: { id: reportId },
        data: {
          status: actionType === "NO_ACTION" ? "DISMISSED" : "UPHELD",
          resolvedAt: new Date(),
        },
      });
    }

    const standingMap = {
      WARNING_ISSUED: "WARNED",
      SUSPENDED: "SUSPENDED",
      BANNED: "BANNED",
      CONTENT_REMOVED: null, // content-only action, doesn't change account standing by itself
      NO_ACTION: null,
    };
    const newStanding = standingMap[actionType];

    if (newStanding) {
      await tx.user.update({
        where: { id: targetUserId },
        data: { standing: newStanding, suspendedUntil },
      });
    }

    return action;
  });
}

/**
 * The enforcement check. Call this before any write-action (posting a
 * chat message, publishing a listing, sending a message) and reject the
 * action if it returns false. A suspension that has expired self-heals
 * here — it flips the user back to ACTIVE on the next check rather than
 * needing a separate cron job to "un-suspend" people on schedule, which
 * is one less moving part to get wrong.
 */
async function canUserAct(userId) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return false;

  if (user.standing === "BANNED") return false;

  if (user.standing === "SUSPENDED") {
    if (user.suspendedUntil && user.suspendedUntil <= new Date()) {
      await prisma.user.update({
        where: { id: userId },
        data: { standing: "ACTIVE", suspendedUntil: null },
      });
      return true;
    }
    return false;
  }

  return true; // ACTIVE or WARNED can both still act — a warning isn't a lockout
}

async function fileAppeal({ moderationActionId, userId, explanation }) {
  const action = await prisma.moderationAction.findUnique({ where: { id: moderationActionId } });
  if (!action) throw new Error("Moderation action not found");
  if (action.targetUserId !== userId) throw new Error("Cannot appeal an action taken against a different user");

  return prisma.appeal.create({
    data: { moderationActionId, userId, explanation },
  });
}

async function resolveAppeal({ appealId, granted, reviewedByModeratorId, reviewNote }) {
  return prisma.$transaction(async (tx) => {
    const appeal = await tx.appeal.update({
      where: { id: appealId },
      data: {
        status: granted ? "GRANTED" : "DENIED",
        reviewedByModeratorId,
        reviewNote,
        resolvedAt: new Date(),
      },
      include: { moderationAction: true },
    });

    if (granted) {
      // Reversing a ban/suspension restores ACTIVE standing. This does
      // NOT delete the original ModerationAction or Report — the audit
      // trail of "this happened and was later reversed" matters more
      // than pretending it never happened.
      await tx.user.update({
        where: { id: appeal.moderationAction.targetUserId },
        data: { standing: "ACTIVE", suspendedUntil: null },
      });
    }

    return appeal;
  });
}

module.exports = {
  fileReport,
  applyModerationAction,
  canUserAct,
  fileAppeal,
  resolveAppeal,
  ESCALATION_THRESHOLD,
  ESCALATION_WINDOW_HOURS,
};
