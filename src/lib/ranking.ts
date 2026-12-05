import type { ProductCard } from "@/lib/catalogue";
import type { Order, Signal } from "@/lib/store";

export type RankInputs = {
  products: ProductCard[];
  saved: string[];
  signals: Signal[];
  /** Order records — purchase-signal identity (issue #37): a purchase signal's
   *  payload is the order id, and the order's productSlug names the purchased
   *  product. A signal whose order is missing (deleted / tampered) is ignored. */
  orders: Order[];
  learning: boolean;
  sort: string;
};

/**
 * On-device affinity ranking for the Discover feed (issue #13, #37).
 *
 * - Applies ONLY to the featured order — explicit price sorts stay exactly as
 *   the server returned them (deterministic), and only while the learning
 *   toggle is on. Learning off → byte-identical to the server order.
 * - Affinity score: purchased +4 (a kept, product-linked order — the strongest
 *   positive nara knows) · saved +3 · liked +2 · same brand as a positive
 *   signal (saved, liked or purchased product in this result set) +1 ·
 *   disliked → ranked last.
 * - Dislike beats purchase: a product the user explicitly rejected stays last
 *   even if it was bought and kept — explicit present taste outranks history.
 * - Purchase signals join the order records (payload = order id): the order,
 *   not the signal, is the source of truth for WHICH product was purchased,
 *   and an orphaned signal (order gone) boosts nothing.
 * - Stable: ties keep the server's featured order, so ordering is always
 *   deterministic for identical signals.
 * - Zero-PII: computed entirely client-side from on-device state.
 */
export function rankByAffinity({ products, saved, signals, orders, learning, sort }: RankInputs): ProductCard[] {
  if (!learning || sort !== "featured" || (signals.length === 0 && saved.length === 0)) {
    return products;
  }

  const liked = new Set<string>();
  const disliked = new Set<string>();
  const purchased = new Set<string>(); // product slugs with a kept, product-linked order (via live purchase signals)
  const orderById = new Map(orders.map((o) => [o.id, o]));
  for (const s of signals) {
    if (s.kind === "like") liked.add(s.productId);
    else if (s.kind === "dislike") disliked.add(s.productId);
    else if (s.kind === "purchase") {
      // payload = order id — the order record names the purchased product.
      // An orphaned signal (order deleted — the store purges these on delete)
      // boosts nothing, and the outcome is re-checked so a tampered/stale
      // signal can never boost a returned product (defense-in-depth).
      const order = orderById.get(s.payload);
      if (order && order.outcome === "kept" && order.productSlug !== "") purchased.add(order.productSlug);
    }
  }

  // Brands carrying a positive signal in this result set (the saved / liked /
  // purchased product itself defines the brand; siblings inherit the boost).
  const positiveBrands = new Set<string>();
  for (const p of products) {
    if (saved.includes(p.slug) || liked.has(p.slug) || purchased.has(p.slug)) positiveBrands.add(p.brand.nameEn);
  }

  const score = (p: ProductCard): number => {
    if (disliked.has(p.slug)) return Number.NEGATIVE_INFINITY; // explicit rejection outranks purchase history
    let s = 0;
    if (saved.includes(p.slug)) s += 3;
    if (liked.has(p.slug)) s += 2;
    if (purchased.has(p.slug)) s += 4;
    if (positiveBrands.has(p.brand.nameEn)) s += 1;
    return s;
  };

  return products
    .map((p, i) => ({ p, i, s: score(p) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.p);
}
