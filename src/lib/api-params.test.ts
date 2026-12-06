/// <reference types="bun-types" /> // "bun:test" types for `bun test` (Bun's built-in runner — zero new deps)
import { describe, expect, it } from "bun:test";
import { parseProductsQuery, parseSlugParam } from "@/lib/api-params";

// #46 — the catalogue API validation contract: bounded lengths, enum checks,
// slug-shape checks, and mutually exclusive modes. These tests pin every
// rejection edge so the honest-error behavior can't silently regress.

const sp = (s: string) => new URLSearchParams(s);

describe("parseProductsQuery — match mode", () => {
  it("bare include=offers is valid", () => {
    expect(parseProductsQuery(sp("include=offers"))).toEqual({
      ok: true,
      value: { mode: "match", q: "", qRaw: "", category: "", sort: "featured", slugs: [] },
    });
  });

  it("any other param combined with include=offers → conflicting_params", () => {
    for (const qs of ["include=offers&q=x", "include=offers&category=shoes", "include=offers&sort=offers", "include=offers&slugs=a-b"]) {
      const r = parseProductsQuery(sp(qs));
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.body.error).toBe("conflicting_params");
    }
  });

  it("include with an unknown value → invalid_param", () => {
    const r = parseProductsQuery(sp("include=everything"));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.body).toEqual({ error: "invalid_param", param: "include" });
  });
});

describe("parseProductsQuery — browse mode", () => {
  it("empty query → featured browse", () => {
    expect(parseProductsQuery(sp(""))).toEqual({
      ok: true,
      value: { mode: "browse", q: "", qRaw: "", category: "", sort: "featured", slugs: [] },
    });
  });

  it("valid q/category/sort pass through (q lowercased for EN, raw kept for AR)", () => {
    const r = parseProductsQuery(sp("q=Black%20Dress&category=dresses&sort=price-asc"));
    expect(r).toEqual({
      ok: true,
      value: { mode: "browse", q: "black dress", qRaw: "Black Dress", category: "dresses", sort: "price-asc", slugs: [] },
    });
  });

  it("q over 120 chars → invalid_param(q)", () => {
    const r = parseProductsQuery(sp(`q=${"a".repeat(121)}`));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.body).toEqual({ error: "invalid_param", param: "q" });
  });

  it("q at exactly 120 chars is allowed", () => {
    expect(parseProductsQuery(sp(`q=${"a".repeat(120)}`)).ok).toBe(true);
  });

  it("unknown category → invalid_param(category)", () => {
    const r = parseProductsQuery(sp("category=toasters"));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.body).toEqual({ error: "invalid_param", param: "category" });
  });

  it("every i18n category key is accepted", () => {
    for (const key of ["abaya", "dresses", "shirts", "blazer", "outerwear", "skirts", "shoes", "bags", "accessories"]) {
      expect(parseProductsQuery(sp(`category=${key}`)).ok).toBe(true);
    }
  });

  it("unknown sort → invalid_param(sort) — no silent featured fallback", () => {
    const r = parseProductsQuery(sp("sort=newest"));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.body).toEqual({ error: "invalid_param", param: "sort" });
  });

  it("all four sort keys are accepted", () => {
    for (const s of ["featured", "price-asc", "price-desc", "offers"]) {
      expect(parseProductsQuery(sp(`sort=${s}`)).ok).toBe(true);
    }
  });

  it("valid slugs list passes", () => {
    const r = parseProductsQuery(sp("slugs=abaya-black,dress-olive"));
    expect(r).toEqual({
      ok: true,
      value: { mode: "browse", q: "", qRaw: "", category: "", sort: "featured", slugs: ["abaya-black", "dress-olive"] },
    });
  });

  it("more than 50 slugs → invalid_param(slugs)", () => {
    const r = parseProductsQuery(sp(`slugs=${Array.from({ length: 51 }, (_, i) => `s-${i}`).join(",")}`));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.body).toEqual({ error: "invalid_param", param: "slugs" });
  });

  it("malformed slug in list → invalid_param(slugs)", () => {
    for (const bad of ["UPPER", "spaced slug", "sym!bol"]) {
      const r = parseProductsQuery(sp(`slugs=ok-slug,${encodeURIComponent(bad)}`));
      expect(r.ok).toBe(false);
    }
  });

  it("empty slug segments (trailing commas) are filtered, not rejected", () => {
    const r = parseProductsQuery(sp("slugs=abaya-black,"));
    expect(r).toEqual({
      ok: true,
      value: { mode: "browse", q: "", qRaw: "", category: "", sort: "featured", slugs: ["abaya-black"] },
    });
  });

  it("slug over 128 chars → invalid_param(slugs)", () => {
    const r = parseProductsQuery(sp(`slugs=${"a".repeat(129)}`));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.body).toEqual({ error: "invalid_param", param: "slugs" });
  });
});

describe("parseSlugParam", () => {
  it("kebab-case slug passes", () => {
    expect(parseSlugParam("abaya-black")).toEqual({ ok: true, value: "abaya-black" });
  });

  it("malformed slug → invalid_param(slug)", () => {
    for (const bad of ["Upper", "has space", "emoji-🚀", "slash/inside", `a`.repeat(129)]) {
      const r = parseSlugParam(bad);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.body).toEqual({ error: "invalid_param", param: "slug" });
    }
  });
});
