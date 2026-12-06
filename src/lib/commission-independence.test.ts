/// <reference types="bun-types" /> // "bun:test" types for `bun test` (Bun's built-in runner — zero new deps)
import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { toDetail, toMatchProduct } from "@/lib/catalogue";

// #63 — Commission independence (ADR-007). PRD guardrail: "Ranking independent
// of commission." Made executable three ways:
//
//   1. STRUCTURAL: the client-side decision code (ranking, matching) must not
//      reference commission/affiliate at all — if the word isn't there, the
//      bias isn't there. Source-scan, zero flake.
//   2. SERIALIZATION LEAK: commission must never leave the server. Serializers
//      emit only the derived `isAffiliate` boolean; the rate itself cannot
//      appear in any client payload (even as a key).
//   3. NON-INPUT: best-offer selection and cards never see affiliate data —
//      toCard output carries no commission/isAffiliate keys at all.

const LIB = join(import.meta.dir);
const read = (f: string) => readFileSync(join(LIB, f), "utf8");

describe("commission independence — source scan (ADR-007)", () => {
  it("ranking code never references commission or affiliate state", () => {
    const src = read("ranking.ts");
    expect(src).not.toMatch(/commission/i);
    expect(src).not.toMatch(/isAffiliate/);
  });

  it("matching code never references commission or affiliate state", () => {
    const src = read("matching.ts");
    expect(src).not.toMatch(/commission/i);
    expect(src).not.toMatch(/isAffiliate/);
  });

  it("catalogue.ts touches commission exactly once — the isAffiliate derivation", () => {
    const src = read("catalogue.ts");
    // Strip comments first: docs may discuss commission freely; CODE may touch
    // it exactly once — the `isAffiliate: o.commission != null` derivation in
    // toOfferViews. Any second code mention (a serializer field, a sort, a
    // filter) is a review conversation, not a silent change.
    const code = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*/g, "");
    expect((code.match(/commission/g) ?? []).length).toBe(1);
    expect(code).toContain("isAffiliate: o.commission != null");
  });
});

// --- fixtures: Prisma-shaped products with commission set vs null ------------

const retailer = (slug: string) => ({ slug, nameEn: slug, nameAr: slug, verified: true });
const date = new Date("2026-12-06T00:00:00.000Z");

const prismaProduct = (commission: number | null) =>
  ({
    slug: "noor-abaya",
    category: "abaya",
    nameEn: "Noor Open Abaya",
    nameAr: "عباية نور",
    descEn: "d",
    descAr: "d",
    imageUrl: "/x.png",
    tags: "a,b",
    isDemo: true,
    createdAt: date,
    brand: { nameEn: "M", nameAr: "م" },
    offers: [
      {
        retailer: retailer("namshi"),
        price: 429,
        currency: "SAR",
        inStock: true,
        shipping: "Free",
        url: "https://www.namshi.com",
        verifiedAt: date,
        updatedAt: date,
        commission,
      },
    ],
  }) as Parameters<typeof toDetail>[0];

describe("commission independence — serialization leak guard", () => {
  it("affiliate offer: payload has isAffiliate=true and NO commission key", () => {
    const json = JSON.stringify(toDetail(prismaProduct(0.05)));
    expect(json).not.toContain("commission");
    expect(json).not.toContain("0.05");
    expect(JSON.parse(json).offers[0].isAffiliate).toBe(true);
  });

  it("non-affiliate offer: isAffiliate=false, still no commission key", () => {
    const json = JSON.stringify(toDetail(prismaProduct(null)));
    expect(json).not.toContain("commission");
    expect(JSON.parse(json).offers[0].isAffiliate).toBe(false);
  });

  it("match payload (full catalogue view) leaks nothing either", () => {
    const json = JSON.stringify(toMatchProduct(prismaProduct(0.07)));
    expect(json).not.toContain("commission");
    expect(json).not.toContain("0.07");
    expect(JSON.parse(json).offers[0].isAffiliate).toBe(true);
  });
});

describe("commission independence — cards are commission-blind", () => {
  it("card payload carries neither commission nor isAffiliate keys", () => {
    for (const c of [null, 0.05, 0.5]) {
      const { offers: _o, ...card } = toDetail(prismaProduct(c));
      expect(card).not.toHaveProperty("commission");
      expect(card).not.toHaveProperty("isAffiliate");
      expect(JSON.stringify(card)).not.toContain("isAffiliate");
    }
  });
});
