// ---------------------------------------------------------------------------
// Single shared PrismaClient instance, used by every service/route/job in
// this project instead of each file creating its own `new PrismaClient()`.
// Two real reasons this exists, not just style:
//
// 1. Prisma 7 requires a driver adapter to construct a client at all —
//    `new PrismaClient()` with no arguments throws. The adapter (PrismaPg)
//    needs the same connection string the rest of the app already reads
//    from DATABASE_URL.
// 2. Prisma's own docs warn that multiple PrismaClient instances create
//    multiple separate connection pools, which can exhaust the database's
//    connection limit under load — one shared instance, imported
//    everywhere, avoids that entirely.
//
// require("dotenv/config") here, not just in src/index.js — this file
// gets required from multiple independent entry points (the server,
// the standalone reconciliation job, potentially a future seed script),
// and DATABASE_URL needs to be loaded no matter which one runs first.
// dotenv is safe to load more than once; it won't overwrite a
// process.env value that's already set.
require("dotenv/config");

const { PrismaClient } = require("@prisma/client");
const { PrismaPg } = require("@prisma/adapter-pg");

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

module.exports = prisma;
