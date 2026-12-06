# Merchant offer-submission API — contract

> **Status: contract-only (#65, ADR-008).** The intake endpoint and merchant
> portal are **deferred to the target stack** (they need merchant accounts and
> authorization, which the sandbox slice deliberately does not have). No route
> is wired today. What ships now is the *executable contract*: the shape,
> validation rules and demo regime below are enforced by
> `src/lib/merchant-submission.ts` and pinned by
> `src/lib/merchant-submission.test.ts` in CI — so when the target-stack
> handler imports that module, the documented contract and the enforced one
> cannot drift.

- **Contract version:** `2026-12` (`CONTRACT_VERSION` in the module; bump on any breaking change)
- **Executable source of truth:** `src/lib/merchant-submission.ts` — where this doc and the code disagree, the code wins and the doc is a bug

## Endpoint (target stack)

```http
POST /api/merchant/offers
Authorization: Bearer <merchant token>     # merchant identity lives HERE, never in the body
Content-Type: application/json
Idempotency-Key: <uuid>                    # optional, recommended (see Idempotency)
```

The sandbox slice exposes **no** intake route — the app's entire outbound
client surface remains the four catalogue GET endpoints (see
`docs/PRIVACY.md`). Merchant tools are a merchant-side concern and never
touch shopper data; no zero-PII carve-out is needed because nothing ships
client-side.

## Request body

```json
{
  "retailerSlug": "nahdi",
  "product": {
    "identifier": "vitamin-c-serum-30ml",
    "identifierType": "slug"
  },
  "offer": {
    "price": 149.5,
    "currency": "SAR",
    "availability": "in_stock",
    "url": "https://nahdi.com/en/vitamin-c-serum-30ml",
    "verifiedAt": "2026-12-06T11:30:00.000Z"
  },
  "commission": 0.05
}
```

### Field rules (all enforced by the validator)

| Field | Rule | Error code |
|---|---|---|
| `retailerSlug` | kebab-case `^[a-z0-9-]{1,64}$` AND the retailer must be onboarded (present in the retailer directory) | `invalid_retailer` |
| `product.identifierType` | `"slug"` or `"gtin"` | `invalid_identifier` |
| `product.identifier` | slug: kebab-case `^[a-z0-9-]{1,128}$`; gtin: 8, 12, 13 or 14 digits; ≤ 128 chars | `invalid_identifier` |
| `offer.price` | number, finite, in (0, 1,000,000], at most 2 decimal places (halalas) | `invalid_price` |
| `offer.currency` | `"SAR"` only — single-market honesty until GCC expansion | `invalid_currency` |
| `offer.availability` | `"in_stock"` \| `"out_of_stock"` \| `"preorder"` | `invalid_availability` |
| `offer.url` | https, ≤ 500 chars, hostname **exactly matches** a verified domain of `retailerSlug` (no subdomain wildcards) | `invalid_url` |
| `offer.verifiedAt` | ISO-8601, parseable, at most 5 minutes in the future (clock-skew tolerance); far past is allowed — freshness ranking is the consumer's job | `invalid_verified_at` |
| `commission` | optional; fraction in [0, 1] or `null`. `null`/absent = no affiliate relationship. **Server-side commercial fact (ADR-007):** never re-serialized to any client payload | `invalid_commission` |

### Strict key sets — the anti-PII rule

Unknown keys are rejected (`unknown_key`) at every level — top level,
`product`, `offer`. This is deliberate: merchant **identity travels in the
`Authorization` header**, never in the body, so identity-shaped fields
(`email`, `contactPhone`, `submittedBy`, `apiKey`, …) cannot pass validation.
`isDemo` is likewise a server-side fact and cannot be set (or unset) by a
client.

### Multiple violations

Validation collects **all** violations, not just the first — a merchant can
fix a rejected payload in a single round trip.

## Responses (target stack)

| Status | Body | Meaning |
|---|---|---|
| `200` | `{ "status": "accepted", "offerId": "<cuid>", "isDemo": true }` | submission accepted into intake |
| `400` | `{ "status": "rejected", "errors": [{ "code", "path", "message" }] }` | validation failure — `path` is a JSON path (`offer.price`), `message` is stable English (localize by `code`, not by text) |
| `401` | `{ "status": "rejected", "error": "unauthorized" }` | missing/invalid merchant token |
| `409` | `{ "status": "rejected", "error": "duplicate_idempotency_key" }` | same `Idempotency-Key` replayed with a different body |
| `429` | `{ "status": "rejected", "error": "rate_limited" }` | per-merchant quota (target stack) |

Errors are honest and stable — no silent defaults (same policy as the
catalogue API, `docs/ARCHITECTURE.md`).

## Demo regime (ADR-005)

Every submission that enters the sandbox is quarantined as demo data:
`buildIntakeRecord()` wraps a validated submission with **`isDemo: true`
forced** — it is not read from the body — plus a server-side `receivedAt`.
Nothing reaches the shopper-facing catalogue unflagged, so no stale-demo
confusion can survive the connector swap.

Intake records are quarantined rows, not catalogue rows. Mapping to the
catalogue (dedup by `retailer + product + url`, freshness/`verifiedAt`
ranking, availability) happens in the connector phase; today's sandbox
`Offer` model supports `in_stock`/`out_of_stock` — `preorder` requires the
target-stack availability column (noted gap, not silently coerced).

## Idempotency & dedup (target stack)

- `Idempotency-Key` header (optional): replaying the same key with the same body returns the original result; same key + different body → `409`.
- Dedup-first: submissions match **existing** products (by slug or GTIN); product creation is a separate, human-reviewed pipeline. The contract intentionally cannot mint new products — offers are rows on canonical products (ADR-002).

## Zero-PII boundary

Merchant submissions are merchant data, not shopper data. The shopper client
surface is unchanged by this contract: no client POST exists in the slice,
and `src/lib/zero-pii.test.ts` continues to forbid any. When the intake
route ships (target stack), it will import this same module — the zero-PII
invariant and the merchant channel stay structurally separate.

## What is deliberately NOT here

- **Merchant portal UI** — needs accounts (target stack); nothing faked in the shopper app (ADR-008). Merchant tools are not shopper-facing, so there is no honest shopper-side affordance to ship — the public contract document itself is the affordance.
- **Webhooks / push** — connector-phase concern (Phase 02 remainder).
- **Price history** — intake keeps offers as rows (ADR-002); history is derived later.
