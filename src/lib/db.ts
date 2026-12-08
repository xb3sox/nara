// #58 — Prisma 7 client. Three deliberate choices:
//
// 1. Driver adapter (mandatory in Prisma 7): @prisma/adapter-libsql. The
//    seemingly-obvious @prisma/adapter-better-sqlite3 is NOT usable here —
//    Bun cannot dlopen better-sqlite3's native addon (oven-sh/bun#4290;
//    verified empirically: ERR_DLOPEN_FAILED on `bun scripts/seed.ts`).
//    @libsql/client's bindings load fine under Bun and read the very same
//    SQLite file (libsql IS sqlite). The app's client is Rust-free; only the
//    CLI still downloads engine binaries for `db push`.
//
// 2. timestampFormat: "unixepoch-ms" — REQUIRED for data written by Prisma ≤ 6
//    (the previous native SQLite driver stored DateTime as unix-ms integers;
//    verified in db/custom.db before this migration: 1796736591187). The v7
//    adapters default to iso8601 and would read every pre-existing
//    createdAt/verifiedAt wrong. CI is unaffected either way (fresh DB
//    reseeded each run), the persistent dev DB is not — this flag keeps old
//    and newly-written rows readable.
//
// 3. Import from the generated client (src/generated/prisma) — Prisma 7 no
//    longer generates into node_modules/@prisma/client.
import { PrismaClient } from "@/generated/prisma/client";
import { PrismaLibSql } from "@prisma/adapter-libsql";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter: new PrismaLibSql(
      { url: "file:./db/custom.db" }, // root-relative — same base as prisma.config.ts
      { timestampFormat: "unixepoch-ms" }
    ),
    log: ['query'],
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db
