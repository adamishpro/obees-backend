// Must run before requiring ../db — same reasoning as src/index.js: this
// file can be (and is meant to be) run standalone via `node
// src/jobs/reconcileAdSpend.js` from a cron job, completely separately
// from the server starting up, so it needs its own .env load too rather
// than assuming something else already did it.
require("dotenv/config");

const prisma = require("../db");

// ---------------------------------------------------------------------------
// Nightly reconciliation: aggregates yesterday's raw AdImpression/AdClick
// rows into AdCampaignDailySpend, updates each campaign's running
// spentPesewas total, and auto-pauses/ends campaigns that have exhausted
// budget or passed their end date.
//
// Run via cron (e.g. `0 1 * * *` — 1am daily) or a scheduled task runner.
// Idempotent by design: re-running for a day that's already been
// reconciled just recomputes and upserts the same totals rather than
// double-counting, since it derives spend in-memory from the
// impression/click event log each time rather than incrementing a
// running counter blindly.
// ---------------------------------------------------------------------------

async function reconcileAdSpend(targetDate = null) {
  const day = targetDate || new Date(Date.now() - 24 * 60 * 60 * 1000);
  const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate());
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);

  const campaigns = await prisma.adCampaign.findMany({
    where: { status: { in: ["ACTIVE", "PAUSED"] } },
  });

  for (const campaign of campaigns) {
    const impressionCount = await prisma.adImpression.count({
      where: { campaignId: campaign.id, servedAt: { gte: dayStart, lt: dayEnd } },
    });
    const clickCount = await prisma.adClick.count({
      where: { campaignId: campaign.id, clickedAt: { gte: dayStart, lt: dayEnd } },
    });

    let dailySpendPesewas = 0;
    if (campaign.billingModel === "CPM") {
      dailySpendPesewas = Math.round((impressionCount / 1000) * campaign.ratePesewas);
    } else if (campaign.billingModel === "CPC") {
      dailySpendPesewas = clickCount * campaign.ratePesewas;
    }
    // FLAT campaigns don't accrue daily spend from events — their cost is
    // the flat fee, charged once at campaign creation/activation, not
    // derived from impressions here.

    await prisma.adCampaignDailySpend.upsert({
      where: { campaignId_date: { campaignId: campaign.id, date: dayStart } },
      create: {
        campaignId: campaign.id,
        date: dayStart,
        impressions: impressionCount,
        clicks: clickCount,
        spentPesewas: dailySpendPesewas,
      },
      update: {
        impressions: impressionCount,
        clicks: clickCount,
        spentPesewas: dailySpendPesewas,
      },
    });

    // Recompute the campaign's total spend from the full daily-spend
    // table rather than incrementing — same idempotency reasoning as
    // above, this function can be safely re-run for any day without
    // double-charging.
    const totals = await prisma.adCampaignDailySpend.aggregate({
      where: { campaignId: campaign.id },
      _sum: { spentPesewas: true },
    });
    const totalSpent = totals._sum.spentPesewas || 0;

    const now = new Date();
    let newStatus = campaign.status;
    if (totalSpent >= campaign.budgetPesewas) newStatus = "EXHAUSTED";
    else if (campaign.endDate < now) newStatus = "ENDED";

    await prisma.adCampaign.update({
      where: { id: campaign.id },
      data: { spentPesewas: totalSpent, status: newStatus },
    });
  }

  return { reconciledDate: dayStart, campaignsProcessed: campaigns.length };
}

module.exports = { reconcileAdSpend };

// Allow running directly: `node src/jobs/reconcileAdSpend.js`
if (require.main === module) {
  reconcileAdSpend()
    .then((result) => {
      console.log("Ad spend reconciliation complete:", result);
      process.exit(0);
    })
    .catch((err) => {
      console.error("Ad spend reconciliation failed:", err);
      process.exit(1);
    });
}
