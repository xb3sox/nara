# nara — shopping that comes to you

An intelligent personal shopping companion for Saudi Arabia (GCC next).
Guest-first, Arabic RTL + English, mobile-first PWA. nara complements retailers — it never replaces their checkout, fulfilment or returns.

**Live vertical slice (this repo):** Discover → search → product evaluation (verified offers comparison) → save → retailer handoff. Guest mode, AR/EN with RTL, demo catalogue (clearly flagged).

## Stack
- Next.js 16 (App Router, one user route `/`), TypeScript strict
- Tailwind CSS 4 + shadcn/ui (New York), Lucide icons
- Prisma ORM + SQLite (dev), Drizzle/PostgreSQL planned with TurboStarter migration
- TanStack Query (server state), Zustand persisted (guest state)
- z-ai-web-dev-sdk (backend-only AI capabilities)

## Commands
```bash
bun run dev        # dev server on :3000 (log: dev.log)
bun run lint       # eslint
bun scripts/seed.ts # reseed demo catalogue
bun run db:push    # prisma db push
```

## Docs
- [PRD](PRD.md) · [Architecture](ARCHITECTURE.md) · [Design](DESIGN.md) · [Roadmap](ROADMAP.md) · [AGENTS](AGENTS.md) · [Privacy](PRIVACY.md) · [Performance budgets](PERFORMANCE.md) · [Runbook](RUNBOOK.md) · [Merchant API (contract-only)](MERCHANT-API.md)

## Principles
1. Never fabricate stock, prices, reviews, delivery or fit predictions.
2. Retailers stay responsible for payment, fulfilment, returns.
3. Ranking is never influenced by commission.
4. Demo data is always labelled. Guest privacy: local-only storage until accounts launch.
