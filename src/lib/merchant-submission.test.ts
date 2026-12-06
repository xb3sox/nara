/// <reference types="bun-types" /> // "bun:test" types for `bun test` (Bun's built-in runner — zero new deps)
import { describe, expect, it } from "bun:test";
import {
  buildIntakeRecord,
  validateOfferSubmission,
  type RetailerDirectory,
} from "@/lib/merchant-submission";

// #65 — the offer-submission contract, pinned. Every validation rule in
// docs/MERCHANT-API.md is executable here: strict keys (identity/PII can
// never travel in the body), bounded prices, SAR-only currency, https +
// per-retailer domain binding, ISO-8601 verifiedAt with skew tolerance,
// ADR-007 commission normalization, and the forced-demo intake regime.

const RETAILERS: RetailerDirectory = {
  nahdi: ["nahdi.com", "www.nahdi.com"],
  "namshi-sa": ["namshi.com"],
};

const NOW = new Date("2026-12-06T12:00:00.000Z");

const validBody = () => ({
  retailerSlug: "nahdi",
  product: { identifier: "vitamin-c-serum-30ml", identifierType: "slug" },
  offer: {
    price: 149.5,
    currency: "SAR",
    availability: "in_stock",
    url: "https://nahdi.com/en/vitamin-c-serum-30ml",
    verifiedAt: "2026-12-06T11:30:00.000Z",
  },
});

const validate = (input: unknown) => validateOfferSubmission(input, { retailers: RETAILERS, now: NOW });

const codes = (input: unknown) => {
  const r = validate(input);
  return r.ok ? [] : r.errors.map((e) => `${e.code}@${e.path}`);
};

describe("validateOfferSubmission — acceptance", () => {
  it("valid submission passes; absent commission normalizes to null (ADR-007)", () => {
    const r = validate(validBody());
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value).toEqual({
        retailerSlug: "nahdi",
        product: { identifier: "vitamin-c-serum-30ml", identifierType: "slug" },
        offer: {
          price: 149.5,
          currency: "SAR",
          availability: "in_stock",
          url: "https://nahdi.com/en/vitamin-c-serum-30ml",
          verifiedAt: "2026-12-06T11:30:00.000Z",
        },
        commission: null,
      });
    }
  });

  it("explicit commission (fraction) and null both pass", () => {
    for (const commission of [0.05, 0, 1, null]) {
      const r = validate({ ...validBody(), commission });
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.value.commission).toBe(commission);
    }
  });

  it("verifiedAt within 5-minute skew is accepted and normalized to UTC ISO", () => {
    const r = validate({
      ...validBody(),
      offer: { ...validBody().offer, verifiedAt: "2026-12-06T12:04:59.000Z" },
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.offer.verifiedAt).toBe("2026-12-06T12:04:59.000Z");
  });

  it("gtin identifiers are accepted (8/12/13/14 digits)", () => {
    for (const gtin of ["12345678", "123456789012", "1234567890123", "12345678901234"]) {
      const r = validate({
        ...validBody(),
        product: { identifier: gtin, identifierType: "gtin" },
      });
      expect(r.ok).toBe(true);
    }
  });
});

describe("validateOfferSubmission — rejections", () => {
  it("non-object bodies → invalid_type", () => {
    for (const body of [null, "x", 42, [], true]) {
      expect(codes(body)).toContain("invalid_type@$");
    }
  });

  it("identity/PII-shaped keys are rejected as unknown (identity lives in the auth header)", () => {
    for (const extra of [
      { email: "merchant@nahdi.com" },
      { contactPhone: "+966501234567" },
      { submittedBy: "Ahmed" },
      { isDemo: false }, // server-side fact — not settable by clients
      { apiKey: "sk-..." },
    ]) {
      const r = validate({ ...validBody(), ...extra });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errors[0].code).toBe("unknown_key");
    }
  });

  it("unknown keys inside product/offer are rejected", () => {
    expect(codes({ ...validBody(), product: { ...validBody().product, note: "x" } })).toContain(
      "unknown_key@product.note"
    );
    expect(codes({ ...validBody(), offer: { ...validBody().offer, extra: 1 } })).toContain(
      "unknown_key@offer.extra"
    );
  });

  it("retailer must be slug-shaped AND onboarded", () => {
    expect(codes({ ...validBody(), retailerSlug: "Not A Slug" })).toContain("invalid_retailer@retailerSlug");
    expect(codes({ ...validBody(), retailerSlug: "unknown-retailer" })).toContain(
      "invalid_retailer@retailerSlug"
    );
  });

  it("identifier shape follows identifierType", () => {
    expect(
      codes({ ...validBody(), product: { identifier: "BAD SLUG", identifierType: "slug" } })
    ).toContain("invalid_identifier@product.identifier");
    expect(
      codes({ ...validBody(), product: { identifier: "12345", identifierType: "gtin" } })
    ).toContain("invalid_identifier@product.identifier");
    expect(
      codes({ ...validBody(), product: { identifier: "vitamin-c-serum-30ml", identifierType: "sku" } })
    ).toContain("invalid_identifier@product.identifierType");
    expect(codes({ ...validBody(), product: { identifier: "", identifierType: "slug" } })).toContain(
      "invalid_identifier@product.identifier"
    );
  });

  it("price: positive, ≤ 1,000,000, ≤ 2 decimals", () => {
    for (const price of [0, -1, 149.999, 1_000_001, "149", Number.POSITIVE_INFINITY]) {
      expect(codes({ ...validBody(), offer: { ...validBody().offer, price } })).toContain(
        "invalid_price@offer.price"
      );
    }
  });

  it("currency: SAR only (case-sensitive, single-market honesty)", () => {
    for (const currency of ["USD", "sar", "", "SARA"]) {
      expect(codes({ ...validBody(), offer: { ...validBody().offer, currency } })).toContain(
        "invalid_currency@offer.currency"
      );
    }
  });

  it("availability: exact enum", () => {
    for (const availability of ["available", "IN_STOCK", "sold_out", 1]) {
      expect(codes({ ...validBody(), offer: { ...validBody().offer, availability } })).toContain(
        "invalid_availability@offer.availability"
      );
    }
  });

  it("url: https only, ≤ 500 chars, host bound to the retailer's verified domains", () => {
    expect(
      codes({ ...validBody(), offer: { ...validBody().offer, url: "http://nahdi.com/x" } })
    ).toContain("invalid_url@offer.url");
    expect(
      codes({ ...validBody(), offer: { ...validBody().offer, url: "not a url" } })
    ).toContain("invalid_url@offer.url");
    // Spoofed/competitor domain — domain binding is the anti-spoof rule.
    expect(
      codes({ ...validBody(), offer: { ...validBody().offer, url: "https://evil.example/offer" } })
    ).toContain("invalid_url@offer.url");
    expect(
      codes({
        ...validBody(),
        offer: { ...validBody().offer, url: `https://nahdi.com/${"a".repeat(500)}` },
      })
    ).toContain("invalid_url@offer.url");
    // Subdomain of a verified host is NOT auto-allowed (exact-host binding).
    expect(
      codes({ ...validBody(), offer: { ...validBody().offer, url: "https://shop.nahdi.com/x" } })
    ).toContain("invalid_url@offer.url");
  });

  it("verifiedAt: ISO-8601 only, ≤ 5 minutes in the future", () => {
    expect(
      codes({ ...validBody(), offer: { ...validBody().offer, verifiedAt: "yesterday" } })
    ).toContain("invalid_verified_at@offer.verifiedAt");
    expect(
      codes({ ...validBody(), offer: { ...validBody().offer, verifiedAt: 1765000000000 } })
    ).toContain("invalid_verified_at@offer.verifiedAt");
    expect(
      codes({ ...validBody(), offer: { ...validBody().offer, verifiedAt: "2026-12-06T12:05:01.000Z" } })
    ).toContain("invalid_verified_at@offer.verifiedAt");
    // Far past is fine — freshness ranking is the consumer's concern.
    expect(codes({ ...validBody(), offer: { ...validBody().offer, verifiedAt: "2025-01-01T00:00:00.000Z" } })).toEqual([]);
  });

  it("commission: fraction in [0,1] or null only", () => {
    for (const commission of [-0.01, 1.01, "5%", 5]) {
      expect(codes({ ...validBody(), commission })).toContain("invalid_commission@commission");
    }
  });

  it("collects multiple violations in one pass (fixable in a single round trip)", () => {
    const r = validate({ ...validBody(), retailerSlug: "?", offer: { ...validBody().offer, price: -1 } });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.length).toBeGreaterThanOrEqual(2);
  });
});

describe("buildIntakeRecord — demo regime", () => {
  it("quarantines every submission as demo, stamped with the server clock", () => {
    const v = validate(validBody());
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    const rec = buildIntakeRecord(v.value, NOW);
    expect(rec.isDemo).toBe(true);
    expect(rec.receivedAt).toBe("2026-12-06T12:00:00.000Z");
    expect(rec.submission).toBe(v.value);
  });
});
