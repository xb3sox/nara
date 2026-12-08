/// <reference types="bun-types" /> // "bun:test" types for `bun test` (Bun's built-in runner — zero new deps)
import { describe, expect, it } from "bun:test";
import { localeTag, dateLocaleTag, formatCount } from "@/lib/numerals";
import { formatDate } from "@/lib/dates";
import { formatPrice, formatPriceExact } from "@/lib/store";
import { dict } from "@/lib/i18n";

// #29 — Numerals policy (option B, decided by @xb3sox 2026-12-08):
// Western Arabic numerals in BOTH locales. DESIGN.md always said Western;
// the formatters silently emitted Arabic-Indic digits via bare "ar-SA".
// This file pins the decision: prices, dates, counts and unseen-chip copy
// all render Western digits in Arabic — and no mixed-numeral UI is possible
// because every number goes through localeTag/formatCount.

// The ten Arabic-Indic digit codepoints — anything formatted for display
// must never contain them under the policy.
const ARABIC_INDIC = /[\u0660-\u0669]/;
const SAMPLE_COUNTS = [0, 1, 2, 3, 5, 10, 11, 21, 100, 1234];

describe("#29 numerals policy — Western digits in both locales", () => {
  it("localeTag is never bare ar-SA (silently emits Arabic-Indic digits)", () => {
    expect(localeTag("ar")).toBe("ar-SA-u-nu-latn");
    expect(localeTag("en")).toBe("en-US");
  });

  it("dateLocaleTag keeps Gregorian calendar + Western digits in one u- extension", () => {
    // double `-u-` is an invalid BCP-47 tag and throws in Intl — pin the correct shape
    expect(dateLocaleTag("ar")).toBe("ar-SA-u-nu-latn-ca-gregory");
    expect(() => new Intl.DateTimeFormat(dateLocaleTag("ar"))).not.toThrow();
  });

  it("formatCount renders Western digits in both langs", () => {
    for (const n of SAMPLE_COUNTS) {
      expect(formatCount(n, "ar")).not.toMatch(ARABIC_INDIC);
      expect(formatCount(n, "en")).not.toMatch(ARABIC_INDIC);
    }
    expect(formatCount(1234, "ar")).toBe("1,234");
    expect(formatCount(1234, "en")).toBe("1,234");
  });

  it("formatPrice / formatPriceExact keep Western digits + ر.س in Arabic", () => {
    for (const n of [0, 1, 350, 1999, 1234567]) {
      expect(formatPrice(n, "ar")).not.toMatch(ARABIC_INDIC);
      expect(formatPriceExact(n, "ar")).not.toMatch(ARABIC_INDIC);
    }
    expect(formatPrice(350, "ar")).toBe("350 ر.س");
    expect(formatPriceExact(199.5, "ar")).toBe("199.5 ر.س");
    expect(formatPrice(350, "en")).toBe("SAR 350");
    expect(formatPriceExact(199.5, "en")).toBe("SAR 199.5");
  });

  it("formatDate keeps Gregorian months + Western digits in Arabic", () => {
    const out = formatDate("2027-01-02", "ar");
    expect(out).not.toMatch(ARABIC_INDIC);
    expect(out).toContain("2027"); // Western year, not ٢٠٢٧
    expect(out).not.toMatch(/هـ|هجري/); // not Hijri
    expect(formatDate("2027-01-02", "en")).toBe("Jan 2, 2027");
  });

  it("AR count copy embeds Western digits (never Arabic-Indic)", () => {
    // every count-like i18n function across both dicts
    const fns = [
      dict.ar.signalsCount, dict.ar.ordersCount, dict.ar.requestsCount,
      dict.ar.matchesCount, dict.ar.newMatches, dict.ar.newMatchesAnnouncement,
      dict.ar.savedCount,
    ] as Array<(n: number) => string>;
    for (const fn of fns) {
      for (const n of SAMPLE_COUNTS) {
        expect(fn(n)).not.toMatch(ARABIC_INDIC);
      }
    }
    // spot-check the Arabic plural forms keep their words with Western digits
    expect(dict.ar.newMatches(3)).toBe("3 جديدة");
    expect(dict.ar.matchesCount(3)).toBe("3 مطابقات");
    expect(dict.ar.requestsCount(11)).toBe("11 طلبًا");
  });

  it("EN count copy is unchanged (Western by construction)", () => {
    expect(dict.en.newMatches(3)).toBe("3 new");
    expect(dict.en.requestsCount(11)).toBe("11 requests");
    expect(dict.en.matchesCount(3)).toBe("3 matches");
  });
});
