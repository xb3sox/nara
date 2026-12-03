import type { Lang } from "@/lib/i18n";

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

// "ar-SA-u-ca-gregory" is critical — plain ar-SA silently renders Hijri dates.
export function formatDate(iso: string, lang: Lang) {
  const d = new Date(`${iso}T00:00:00`);
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-SA-u-ca-gregory" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(d);
}
