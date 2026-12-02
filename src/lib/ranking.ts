import type { ProductCard } from "@/lib/catalogue";
import type { Signal } from "@/lib/store";

export type RankInputs = {
  products: ProductCard[];
  saved: string[];
  signals: Signal[];
  learning: boolean;
  sort: string;
};

/**
 * On-device affinity ranking for the Discover feed (issue #13).
 *
 * - Applies ONLY to the featured order — explicit price sorts stay exactly as
 *   the server returned them (deterministic), and only while the learning
 *   toggle is on. Learning off → byte-identical to the server order.
 * - Affinity score: saved +3 · liked +2 · same brand as a positive signal
 *   (saved or liked product in this result set) +1 · disliked → ranked last.
 * - Stable: ties keep the server's featured order, so ordering is always
 *   deterministic for identical signals.
 * - Zero-PII: computed entirely client-side from on-device state.
 */
export function rankByAffinity({ products, saved, signals, learning, sort }: RankInputs): ProductCard[] {
  if (!learning || sort !== "featured" || (signals.length === 0 && saved.length === 0)) {
    return products;
  }

  const liked = new Set<string>();
  const disliked = new Set<string>();
  for (const s of signals) {
    if (s.kind === "like") liked.add(s.productId);
    else if (s.kind === "dislike") disliked.add(s.productId);
  }

  // Brands carrying a positive signal in this result set (the liked/saved
  // product itself defines the brand; siblings inherit the boost).
  const positiveBrands = new Set<string>();
  for (const p of products) {
    if (saved.includes(p.slug) || liked.has(p.slug)) positiveBrands.add(p.brand.nameEn);
  }

  const score = (p: ProductCard): number => {
    if (disliked.has(p.slug)) return Number.NEGATIVE_INFINITY;
    let s = 0;
    if (saved.includes(p.slug)) s += 3;
    if (liked.has(p.slug)) s += 2;
    if (positiveBrands.has(p.brand.nameEn)) s += 1;
    return s;
  };

  return products
    .map((p, i) => ({ p, i, s: score(p) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.p);
}
