import type { Lang } from "@/lib/i18n";

// #29 — Numerals policy (option B, decided by @xb3sox 2026-12-08):
// Western digits in BOTH locales. Arabic copy keeps Arabic words + RTL flow,
// but ALL numbers render as Western Arabic numerals (350, not ٣٥٠).
// Rationale (documented in docs/DECISIONS/0027-numerals-policy.md):
// - Consistency with the Saudi e-commerce mainstream (Salla stores et al.)
// - One mixed-digit chip ("N جديدة" next to "٣٥٠ ر.س") read worse than either pure style
// - Prices, dates, counts, and share text all agree — zero mixed-numeral UI.
//
// This module is the ONE place that knows the locale tags. Everything that
// formats a number for display must go through `localeTag` / `formatCount`
// (or Intl built on `localeTag`) so the policy is enforced app-wide and
// pinned by tests (src/lib/numerals.test.ts).

/** Locale tag per lang, carrying the numerals policy:
 *  - Arabic uses `-u-nu-latn` → Arabic words/RTL, Western digits.
 *  - Never bare "ar-SA" for numbers — it silently emits Arabic-Indic digits.
 *  - For DATES also add `-ca-gregory` (see src/lib/dates.ts) — plain ar-SA
 *    silently renders Hijri calendar dates. */
export function localeTag(lang: Lang): string {
  return lang === "ar" ? "ar-SA-u-nu-latn" : "en-US";
}

/** Locale tag for date formatting (numerals policy + Gregorian calendar).
 *  Single `u-` extension with both keywords — `ar-SA-u-nu-latn-u-ca-gregory`
 *  is NOT a valid BCP-47 tag (double u- throws RangeError in Intl). */
export function dateLocaleTag(lang: Lang): string {
  return lang === "ar" ? "ar-SA-u-nu-latn-ca-gregory" : "en-US";
}

/** Format an integer count with Western digits in both langs (e.g. "5").
 *  Use for any raw number embedded in copy; keeps digits Western in AR. */
export function formatCount(n: number, lang: Lang): string {
  return new Intl.NumberFormat(localeTag(lang)).format(n);
}
