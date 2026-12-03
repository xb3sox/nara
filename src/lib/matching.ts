import type { Request } from "@/lib/store";
import type { MatchProduct, OfferView } from "@/lib/catalogue";

// Pure matching core — NO React, NO i18n, NO clock, NO store access.
// Requests never leave the device: matching runs client-side against the
// public catalogue. All constraints are HARD — nothing is ever relaxed.

/** One constraint-satisfaction explanation row. Structured data — the component
 *  renders it in EN or AR. Matches only exist when every applied constraint
 *  passes, so every row is "pass evidence". */
export type WhyRow =
  | { kind: "category"; categoryKey: string } // "" ⇒ any
  | { kind: "brand"; brandNameEn: string; brandNameAr: string } // the matched brand
  | { kind: "budget"; price: number; cap: number } // price = best qualifying offer
  | { kind: "stock" };

export type RequestMatch = {
  product: MatchProduct; // ProductCard & { offers: OfferView[] }
  offers: OfferView[]; // ALL qualifying offers, cheapest-first
  bestOffer: OfferView; // offers[0]
  why: WhyRow[];
};

/** Round to 2 decimals — identical semantics to intake `parseBudget`, so a cap
 *  compares against the same number it was stored as (no float drift). */
function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Offers within a match: price asc → retailer.verified desc → retailer.nameEn asc
 *  (the product-sheet "cheapest verified offer" pattern). */
function compareOffers(a: OfferView, b: OfferView): number {
  return (
    a.price - b.price ||
    Number(b.retailer.verified) - Number(a.retailer.verified) ||
    a.retailer.nameEn.localeCompare(b.retailer.nameEn)
  );
}

/** Free-text brand normalization: trim → casefold → collapse internal whitespace
 *  → strip tatweel (U+0640) and Arabic diacritics (U+064B–U+065F). */
export function normalizeBrandText(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[\u064B-\u065F\u0640]/g, "");
}

/** Word-anchored bidirectional containment against BOTH brand names (EN + AR).
 *  Request text may match either name — users type the brand in the language
 *  they know. Known limitation (deliberate): NO cross-script transliteration
 *  ("Zara" does not match "زارا") — fuzzy transliteration is unpredictable and
 *  would risk silently relaxing a hard constraint. A missed brand yields the
 *  honest zero-match state, never a guessed one; the why-row always shows the
 *  exact brand name that matched, so nothing is silent. */
export function brandMatches(requestBrand: string, brand: { nameEn: string; nameAr: string }): boolean {
  const nq = normalizeBrandText(requestBrand);
  if (!nq) return false;
  for (const name of [brand.nameEn, brand.nameAr]) {
    const nn = normalizeBrandText(name);
    if (!nn) continue;
    if (nn === nq || nn.startsWith(nq + " ")) return true; // prefix of full name
    if (nn.split(" ").some((token) => token.startsWith(nq))) return true; // word-prefix
  }
  return false;
}

/** Match a request against the shared catalogue. Pure: (request, products) → matches.
 *
 *  An offer qualifies iff it satisfies ALL hard constraints:
 *  in stock · SAR · (budgetCap == null || round2(price) <= round2(budgetCap))
 *  …on a product that passes category (exact taxonomy key, "" = any) and brand
 *  (word-anchored, only when set). Products with ≥ 1 qualifying offer are matches.
 *  Shipping is EXCLUDED from the budget compare — it's unstructured text
 *  ("Free" / "15 SAR"); adding it would fabricate totals. There is NO fallback
 *  to an out-of-stock pool (differs deliberately from display-only bestOffer()).
 *  Never relaxes; never auto-purchases.
 *
 *  NOT constraints in M2 (deliberate): `title`/`note` are free text (display
 *  only), and the catalogue carries no structured size data — the PRD forbids
 *  fabricated fit predictions. Revisit when the Phase 02 connector brings
 *  structured variants. */
export function matchRequest(request: Request, products: MatchProduct[]): RequestMatch[] {
  const cap = request.budgetCap; // number | null — null = not set
  const withinBudget = (price: number) => cap == null || round2(price) <= round2(cap);
  const hasBrand = request.brand !== "";

  const matches: RequestMatch[] = [];
  for (const product of products) {
    // Category: exact taxonomy-key equality ("" = any).
    if (request.category !== "" && product.category !== request.category) continue;
    // Brand: word-anchored match against both brand names (only when set).
    if (hasBrand && !brandMatches(request.brand, product.brand)) continue;

    const offers = product.offers
      .filter((o) => o.inStock === true && o.currency === "SAR" && withinBudget(o.price))
      .sort(compareOffers);
    // No qualifying offer → not a match. An out-of-stock offer can never
    // qualify: matching it would be dishonest.
    if (offers.length === 0) continue;

    const why: WhyRow[] = [{ kind: "category", categoryKey: request.category }];
    if (hasBrand) {
      why.push({ kind: "brand", brandNameEn: product.brand.nameEn, brandNameAr: product.brand.nameAr });
    }
    if (cap != null) {
      why.push({ kind: "budget", price: offers[0].price, cap });
    }
    why.push({ kind: "stock" });

    matches.push({ product, offers, bestOffer: offers[0], why });
  }

  // Best-first across products: cheapest qualifying offer → verified retailer → slug.
  return matches.sort(
    (a, b) =>
      a.bestOffer.price - b.bestOffer.price ||
      Number(b.bestOffer.retailer.verified) - Number(a.bestOffer.retailer.verified) ||
      a.product.slug.localeCompare(b.product.slug)
  );
}

/** Unseen match slugs: current match-set identity minus the seen set.
 *  Pure set-difference in match order (cheapest-first). A slug that was seen
 *  stays seen — even if it stops matching and later re-qualifies (identity is
 *  monotonic within a request's life). Result length never exceeds
 *  `matches.length`, so a badge derived from it can never exceed what's real.
 *  Bounded growth: seen slugs ≤ catalogue size per request; on-device only. */
export function unseenMatchSlugs(matches: RequestMatch[], seenSlugs: string[]): string[] {
  const seen = new Set(seenSlugs);
  return matches.filter((m) => !seen.has(m.product.slug)).map((m) => m.product.slug);
}

/** Freshness window (days). Display-only — never gates qualification: a stale
 *  offer is still an honest match, labelled stale. Demo data drifts stale over
 *  time — that's the point (label, don't hide). */
export const OFFER_STALE_DAYS = 7;

/** "live" iff verifiedAt is strictly within the last OFFER_STALE_DAYS days.
 *  An unparseable timestamp is never claimed "live" (never fabricate). */
export function offerFreshness(verifiedAt: string, now: Date): "live" | "stale" {
  const verified = new Date(verifiedAt).getTime();
  if (Number.isNaN(verified)) return "stale";
  return now.getTime() - verified < OFFER_STALE_DAYS * 86_400_000 ? "live" : "stale";
}
