import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";

export type OfferView = {
  retailer: { slug: string; nameEn: string; nameAr: string; verified: boolean };
  price: number;
  currency: string;
  inStock: boolean;
  shipping: string;
  url: string;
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

export function toDetail(p: Prisma.ProductGetPayload<{ include: { brand: true; offers: { include: { retailer: true } } } }>): ProductDetail {
  const card = toCard(p);
  return {
    ...card,
    descEn: p.descEn,
    descAr: p.descAr,
    tags: p.tags ? p.tags.split(",").map((t) => t.trim()).filter(Boolean) : [],
    offers: p.offers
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
      })),
  };
}
