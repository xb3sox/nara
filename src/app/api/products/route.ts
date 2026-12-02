import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { toCard } from "@/lib/catalogue";

// GET /api/products?q=&category=&sort=  → guest-friendly feed + search
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const q = (sp.get("q") ?? "").trim().toLowerCase();
    const qRaw = (sp.get("q") ?? "").trim();
    const category = sp.get("category") ?? "";
    const sort = sp.get("sort") ?? "featured";
    const slugs = sp.get("slugs")?.split(",").filter(Boolean) ?? [];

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
