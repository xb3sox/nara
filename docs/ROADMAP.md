# Roadmap — nara

Status legend: ✅ done · 🚧 in progress · ⏳ next · 🏳 flagged/deferred

## Phase 00 — Discovery ✅
Repo audit, stack reconciliation (sandbox Next.js+Prisma vs target TurboStarter+Drizzle — boundaries preserved), competitor scan, demo catalogue defined.

## Phase 01 — Foundation ✅ (sandbox slice)
Design system (Ink/Ivory/Sand/Forest, Geist + Plex Arabic, RTL), i18n AR/EN, guest store, Prisma schema, docs, GitHub repo.

## Phase 02 — Commerce engine 🚧
- [x] Normalized catalogue models (Brand/Retailer/Product/Offer, verifiedAt freshness)
- [x] Demo catalogue seeded, flagged `isDemo`
- [ ] Authorized connector research: Salla / Zid / Shopify (needs credentials → user)
- [ ] Incremental sync + webhooks + dedup (target stack)

## Phase 03 — Core experience ✅ (vertical slice)
Guest discovery feed, bilingual search, category chips, sorting, product evaluation (offers comparison, best verified offer, similar items), retailer handoff with affiliate disclosure.

## Phase 04 — Shopping Memory ✅
- [x] Manual order intake (on-device) — PR #14
- [x] Likes / dislikes / corrections signal model, gated by learning toggle; export/delete include signals — PR #16 (#12)
- [x] Polish: destructive-delete confirm, badge hydration gating, Arabic dual/plural — PR #17 (#15)
- [x] Shared-product intake — #27
- [x] Personalized discovery ranking (fed by signals, client-side) — PR #21 (#13)

## Phase 05 — Autonomous shopping 🚧
- [x] M1: Persistent request intake + requirements confirm flow (Requests tab, pause/resume, 30-day on-device expiry) — #24, PR #28
- [x] M2: Qualified matching vs shared catalogue — client-side constraint engine (category/brand/budget/stock, never relaxed), why-row evidence EN/AR, offer freshness (live/stale) — #25, PR #30
- [x] M3: Qualified match notifications — identity-based seen-state (`Request.seenSlugs`), tab badge = Σ unseen matches, per-request "N new" chips, mark-seen on expand, v0→v1 persist migration — #26

## Phase 06 — Purchase lifecycle ✅
- [x] M1: Handoff attribution & product-linked order records — on-device "Go to store" click log (7-day TTL, capped), order-form prefill chips, linked item line + "Found via nara" on order cards, v1→v2 persist migration — #35, PR #38
- [x] M2: Tracking links & return deadlines — user-pasted trackingUrl + returnBy (intake immutable by type), pure order-lifecycle states, order details dialog with quick picks, summary strip + per-card chips, v2→v3 persist migration — #36, PR #40
- [x] M3: Post-purchase feedback loop — outcome/fit on orders (record ungated), purchase signal (propagation gated), ranking +4 boost, feedback dialog, v3→v4 persist migration — #37, PR #42
Purchase records, attribution, tracking links, return deadlines, feedback (Orders tab empty-state live).

## Phase 07 — Virtual try-on 🏳
Feature-flagged placeholder live. Needs: commercial provider benchmark, privacy review, quota/cost caps, consent flow, quality gate.

## Phase 08 — Commercial expansion ✅
- [x] M1: Merchant offer commercial primitives — nullable `Offer.commission` (NULL = no affiliate), `isAffiliate`-only serialization (rate never leaves the server), per-offer EN/AR affiliate disclosure (data-driven, blanket disclaimer retired), commission-independence guard (ADR-007, 7 tests) — #63, PR #66
- [x] M2: Reverse shopping pilot — sanitized shareable request — bilingual (EN/AR) zero-PII share text (requirements + ≤3 best offers, no ids/timestamps, 8 tests), store v5 `shareCount` (learning-gated), Share2 card action — #64, PR #68
- [x] M3: Merchant tools — offer-submission API contract + honest deferral ADR — executable contract (`src/lib/merchant-submission.ts`, 17 CI-pinned tests: strict keys = identity never in body, SAR-only, exact-host domain binding, skew-tolerant verifiedAt, ADR-007 commission normalization), forced-`isDemo:true` intake quarantine, `docs/MERCHANT-API.md`, ADR-008 (portal + live intake deferred to target stack, no fake surfaces, zero-PII client surface untouched) — #65, PR #70

## Phase 09 — Hardening & launch 🚧

Repo hardening started: branch protection (required CI check, linear history, no force pushes), Dependabot, issue/PR templates — PR #19 (#18).
- [x] M1: WCAG 2.2 AA audit + fixes — 26 findings all dispositioned, axe clean on 15 surfaces × EN/AR, `docs/AUDIT-A11Y.md` with honest scope limits; follow-ups #49–#53 — #45, PR #48
- [x] M2: Security, privacy & PDPL review — API validation hardened (honest 400s, 18 test scenarios), external-link rel policy CI-enforced + render-time tracking-URL guard, zero-PII verified empirically (browser + server capture: catalogue GETs only, EN+AR), baseline security headers, sharp 5 highs fixed, `docs/PRIVACY.md` (PDPL mapping + data inventory + honest gaps); follow-ups #56–#59 — #46, PR #55
- [x] M3: Performance budgets & operational readiness — response-size + dependency-budget guards in CI (deterministic, 8 tests), budgets & baselines measured (`docs/PERFORMANCE.md`), ops runbook dry-run verified: export/restore round-trip, catalogue regeneration, v0→v4 additive-only invariant (`docs/RUNBOOK.md`) — #47, PR #61
- AI evaluation harness deferred — no live AI features in the slice yet (scope cut, noted on #10).

---
Definition of Done per issue: acceptance criteria met, lint+types clean, browser-verified evidence, docs updated.
