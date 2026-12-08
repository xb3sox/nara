import type { Lang } from "@/lib/i18n";
import { dateLocaleTag } from "@/lib/numerals";

/** Format a Date as a LOCAL date-only ISO string (YYYY-MM-DD).
 *  Never toISOString() — it's UTC and wrong after 21:00 Riyadh. */
export function toLocalIsoDate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Local "today" as YYYY-MM-DD. Local time only — never toISOString() (UTC is wrong after 21:00 Riyadh). */
export function todayIso() {
  return toLocalIsoDate(new Date());
}

/** Add calendar days to a date-only ISO string, keeping local-date semantics.
 *  setDate handles month/year rollover. */
export function addDaysIso(iso: string, days: number) {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return toLocalIsoDate(d);
}

/** Whole calendar days from `from` to `until` (positive = until is ahead).
 *  Pure local-date math: both sides parse at T00:00:00, so the difference is
 *  exact whole days — never toISOString() (UTC is wrong after 21:00 Riyadh).
 *  Rounded to guard against any DST-style ms drift (Riyadh has none, but the
 *  guard costs nothing). */
export function daysUntilIso(from: string, until: string): number {
  const a = new Date(`${from}T00:00:00`).getTime();
  const b = new Date(`${until}T00:00:00`).getTime();
  return Math.round((b - a) / 86_400_000);
}

// #29 — dateLocaleTag carries BOTH guards: -u-nu-latn (Western digits, shared
// numerals policy) and -u-ca-gregory (plain ar-SA silently renders Hijri dates).
export function formatDate(iso: string, lang: Lang) {
  const d = new Date(`${iso}T00:00:00`);
  return new Intl.DateTimeFormat(dateLocaleTag(lang), {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(d);
}
