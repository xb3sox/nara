"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Lang } from "@/lib/i18n";

type NaraState = {
  lang: Lang;
  learning: boolean;
  saved: string[]; // product slugs
  setLang: (l: Lang) => void;
  toggleLearning: () => void;
  toggleSaved: (slug: string) => void;
  isSaved: (slug: string) => boolean;
  clearAll: () => void;
};

export const useNara = create<NaraState>()(
  persist(
    (set, get) => ({
      lang: "en",
      learning: true,
      saved: [],
      setLang: (lang) => set({ lang }),
      toggleLearning: () => set((s) => ({ learning: !s.learning })),
      toggleSaved: (slug) =>
        set((s) => ({
          saved: s.saved.includes(slug) ? s.saved.filter((x) => x !== slug) : [slug, ...s.saved],
        })),
      isSaved: (slug) => get().saved.includes(slug),
      clearAll: () => set({ saved: [], learning: true }),
    }),
    { name: "nara-store" }
  )
);

export function formatPrice(value: number, lang: Lang) {
  const n = new Intl.NumberFormat(lang === "ar" ? "ar-SA" : "en-US", {
    maximumFractionDigits: 0,
  }).format(value);
  return lang === "ar" ? `${n} ر.س` : `SAR ${n}`;
}
