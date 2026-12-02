# AGENTS.md — nara operating manual

Shared instructions for every agent (AI or human) working on **nara** — an intelligent, guest-first personal shopping companion for Saudi Arabia. Bilingual (AR/EN, RTL), mobile-first PWA.

**Control center:** GitHub Project **"nara — Control Center"** — Pipeline field: `Backlog → Ready → Building → Review → Blocked → Done`.

## Read first
- [docs/PRD.md](docs/PRD.md) — product requirements
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — technical decisions & ADRs
- [docs/DESIGN.md](docs/DESIGN.md) — design system (Ink/Ivory/Sand/Forest, Geist + IBM Plex Sans Arabic)
- [docs/ROADMAP.md](docs/ROADMAP.md) — phase status

## Non-negotiable principles
1. **Never fabricate** stock, prices, reviews, delivery estimates or fit predictions.
2. **Guest-first, zero PII** — personal data stays on-device (zustand persist) until accounts launch.
3. **nara complements retailers** — never replace their checkout, fulfilment or returns.
4. **Bilingual by default** — every user-facing string exists in EN + AR (`src/lib/i18n.ts`), RTL-safe via logical properties (`ps-`/`pe-`/`start-`/`end-`), never physical `left/right`.

## Roles (agent labels)
| Label | Role | Trigger |
|---|---|---|
| `agent:planner` | Plan products, create issues | Manual |
| `agent:architect` | Architecture, complex issues | Routine |
| `agent:implementer` | Implement features | Automation |
| `agent:fixer` | Bugs, simple issues | Idle tasks |
| `agent:tester` | UX & functionality testing | Scheduled |
| `agent:monitor` | Monitor agents & PRs | Dashboard |

Priority labels: `P0` (urgent) → `P3` (later). Status labels (`status:ready`, `status:building`, …) mirror the board Pipeline for agents without Projects access.

## Standard implementation loop
> Pick the highest-priority `status:ready` issue carrying your agent label. Read repository instructions (this file + linked docs), claim the issue (comment `claimed by <agent>` + move Pipeline `Ready → Building`), implement in an isolated worktree (`git worktree add ../nara-<slug> -b feature/<slug> origin/main`), run the quality gates, open a PR linked to the issue (`Closes #N`) and move Pipeline `Building → Review`. Retry failures at most twice. Escalate blockers (Pipeline → `Blocked` + comment describing the exact need). Never duplicate work or bypass quality gates. Repeat on the next eligible issue.

## Quality gates (CI enforces on every PR)
`.github/workflows/ci.yml` runs on all PRs and pushes to `main`:
```bash
bun install
bunx prisma generate   # client types
bunx next typegen      # route types + next-env.d.ts
bun run lint           # eslint
bun x tsc --noEmit     # strict types
```
CI must be green before review approval. A red PR never merges.

## Engineering conventions
- **One user route**: `/` (App Router). No new routes without an ADR.
- **Data**: API routes (`src/app/api/*`) via Prisma; server state via TanStack Query; guest state via `src/lib/store.ts` (zustand persist).
- **UI**: Tailwind 4 + shadcn/ui (`src/components/ui`) + Lucide icons. No new dependencies without justification in the PR.
- **Commits**: conventional (`feat:`, `fix:`, `chore:`, `docs:`). **PRs**: squash-merge to `main`.
- **Branches**: `feature/<slug>` from `main`. **Worktrees**: `../nara-<slug>`.
- **Definition of Done**: acceptance criteria met · lint + types clean · CI green · browser-verified evidence (screenshot or E2E note in PR) · docs updated.

## Escalation
Blocked? → Pipeline `Blocked` + comment with the exact need. Needs user credentials, product decisions or spending? → `@xb3sox`.
