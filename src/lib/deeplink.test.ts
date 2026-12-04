/// <reference types="bun-types" /> // "bun:test" types for `bun test` (Bun's built-in runner — zero new deps)
import { describe, expect, it } from "bun:test";
import { parseSharedProductParam, withoutProductParam } from "@/lib/deeplink";

// The share-link contract: `/?product=<slug>` opens that product's sheet
// once, the param is stripped, and the product API (the sheet's own fetch)
// stays the only validator — these tests pin the extraction/stripping edges.

describe("parseSharedProductParam", () => {
  it("valid slug → returned as-is", () => {
    expect(parseSharedProductParam("?product=base-sneaker")).toBe("base-sneaker");
  });

  it("value is URL-decoded and trimmed before the length check", () => {
    expect(parseSharedProductParam("?product=%20abc%20")).toBe("abc");
    expect(parseSharedProductParam("?product=hello%2Fworld")).toBe("hello/world");
  });

  it("missing param → null (empty search, or only unrelated params)", () => {
    expect(parseSharedProductParam("")).toBeNull();
    expect(parseSharedProductParam("?category=shoes&sort=price")).toBeNull();
  });

  it("param name is case-sensitive — ?PRODUCT= is not a share link", () => {
    expect(parseSharedProductParam("?PRODUCT=abc")).toBeNull();
  });

  it("empty value → null", () => {
    expect(parseSharedProductParam("?product=")).toBeNull();
  });

  it("whitespace-only value → null after trim (no fabricated slug)", () => {
    expect(parseSharedProductParam("?product=%20%20%20")).toBeNull();
  });

  it("over-length guard: exactly 120 chars pass, 121 → null", () => {
    expect(parseSharedProductParam(`?product=${"a".repeat(120)}`)).toBe("a".repeat(120));
    expect(parseSharedProductParam(`?product=${"a".repeat(121)}`)).toBeNull();
  });
});

describe("withoutProductParam", () => {
  it("removes only `product`, preserving unrelated params and their order", () => {
    const url = new URL("https://nara.example/discover?a=1&product=abc&b=2");
    expect(withoutProductParam(url)).toBe("/discover?a=1&b=2");
  });

  it("product is the only param → bare pathname, no trailing '?'", () => {
    expect(withoutProductParam(new URL("https://nara.example/?product=abc"))).toBe("/");
    expect(withoutProductParam(new URL("https://nara.example/discover?product=abc"))).toBe("/discover");
  });

  it("no params at all → pathname unchanged", () => {
    expect(withoutProductParam(new URL("https://nara.example/discover"))).toBe("/discover");
  });

  it("never mutates the URL it was given (pure helper)", () => {
    const url = new URL("https://nara.example/?product=abc&keep=1");
    withoutProductParam(url);
    expect(url.href).toBe("https://nara.example/?product=abc&keep=1");
  });
});
