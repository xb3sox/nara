/// <reference types="bun-types" /> // "bun:test" types for `bun test` (Bun's built-in runner — zero new deps)
import { describe, expect, test } from "bun:test";
import type { MatchProduct, OfferView } from "@/lib/catalogue";
import type { Request } from "@/lib/store";
import {
  OFFER_STALE_DAYS,
  brandMatches,
  matchRequest,
  normalizeBrandText,
  offerFreshness,
  unseenMatchSlugs,
} from "@/lib/matching";

// Fixtures mirror the demo catalogue (scripts/seed.ts) — prices, stock and
// brands are the real values so the tests double as acceptance evidence.

const VERIFIED_AT = "2025-01-01T00:00:00.000Z";

function offer(o: Partial<OfferView> & { price: number }): OfferView {
  return {
    retailer: { slug: "centrepoint", nameEn: "Centrepoint", nameAr: "سنتربوينت", verified: true },
    currency: "SAR",
    inStock: true,
    shipping: "Free",
    url: "https://example.com",
    verifiedAt: VERIFIED_AT,
    isAffiliate: false, // commission-blind by default (#63); tests override when relevant
    ...o,
  };
}

function product(p: Partial<MatchProduct> & { slug: string; offers: OfferView[] }): MatchProduct {
  const live = p.offers.filter((o) => o.inStock);
  return {
    brand: { nameEn: "SADA Studio", nameAr: "استوديو سدة" },
    category: "shoes",
    nameEn: "Base Leather Sneaker",
    nameAr: "حذاء بيس الجلدي",
    imageUrl: "/products/sneakers-white.png",
    isDemo: true,
    bestPrice: live.length ? Math.min(...live.map((o) => o.price)) : null,
    bestShipping: "",
    currency: "SAR",
    offerCount: p.offers.length,
    inStockCount: live.length,
    ...p,
  };
}

function request(r: Partial<Request> = {}): Request {
  return {
    id: "r1",
    title: "Sneakers",
    category: "",
    brand: "",
    budgetCap: null,
    size: "",
    note: "",
    status: "active",
    createdAt: "2025-06-01T00:00:00.000Z",
    expiresAt: "2025-07-01",
    seenSlugs: [],
    shareCount: 0, // #64 — on-device share counter; matching never reads it
    ...r,
  };
}

const namshi = { slug: "namshi", nameEn: "Namshi", nameAr: "نمشي", verified: true };

const baseSneaker = product({
  slug: "base-sneaker",
  offers: [
    offer({ price: 389, retailer: namshi }),
    offer({ price: 359, retailer: { slug: "centrepoint", nameEn: "Centrepoint", nameAr: "سنتربوينت", verified: true } }),
  ],
});

const aseelShirt = product({
  slug: "aseel-shirt",
  category: "shirts",
  nameEn: "Aseel Oversized Shirt",
  nameAr: "قميص أصيل أوفرسايز",
  offers: [
    offer({ price: 219, retailer: namshi }),
    offer({ price: 199, retailer: { slug: "centrepoint", nameEn: "Centrepoint", nameAr: "سنتربوينت", verified: true } }),
  ],
});

const riffJacket = product({
  slug: "riff-jacket",
  category: "outerwear",
  nameEn: "Riff Denim Jacket",
  nameAr: "جاكيت ريف الجينز",
  offers: [
    offer({ price: 299, retailer: namshi }),
    offer({ price: 275, retailer: { slug: "centrepoint", nameEn: "Centrepoint", nameAr: "سنتربوينت", verified: true } }),
  ],
});

// SAR 379 offer is out of stock; the in-stock one is SAR 399.
const wadiDress = product({
  slug: "wadi-dress",
  category: "dresses",
  nameEn: "Wadi Wrap Midi Dress",
  nameAr: "فستان وادي الملتف",
  brand: { nameEn: "Layl Linen", nameAr: "ليل لينن" },
  offers: [
    offer({ price: 399, retailer: namshi }),
    offer({ price: 379, inStock: false, retailer: { slug: "centrepoint", nameEn: "Centrepoint", nameAr: "سنتربوينت", verified: true } }),
  ],
});

const catalogue = [aseelShirt, riffJacket, baseSneaker, wadiDress];

describe("matchRequest — budget", () => {
  test("cap == price qualifies (boundary is inclusive)", () => {
    const matches = matchRequest(request({ budgetCap: 199 }), catalogue);
    expect(matches.map((m) => m.product.slug)).toEqual(["aseel-shirt"]);
  });

  test("a cap a halala below the cheapest offer excludes it (no relaxation)", () => {
    const matches = matchRequest(request({ budgetCap: 198.99 }), catalogue);
    expect(matches).toEqual([]);
  });

  test("cap 380 excludes wadi-dress: its 379 offer is out of stock and 399 > 380", () => {
    const matches = matchRequest(request({ budgetCap: 380 }), catalogue);
    expect(matches.map((m) => m.product.slug)).toEqual(["aseel-shirt", "riff-jacket", "base-sneaker"]);
  });

  test("round2 comparison — a cap a halala below the price excludes it", () => {
    const tricky = product({
      slug: "tricky",
      offers: [offer({ price: 100.11 })],
    });
    expect(matchRequest(request({ budgetCap: 100.1 }), [tricky])).toEqual([]);
    expect(matchRequest(request({ budgetCap: 100.11 }), [tricky])).toHaveLength(1);
  });
});

describe("matchRequest — stock & currency", () => {
  test("an out-of-stock-only product never matches, even with no budget", () => {
    const outOnly = product({
      slug: "out-only",
      offers: [offer({ price: 100, inStock: false })],
    });
    expect(matchRequest(request(), [outOnly])).toEqual([]);
  });

  test("out-of-stock offers are excluded but in-stock siblings still qualify", () => {
    const mixed = product({
      slug: "mixed",
      offers: [offer({ price: 100, inStock: false }), offer({ price: 120 })],
    });
    // The cheap offer is out of stock — it must not relax the budget check either.
    expect(matchRequest(request({ budgetCap: 110 }), [mixed])).toEqual([]);
    const matches = matchRequest(request({ budgetCap: 150 }), [mixed]);
    expect(matches).toHaveLength(1);
    expect(matches[0].bestOffer.price).toBe(120);
  });

  test("non-SAR offers never qualify (defensive guard — no fabricated conversion)", () => {
    const usd = product({ slug: "usd", offers: [offer({ price: 100, currency: "USD" })] });
    expect(matchRequest(request(), [usd])).toEqual([]);
  });
});

describe("matchRequest — category & brand", () => {
  test("category '' matches every category (any = explicit choice)", () => {
    const matches = matchRequest(request({ category: "" }), catalogue);
    expect(matches).toHaveLength(4);
  });

  test("category is an exact taxonomy key", () => {
    const matches = matchRequest(request({ category: "shoes" }), catalogue);
    expect(matches.map((m) => m.product.slug)).toEqual(["base-sneaker"]);
  });

  test("brand EN free text matches word-anchored (SADA → SADA Studio)", () => {
    const matches = matchRequest(request({ brand: "SADA" }), catalogue);
    // SADA Studio products: base-sneaker (shoes), aseel-shirt (shirts), riff-jacket (outerwear)
    expect(matches.map((m) => m.product.slug).sort()).toEqual(["aseel-shirt", "base-sneaker", "riff-jacket"]);
  });

  test("brand AR free text matches the Arabic brand name", () => {
    const matches = matchRequest(request({ brand: "استوديو" }), catalogue);
    expect(matches.map((m) => m.product.slug).sort()).toEqual(["aseel-shirt", "base-sneaker", "riff-jacket"]);
  });

  test("brand 'Zara' honestly matches nothing in the demo catalogue", () => {
    expect(matchRequest(request({ brand: "Zara" }), catalogue)).toEqual([]);
  });

  test("brand + category + budget stack as hard constraints", () => {
    const matches = matchRequest(request({ category: "shoes", brand: "SADA", budgetCap: 400 }), catalogue);
    expect(matches.map((m) => m.product.slug)).toEqual(["base-sneaker"]);
    expect(matches[0].bestOffer.price).toBe(359); // cheapest qualifying offer, not Namshi 389
  });
});

describe("matchRequest — why rows", () => {
  test("no brand/budget set → only category + stock rows", () => {
    const [m] = matchRequest(request(), catalogue);
    expect(m.why).toEqual([
      { kind: "category", categoryKey: "" },
      { kind: "stock" },
    ]);
  });

  test("full constraints → category, brand (both names), budget (best price), stock", () => {
    const [m] = matchRequest(request({ category: "shoes", brand: "SADA", budgetCap: 400 }), [baseSneaker]);
    expect(m.why).toEqual([
      { kind: "category", categoryKey: "shoes" },
      { kind: "brand", brandNameEn: "SADA Studio", brandNameAr: "استوديو سدة" },
      { kind: "budget", price: 359, cap: 400 },
      { kind: "stock" },
    ]);
  });
});

describe("matchRequest — ordering", () => {
  test("offers within a match are cheapest-first", () => {
    const [m] = matchRequest(request(), [baseSneaker]);
    expect(m.offers.map((o) => o.price)).toEqual([359, 389]);
    expect(m.bestOffer).toBe(m.offers[0]);
  });

  test("price tie → verified retailer first, then nameEn asc", () => {
    const unverified = { slug: "z-store", nameEn: "Z Store", nameAr: "متجر زد", verified: false };
    const tie = product({
      slug: "tie",
      offers: [
        offer({ price: 100, retailer: unverified }),
        offer({ price: 100, retailer: namshi }),
        offer({ price: 100, retailer: { slug: "a-store", nameEn: "A Store", nameAr: "متجر أ", verified: false } }),
      ],
    });
    const [m] = matchRequest(request(), [tie]);
    expect(m.offers.map((o) => o.retailer.nameEn)).toEqual(["Namshi", "A Store", "Z Store"]);
  });

  test("matches across products: best price asc → slug asc on ties, deterministic", () => {
    const a = product({ slug: "aaa", offers: [offer({ price: 100 })] });
    const b = product({ slug: "bbb", offers: [offer({ price: 100 })] });
    const c = product({ slug: "ccc", offers: [offer({ price: 90 })] });
    const first = matchRequest(request(), [a, b, c]).map((m) => m.product.slug);
    const second = matchRequest(request(), [c, b, a]).map((m) => m.product.slug);
    expect(first).toEqual(["ccc", "aaa", "bbb"]);
    expect(second).toEqual(first);
  });
});

describe("brandMatches / normalizeBrandText", () => {
  const sada = { nameEn: "SADA Studio", nameAr: "استوديو سدة" };

  test("normalization: trim, casefold, collapse whitespace", () => {
    expect(normalizeBrandText("  sada   STUDIO ")).toBe("sada studio");
  });

  test("normalization: strips tatweel and Arabic diacritics", () => {
    expect(normalizeBrandText("استوديـو")).toBe("استوديو"); // tatweel U+0640
    expect(normalizeBrandText("استُوديو")).toBe("استوديو"); // damma U+064F
  });

  test("word-anchored prefix matches (never mid-word)", () => {
    expect(brandMatches("SADA", sada)).toBe(true);
    expect(brandMatches("sad", sada)).toBe(true);
    expect(brandMatches("SADA Studio", sada)).toBe(true);
    expect(brandMatches("studio", sada)).toBe(true);
    // mid-word must NOT match — that would silently relax a hard constraint
    expect(brandMatches("ada", sada)).toBe(false);
    expect(brandMatches("tudio", sada)).toBe(false);
    // conservative misses pinned as regressions guards (PR #30 review):
    // word order is not normalized — a reversed multi-word query is an honest miss
    expect(brandMatches("studio sada", sada)).toBe(false);
    // partial multi-word prefix must not match (word-complete prefix only: nq + " ")
    expect(brandMatches("sada st", sada)).toBe(false);
    // punctuation is not stripped — an honest miss, never a fuzzy guess
    expect(brandMatches("sada.", sada)).toBe(false);
  });

  test("bidirectional: EN query matches the AR name and vice versa", () => {
    expect(brandMatches("استوديو", sada)).toBe(true);
    expect(brandMatches("SADA", { nameEn: "استوديو سدة", nameAr: "استوديو سدة" })).toBe(false); // no EN name to match
  });

  test("no cross-script transliteration (deliberate limitation)", () => {
    expect(brandMatches("زارا", { nameEn: "Zara", nameAr: "زارا" })).toBe(true); // same script
    expect(brandMatches("Zara", { nameEn: "SADA Studio", nameAr: "استوديو سدة" })).toBe(false);
  });

  test("empty or diacritics-only brand never matches", () => {
    expect(brandMatches("", sada)).toBe(false);
    expect(brandMatches("   ", sada)).toBe(false);
    expect(brandMatches("ـ", sada)).toBe(false);
  });
});

describe("unseenMatchSlugs", () => {
  test("empty seen → all match slugs, cheapest-first match order preserved", () => {
    const matches = matchRequest(request({ budgetCap: 380 }), catalogue);
    expect(matches.map((m) => m.product.slug)).toEqual(["aseel-shirt", "riff-jacket", "base-sneaker"]);
    expect(unseenMatchSlugs(matches, [])).toEqual(["aseel-shirt", "riff-jacket", "base-sneaker"]);
  });

  test("all seen → []", () => {
    const matches = matchRequest(request({ budgetCap: 380 }), catalogue);
    expect(unseenMatchSlugs(matches, ["aseel-shirt", "riff-jacket", "base-sneaker"])).toEqual([]);
  });

  test("partial seen → only the unseen remain, still in match order (not seen-order)", () => {
    const matches = matchRequest(request({ budgetCap: 380 }), catalogue);
    // seen out of match order on purpose — the result must follow match order
    expect(unseenMatchSlugs(matches, ["base-sneaker", "aseel-shirt"])).toEqual(["riff-jacket"]);
  });

  test("identity memory: a seen slug that re-qualifies is not new", () => {
    // Tight budget → only aseel-shirt (199) qualifies; the user sees it.
    const tight = matchRequest(request({ budgetCap: 199 }), catalogue);
    expect(unseenMatchSlugs(tight, [])).toEqual(["aseel-shirt"]);
    const seen = unseenMatchSlugs(tight, []); // what a mark-seen would union-add
    // Budget widens → aseel-shirt stays matched alongside riff-jacket (new).
    const widened = matchRequest(request({ budgetCap: 299 }), catalogue);
    expect(widened.map((m) => m.product.slug)).toEqual(["aseel-shirt", "riff-jacket"]);
    expect(unseenMatchSlugs(widened, seen)).toEqual(["riff-jacket"]); // aseel-shirt stays seen
    // True re-qualification: aseel-shirt goes out of stock (stops matching),
    // then comes back — identity is monotonic, so it never counts as new again.
    const outOfStock = product({
      slug: "aseel-shirt",
      category: "shirts",
      nameEn: "Aseel Oversized Shirt",
      nameAr: "قميص أصيل أوفرسايز",
      offers: [offer({ price: 199, inStock: false, retailer: namshi })],
    });
    const without = matchRequest(request({ budgetCap: 299 }), [outOfStock, riffJacket]);
    expect(without.map((m) => m.product.slug)).toEqual(["riff-jacket"]); // shirt really dropped out
    const backIn = product({
      slug: "aseel-shirt",
      category: "shirts",
      nameEn: "Aseel Oversized Shirt",
      nameAr: "قميص أصيل أوفرسايز",
      offers: [offer({ price: 199, retailer: namshi })],
    });
    const requalified = matchRequest(request({ budgetCap: 299 }), [backIn, riffJacket]);
    expect(requalified.map((m) => m.product.slug)).toEqual(["aseel-shirt", "riff-jacket"]);
    expect(unseenMatchSlugs(requalified, seen)).toEqual(["riff-jacket"]); // re-qualifier NOT new
  });

  test("price-drop-on-seen is not new — match-set identity unchanged → []", () => {
    // base-sneaker's cheapest in-stock offer is 359; seen at that price.
    const before = matchRequest(request({ category: "shoes", budgetCap: 360 }), catalogue);
    expect(unseenMatchSlugs(before, [])).toEqual(["base-sneaker"]);
    // The same offer gets cheaper — a price wiggle on something already seen
    // must never re-trigger "new" (no fabricated urgency).
    const cheaper = product({
      slug: "base-sneaker",
      offers: [offer({ price: 329, retailer: namshi }), offer({ price: 319 })],
    });
    const after = matchRequest(request({ category: "shoes", budgetCap: 360 }), [cheaper]);
    expect(after).toHaveLength(1);
    expect(unseenMatchSlugs(after, ["base-sneaker"])).toEqual([]);
  });

  test("defensive: duplicate slugs in seenSlugs don't change the result; length never exceeds matches.length", () => {
    const matches = matchRequest(request({ budgetCap: 380 }), catalogue);
    const unseen = unseenMatchSlugs(matches, ["aseel-shirt", "aseel-shirt", "riff-jacket", "riff-jacket"]);
    expect(unseen).toEqual(["base-sneaker"]);
    expect(unseen.length).toBeLessThanOrEqual(matches.length);
    // unseen can never exceed the match set, whatever seenSlugs contains
    expect(unseenMatchSlugs(matches, []).length).toBeLessThanOrEqual(matches.length);
    expect(unseenMatchSlugs(matches, ["not-a-slug"]).length).toBeLessThanOrEqual(matches.length);
  });
});

describe("offerFreshness", () => {
  test("within 7 days → live; 8 days → stale; exactly 7 days → stale", () => {
    const now = new Date("2025-01-08T00:00:00.000Z");
    const sevenDaysAgo = "2025-01-01T00:00:00.000Z";
    expect(offerFreshness(sevenDaysAgo, new Date("2025-01-07T23:59:59.000Z"))).toBe("live");
    expect(offerFreshness(sevenDaysAgo, now)).toBe("stale"); // 7 full days elapsed
    expect(offerFreshness("2025-01-07T00:00:00.000Z", now)).toBe("live");
    expect(OFFER_STALE_DAYS).toBe(7);
  });

  test("unparseable verifiedAt is never claimed live", () => {
    expect(offerFreshness("not-a-date", new Date())).toBe("stale");
  });
});
