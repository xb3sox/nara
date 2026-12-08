import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client"; // #58 — Prisma 7 generates to src/generated (no more node_modules magic)

export type OfferView = {
  retailer: { slug: string; nameEn: string; nameAr: string; verified: boolean };
  price: number;
  currency: string;
  inStock: boolean;
  shipping: string;
  url: string;
  verifiedAt: string; // ISO — freshness display (live/stale), never a match constraint
  // #63 — derived affiliate flag ONLY. The commission rate itself is a
  // server-side commercial fact and must never reach the client (leak-guarded
  // by src/lib/commission-independence.test.ts). Never an input to ranking,
  // matching or best-offer selection (ADR-007).
  isAffiliate: boolean;
};

export type RetailerView = { slug: string; nameEn: string; nameAr: string; verified: boolean };

export type ProductCard = {
  slug: string;
  brand: { nameEn: string; nameAr: string };
  category: string;
  nameEn: string;
  nameAr: string;
  imageUrl: string;
  isDemo: boolean;
  bestPrice: number | null;
  bestShipping: string;
  currency: string;
  offerCount: number;
  inStockCount: number;
};

export type ProductDetail = ProductCard & {
  descEn: string;
  descAr: string;
  tags: string[];
  offers: OfferView[];
};

function bestOffer(offers: { price: number; inStock: boolean; shipping: string; currency: string }[]) {
  const live = offers.filter((o) => o.inStock);
  const pool = live.length ? live : offers;
  if (!pool.length) return null;
  return pool.reduce((a, b) => (a.price <= b.price ? a : b));
}

export function toCard(p: {
  slug: string; category: string; nameEn: string; nameAr: string; imageUrl: string; isDemo: boolean;
  brand: { nameEn: string; nameAr: string };
  offers: { price: number; inStock: boolean; shipping: string; currency: string }[];
}): ProductCard {
  const best = bestOffer(p.offers);
  return {
    slug: p.slug,
    brand: { nameEn: p.brand.nameEn, nameAr: p.brand.nameAr },
    category: p.category,
    nameEn: p.nameEn,
    nameAr: p.nameAr,
    imageUrl: p.imageUrl,
    isDemo: p.isDemo,
    bestPrice: best ? best.price : null,
    bestShipping: best?.shipping ?? "",
    currency: best?.currency ?? "SAR",
    offerCount: p.offers.length,
    inStockCount: p.offers.filter((o) => o.inStock).length,
  };
}

/** Map Prisma offers to OfferView (in-stock first, then price asc) —
 *  shared by toDetail and toMatchProduct. */
function toOfferViews(offers: Prisma.OfferGetPayload<{ include: { retailer: true } }>[]): OfferView[] {
  return offers
    .slice()
    .sort((a, b) => Number(a.inStock) * -1 || a.price - b.price)
    .map((o) => ({
      retailer: {
        slug: o.retailer.slug,
        nameEn: o.retailer.nameEn,
        nameAr: o.retailer.nameAr,
        verified: o.retailer.verified,
      },
      price: o.price,
      currency: o.currency,
      inStock: o.inStock,
      shipping: o.shipping,
      url: o.url,
      verifiedAt: o.verifiedAt.toISOString(),
      isAffiliate: o.commission != null, // the ONLY commission-derived bit that leaves the server
    }));
}

export function toDetail(p: Prisma.ProductGetPayload<{ include: { brand: true; offers: { include: { retailer: true } } } }>): ProductDetail {
  const card = toCard(p);
  return {
    ...card,
    descEn: p.descEn,
    descAr: p.descAr,
    tags: p.tags ? p.tags.split(",").map((t) => t.trim()).filter(Boolean) : [],
    offers: toOfferViews(p.offers),
  };
}

/** Full-catalogue view for request matching (GET /api/products?include=offers):
 *  ProductCard + offers, mapped exactly like toDetail. Matching itself is pure
 *  and client-side (src/lib/matching.ts) — requests never leave the device. */
export type MatchProduct = ProductCard & { offers: OfferView[] };

export function toMatchProduct(
  p: Prisma.ProductGetPayload<{ include: { brand: true; offers: { include: { retailer: true } } } }>
): MatchProduct {
  return { ...toCard(p), offers: toOfferViews(p.offers) };
}
