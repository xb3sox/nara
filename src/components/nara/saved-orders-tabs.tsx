"use client";

import { useQuery } from "@tanstack/react-query";
import { Heart, PackageSearch, ReceiptText, Truck } from "lucide-react";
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
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4" aria-busy="true">
        {saved.slice(0, 4).map((s) => (
          <div key={s} className="space-y-2">
            <Skeleton className="aspect-[3/4] w-full rounded-xl" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        ))}
      </div>
    );
  }

  if (!products.length) {
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-center">
        <Heart className="size-8 text-sand" aria-hidden />
        <p className="font-medium">{t.savedEmpty}</p>
        <p className="text-sm text-muted-foreground">{t.savedEmptyHint}</p>
        <Button size="sm" variant="outline" onClick={goDiscover} className="mt-1">
          {t.discover}
        </Button>
      </div>
    );
  }

  return (
    <section aria-label={t.savedTab} className="space-y-4">
      <p className="text-xs text-muted-foreground">{t.savedCount(products.length)}</p>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {products.map((p) => (
          <ProductCardView key={p.slug} product={p} lang={lang} t={t} onOpen={onOpen} />
        ))}
      </div>
    </section>
  );
}

export function OrdersTab({ t, goDiscover }: { t: Dict; goDiscover: () => void }) {
  const steps = [
    { icon: ReceiptText, text: t.ordersStep1 },
    { icon: Truck, text: t.ordersStep3 },
    { icon: PackageSearch, text: t.ordersStep2 },
  ];
  return (
    <section aria-label={t.orders} className="space-y-4">
      <div className="flex flex-col items-center gap-2 py-10 text-center">
        <PackageSearch className="size-8 text-sand" aria-hidden />
        <p className="font-medium">{t.ordersEmpty}</p>
        <p className="max-w-xs text-sm text-muted-foreground">{t.ordersSoon}</p>
      </div>
      <div className="rounded-2xl border bg-card p-5">
        <h3 className="mb-3 text-sm font-semibold">{t.ordersHow}</h3>
        <ol className="space-y-3">
          {steps.map((s, i) => (
            <li key={i} className="flex items-center gap-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-sand text-forest">
                <s.icon className="size-4" aria-hidden />
              </span>
              <p className="text-sm text-ink/80">{s.text}</p>
            </li>
          ))}
        </ol>
      </div>
      <div className="flex justify-center">
        <Button size="sm" variant="outline" onClick={goDiscover}>
          {t.discover}
        </Button>
      </div>
    </section>
  );
}
