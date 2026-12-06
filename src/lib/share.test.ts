/// <reference types="bun-types" /> // "bun:test" types for `bun test` (Bun's built-in runner — zero new deps)
import { describe, expect, it } from "bun:test";
import { buildShareText } from "@/lib/share";
import type { Request } from "@/lib/store";
import type { RequestMatch } from "@/lib/matching";

// #64 — Reverse shopping pilot: the sanitized shareable request.
//
// The share text is the ONE thing in nara that deliberately leaves the device
// by user action (paste into any channel). These tests pin the zero-PII
// contract: no request id, no timestamps, no seenSlugs, no shareCount — only
// product requirements and public offer links.

const fullRequest: Request = {
  id: "0b7c9f2a-1111-2222-3333-444455556666", // must NEVER appear in output
  title: "Black abaya for evening",
  category: "abaya",
  brand: "Mashreq Modest",
  budgetCap: 500,
  size: "54",
  note: "Prefer matte crepe",
  status: "active",
  createdAt: "2026-12-06T20:00:00.000Z", // must NEVER appear
  expiresAt: "2027-01-05", // must NEVER appear
  seenSlugs: ["noor-abaya", "wadi-dress"], // slugs must NEVER appear
  shareCount: 2, // must NEVER appear
};

const match = (slug: string, name: string, price: number, retailer: string, url: string): RequestMatch => ({
  product: {
    slug, // must NEVER appear
    brand: { nameEn: "M", nameAr: "م" },
    category: "abaya",
    nameEn: name,
    nameAr: `عباية ${name}`,
    imageUrl: "/x.png",
    isDemo: true,
    bestPrice: price,
    bestShipping: "Free",
    currency: "SAR",
    offerCount: 2,
    inStockCount: 2,
    offers: [],
  },
  offers: [],
  bestOffer: {
    retailer: { slug: "namshi", nameEn: retailer, nameAr: "نمشي", verified: true },
    price,
    currency: "SAR",
    inStock: true,
    shipping: "Free",
    url,
    verifiedAt: "2026-12-06T00:00:00.000Z", // must NEVER appear
    isAffiliate: false,
  },
  why: [],
});

const matches = [
  match("noor-abaya", "Noor Open Abaya", 429, "Namshi", "https://www.namshi.com/p/noor"),
  match("wadi-dress", "Wadi Wrap Dress", 399, "Ounass", "https://www.ounass.com/p/wadi"),
];

describe("buildShareText — bilingual requirements", () => {
  it("EN: header + title + requirements line + note", () => {
    const text = buildShareText(fullRequest, [], "en");
    expect(text).toContain("nara — could you help me find this?");
    expect(text).toContain("Black abaya for evening");
    expect(text).toContain("Category: Abayas");
    expect(text).toContain("Brand: Mashreq Modest");
    expect(text).toContain("Budget: up to SAR 500");
    expect(text).toContain("Size: 54");
    expect(text).toContain("Note: Prefer matte crepe");
  });

  it("AR: header + title + requirements in Arabic", () => {
    const text = buildShareText(fullRequest, [], "ar");
    expect(text).toContain("نارة — ممكن تساعدني ألقى هذا؟");
    expect(text).toContain("الفئة: عبايات");
    expect(text).toContain("الميزانية: حتى 500 ر.س");
  });

  it("empty optionals are dropped cleanly (no dangling separators)", () => {
    const minimal: Request = { ...fullRequest, category: "", brand: "", budgetCap: null, size: "", note: "" };
    const text = buildShareText(minimal, [], "en");
    expect(text).not.toContain("Category:");
    expect(text).not.toContain("Brand:");
    expect(text).not.toContain("Budget:");
    expect(text).not.toContain("Size:");
    expect(text).not.toContain("Note:");
    expect(text).not.toContain(" · ");
  });
});

describe("buildShareText — zero-PII sanitization (the contract)", () => {
  it("contains no request id, no timestamps, no seenSlugs, no shareCount", () => {
    for (const lang of ["en", "ar"] as const) {
      const text = buildShareText(fullRequest, matches, lang);
      expect(text).not.toContain(fullRequest.id);
      expect(text).not.toContain(fullRequest.id.split("-")[0]); // not even a fragment
      expect(text).not.toContain("2026-12-06"); // createdAt date
      expect(text).not.toContain("2027-01-05"); // expiresAt
      expect(text).not.toContain("seenSlugs");
      expect(text).not.toContain("shareCount");
      for (const slug of fullRequest.seenSlugs) {
        // slugs are internal identifiers — the share text uses display names
        expect(text).not.toContain(slug);
      }
    }
  });

  it("verifiedAt of offers never leaks (freshness metadata stays on device)", () => {
    const text = buildShareText(fullRequest, matches, "en");
    expect(text).not.toContain("2026-12-06T00:00:00");
  });
});

describe("buildShareText — offers section", () => {
  it("includes up to 3 matches with retailer links", () => {
    const text = buildShareText(fullRequest, matches, "en");
    expect(text).toContain("Noor Open Abaya — SAR 429 at Namshi https://www.namshi.com/p/noor");
    expect(text).toContain("https://www.ounass.com/p/wadi");
  });

  it("caps at 3 matches", () => {
    const many = [...matches, match("a-three", "A", 1, "R", "https://r.example/a"), match("b-four", "B", 2, "R", "https://r.example/b"), match("c-five", "C", 3, "R", "https://r.example/c")];
    const text = buildShareText(fullRequest, many, "en");
    expect(text).toContain("https://r.example/a"); // 3rd
    expect(text).not.toContain("https://r.example/b"); // 4th — capped
    expect(text).not.toContain("https://r.example/c"); // 5th — capped
  });

  it("no matches → requirements-only text, no fabricated offers header", () => {
    const text = buildShareText(fullRequest, [], "en");
    expect(text).not.toContain("Current offers");
    expect(text).toContain("Black abaya for evening"); // the honest minimum
  });
});
