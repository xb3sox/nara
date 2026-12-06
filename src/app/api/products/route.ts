import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { toCard, toMatchProduct } from "@/lib/catalogue";
import { parseProductsQuery } from "@/lib/api-params";

// GET /api/products — two mutually exclusive modes (#46 hardened):
//   browse:  ?q=&category=&sort=  ·  ?slugs=a,b,c  → guest feed / search / saved cards
//   match:   ?include=offers      → full catalogue with offers + retailer names
//
// Validation contract (see src/lib/api-params.ts): bounded lengths, enum
// checks, slug-shape checks → 400 { error: "invalid_param", param } /
// 400 { error: "conflicting_params", param } for include=offers + any other
// param. Well-formed-but-empty results are honest 200s. Server faults are a
// stable 500 { error: "catalogue_unavailable" }. All DB access goes through
// the Prisma query builder (parameterized; no raw SQL in this codebase).
//
// Zero-PII invariant: the Requests tab sends NO other params in match mode —
// request data (category/brand/budget) must never appear in any URL;
// matching is computed client-side (nothing about the user leaves the device).
export async function GET(req: NextRequest) {
  try {
    const parsed = parseProductsQuery(req.nextUrl.searchParams);
    if (!parsed.ok) return NextResponse.json(parsed.error.body, { status: parsed.error.status });

    // Request-matching mode: the full public catalogue with offers + retailer names.
    if (parsed.value.mode === "match") {
      const products = await db.product.findMany({
        include: { brand: true, offers: { include: { retailer: true } } },
      });
      const withOffers = products.map(toMatchProduct);
      return NextResponse.json({ products: withOffers, count: withOffers.length, demo: true });
    }

    const { q, qRaw, category, sort, slugs } = parsed.value;

    const products = await db.product.findMany({
      where: {
        ...(slugs.length ? { slug: { in: slugs } } : {}),
        ...(category && !slugs.length ? { category } : {}),
        ...(q && !slugs.length
          ? {
              OR: [
                { nameEn: { contains: q } },
                { nameAr: { contains: qRaw } },
                { descEn: { contains: q } },
                { descAr: { contains: qRaw } },
                { tags: { contains: q } },
                { category: { contains: q } },
                { brand: { is: { nameEn: { contains: q } } } },
                { brand: { is: { nameAr: { contains: qRaw } } } },
              ],
            }
          : {}),
      },
      include: { brand: true, offers: true },
    });

    let cards = products.map(toCard);

    if (sort === "price-asc") cards = cards.filter((c) => c.bestPrice != null).sort((a, b) => (a.bestPrice ?? 0) - (b.bestPrice ?? 0));
    else if (sort === "price-desc") cards = cards.filter((c) => c.bestPrice != null).sort((a, b) => (b.bestPrice ?? 0) - (a.bestPrice ?? 0));
    else if (sort === "offers") cards = cards.sort((a, b) => b.offerCount - a.offerCount || a.nameEn.localeCompare(b.nameEn));

    return NextResponse.json({ products: cards, count: cards.length, demo: true });
  } catch (e) {
    console.error("products API error", e);
    return NextResponse.json({ error: "catalogue_unavailable" }, { status: 500 });
  }
}
