import { daysUntilIso } from "@/lib/dates";

/** The return window of an order, derived at render — never stored (issue #36).
 *  - `none`     no returnBy on the record (the user never entered one)
 *  - `open`     returnBy is a future day
 *  - `lastday`  returnBy IS today — the last day to act
 *  - `closed`   returnBy is before today — the window has passed
 *
 *  Pure: `today` is a parameter, no clock reads, no store imports. ISO
 *  lexicographic compare = chronological compare for well-formed YYYY-MM-DD. */
export type ReturnState = "none" | "open" | "lastday" | "closed";

/** A real local date: YYYY-MM-DD shape AND a parseable calendar date. A
 *  regex-valid non-date ("2025-13-45" — only reachable by tampering with
 *  persisted storage, since the dialog validates real dates) reads as ABSENT
 *  downstream — garbage is never fabricated into a state or a NaN chip. */
function isRealDate(iso: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && !isNaN(new Date(`${iso}T00:00:00`).getTime());
}

/** Derive the return state from the user-entered returnBy and a supplied today.
 *  A missing (or unparseable) deadline reads as `none` — never fabricated into
 *  a state. */
export function returnState(order: { returnBy: string }, today: string): ReturnState {
  if (!isRealDate(order.returnBy)) return "none";
  if (order.returnBy === today) return "lastday";
  if (order.returnBy < today) return "closed";
  return "open";
}

/** Whole days from `today` until returnBy: 0 on the last day, negative once
 *  closed. Null when there is no (real) returnBy — "days left" of nothing is
 *  nothing. Pure local-date math (daysUntilIso); no clock, no store. */
export function daysLeft(order: { returnBy: string }, today: string): number | null {
  if (!isRealDate(order.returnBy)) return null;
  return daysUntilIso(today, order.returnBy);
}
