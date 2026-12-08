# Performance budgets — nara (sandbox slice)

> **Scope & honesty first.** This document defines the budgets the sandbox
> slice actually enforces, the baselines actually measured, and the guards
> actually wired into CI. Where a number can't be measured honestly in this
> environment (no production build step in the sandbox), it says so instead of
> inventing a lab-grade figure. Budgets are for demo-catalogue scale; they are
> revisited — deliberately, in a PR — when a real connector lands.

## Budgets at a glance

| Surface | Budget | Guard | Where enforced |
|---|---|---|---|
| `GET /api/products?include=offers` (match payload) | ≤ 32,768 B response | byte-size cap + shape | `src/app/api/size-guard.test.ts` → CI `quality` job |
| `GET /api/products` (browse) | ≤ 16,384 B response | byte-size cap + shape | same |
| `GET /api/retailers` | ≤ 4,096 B response | byte-size cap + shape | same |
| `GET /api/products/[slug]` (evaluation) | ≤ 8,192 B response | byte-size cap + shape | same |
| API p95 latency (demo scale, localhost) | products ≤ 50 ms · match ≤ 50 ms · retailers ≤ 30 ms · detail ≤ 60 ms | baseline monitoring (measured, not CI-gated — see honest gaps) | — |
| Runtime dependency count | ≤ 60 (currently 56) | hard cap | `src/lib/dep-budget.test.ts` → CI `quality` job |
| Known-heavy libraries (moment, lodash, jquery, @mui, antd, rxjs, core-js, d3, chart.js, three…) | forbidden | forbid-list (deps **and** devDeps) | same |
| Product imagery | ≤ 200 KB per image, local `/products/*` only, `next/image` with `sizes` | reviewed at PR time (image set is committed data) | — |
| First-load JS (production, gzipped) | ≤ 200 KB | target — **not CI-gated** (no prod build in sandbox; see below) | — |

## Measured baselines (2026-12-06, sandbox container)

Conditions: dev server (`next dev`, port 3000), localhost, seeded SQLite demo
catalogue (10 products / 3 retailers / 4 brands / 19 offers), n=30 per
endpoint via `curl` (one warm-up request discarded first). Latency is
server-side round-trip on loopback — no network RTT, no TLS, no device class.
These are **sandbox-scale reference numbers**, not production SLAs.

| Endpoint | p50 | p95 | max | Response size |
|---|---|---|---|---|
| `/api/products` | 5.2 ms | 10.0 ms | 35.6 ms | 3,314 B |
| `/api/products?include=offers` | 5.5 ms | 9.4 ms | 10.7 ms | 7,693 B |
| `/api/retailers` | 4.4 ms | 5.7 ms | 10.8 ms | 253 B |
| `/api/products/noor-abaya` | 8.6 ms | 26.4 ms | 27.7 ms | 1,115 B |

Every endpoint sits at ≤ ~53% of its latency budget at p95 (detail is the
highest at 26.4/60 ms — it runs two queries: the product + its similar set).

First load of `/` (browser, dev mode — **unminified, includes HMR runtime;
not the production figure**): 31 JS requests, 1,401,031 B (~1.37 MB) of JS
transferred, 1 CSS (21.0 KB), DOMContentLoaded 298 ms, load 1039 ms.

Imagery: 10 PNGs in `public/products/`, 904 KB total; largest single file
`jacket-denim.png` at 168.5 KB — all under the 200 KB per-image budget. Cards
render through `next/image` with
`sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 240px"`, so
device-appropriate variants are requested; no remote images (no third-party
image CDN, consistent with the zero-PII posture).

## The guards

### 1. Response-size guard (`src/app/api/size-guard.test.ts`)

Invokes the **real route handlers** (`GET` from `products/route.ts`,
`products/[slug]/route.ts`, `retailers/route.ts`) against the **real seeded
SQLite catalogue** — no mocks — and asserts:

1. serialized response byte size (`TextEncoder` length of the response text)
   is under the cap for that endpoint;
2. the demo catalogue is intact (`count === 10`, `demo === true`) so the cap
   can't be trivially satisfied by an accidentally-empty database (ADR-005);
3. detail payloads carry offers.

Determinism: the seed is committed data — identical bytes in CI and locally.
Byte size is key-order-insensitive, so DB row ordering can never flake the
guard. Caps sit at ≈4× baseline on purpose: they catch accidental unbounded
growth (serializer regressions, catalogue bloat), not ±10% noise. Moving a cap
is allowed — it's a visible diff against this document, which is where the
budget conversation belongs.

Self-provisioning: on a fresh clone (no `db/`), the guard runs
`bunx prisma db push` + `bun scripts/seed.ts` before the first assertion —
the same two commands as the documented regeneration procedure
(`docs/RUNBOOK.md`). CI seeds explicitly before `bun test`. (Prisma 7 removed
the `--skip-generate` flag, #58.)

### 2. Dependency budget (`src/lib/dep-budget.test.ts`)

CI for this slice runs lint + types + unit tests — there is **no production
bundle step**, so client weight cannot be measured post-build. What can be
pinned deterministically is what goes **in**:

- runtime dependencies ≤ 60 (measured 56 — the shadcn/ui Radix set dominates);
- a forbid-list of unambiguous client-weight offenders (moment, lodash,
  underscore, jquery, rxjs, core-js, @mui/material, antd, d3, chart.js,
  three) checked against **both** `dependencies` and `devDependencies` (no
  lazy side-doors). The existing stack already covers every one of those
  jobs: date-fns, zod, recharts, lucide-react.

## Honest gaps

- **First-load JS budget is a target, not a gate.** The sandbox runs
  `next dev` only (no production build), so the 1.37 MB dev-mode baseline
  above includes unminified React, HMR runtime and source-mapped chunks. The
  ≤ 200 KB gzipped production budget is the connector-era acceptance number;
  the dependency guard is the interim proxy. Gate it when a build step exists.
- **Latency budgets are demo-scale.** 10 products on loopback SQLite measures
  the serialization floor, not a network path. p95 targets are monitoring
  baselines for regression discussion — a CI latency gate on shared runners
  would be flake, and the issue explicitly rules out flaky gates.
- **No field data, by design.** nara ships no analytics, no RUM, no crash
  reporter (zero-PII posture, `docs/PRIVACY.md`). Web-vitals budgets would
  need a privacy-preserving measurement story first — deferred with the
  connector era.
- **Latency numbers are not re-measured in CI.** The baseline table above is
  the recorded reference; re-measure when the catalogue or serializer changes.
