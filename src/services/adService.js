const prisma = require("../db");

// ---------------------------------------------------------------------------
// Ad serving — the read path that runs on every screen load that shows an
// ad slot. This needs to be fast (sub-100ms) and correct under concurrent
// load (two requests serving the "last" impression on a near-exhausted
// budget shouldn't both succeed and double-spend it).
// ---------------------------------------------------------------------------

const FREQUENCY_CAP_PER_DAY = 5; // max times one user sees the same campaign/day
const FREQUENCY_CAP_WINDOW_HOURS = 24;

/**
 * Picks an eligible ad creative for a given placement + user context, logs
 * the impression, and returns the creative to render. Returns null if
 * nothing eligible exists — callers should render no ad slot at all in
 * that case, not a placeholder, since an empty space reads better than a
 * broken-looking blank ad card.
 */
async function serveAd({ placement, userId, userRegion, userSpecies }) {
  const now = new Date();

  // Step 1: find campaigns that are structurally eligible — active window,
  // has a creative for this exact placement. Budget exhaustion can't be
  // expressed as a column-to-column comparison in a Prisma `where` filter
  // (spentPesewas < budgetPesewas, both columns on the same row), so that
  // check happens in application code right after the fetch, not here.
  const candidates = await prisma.adCampaign.findMany({
    where: {
      status: "ACTIVE",
      startDate: { lte: now },
      endDate: { gte: now },
      creatives: { some: { placement, isActive: true } },
    },
    include: {
      creatives: { where: { placement, isActive: true } },
    },
  });

  const budgetEligible = candidates.filter((c) => c.spentPesewas < c.budgetPesewas);

  // Step 2: apply lightweight targeting — null arrays mean "no restriction".
  const targeted = budgetEligible.filter((c) => {
    const regionOk = c.targetRegions.length === 0 || (userRegion && c.targetRegions.includes(userRegion));
    const speciesOk =
      c.targetSpecies.length === 0 ||
      (userSpecies && userSpecies.some((s) => c.targetSpecies.includes(s)));
    return regionOk && speciesOk;
  });

  if (targeted.length === 0) return null;

  // Step 3: frequency capping — drop campaigns this user has already seen
  // FREQUENCY_CAP_PER_DAY times in the rolling window. Done per-candidate
  // rather than as a blanket "has seen any ad recently" check, since the
  // cap is per-campaign (seeing campaign A 5 times shouldn't block campaign
  // B from showing).
  const windowStart = new Date(now.getTime() - FREQUENCY_CAP_WINDOW_HOURS * 60 * 60 * 1000);
  const eligibleAfterCapping = [];
  for (const campaign of targeted) {
    if (!userId) {
      eligibleAfterCapping.push(campaign); // can't cap anonymous sessions server-side; accept the slight over-serve
      continue;
    }
    const recentCount = await prisma.adImpression.count({
      where: { campaignId: campaign.id, userId, servedAt: { gte: windowStart } },
    });
    if (recentCount < FREQUENCY_CAP_PER_DAY) eligibleAfterCapping.push(campaign);
  }

  if (eligibleAfterCapping.length === 0) return null;

  // Step 4: pick one. Simple random selection among eligible campaigns —
  // a real ad platform would weight by remaining budget / bid / pacing,
  // but that's a genuinely separate "ad auction" problem and shouldn't be
  // half-implemented here.
  const chosen = eligibleAfterCapping[Math.floor(Math.random() * eligibleAfterCapping.length)];
  const creative = chosen.creatives[0];

  // Step 5: log the impression server-side, at serve time. This is the
  // moment that counts for billing — not a separate client-reported
  // "I displayed this" call, which is easy to spoof or simply never fire
  // if the user closes the app mid-render.
  await prisma.adImpression.create({
    data: { campaignId: chosen.id, creativeId: creative.id, userId, placement },
  });

  return {
    creativeId: creative.id,
    campaignId: chosen.id,
    headline: creative.headline,
    bodyText: creative.bodyText,
    imageUrl: creative.imageUrl,
    ctaLabel: creative.ctaLabel,
    destinationUrl: creative.destinationUrl,
  };
}

/**
 * Records a click on a previously-served creative. Called when the user
 * actually taps the ad, separate from serveAd's impression log.
 */
async function recordClick({ campaignId, creativeId, userId }) {
  await prisma.adClick.create({ data: { campaignId, creativeId, userId } });
}

module.exports = { serveAd, recordClick, FREQUENCY_CAP_PER_DAY, FREQUENCY_CAP_WINDOW_HOURS };
