# Runbook — nara (sandbox slice)

> Operational procedures for the one thing this app actually operates: the
> guest's on-device store and the demo catalogue behind it. Everything here
> has been **dry-run verified** (date noted per procedure) — these are
> instructions that were executed, not aspirations. Scope: sandbox slice;
> connector-era operations (Salla/Zid sync, webhooks, backups of anything
> server-side) get their own runbook when they exist.

## 1. The on-device store — what and where

All guest state lives in **one** browser `localStorage` key, `nara-store`,
written exclusively by Zustand `persist` (`src/lib/store.ts`). No cookies, no
IndexedDB, no service worker, no server session (zero-PII posture —
`docs/PRIVACY.md`). The persisted shape:

```json
{
  "state": {
    "lang": "en", "learning": true, "saved": ["…"], "orders": [/* … */],
    "handoffs": [/* … */], "requests": [/* … */], "signals": [/* … */]
  },
  "version": 4
}
```

Measured size in a representative populated state (2 saved products, 1 active
request with 1 seen match, 2026-12-06): **396 bytes** — against a ~5 MB
`localStorage` budget. The store is capped by design: `handoffs` TTL 7 days,
`requests` TTL 30 days, signals list is bounded, everything else is slugs.

## 2. Migration chain — the additive-only invariant

`nara-store` is at schema **v5**. Every migration in `store.ts`'s `migrate()`
follows one law: **additive-only, honest defaults, never rewrite history.**

| From → To | What was missing | Honest default |
|---|---|---|
| v0 → v1 | requests lacked `seenSlugs` | `[]` — never claims a match was seen |
| v1 → v2 | orders lacked product linkage (`productSlug`/`productNameEn`/`productNameAr`/`source`); no `handoffs` | unlinked `manual` order, empty handoffs — never retro-attributed |
| v2 → v3 | orders lacked `trackingUrl`/`returnBy` | `""` — a deadline never received never appears |
| v3 → v4 | orders lacked feedback (`outcome`/`fit`/`outcomeNote`/`outcomeAt`) | `null`/`""` — an answer never given is never fabricated |
| v4 → v5 | requests lacked `shareCount` (#64) | `0` — a request never shared claims no shares |

**Why rollback is never needed (the invariant):**

1. Migrations only *fill missing fields with honest defaults* — they never
   delete, rename, or reinterpret existing data. A v4 reader given v0 data
   computes the same state as a v0 reader did, plus the new fields.
2. An **older** client reading a **newer** store is also safe: unknown fields
   are extra JSON keys that the older code simply ignores. Forward and
   backward reads both converge — no destructive path exists.
3. Therefore "rollback" of a deployment never requires "rollback" of stored
   data. The worst case is: new UI stops showing a field it stopped
   understanding — the data itself is never lost or corrupted.

This invariant is a review rule: any PR that deletes/moves a persisted field
breaks the law and must instead add a new field (or bump-and-migrate forward).

## 3. Backup — export your data

**User path:** You tab → **Export my data** → downloads `nara-my-data.json`.

The payload is the entire persisted state plus a timestamp:

```json
{ "exportedAt": "…ISO…", "lang": …, "learning": …, "saved": …, "orders": …,
  "handoffs": …, "requests": …, "signals": … }
```

Note: the export is the **state fields only** — it is *not* the raw
`localStorage` value (which additionally wraps them in `{ "state": …,
"version": 5 }`). The restore procedure below does that transformation.
Exported files are portable across browsers and devices.

## 4. Restore — from an export file

Device DevTools (or any `localStorage` editor):

1. Open the app once (so the store key exists), open DevTools → Application →
   Local Storage → the app origin.
2. Build the persist value from the export: everything except `exportedAt`
   goes under `state`, and `version` is `5` (the export's schema version —
   if you're restoring a very old export, `migrate()` runs on load, exactly
   as if the old data had always been there; see §2).
3. `localStorage.setItem("nara-store", JSON.stringify({ state: { lang, learning, saved, orders, handoffs, requests, signals }, version: 5 }))`
4. Reload the app.

**Dry-run verified 2026-12-06** (headless Chromium, EN + AR):

| Step | Result |
|---|---|
| Populate (2 saved, 1 request, 1 seen match) | store = 396 B, v4 |
| Export click | toast "Data exported", payload byte-identical to persisted state fields |
| Wipe (`localStorage.clear()` + reload) | fresh app, empty store (0 B) |
| Restore (procedure above + reload) | saved 2 ✓, request + `seenSlugs` ✓, store 396 B — **byte-identical to pre-wipe**, EN and AR both render the restored state, zero console errors |

## 5. Catalogue regeneration

The demo catalogue (seeded, `isDemo`-flagged — ADR-005) is deterministic:
same seed, same bytes, everywhere. To rebuild from scratch on a fresh clone:

```bash
bun install                 # deps + postinstall: prisma generate (src/generated, #58)
bun run db:push             # create db/custom.db (schema + prisma.config.ts)
bun run seed                # scripts/seed.ts — wipes + reseeds
```

Images (`public/products/*.png`) are **committed** — regeneration never
touches them. `scripts/gen-images.sh` exists for *changing* the image set
(AI-generated editorial shots; skips files that already exist, sequential
with backoff). Regenerating images is a deliberate content change, not part
of a routine rebuild.

**Dry-run verified 2026-12-06** (fresh `db/`): `db:push` → schema in sync,
`seed` → `Seeded 10 demo products.` — final counts
**10 products / 3 retailers / 4 brands / 19 offers**. Byte-level consequence:
the response-size guard (`docs/PERFORMANCE.md`) passes against any
regenerated catalogue, because the seed is the committed source of truth.

## 6. Where the database actually lives (env reality)

- The SQLite path is **fixed in `prisma.config.ts`** (#58 — Prisma 7 moved
  the datasource URL out of the schema): `url: "file:./db/custom.db"` →
  resolves relative to the project root → **repo-root `db/custom.db`**. The
  runtime client passes the same URL to the libSQL driver adapter
  (`src/lib/db.ts`). `db/` is gitignored.
- **`DATABASE_URL` is not read anywhere** (schema doesn't use `env()`, no code
  reads it — verified by search 2026-12-06). `.env.example` documents this
  instead of shipping a pretend override that silently doesn't work.

## 7. `seenSlugs` localStorage budget — status (ADR-006)

ADR-006 (identity-based seen-state) documented a revisit threshold: **prune on
markSeen when the catalogue exceeds 1,000 products.** Status:

- Current catalogue: **10 products** → threshold **not hit** (1%).
- Measured worst case today: `seenSlugs` ≤ 10 slugs per request (~10 B/slug);
  a realistic populated store with one seen match totals **396 B**.
- Even the ADR's stated worst case (5k-product catalogue × 20 requests ≈
  3 MB) fits the ~5 MB budget; the threshold is a hygiene trigger, not a
  cliff. **No action needed; revisit when a connector grows the catalogue.**

## 8. Related

- Budgets, baselines and CI guards: `docs/PERFORMANCE.md`
- Data inventory, network inventory, PDPL mapping: `docs/PRIVACY.md`
- Architecture and ADRs: `docs/ARCHITECTURE.md`
