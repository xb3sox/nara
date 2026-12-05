"use client";

import Image from "next/image";
import { Heart } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatPrice, useNara } from "@/lib/store";
import type { Dict, Lang } from "@/lib/i18n";
import type { ProductCard as Card } from "@/lib/catalogue";

export function ProductCardView({
  product,
  lang,
  t,
  onOpen,
}: {
  product: Card;
  lang: Lang;
  t: Dict;
  onOpen: (slug: string) => void;
}) {
  const saved = useNara((s) => s.saved.includes(product.slug));
  const toggleSaved = useNara((s) => s.toggleSaved);

  const name = lang === "ar" ? product.nameAr : product.nameEn;
  const brand = lang === "ar" ? product.brand.nameAr : product.brand.nameEn;

  return (
    <article className="group relative">
      {/* No aria-label here (a11y #45): the accessible name must contain the
          card's visible text (brand, name, price, offers — WCAG 2.5.3 Label in
          Name). The photo is decorative to the name — the product name is the
          visible heading inside this button — so alt="" keeps the computed
          name clean instead of announcing it twice. */}
      <button
        type="button"
        onClick={() => onOpen(product.slug)}
        className="block w-full text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl"
      >
        <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-sand">
          <Image
            src={product.imageUrl}
            alt=""
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 240px"
            className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
          {product.inStockCount === 0 && (
            <span className="absolute inset-0 flex items-center justify-center bg-ivory/80 text-xs font-medium tracking-wide text-ink/70">
              {t.outOfStock}
            </span>
          )}
        </div>
        <div className="mt-2 space-y-0.5 px-0.5">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{brand}</p>
          <h2 className="text-sm font-medium leading-snug line-clamp-1">{name}</h2>
          <div className="flex items-baseline gap-1.5">
            {product.bestPrice != null ? (
              <>
                <span className="text-[11px] text-muted-foreground">{t.from}</span>
                <span className="text-sm font-semibold">{formatPrice(product.bestPrice, lang)}</span>
              </>
            ) : (
              <span className="text-sm text-muted-foreground">—</span>
            )}
          </div>
          {product.offerCount > 1 && (
            <p className="text-[11px] text-forest">{t.offers(product.offerCount)}</p>
          )}
        </div>
      </button>
      <button
        type="button"
        onClick={() => toggleSaved(product.slug)}
        aria-label={saved ? `${t.saved}: ${name}` : `${t.save}: ${name}`}
        aria-pressed={saved}
        className={cn(
          "absolute top-2 end-2 grid size-9 place-items-center rounded-full bg-ivory/90 backdrop-blur transition-colors hover:bg-ivory",
          saved ? "text-forest" : "text-ink/60"
        )}
      >
        <Heart className={cn("size-4", saved && "fill-forest")} aria-hidden />
      </button>
    </article>
  );
}
