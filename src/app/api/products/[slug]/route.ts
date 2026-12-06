import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { toCard, toDetail } from "@/lib/catalogue";
import { parseSlugParam } from "@/lib/api-params";

// GET /api/products/[slug] → product evaluation: offers + similar.
// Slug shape is validated first (#46): malformed → 400 invalid_param,
// well-formed-but-missing → honest 404, server fault → stable 500.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const parsed = parseSlugParam(slug);
    if (!parsed.ok) return NextResponse.json(parsed.error.body, { status: parsed.error.status });

    const product = await db.product.findUnique({
      where: { slug: parsed.value },
      include: { brand: true, offers: { include: { retailer: true } } },
    });
    if (!product) return NextResponse.json({ error: "not_found" }, { status: 404 });

    const tagList = product.tags ? product.tags.split(",").map((t) => t.trim()).filter(Boolean) : [];
    const similar = await db.product.findMany({
      where: {
        id: { not: product.id },
        OR: [{ category: product.category }, ...(tagList.length ? [{ tags: { contains: tagList[0] } }] : [])],
      },
      include: { brand: true, offers: true },
      take: 4,
    });

    return NextResponse.json({ product: toDetail(product), similar: similar.map(toCard) });
  } catch (e) {
    console.error("product detail API error", e);
    return NextResponse.json({ error: "catalogue_unavailable" }, { status: 500 });
  }
}
