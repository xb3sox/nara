// #58 — Prisma 7 requires prisma.config.ts for CLI commands that touch the
// database (db push / migrate). The datasource URL moved here from
// prisma/schema.prisma. Paths are ROOT-relative (CWD = project root for all
// package.json scripts + CI), unlike the schema-era "../db/custom.db" which
// was resolved relative to prisma/schema.prisma.
//
// Hardcoded on purpose (was hardcoded in the schema too — no env() indirection
// for a demo-catalogue SQLite file): env() throws when unset and EVERY CLI
// command loads this file, so `prisma generate` would fail in CI without a
// DATABASE_URL. Bun auto-loads .env for the runtime anyway.
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    url: "file:./db/custom.db",
  },
});
