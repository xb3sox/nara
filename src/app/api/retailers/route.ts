import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// GET /api/retailers → retailer reference list for the order intake form
export async function GET() {
  try {
    const retailers = await db.retailer.findMany({ orderBy: { nameEn: "asc" } });
    return NextResponse.json({
      retailers: retailers.map((r) => ({ slug: r.slug, nameEn: r.nameEn, nameAr: r.nameAr, verified: r.verified })),
    });
  } catch (e) {
    console.error("retailers API error", e);
    return NextResponse.json({ error: "catalogue_unavailable" }, { status: 500 });
  }
}
