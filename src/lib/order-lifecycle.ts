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

/** Derive the return state from the user-entered returnBy and a supplied today.
 *  A missing deadline reads as `none` — never fabricated into a state. */
export function returnState(order: { returnBy: string }, today: string): ReturnState {
  if (order.returnBy === "") return "none";
  if (order.returnBy === today) return "lastday";
  if (order.returnBy < today) return "closed";
  return "open";
}

/** Whole days from `today` until returnBy: 0 on the last day, negative once
 *  closed. Null when there is no returnBy — "days left" of nothing is nothing.
 *  Pure local-date math (daysUntilIso); no clock reads, no store imports. */
export function daysLeft(order: { returnBy: string }, today: string): number | null {
  if (order.returnBy === "") return null;
  return daysUntilIso(today, order.returnBy);
}
