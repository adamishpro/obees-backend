// Prisma 7 moved the database connection URL out of schema.prisma and
// into this file. This URL is what `prisma migrate dev`, `prisma studio`,
// etc. (the CLI) use — it is separate from the adapter configured in
// src/db.js, which is what the actual running application uses at
// runtime. Both need to point at the same database, but they're
// configured in two different places by design in Prisma 7.
import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    url: env("DATABASE_URL"),
  },
});
