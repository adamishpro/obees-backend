const express = require("express");
const router = express.Router();
const moderationService = require("../services/moderationService");
const prisma = require("../db");

// ---------------------------------------------------------------------------
// requireModerator — placeholder auth gate. Swap this for whatever the
// real app's role/permission check looks like; the route handlers below
// assume req.user.isModerator has already been verified by the time they
// run, not that this exact middleware is production-ready as written.
// ---------------------------------------------------------------------------
function requireModerator(req, res, next) {
  if (!req.user?.isModerator) {
    return res.status(403).json({ error: "Moderator access required" });
  }
  next();
}

// -- User-facing routes ------------------------------------------------------

// POST /moderation/reports
// { targetType, targetId, targetUserId, reason, detail }
router.post("/reports", async (req, res) => {
  const { targetType, targetId, targetUserId, reason, detail } = req.body;
  if (!targetType || !targetId || !targetUserId || !reason) {
    return res.status(400).json({ error: "targetType, targetId, targetUserId, and reason are required" });
  }
  try {
    const report = await moderationService.fileReport({
      reporterId: req.user.id,
      targetType,
      targetId,
      targetUserId,
      reason,
      detail,
    });
    res.status(201).json(report);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// POST /moderation/appeals
// { moderationActionId, explanation }
router.post("/appeals", async (req, res) => {
  const { moderationActionId, explanation } = req.body;
  if (!moderationActionId || !explanation) {
    return res.status(400).json({ error: "moderationActionId and explanation are required" });
  }
  try {
    const appeal = await moderationService.fileAppeal({
      moderationActionId,
      userId: req.user.id,
      explanation,
    });
    res.status(201).json(appeal);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// -- Moderator/admin routes ---------------------------------------------------

// GET /moderation/queue?status=OPEN&limit=50
// Sorted by priority desc, then oldest-first within the same priority —
// escalated reports surface first, and within a priority tier, the
// longest-waiting report is next, so nothing sits forgotten at the bottom.
router.get("/queue", requireModerator, async (req, res) => {
  const status = req.query.status || "OPEN";
  const limit = Math.min(parseInt(req.query.limit, 10) || 50, 200);
  const reports = await prisma.report.findMany({
    where: { status },
    orderBy: [{ priority: "desc" }, { createdAt: "asc" }],
    take: limit,
    include: {
      reporter: { select: { id: true, name: true } },
      targetUser: { select: { id: true, name: true, standing: true } },
    },
  });
  res.json(reports);
});

// GET /moderation/users/:userId/history
// Full standing history for one user — what a moderator pulls up before
// deciding on a new report against someone with prior incidents.
router.get("/users/:userId/history", requireModerator, async (req, res) => {
  const { userId } = req.params;
  const [reportsReceived, actionsReceived] = await Promise.all([
    prisma.report.findMany({ where: { targetUserId: userId }, orderBy: { createdAt: "desc" } }),
    prisma.moderationAction.findMany({
      where: { targetUserId: userId },
      orderBy: { createdAt: "desc" },
      include: { appeal: true },
    }),
  ]);
  res.json({ reportsReceived, actionsReceived });
});

// POST /moderation/actions
// { actionType, targetUserId, reportId?, reasonNote, suspensionDays? }
// moderatorId comes from req.user, not the request body — a moderator
// should never be able to attribute an action to someone else.
router.post("/actions", requireModerator, async (req, res) => {
  const { actionType, targetUserId, reportId, reasonNote, suspensionDays } = req.body;
  const validTypes = ["CONTENT_REMOVED", "WARNING_ISSUED", "SUSPENDED", "BANNED", "NO_ACTION"];
  if (!validTypes.includes(actionType)) {
    return res.status(400).json({ error: `actionType must be one of: ${validTypes.join(", ")}` });
  }
  if (!targetUserId || !reasonNote) {
    return res.status(400).json({ error: "targetUserId and reasonNote are required" });
  }
  try {
    const action = await moderationService.applyModerationAction({
      actionType,
      targetUserId,
      moderatorId: req.user.id,
      reportId,
      reasonNote,
      suspensionDays,
    });
    res.status(201).json(action);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// GET /moderation/appeals?status=PENDING
router.get("/appeals", requireModerator, async (req, res) => {
  const status = req.query.status || "PENDING";
  const appeals = await prisma.appeal.findMany({
    where: { status },
    orderBy: { createdAt: "asc" },
    include: { moderationAction: true, user: { select: { id: true, name: true } } },
  });
  res.json(appeals);
});

// POST /moderation/appeals/:appealId/resolve
// { granted: boolean, reviewNote }
router.post("/appeals/:appealId/resolve", requireModerator, async (req, res) => {
  const { appealId } = req.params;
  const { granted, reviewNote } = req.body;
  if (typeof granted !== "boolean") {
    return res.status(400).json({ error: "granted (boolean) is required" });
  }
  try {
    const appeal = await moderationService.resolveAppeal({
      appealId,
      granted,
      reviewedByModeratorId: req.user.id,
      reviewNote,
    });
    res.json(appeal);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
