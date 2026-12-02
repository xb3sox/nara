"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Lang } from "@/lib/i18n";

/** A guest-confirmed purchase. On-device only — zero PII, never sent to a server. */
export type Order = {
  id: string; // crypto.randomUUID()
  retailerSlug: string;
  retailerNameEn: string; // snapshot at intake
  retailerNameAr: string;
  orderNumber: string; // "" when not provided
  date: string; // ISO "YYYY-MM-DD" local-date semantics
  total: number; // SAR, > 0, rounded to 2 decimals at intake
  note: string; // "" when absent; stays on device
  createdAt: string; // ISO timestamp of intake
};

/** A shopping-memory learning signal. On-device only — zero PII, never sent to a server. */
export type SignalKind = "like" | "dislike" | "correction";
export type Signal = {
  id: string; // crypto.randomUUID()
  productId: string; // product slug
  kind: SignalKind;
  payload: string; // correction note ("" for like / dislike)
  createdAt: string; // ISO timestamp
};

type NaraState = {
  lang: Lang;
  learning: boolean;
  saved: string[]; // product slugs
  orders: Order[]; // guest-confirmed purchases (records, not learning signals — never gated by the learning toggle)
  signals: Signal[]; // shopping-memory signals (like / dislike / correction — gated by the learning toggle)
  setLang: (l: Lang) => void;
  toggleLearning: () => void;
  toggleSaved: (slug: string) => void;
  isSaved: (slug: string) => boolean;
  addOrder: (o: Omit<Order, "id" | "createdAt">) => void;
  deleteOrder: (id: string) => void;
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
      signals: [],
      setLang: (lang) => set({ lang }),
      toggleLearning: () => set((s) => ({ learning: !s.learning })),
      toggleSaved: (slug) =>
        set((s) => ({
          saved: s.saved.includes(slug) ? s.saved.filter((x) => x !== slug) : [slug, ...s.saved],
        })),
      isSaved: (slug) => get().saved.includes(slug),
      addOrder: (o) =>
        set((s) => ({ orders: [{ ...o, id: crypto.randomUUID(), createdAt: new Date().toISOString() }, ...s.orders] })),
      deleteOrder: (id) => set((s) => ({ orders: s.orders.filter((o) => o.id !== id) })),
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
      clearAll: () => set({ saved: [], orders: [], signals: [], learning: true }),
    }),
    {
      name: "nara-store",
      partialize: (s) => ({ lang: s.lang, learning: s.learning, saved: s.saved, orders: s.orders, signals: s.signals }),
    }
  )
);

export function formatPrice(value: number, lang: Lang) {
  const n = new Intl.NumberFormat(lang === "ar" ? "ar-SA" : "en-US", {
    maximumFractionDigits: 0,
  }).format(value);
  return lang === "ar" ? `${n} ر.س` : `SAR ${n}`;
}

export function formatPriceExact(value: number, lang: Lang) {
  const n = new Intl.NumberFormat(lang === "ar" ? "ar-SA" : "en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
  return lang === "ar" ? `${n} ر.س` : `SAR ${n}`;
}
