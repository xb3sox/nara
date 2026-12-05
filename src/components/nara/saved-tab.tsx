"use client";

import { useQuery } from "@tanstack/react-query";
import { Heart } from "lucide-react";
import { Button } from "@/components/ui/button";

import { Skeleton } from "@/components/ui/skeleton";
import type { Dict, Lang } from "@/lib/i18n";
import type { ProductCard as Card } from "@/lib/catalogue";
import { useNara } from "@/lib/store";
import { ProductCardView } from "./product-card";

export function SavedTab({
  lang,
  t,
  onOpen,
  goDiscover,
}: {
  lang: Lang;
  t: Dict;
  onOpen: (slug: string) => void;
  goDiscover: () => void;
}) {
  const saved = useNara((s) => s.saved);

  const { data, isPending } = useQuery({
    queryKey: ["saved-products", saved.join(",")],
    enabled: saved.length > 0,
    queryFn: async () => {
      const r = await fetch(`/api/products?slugs=${encodeURIComponent(saved.join(","))}`);
      if (!r.ok) throw new Error("catalogue_unavailable");
      return (await r.json()) as { products: Card[] };
    },
  });

  const products = data?.products ?? [];
  const loading = isPending && saved.length > 0;

  if (loading) {
    return (
      <section aria-label={t.savedTab} className="space-y-4">
        {/* One h1 per surface (a11y #45) — see the data branch below. */}
        <h1 className="sr-only">{t.savedTab}</h1>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4" aria-busy="true">
          {saved.slice(0, 4).map((s) => (
            <div key={s} className="space-y-2">
              <Skeleton className="aspect-[3/4] w-full rounded-xl" />
              <Skeleton className="h-3 w-2/3" />
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (!products.length) {
    return (
      <section aria-label={t.savedTab} className="space-y-4">
        <h1 className="sr-only">{t.savedTab}</h1>
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <Heart className="size-8 text-sand" aria-hidden />
          <p className="font-medium">{t.savedEmpty}</p>
          <p className="text-sm text-muted-foreground">{t.savedEmptyHint}</p>
          <Button size="sm" variant="outline" onClick={goDiscover} className="mt-1">
            {t.discover}
          </Button>
        </div>
      </section>
    );
  }

  return (
    <section aria-label={t.savedTab} className="space-y-4">
      {/* One h1 per surface (a11y #45) — Discover's is the visible tagline;
          the other tabs carry a sr-only h1 naming the tab. */}
      <h1 className="sr-only">{t.savedTab}</h1>
      <p className="text-xs text-muted-foreground">{t.savedCount(products.length)}</p>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {products.map((p) => (
          <ProductCardView key={p.slug} product={p} lang={lang} t={t} onOpen={onOpen} />
        ))}
      </div>
    </section>
  );
}
