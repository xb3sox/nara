# Architecture — nara (sandbox slice)

## Shape
Next.js 16 App Router. **One user route** `/` — a client application with 4 tab views (Discover · Saved · Orders · You) held in React state, not URL routes. Product evaluation opens as a Sheet overlay, not a page. All data flows through `/api/*` route handlers (no server actions).

```
src/app/page.tsx                  app shell: header (wordmark, tabs, lang), footer, bottom nav, sheet host
src/app/api/products/route.ts     GET feed + bilingual search + sort
src/app/api/products/[slug]/route.ts  GET detail: offers comparison + similar
src/app/api/retailers/route.ts    GET retailer reference list for order intake
src/components/nara/              product domain UI (providers, card, sheet)
src/components/nara/saved-tab.tsx          Saved tab (guest saves grid)
src/components/nara/orders-tab.tsx         Orders tab (on-device order history + intake CTA)
src/components/nara/order-form-dialog.tsx  order intake dialog (validated controlled form)
src/components/nara/requests-tab.tsx       Requests tab (intake + per-request match sections)
src/components/nara/request-matches.tsx    per-request qualified-match section (derived, client-side, "N new" chip + mark-seen-on-expand)
src/hooks/use-request-matches.ts           shared hook: `["match-catalogue"]` query + matchesById memo (page badge + Requests tab, one fetch via key dedupe)
src/components/ui/                shadcn/ui scaffold (unmodified; regenerate via scripts/setup-ui.sh)
src/lib/catalogue.ts              serialization + best-offer logic (pure, testable)
src/lib/matching.ts               pure request→product matching core (hard constraints, brand normalization, offer freshness; no React/i18n/clock/store)
src/lib/i18n.ts                   EN/AR dictionaries + category taxonomy
src/lib/store.ts                  zustand persist("nara-store", v4): lang, saved[], learning, orders[] (product-linked, handoff-attributed, tracking/return, outcome/fit), handoffs[], requests[] (each with seenSlugs[]), signals[] (like/dislike/correction/purchase)
src/lib/db.ts                     Prisma client singleton
prisma/schema.prisma              Brand / Retailer / Product / Offer / ShoppingRequest
scripts/seed.ts                   demo catalogue (isDemo=true everywhere)
```

## Data model
- **Product** = canonical entity (brand, category, bilingual copy, tags) decoupled from **Offer** (retailer, price, inStock, shipping, url, verifiedAt). One product → N retailer offers. `bestOffer` = lowest *in-stock* price, computed at serialization (never stored → no stale derived data).
- **Retailer.verified** + **Offer.verifiedAt** distinguish live/stale (`OfferView.verifiedAt` exposes the ISO timestamp; 7-day freshness window is display-only — never a match constraint). Demo rows carry `Product.isDemo=true` end-to-end (model → API `demo:true` → UI "Demo catalogue" badge).
- **ShoppingRequest** persisted now for Phase 05 autonomous shopping.

## Client state strategy
- Server state: TanStack Query (`staleTime 30s`), keys `["products", q, category, sort]`, `["product", slug]`, `["saved-products", slugs]`, `["retailers"]`, `["match-catalogue"]` (full catalogue + offers, `enabled` only while active requests exist — zero request data ever in the URL; request→product matches are derived client-side via `useMemo` + `src/lib/matching.ts`, never stored, never ranked by affinity, not gated by the learning toggle). The `match-catalogue` query + matches memo live in the shared `useRequestMatches()` hook called by BOTH the page-level Requests-tab badge and RequestsTab (page-level mounting loads the catalogue on app start so the badge can inform before the user visits the tab; TanStack key dedupe → one fetch). Debounced search (300ms).
- Guest state: zustand `persist` → localStorage `nara-store` (lang, saved slugs, learning flag, orders[] — guest-confirmed purchases; records, not learning signals; requests[] — each carrying `seenSlugs: string[]`, product slugs whose match the user has seen; the unseen set = current qualified match slugs minus `seenSlugs`, computed at render time, never stored). Persist `version: 4` with an additive `migrate` chain (v0→v4) mapping every missing field to its honest default: `seenSlugs: []`, unlinked `manual` orders, `""` tracking/return, `null` outcome/fit — nothing may be fabricated or claimed retroactively. Zero PII server-side; request/order data never leaves the device; export/delete in You tab. Hydration-safe (post-mount reads).

## i18n & RTL
Dict objects (no runtime ICU). `lang` drives: dictionary lookup, `dir`/`lang` on `<html>` (effect), Arabic font stack, `Intl.NumberFormat` prices. Layout uses logical properties exclusively (`ps-/pe-/start-/end-`), so RTL needs no duplicate markup. Brand/retailer/product names are stored bilingual in DB, selected server-response-agnostically at render.

## API contracts
- `GET /api/products?q&category&sort&slugs` → `{ products: ProductCard[], count, demo }`
- `GET /api/products?include=offers` → `{ products: MatchProduct[], count, demo }` — the full public catalogue with offers + retailer names for request matching (additive; `q/category/sort` are ignored in this mode; existing callers/contract untouched). Matching itself is pure and client-side — requests never leave the device.
- `GET /api/products/[slug]` → `{ product: ProductDetail, similar: ProductCard[] }` (offers sorted: in-stock first, then price; similar = same category or first tag, take 4)
- `GET /api/retailers` → `{ retailers: RetailerView[] }` (slug + bilingual names + verified, ordered by nameEn)

## Decisions (ADR)
1. **ADR-001 — sandbox vs target stack.** Spec targets a TurboStarter-style Postgres/Drizzle deployment; sandbox ships Next.js+Prisma/SQLite. Mitigation: all DB access confined to `/api` route handlers + `src/lib/db.ts` + `catalogue.ts` serializers; UI depends only on JSON contracts → migration is backend-only.
2. **ADR-002 — offers are rows, not fields.** Enables multi-retailer comparison and future price history without schema surgery.
3. **ADR-003 — tabs are state, not routes.** SPA-style single route keeps guest flow frictionless; deep-linking deferred until products become pages (needs SEO story).
4. **ADR-004 — try-on behind a disabled placeholder.** Privacy/quality/cost unvalidated (Phase 07); UI ships the affordance disabled to set expectations.
5. **ADR-005 — demo data is a first-class state.** `isDemo` propagated through model → API → UI so no stale-demo confusion survives the connector swap.
6. **ADR-006 — qualified match notifications are identity-based seen-state, not timestamps.** `Request.seenSlugs: string[]` records WHICH matched products the user has seen; a match is "new" iff its slug is in the current qualified set and not in `seenSlugs` (`unseenMatchSlugs` in `src/lib/matching.ts`). Consequences (all deliberate): a price drop that brings a NEW product into budget → new; a price drop on an already-seen match → NOT new (no manufactured urgency on price wiggles); a slug that stops matching and later re-qualifies → NOT new (identity is monotonic); unseen ≤ current matches, always. The Requests-tab badge therefore switched meaning from active-request count → Σ unseen matches across active, unexpired requests (the active count remains visible in-tab via `requestsCount`; loading/error contribute 0 — unknown ≠ new). Mark-seen happens when the match section is EXPANDED and continuously while open — never on tab visit (visiting alone shows only count chips; clearing then would be dishonest). **No polling, no intervals**: unseen is computed against the cached catalogue (`staleTime 30s`) and updates on app load / stale re-entry — honest beats live-looking for a demo catalogue; connector-era push belongs to a later phase. The optional "newest match" banner was deferred: badge (navigation level) + per-request "N new" chips (list level) + a polite sr-only `role="status"` live region already deliver the value at both altitudes without the most urgency-flavored pattern; the unseen plumbing makes a future banner purely additive. **localStorage budget risk:** `seenSlugs` is bounded by catalogue size per request and dies with the request (≤ 30 days, delete-only) — ~10 slugs ≈ 300 B today; worst case at a 5k-product catalogue × ~20 requests ≈ 3 MB, near the ~5 MB localStorage budget. Documented threshold: revisit with pruning-on-markSeen when the catalogue exceeds 1k products (pruning trades off against re-notification of re-qualifiers — deliberate deferral, not an oversight).

## Security & privacy
Guest mode only (no auth yet). No PII collected; localStorage only. Offer handoffs are `rel="noopener noreferrer nofollow"` external links; affiliate disclosure rendered beside CTAs. Retailer URLs are seed-controlled today; connector phase adds domain allowlists.

## Deviations from spec (sandbox)
- SQLite file db (target: Postgres). Prisma instead of Drizzle. Server-side rendering limited to one client page. Images generated locally via z-ai CLI (`scripts/gen-images.sh`), not committed as binaries.
