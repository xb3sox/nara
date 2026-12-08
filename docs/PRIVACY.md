# Privacy — nara (sandbox slice)

> **Scope & honesty first.** nara in this repository is a sandbox demo slice
> with a seeded, clearly-flagged demo catalogue. This document describes what
> the shipped code actually does — verified by tests and an empirical network
> capture — and names the gaps plainly. It is a developer's mapping, not legal
> advice; production deployment needs counsel review (see [Honest gaps](#honest-gaps)).

## TL;DR

- **No accounts.** There is no sign-up, login, or identifier of any kind — no name, email, phone, device ID, or advertising ID is ever collected.
- **Everything personal stays on your device.** Saved products, shopping requests, orders, learning signals, and store-handoff facts live in one browser `localStorage` key (`nara-store`, schema v5) and nowhere else.
- **The only network calls are catalogue GETs.** Browsing, search, request matching, and retailer lists read public demo-catalogue data. Nothing about you — no request text, no order facts, no signals — is ever sent to a server.
- **You can export or delete everything, any time.** You-tab → *Export data* (JSON copy) and *Delete all* (complete erasure).

## The on-device model — data inventory

All user-generated state is a single `localStorage` entry (`nara-store`, schema
v4, additive-only migrations) managed by Zustand persistence. No cookies, no
IndexedDB, no service worker, no server-side session.

| Key | What it holds | Example entry | Leaves the device? | Retention / bounds |
|---|---|---|---|---|
| `lang` | UI language choice (`en` / `ar`) | `"ar"` | No | Until changed or *Delete all* |
| `learning` | Shopping-memory toggle (on/off) | `true` | No | Until changed or *Delete all* |
| `saved` | Saved product slugs | `["abaya-black"]` | No | Until unsaved or *Delete all* |
| `requests` | Free-text shopping requests: text + optional category/brand/budget + seen-match slugs + share count (#64) | `{ text: "gift for mom", budget: 300 }` | **Never** — matching is computed client-side against the cached catalogue; the shareable text carries requirements + public offer links ONLY (no id, no timestamps — test-enforced) | ≤ 30 days TTL, delete-only |
| `orders` | Purchase records you choose to log: product + retailer + price + optional tracking URL / return date / note | `{ retailer: "namshi", price: 289 }` | No | Until deleted or *Delete all* |
| `handoffs` | "Go to store" click facts (product + retailer + timestamp) for order-intake suggestions | `{ productSlug: "dress-olive" }` | No | 7-day TTL, capped list |
| `signals` | Shopping-memory signals (like / dislike / correction / purchase) | `{ kind: "like", productId }` | No | Until *Delete all*; **use** for ranking is gated by the learning toggle |

What is deliberately absent: any field that could identify a person. No
identifiers, no contact details, no location, no analytics events, no
crash reporters, no third-party scripts.

## Network inventory — proof, not promise

The app's entire outbound surface (also enforced by regression tests):

| Call | Method | Carries user data? |
|---|---|---|
| `GET /api/products` (+ `q`, `category`, `sort`, `slugs` params) | GET | No — filter values reference public catalogue facets only |
| `GET /api/products?include=offers` | GET | **No** — request matching is client-side; the Requests tab sends no other params, so request text/budget never appears in any URL |
| `GET /api/products/[slug]` | GET | No — public slug (also the share-deeplink path, `?product=<slug>`) |
| `GET /api/retailers` | GET | No — public retailer reference list |

Enforcement (all in-repo, CI-gated):

1. **Source-scan tests** (`src/lib/zero-pii.test.ts`): no fetch with a non-GET
   method, no `sendBeacon`, no `XMLHttpRequest`, no `WebSocket`, no
   `navigator.geolocation` anywhere in shipped source.
2. **Empirical capture** (Phase 09 M2 evidence): a full user flow — browse →
   save → create request → open matches → log order → leave feedback → export —
   was driven through the running app while the server log was recorded; the
   only requests observed were the catalogue GETs above (evidence attached to
   the M2 pull request).
3. **Referrer hygiene**: the app sets `Referrer-Policy: no-referrer`, and every
   outbound retailer link carries `rel="noopener noreferrer nofollow"`, so
   even the fact that you clicked from nara is not disclosed to the retailer.

## External links

- All external anchors (`target="_blank"`) carry `rel="noopener noreferrer nofollow"` — enforced by `src/lib/external-links.test.ts` as a source-scan, so a new link without the policy fails CI.
- Retailer offer URLs are seed-controlled (demo catalogue, `https` only).
- Tracking URLs are the only user-entered external URLs. They are validated at
  input (must be `http(s)`, ≤ 500 chars) **and** guarded at render
  (`safeExternalUrl`), so a hand-edited or migrated `javascript:` value can
  never reach an `href`.

## API hardening (M2)

- All catalogue endpoints validate inputs (`src/lib/api-params.ts`): bounded
  lengths (`q` ≤ 120, ≤ 50 slugs, slug shape `^[a-z0-9-]{1,128}$`), enum checks
  (`category`, `sort`), and mutually exclusive modes (`include=offers` accepts
  no other params — protecting the "request data never in URLs" invariant).
- Rejections are honest and stable: `400 {error: "invalid_param", param}` /
  `400 {error: "conflicting_params", param}`; `404 not_found` for well-formed
  missing slugs; `500 catalogue_unavailable` for faults. No silent defaults.
- All database access goes through the Prisma query builder (parameterized).
  There is no raw SQL, no ` dangerouslySetInnerHTML`, and no file writes
  anywhere in the request path.
- Baseline security headers (`next.config.ts`): `X-Content-Type-Options:
  nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`,
  `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
  A CSP is deliberately **not** claimed yet — see Honest gaps.

## Saudi PDPL mapping

nara processes no personal data off-device, which removes most PDPL (Royal
Decree M/19 as amended, and its Implementing Regulations) obligations by
architecture rather than paperwork. The mapping below is honest about both
sides:

| PDPL principle | How nara addresses it | Honest note |
|---|---|---|
| Lawful basis / consent | No personal data is collected or transmitted; the learning toggle acts as a consent-style control for the only behavioral processing (on-device ranking) | Toggle stops *use* of signals; stored signals are erased by *Delete all* (or remain inert on-device) |
| Transparency / notice | This document + in-app disclosures (demo-catalogue banner, per-offer affiliate disclosure beside handoff CTAs — data-driven since #63: only offers that actually carry an affiliate relationship are labelled, and the commission rate itself never leaves the server (ADR-007)) | In-app summary is short; this doc is the full record |
| Data minimization | No identifiers, contact data, location, or analytics exist in the data model at all | — |
| Purpose limitation | Every stored item serves a visible feature (matching, order memory, ranking); nothing is collected "just in case" | — |
| Access / obtain a copy | *Export data* (You tab) produces a complete JSON copy of `nara-store` | Export is manual, not self-service API (no server holds the data to serve it from) |
| Rectification | Orders, requests, and tracking details are editable in-app | — |
| Erasure / stop processing | *Delete all* erases every persisted key at once; requests expire by 30-day TTL; handoffs by 7-day TTL; turning learning off stops signal use immediately | Delete is all-or-nothing (no per-item bulk erase) — acceptable at current scale |
| Retention limits | TTLs above; no data survives past its feature's purpose | — |
| Cross-border transfer | No personal data is transmitted anywhere, so no transfer occurs | Catalogue hosting location is a deployment concern, documented in ops |
| Breach notification | Nothing personal is held server-side; a server breach exposes only public demo-catalogue data | No breach-response process exists yet — a production obligation (filed as a gap) |
| DPO / registration | Not applicable at current scale (no personal-data processing by the controller off-device) | Revisit before accounts, connectors, or any server-side personal data |
| Children's data | Nothing is collected from anyone; no age gate exists | No age assurance — must be revisited if accounts are added |

## Honest gaps

1. **Sandbox demo, not production.** The catalogue is seeded demo data
   (flagged `isDemo` end-to-end); the app runs in a sandbox; no production
   SLA, monitoring, or incident process exists.
2. **No accounts** → rights (export/erasure) are per-device only; clearing
   browser storage or using another device is a clean slate by design.
3. **CSP: shipped enforcing, style caveat.** A nonce-based
   Content-Security-Policy is live on every response (#57,
   `src/middleware.ts` + `src/lib/csp.ts`, CI-pinned by
   `src/lib/csp.test.ts`): `default-src 'self'`, `script-src 'self'
   'nonce-…' 'strict-dynamic'` (no `unsafe-inline`; `unsafe-eval` dev-only
   for HMR), `connect-src 'self'` (the zero-PII outbound posture, now
   browser-enforced), `frame-ancestors 'none'`, `object-src 'none'`,
   `base-uri`/`form-action 'self'`. Honest caveat: `style-src` keeps
   `'unsafe-inline'` — React hydration sets inline `style` attributes, and
   scripts (the dangerous vector) are the strictly-nonce'd surface.
4. **Dependency advisories — resolved (Prisma 7 upgrade, #58).** The two
   residual CLI-time advisories under `prisma › @prisma/config`
   (`deepmerge-ts <8`, `effect ≤3.22.0`) are closed: Prisma 7.10.1 ships
   deepmerge-ts 8 itself, and the remaining `effect` pin (3.20.0 exact) is
   overridden to the same-major patched 3.22.1 (GHSA-7589-6fvf-x4pw).
   `bun audit` reports **0 findings**.
   `sharp` advisories were fixed in this milestone (0.34.3 → 0.35.6), and the
   unused `@hookform/resolvers` dependency (which pulled `effect` into the
   client tree) was removed.
5. **No independent legal review.** This mapping was written by the
   engineering team; production deployment requires qualified counsel.

## Verification summary

| Claim | Enforced by |
|---|---|
| No PII leaves the device | `src/lib/zero-pii.test.ts` (CI) + empirical capture (M2 PR evidence) + endpoint inventory above |
| External links carry full rel policy | `src/lib/external-links.test.ts` (CI source-scan) |
| Tracking URLs can't be dangerous schemes | Input validation + `safeExternalUrl` render guard (unit-tested) |
| API inputs validated, no silent defaults | `src/lib/api-params.test.ts` (CI, 18 scenarios) |
| No raw SQL / parameterized queries | Prisma query builder only; no `$queryRaw` in codebase |
| Dependency posture | `bun audit`: runtime findings 0; residual CLI-only advisories triaged + filed |
