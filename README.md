# nara — shopping that comes to you

An intelligent personal shopping companion for Saudi Arabia (GCC next).
Guest-first, Arabic RTL + English, mobile-first PWA. nara complements retailers — it never replaces their checkout, fulfilment or returns.

**Live vertical slice:** Discover → search → product evaluation (verified offers comparison) → save → retailer handoff. Guest mode, AR/EN with RTL, demo catalogue (clearly flagged).

## Stack
- Next.js 16 (App Router, one user route `/`), TypeScript strict
- Tailwind CSS 4 + shadcn/ui (New York), Lucide icons
- Prisma ORM + SQLite (dev); Drizzle/PostgreSQL planned with TurboStarter migration
- TanStack Query (server state), Zustand persisted (guest state)

## Setup
```bash
bun install
bash scripts/setup-ui.sh   # regenerate standard shadcn/ui scaffold (src/components/ui)
bun run db:push            # create SQLite schema
bun scripts/seed.ts        # seed demo catalogue
bash scripts/gen-images.sh  # generate AI demo product imagery (z-ai CLI)
bun run dev                # http://localhost:3000
```

Demo product images are AI-generated and committed to `public/products/`; regenerate anytime with `bash scripts/gen-images.sh`.

## Commands
```bash
bun run lint         # eslint
bun run db:push      # prisma db push
bun scripts/seed.ts  # reseed demo catalogue
```

## Docs
- [PRD](docs/PRD.md) · [Architecture](docs/ARCHITECTURE.md) · [Design](docs/DESIGN.md) · [Roadmap](docs/ROADMAP.md) · [AGENTS](docs/AGENTS.md) · [Privacy](docs/PRIVACY.md) · [Performance budgets](docs/PERFORMANCE.md) · [Runbook](docs/RUNBOOK.md) · [Merchant API (contract-only)](docs/MERCHANT-API.md)

## Principles
1. Never fabricate stock, prices, reviews, delivery or fit predictions.
2. Retailers stay responsible for payment, fulfilment, returns.
3. Ranking is never influenced by commission.
4. Demo data is always labelled. Guest privacy: local-only storage until accounts launch.
