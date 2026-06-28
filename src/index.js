// Must be the very first thing that runs — every other module in this
// file (and the ones it requires, like src/db.js) reads process.env.*
// values, and none of them will be populated unless .env has already
// been loaded before those requires happen.
require("dotenv/config");

const express = require("express");
const adsRouter = require("./routes/ads");
const moderationRouter = require("./routes/moderation");

const app = express();
app.use(express.json());

// ---------------------------------------------------------------------------
// Placeholder auth — replace with the real auth middleware. This stub
// exists only so the routes above (which read req.user) have something
// to read in local development; it trusts an `x-user-id`/`x-is-moderator`
// header, which is fine for testing and genuinely unsafe for anything
// real. Do not deploy this as-is.
// ---------------------------------------------------------------------------
app.use((req, res, next) => {
  const userId = req.header("x-user-id");
  if (userId) {
    req.user = {
      id: userId,
      isModerator: req.header("x-is-moderator") === "true",
      region: req.header("x-user-region") || null,
      species: req.header("x-user-species")?.split(",") || null,
    };
  }
  next();
});

app.use("/ads", adsRouter);
app.use("/moderation", moderationRouter);

app.get("/health", (req, res) => res.json({ status: "ok" }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Obees backend listening on port ${PORT}`);
});

module.exports = app;
