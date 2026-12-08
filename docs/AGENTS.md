# AGENTS.md — how coding agents work in nara

## Golden rules
1. **Never fabricate commerce data.** Stock, prices, reviews, delivery, fit = verified or absent. Demo data must be flagged `isDemo` + UI "Demo catalogue" badge.
2. **Ranking is commission-independent.** No paid placement in feed/sort/best-offer.
3. **Retailers own checkout/payment/returns.** nara only hands off via offer URL with affiliate disclosure.
4. **Guest privacy:** no PII server-side until accounts exist. Guest state = `nara-store` (zustand persist, local).
5. **API-first:** UI calls `/api/*` route handlers only (no server actions). Backend-only SDK usage (`z-ai-web-dev-sdk` never in client).
6. **RTL by default:** logical Tailwind properties (`ps-`, `end-`), `dir` on `<html>`. Never absolute left/right.

## Stack & conventions
- Next.js 16 App Router, TS strict, single user route `/` (tabs are client state, not routes).
- Tailwind 4 + shadcn/ui (`src/components/ui` = unmodified scaffold, don't hand-edit), nara components in `src/components/nara`.
- Prisma 7 (SQLite sandbox): schema in `prisma/schema.prisma` + `prisma.config.ts` (datasource URL), db file `db/custom.db`. Client generates to `src/generated/prisma` (gitignored; `postinstall` regenerates — import from `@/generated/prisma/client`, never `@prisma/client`). Runtime uses the libSQL driver adapter (better-sqlite3 does not load under Bun, #58). `bun run db:push` after edits; seed with `bun scripts/seed.ts`.
- TanStack Query for server state; Zustand `persist` for guest state; dict-based i18n (`src/lib/i18n.ts` — add keys to BOTH en+ar).
- Colors only via tokens (ink/ivory/sand/forest). No indigo/blue. No emojis in UI copy.
- Sticky footer pattern: root `min-h-screen flex flex-col` + footer `mt-auto`. Bottom nav respects `env(safe-area-inset-bottom)`.

## Workflow (per GitHub issue)
Discover → Research → Specify (acceptance criteria first) → Plan → Implement → Test locally (lint + browser verification) → Review (self: product/UX/security) → Evidence comment on issue → Merge.

- Check existing issues before creating new ones; link PRs/commits; update ROADMAP status.
- Lint must pass: `bun run lint`. Verify in browser before claiming done; attach what was verified.
- Images for demo catalogue: `bash scripts/gen-images.sh` (AI-generated, editorial style) — regenerate rather than commit binaries when possible.

## Current gaps / blockers
- GitHub plugin token: repo push works via API tools only (no git creds in sandbox). Binary assets (product PNGs) are not committed — regenerate with the script.
- Real connectors need merchant/affiliate credentials (user-provided) — Phase 02.
- TurboStarter/Postgres migration deferred to its own issue; keep domain boundaries portable (see ARCHITECTURE.md).
