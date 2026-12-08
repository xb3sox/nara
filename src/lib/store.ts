"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { todayIso, toLocalIsoDate } from "@/lib/dates";
import type { Lang } from "@/lib/i18n";
import { localeTag } from "@/lib/numerals";

/** How an order record reached intake: typed in directly, or prefilled from a
 *  "Go to store" handoff tapped in nara first. Equal first-class paths —
 *  `manual` is never a lesser record. */
export type OrderSource = "manual" | "handoff";

/** What actually happened to a purchase (issue #37) — a FACT the user reports,
 *  not a taste signal. Recorded ungated (explicit intent, like the order itself);
 *  only its propagation into shopping memory is gated. */
export type OrderOutcome = "kept" | "returned";

/** How a product-linked order fit (issue #37) — a fact about the item, stored on
 *  the ORDER only (never a signal; nothing consumes it yet). */
export type OrderFit = "small" | "true" | "large";

/** A guest-confirmed purchase. On-device only — zero PII, never sent to a server. */
export type Order = {
  id: string; // crypto.randomUUID()
  retailerSlug: string;
  retailerNameEn: string; // snapshot at intake
  retailerNameAr: string;
  productSlug: string; // linked catalogue product; "" = unlinked (plain manual order)
  productNameEn: string; // snapshot at intake; "" when unlinked
  productNameAr: string; // snapshot at intake; "" when unlinked
  source: OrderSource; // manual | handoff — never retro-attributed
  orderNumber: string; // "" when not provided
  date: string; // ISO "YYYY-MM-DD" local-date semantics
  total: number; // SAR, > 0, rounded to 2 decimals at intake
  note: string; // "" when absent; stays on device
  trackingUrl: string; // user-pasted http(s) tracking link; "" = none — nara never invents one (issue #36)
  returnBy: string; // ISO "YYYY-MM-DD" user-entered return deadline; "" = none — never fabricated
  outcome: OrderOutcome | null; // kept | returned | null = unanswered (issue #37) — a user-reported fact, never fabricated
  fit: OrderFit | null; // fit report — product-linked orders only; null = not reported
  outcomeNote: string; // free note about the outcome; "" when absent
  outcomeAt: string | null; // ISO timestamp of the latest outcome answer; null = never answered
  createdAt: string; // ISO timestamp of intake
};

/** Post-checkout growth fields editable via `updateOrder` — intake fields
 *  (retailer, date, total, product linkage, source, orderNumber) are immutable
 *  by type: this Pick<> makes it structural. The outcome answer is also
 *  post-checkout growth, but flows through its own action (`setOrderOutcome`)
 *  because it carries shopping-memory side effects. Every value here is
 *  user-entered; nara is not a tracking aggregator and fills in nothing. */
export type OrderPatch = Pick<Order, "trackingUrl" | "returnBy" | "note">;

/** Input for `setOrderOutcome` — the user's answer about what happened to an
 *  order. Fit is only meaningful for product-linked orders; the store forces
 *  null for unlinked ones regardless of what is passed. */
export type OrderOutcomeInput = {
  outcome: OrderOutcome;
  fit: OrderFit | null;
  outcomeNote: string;
};

/** A "Go to store" click fact — captured at handoff, never a purchase claim.
 *  On-device only; TTL-bounded; never gated by the learning toggle (serves order intake). */
export type Handoff = {
  id: string; // crypto.randomUUID()
  productSlug: string;
  productNameEn: string; // snapshot at click
  productNameAr: string;
  retailerSlug: string;
  retailerNameEn: string; // snapshot at click
  retailerNameAr: string;
  url: string; // the offer URL clicked
  at: string; // ISO timestamp
};

/** Handoff-log bounds: facts older than this are pruned on write; the log never
 *  grows past this many entries (newest first, oldest evicted). */
export const HANDOFF_TTL_DAYS = 7;
export const HANDOFF_CAP = 10;

/** Pure handoff-list transition (exported for tests — the store action is a thin
 *  wrapper): prune past-TTL facts, drop a prior fact with the same product+
 *  retailer identity (a repeat click refreshes it rather than duplicating),
 *  prepend the new fact, cap at HANDOFF_CAP (evicting the tail = oldest under
 *  the newest-first invariant the store maintains). `now` is passed in so one
 *  clock read feeds both the entry's `at` and the TTL comparison. */
export function recordHandoff(
  handoffs: Handoff[],
  h: Omit<Handoff, "id" | "at">,
  now: Date
): Handoff[] {
  const cutoff = now.getTime() - HANDOFF_TTL_DAYS * 86_400_000;
  // NaN `at` compares false → an unreadable timestamp can't be vouched for → pruned.
  const live = handoffs.filter((x) => new Date(x.at).getTime() >= cutoff);
  const rest = live.filter(
    (x) => !(x.productSlug === h.productSlug && x.retailerSlug === h.retailerSlug)
  );
  return [{ ...h, id: crypto.randomUUID(), at: now.toISOString() }, ...rest].slice(0, HANDOFF_CAP);
}

/** A shopping-memory learning signal. On-device only — zero PII, never sent to a server. */
export type SignalKind = "like" | "dislike" | "correction" | "purchase";
export type Signal = {
  id: string; // crypto.randomUUID()
  productId: string; // product slug (for purchase: the purchased product's slug)
  kind: SignalKind;
  payload: string; // correction note ("" for like / dislike); order id for purchase
  createdAt: string; // ISO timestamp
};

/** A persistent shopping request ("find this for me"). On-device only — zero PII, never sent to a server.
 *  Explicit user intent (like orders) — never gated by the learning toggle. */
export type RequestStatus = "active" | "paused";
export type Request = {
  id: string; // crypto.randomUUID()
  title: string; // what they seek — required headline, trimmed, ≤ 80 chars
  category: string; // category key from `categories` (i18n.ts); "" = any category (explicit choice)
  brand: string; // brand preference; "" when none
  budgetCap: number | null; // SAR; > 0, rounded to 2 decimals at intake; null = not set
  size: string; // size / variant hint; "" when none
  note: string; // free note; "" when absent; stays on device
  status: RequestStatus; // active | paused — expiry is DERIVED from expiresAt, never a stored status
  createdAt: string; // full ISO timestamp of intake (like orders/signals)
  expiresAt: string; // ISO "YYYY-MM-DD" local-date semantics = local date of createdAt + 30 days (last valid day)
  /** Product slugs whose match the user has SEEN (match section expanded).
   *  Identity-based: a slug stays seen for the request's life — price drops on
   *  seen matches never re-trigger "new". Bounded by catalogue size; dies with
   *  the request (30-day, delete-only). On-device only, like the rest of Request. */
  seenSlugs: string[];
  /** How many times the guest shared this request (#64 reverse-shopping
   *  pilot). On-device ONLY — never serialized into the share text (share.ts
   * reads requirement fields exclusively). Counted while the learning toggle
   * is on (signal-collection gate); ranking use deliberately deferred. */
  shareCount: number;
};

export const REQUEST_TTL_DAYS = 30;

/** Local-date expiry: createdAt + 30 calendar days, as YYYY-MM-DD.
 *  Never toISOString() — UTC is wrong after 21:00 Riyadh. setDate handles month/year rollover. */
export function requestExpiryIso(createdAt: Date): string {
  const d = new Date(createdAt); // copy
  d.setDate(d.getDate() + REQUEST_TTL_DAYS);
  return toLocalIsoDate(d);
}

/** Derived — never stored. True once today is past expiresAt (ISO lexicographic compare = chronological).
 *  On expiresAt itself the request is still live ("expires on" = last valid day). */
export function isRequestExpired(r: Request, today: string): boolean {
  return today > r.expiresAt;
}

type NaraState = {
  lang: Lang;
  learning: boolean;
  saved: string[]; // product slugs
  orders: Order[]; // guest-confirmed purchases (records, not learning signals — never gated by the learning toggle)
  handoffs: Handoff[]; // "Go to store" click facts — 7-day TTL, capped, on-device only (order-intake memory, never gated by the learning toggle)
  requests: Request[]; // persistent shopping requests — explicit user intent, NEVER gated by the learning toggle (like orders)
  signals: Signal[]; // shopping-memory signals (like / dislike / correction / purchase — gated by the learning toggle; purchase is emitted by setOrderOutcome for kept, product-linked orders)
  setLang: (l: Lang) => void;
  toggleLearning: () => void;
  toggleSaved: (slug: string) => void;
  isSaved: (slug: string) => boolean;
  addOrder: (o: Omit<Order, "id" | "createdAt" | "trackingUrl" | "returnBy" | "outcome" | "fit" | "outcomeNote" | "outcomeAt">) => void;
  updateOrder: (id: string, patch: OrderPatch) => void; // post-checkout growth ONLY — see OrderPatch
  setOrderOutcome: (id: string, input: OrderOutcomeInput) => void; // outcome answer — records ungated; purchase-signal propagation gated (issue #37)
  deleteOrder: (id: string) => void;
  logHandoff: (h: Omit<Handoff, "id" | "at">) => void;
  addRequest: (r: Omit<Request, "id" | "createdAt" | "expiresAt" | "status" | "seenSlugs" | "shareCount">) => void;
  toggleRequestStatus: (id: string) => void; // active ⇄ paused; no-op on an expired request
  deleteRequest: (id: string) => void;
  shareRequest: (id: string) => void; // #64 — increments shareCount; counting gated by the learning toggle (on-device only)
  markMatchesSeen: (requestId: string, slugs: string[]) => void; // union-add seen slugs (no-op-safe)
  setPreference: (productId: string, kind: "like" | "dislike" | null) => void;
  preferenceFor: (productId: string) => "like" | "dislike" | null;
  addCorrection: (productId: string, note: string) => void;
  clearAll: () => void;
};

export const useNara = create<NaraState>()(
  persist(
    (set, get) => ({
      lang: "en",
      learning: true,
      saved: [],
      orders: [],
      handoffs: [],
      requests: [],
      signals: [],
      setLang: (lang) => set({ lang }),
      toggleLearning: () => set((s) => ({ learning: !s.learning })),
      toggleSaved: (slug) =>
        set((s) => ({
          saved: s.saved.includes(slug) ? s.saved.filter((x) => x !== slug) : [slug, ...s.saved],
        })),
      isSaved: (slug) => get().saved.includes(slug),
      // Intake can only create a bare record — trackingUrl/returnBy are "" and
      // outcome/fit/outcomeNote/outcomeAt are null/""/null at birth (the same
      // structural-invariant trick as addRequest): the order grows after
      // checkout, exclusively through updateOrder / setOrderOutcome, and only
      // with what the user enters. Never fabricated here.
      addOrder: (o) =>
        set((s) => ({
          orders: [
            {
              ...o,
              trackingUrl: "",
              returnBy: "",
              outcome: null,
              fit: null,
              outcomeNote: "",
              outcomeAt: null,
              id: crypto.randomUUID(),
              createdAt: new Date().toISOString(),
            },
            ...s.orders,
          ],
        })),
      updateOrder: (id, patch) =>
        set((s) => ({
          orders: s.orders.map((o) => (o.id === id ? { ...o, ...patch } : o)),
        })),
      // --- Post-purchase feedback (issue #37) ---
      // The outcome ALWAYS records (a fact the user reported — explicit intent,
      // like the order itself, never gated by the learning toggle). Only the
      // propagation into shopping memory is gated: a purchase signal is
      // (re)emitted solely while learning is on, the order is product-linked,
      // and the item was kept. The signal set for this order is rebuilt on every
      // answer — drop any existing purchase signal for this order id, then add a
      // fresh one only when warranted — so re-answers replace and never
      // double-count (kept→returned removes, returned→kept re-adds, a same
      // answer re-saved refreshes). A return is a fact, not taste: it NEVER
      // emits or keeps a signal.
      setOrderOutcome: (id, { outcome, fit, outcomeNote }) => {
        // Single clock read — outcomeAt and the signal's createdAt always agree.
        const now = new Date().toISOString();
        set((s) => {
          const order = s.orders.find((o) => o.id === id);
          if (!order) return s; // order already deleted → nothing to answer
          const linked = order.productSlug !== "";
          const rest = s.signals.filter((x) => !(x.kind === "purchase" && x.payload === id));
          const wantSignal = s.learning && linked && outcome === "kept";
          return {
            orders: s.orders.map((o) =>
              o.id === id
                ? {
                    ...o,
                    outcome,
                    fit: linked ? fit : null, // fit sizes a product — unlinked orders have nothing to size
                    outcomeNote: outcomeNote.trim(),
                    outcomeAt: now,
                  }
                : o
            ),
            signals: wantSignal
              ? [
                  {
                    id: crypto.randomUUID(),
                    productId: order.productSlug,
                    kind: "purchase",
                    payload: id,
                    createdAt: now,
                  },
                  ...rest,
                ]
              : rest,
          };
        });
      },
      // "Permanently removed from this device" (delete-confirm copy) must hold
      // for the purchase signal too — deleting an order also purges its
      // purchase signal so it stops counting in You-tab stats and stops
      // shipping in the data export. An orphaned signal is a live purchase
      // trace of a record the user asked to erase (PR #42 review S1).
      deleteOrder: (id) =>
        set((s) => ({
          orders: s.orders.filter((o) => o.id !== id),
          signals: s.signals.filter((x) => !(x.kind === "purchase" && x.payload === id)),
        })),
      // --- Handoff log ("Go to store" click facts — serves order intake, so it is
      //     NEVER gated by the learning toggle; a click is not a purchase claim) ---
      logHandoff: (h) =>
        set((s) => {
          // Single clock read — the new fact's `at` and the TTL prune share one instant.
          const now = new Date();
          return { handoffs: recordHandoff(s.handoffs, h, now) };
        }),
      // --- Persistent shopping requests (explicit user intent, like orders —
      //     NEVER gated by the learning toggle; no `learning` check in here, on purpose) ---
      // The Omit<> signature makes the invariant structural: a request can only be created
      // in `active` state, with id/timestamps/expiry computed by the store — activation is
      // bound to the single call site behind the confirm button in request-form-dialog.
      addRequest: (r) => {
        // Single clock read — createdAt and expiresAt always agree.
        // seenSlugs: [] — a fresh request starts with nothing seen; intake can
        // never claim the user has laid eyes on matches they haven't seen yet.
        const now = new Date();
        set((s) => ({
          requests: [
            {
              ...r,
              id: crypto.randomUUID(),
              createdAt: now.toISOString(),
              expiresAt: requestExpiryIso(now),
              status: "active",
              seenSlugs: [],
              shareCount: 0,
            },
            ...s.requests,
          ],
        }));
      },
      toggleRequestStatus: (id) =>
        set((s) => ({
          requests: s.requests.map((r) => {
            if (r.id !== id) return r;
            // Expired is terminal — resuming a lapsed request would silently extend
            // past the visible expiry. Only delete applies.
            if (isRequestExpired(r, todayIso())) return r;
            return { ...r, status: r.status === "active" ? "paused" : "active" };
          }),
        })),
      deleteRequest: (id) => set((s) => ({ requests: s.requests.filter((r) => r.id !== id) })),
      // #64 — count a share (on-device only). Counting is gated by the learning
      // toggle — same signal-collection gate as every other learning signal;
      // the share itself always works regardless. Ranking use is deliberately
      // deferred (honest: collected, not yet acted upon).
      shareRequest: (id) =>
        set((s) => {
          if (!s.learning) return s; // gate: don't even count while learning is off
          return {
            requests: s.requests.map((r) => (r.id === id ? { ...r, shareCount: r.shareCount + 1 } : r)),
          };
        }),
      // Mark matched products as seen (match section expanded). Union-add only —
      // a slug stays seen for the request's life. Same-state early-return keeps
      // repeated calls free (the MatchList effect fires on every render while
      // open; zustand skips notification on Object.is → no re-render, no loop).
      markMatchesSeen: (requestId, slugs) =>
        set((s) => {
          const request = s.requests.find((r) => r.id === requestId);
          if (!request || slugs.length === 0) return s; // same state → no-op
          const fresh = slugs.filter((slug) => !request.seenSlugs.includes(slug));
          if (fresh.length === 0) return s; // everything already seen → no-op
          return {
            requests: s.requests.map((r) =>
              r.id === requestId ? { ...r, seenSlugs: [...r.seenSlugs, ...fresh] } : r
            ),
          };
        }),
      // --- Shopping Memory signals (all gated by the learning toggle — never recorded when off) ---
      setPreference: (productId, kind) => {
        if (!get().learning) return; // gate: learning off → nothing recorded
        set((s) => {
          const rest = s.signals.filter(
            (x) => !(x.productId === productId && (x.kind === "like" || x.kind === "dislike"))
          );
          return {
            signals: kind
              ? [{ id: crypto.randomUUID(), productId, kind, payload: "", createdAt: new Date().toISOString() }, ...rest]
              : rest,
          };
        });
      },
      preferenceFor: (productId) => {
        const pref = get().signals.find(
          (x) => x.productId === productId && (x.kind === "like" || x.kind === "dislike")
        );
        return pref ? (pref.kind as "like" | "dislike") : null;
      },
      addCorrection: (productId, note) => {
        if (!get().learning) return; // gate: learning off → nothing recorded
        const trimmed = note.trim();
        if (!trimmed) return;
        set((s) => ({
          signals: [
            { id: crypto.randomUUID(), productId, kind: "correction", payload: trimmed, createdAt: new Date().toISOString() },
            ...s.signals,
          ],
        }));
      },
      clearAll: () => set({ saved: [], orders: [], handoffs: [], requests: [], signals: [], learning: true }),
    }),
    {
      name: "nara-store",
      version: 5,
      // v0 (M1/M2) requests lack `seenSlugs`. The migration is additive-only:
      // seenSlugs: [] is the honest default — it never claims a match was seen
      // (M2 didn't track it), so pre-M3 matches re-surface as "new" exactly
      // once, then clear forever. Fabricating "seen" would be worse.
      migrate: (persisted, version) => {
        const s = persisted as Partial<NaraState>; // persisted is `unknown` — cast once
        if (version < 1) {
          s.requests = (Array.isArray(s.requests) ? s.requests : []).map((r) => ({
            ...r,
            seenSlugs: Array.isArray(r.seenSlugs) ? r.seenSlugs : [],
          }));
        }
        // v1 orders lack product linkage (`productSlug` / `productNameEn` /
        // `productNameAr`) and `source`; the handoff log didn't exist. Additive
        // with honest defaults: a v1 order becomes an unlinked `manual` record —
        // never retro-attributed to a handoff that was never recorded. A missing
        // `handoffs` array starts empty (nothing was logged pre-v2).
        if (version < 2) {
          s.orders = (Array.isArray(s.orders) ? s.orders : []).map((o) => ({
            ...o,
            productSlug: o.productSlug ?? "",
            productNameEn: o.productNameEn ?? "",
            productNameAr: o.productNameAr ?? "",
            source: o.source ?? "manual",
          }));
          s.handoffs = Array.isArray(s.handoffs) ? s.handoffs : [];
        }
        // v2 orders lack the post-checkout growth fields `trackingUrl` /
        // `returnBy` (issue #36). Additive with honest defaults: "" = none —
        // a deadline nara never received must never appear fabricated.
        if (version < 3) {
          s.orders = (Array.isArray(s.orders) ? s.orders : []).map((o) => ({
            ...o,
            trackingUrl: o.trackingUrl ?? "",
            returnBy: o.returnBy ?? "",
          }));
        }
        // v3 orders lack the post-purchase feedback fields (issue #37). Additive
        // with honest defaults: outcome/fit/outcomeAt null and outcomeNote "" —
        // an answer nara never received must never appear fabricated.
        if (version < 4) {
          s.orders = (Array.isArray(s.orders) ? s.orders : []).map((o) => ({
            ...o,
            outcome: o.outcome ?? null,
            fit: o.fit ?? null,
            outcomeNote: o.outcomeNote ?? "",
            outcomeAt: o.outcomeAt ?? null,
          }));
        }
        // v4 requests lack `shareCount` (issue #64). Additive with an honest
        // default: 0 — a request that was never shared claims no shares.
        if (version < 5) {
          s.requests = (Array.isArray(s.requests) ? s.requests : []).map((r) => ({
            ...r,
            shareCount: r.shareCount ?? 0,
          }));
        }
        return s as NaraState;
      },
      partialize: (s) => ({
        lang: s.lang,
        learning: s.learning,
        saved: s.saved,
        orders: s.orders,
        handoffs: s.handoffs,
        requests: s.requests,
        signals: s.signals,
      }),
    }
  )
);

// #29 — localeTag enforces the numerals policy (Western digits in AR too).
// Never a bare "ar-SA" here: it silently emits Arabic-Indic digits (٣٥٠).
export function formatPrice(value: number, lang: Lang) {
  const n = new Intl.NumberFormat(localeTag(lang), {
    maximumFractionDigits: 0,
  }).format(value);
  return lang === "ar" ? `${n} ر.س` : `SAR ${n}`;
}

export function formatPriceExact(value: number, lang: Lang) {
  const n = new Intl.NumberFormat(localeTag(lang), {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
  return lang === "ar" ? `${n} ر.س` : `SAR ${n}`;
}
