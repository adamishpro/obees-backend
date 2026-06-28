const express = require("express");
const router = express.Router();
const adService = require("../services/adService");

// GET /ads/serve?placement=DASHBOARD_BANNER
// Auth middleware (not shown — wire in whatever the real auth layer is)
// should populate req.user; this route works for logged-out users too,
// just without frequency capping or targeting on their behalf.
router.get("/serve", async (req, res) => {
  const { placement } = req.query;
  const validPlacements = ["DASHBOARD_BANNER", "MARKETPLACE_GRID", "INVENTORY_RESTOCK"];
  if (!validPlacements.includes(placement)) {
    return res.status(400).json({ error: `placement must be one of: ${validPlacements.join(", ")}` });
  }

  try {
    const ad = await adService.serveAd({
      placement,
      userId: req.user?.id || null,
      userRegion: req.user?.region || null,
      userSpecies: req.user?.species || null,
    });
    // 204 (not 404) when nothing's eligible — this is a normal, expected
    // outcome (e.g. no active campaigns for this placement right now),
    // not an error condition the client needs to handle differently.
    if (!ad) return res.status(204).send();
    res.json(ad);
  } catch (err) {
    console.error("Ad serve error:", err);
    res.status(500).json({ error: "Failed to serve ad" });
  }
});

// POST /ads/click  { campaignId, creativeId }
router.post("/click", async (req, res) => {
  const { campaignId, creativeId } = req.body;
  if (!campaignId || !creativeId) {
    return res.status(400).json({ error: "campaignId and creativeId are required" });
  }
  try {
    await adService.recordClick({ campaignId, creativeId, userId: req.user?.id || null });
    res.status(204).send();
  } catch (err) {
    console.error("Ad click record error:", err);
    res.status(500).json({ error: "Failed to record click" });
  }
});

module.exports = router;
