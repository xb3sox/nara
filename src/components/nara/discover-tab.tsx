"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, SlidersHorizontal } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { categories, type Dict, type Lang } from "@/lib/i18n";
import { useNara } from "@/lib/store";
import { rankByAffinity } from "@/lib/ranking";
import type { ProductCard as Card } from "@/lib/catalogue";
import { ProductCardView } from "./product-card";

export function DiscoverTab({
  lang,
  t,
  onOpen,
}: {
  lang: Lang;
  t: Dict;
  onOpen: (slug: string) => void;
}) {
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState("featured");

  const saved = useNara((s) => s.saved);
  const signals = useNara((s) => s.signals);
  const orders = useNara((s) => s.orders);
  const learning = useNara((s) => s.learning);

  useEffect(() => {
    const id = setTimeout(() => setDebouncedQ(q.trim()), 300);
    return () => clearTimeout(id);
  }, [q]);

  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["products", debouncedQ, category, sort],
    queryFn: async () => {
      const sp = new URLSearchParams();
      if (debouncedQ) sp.set("q", debouncedQ);
      if (category && !debouncedQ) sp.set("category", category);
      sp.set("sort", sort);
      const r = await fetch(`/api/products?${sp}`);
      if (!r.ok) throw new Error("catalogue_unavailable");
      return (await r.json()) as { products: Card[] };
    },
  });

  // On-device affinity ranking (#13, #37): reorders only the featured order,
  // only while learning is on. Explicit price sorts and learning-off pass
  // through. Orders join purchase signals to name the purchased product.
  const products = useMemo(
    () => rankByAffinity({ products: data?.products ?? [], saved, signals, orders, learning, sort }),
    [data, saved, signals, orders, learning, sort]
  );
  const loading = isPending;
  const error = isError;
  const retry = () => refetch();
  const cats = useMemo(() => categories, []);

  return (
    <section aria-label={t.discover} className="space-y-4">
      {/* search */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t.search}
            aria-label={t.search}
            className="h-11 rounded-xl bg-card ps-9 text-sm"
          />
        </div>
        {/* Sort control (a11y #45): the accessible name carries the label AND
            the current value — the trigger is icon-only on mobile, and on sm+
            its visible text must be part of its name (WCAG 2.5.3). */}
        <Select value={sort} onValueChange={setSort}>
          <SelectTrigger
            aria-label={`${t.sortLabel}: ${
              sort === "price-asc" ? t.sortPriceAsc : sort === "price-desc" ? t.sortPriceDesc : t.sortFeatured
            }`}
            className="h-11 w-11 rounded-xl sm:w-auto sm:gap-2 sm:ps-3"
          >
            <SlidersHorizontal className="size-4" aria-hidden />
            {/* #52 R-2: SelectValue silently drops className (Radix's Value
                destructures it out and never forwards it), so the old
                `hidden sm:block` never applied — a 0-width value span stayed
                in the flex row and pushed the trigger 1px past the viewport
                at 320 EN. Wrap it in a real span instead: icon-only trigger
                below sm, value text visible at sm+. ui/select.tsx untouched. */}
            <span className="hidden sm:block">
              <SelectValue />
            </span>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="featured">{t.sortFeatured}</SelectItem>
            <SelectItem value="price-asc">{t.sortPriceAsc}</SelectItem>
            <SelectItem value="price-desc">{t.sortPriceDesc}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* categories — a filter group of chips (a11y #45), not a tablist: there
          is no tabpanel and no arrow-key management, so tab semantics would
          promise behaviour this rail doesn't have (WCAG 4.1.2). House
          aria-pressed chip pattern instead. */}
      <div
        className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4"
        role="group"
        aria-label={t.category}
      >
        {cats.map((c) => (
          <button
            key={c.key || "all"}
            aria-pressed={category === c.key}
            onClick={() => setCategory(c.key)}
            onFocus={(e) => {
              // Keyboard focus on a horizontally-clipped chip leaves the focus
              // ring mostly off-screen (a11y #45, WCAG 2.4.7). Mouse/touch
              // focus is left untouched — only :focus-visible centers the
              // chip in its rail so the whole ring is visible.
              if (e.target.matches(":focus-visible")) {
                e.target.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
              }
            }}
            className={cn(
              "min-h-6 shrink-0 rounded-full border px-4 py-1.5 text-xs font-medium transition-colors",
              category === c.key
                ? "border-ink bg-ink text-ivory"
                : "border-border bg-card text-ink/70 hover:border-ink/30"
            )}
          >
            {lang === "ar" ? c.ar : c.en}
          </button>
        ))}
      </div>

      {/* results */}
      {loading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4" aria-busy="true">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="aspect-[3/4] w-full rounded-xl" />
              <Skeleton className="h-3 w-1/2" />
              <Skeleton className="h-3 w-2/3" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <p className="text-sm text-muted-foreground">{t.error}</p>
          <Button variant="outline" size="sm" onClick={retry}>
            {t.retry}
          </Button>
        </div>
      ) : products.length === 0 ? (
        <div className="flex flex-col items-center gap-1 py-16 text-center">
          <p className="font-medium">{t.noResults}</p>
          <p className="text-sm text-muted-foreground">{t.noResultsHint}</p>
        </div>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">{t.results(products.length)}</p>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {products.map((p) => (
              <ProductCardView key={p.slug} product={p} lang={lang} t={t} onOpen={onOpen} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
