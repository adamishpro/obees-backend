const moderationService = require("../services/moderationService");

// ---------------------------------------------------------------------------
// enforceStanding — wire this in front of any route that lets a user
// create content: posting a chat message, publishing a marketplace
// listing, sending a message, etc. It is NOT wired in front of read-only
// routes (browsing the marketplace, reading chat) — a suspended farmer
// should still be able to see the app and find out why they're locked
// out, not get a blank screen.
// ---------------------------------------------------------------------------
async function enforceStanding(req, res, next) {
  if (!req.user?.id) {
    return res.status(401).json({ error: "Authentication required" });
  }

  const canAct = await moderationService.canUserAct(req.user.id);
  if (!canAct) {
    return res.status(403).json({
      error: "account_restricted",
      message: "Your account is currently restricted from posting or publishing. Check Settings for details or to file an appeal.",
    });
  }

  next();
}

module.exports = { enforceStanding };
