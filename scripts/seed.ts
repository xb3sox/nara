import { db } from "../src/lib/db";

// Demo catalogue — clearly marked isDemo=true until an authorized connector lands (Phase 02).
async function main() {
  await db.offer.deleteMany();
  await db.product.deleteMany();
  await db.brand.deleteMany();
  await db.retailer.deleteMany();

  const retailers = await Promise.all(
    [
      { slug: "namshi", nameEn: "Namshi", nameAr: "نمشي" },
      { slug: "ounass", nameEn: "Ounass", nameAr: "أوناس" },
      { slug: "centrepoint", nameEn: "Centrepoint", nameAr: "سنتربوينت" },
    ].map((r) => db.retailer.create({ data: { ...r, verified: true } }))
  );
  const R = Object.fromEntries(retailers.map((r) => [r.slug, r.id]));

  const brands = await Promise.all(
    [
      { slug: "mashreq-modest", nameEn: "Mashreq Modest", nameAr: "مشرق مودست" },
      { slug: "atelier-riyadh", nameEn: "Atelier Riyadh", nameAr: "أتيليه الرياض" },
      { slug: "sada-studio", nameEn: "SADA Studio", nameAr: "استوديو سدة" },
      { slug: "layl-linen", nameEn: "Layl Linen", nameAr: "ليل لينن" },
    ].map((b) => db.brand.create({ data: b }))
  );
  const B = Object.fromEntries(brands.map((b) => [b.slug, b.id]));

  type P = {
    slug: string; brand: string; category: string; image: string;
    nameEn: string; nameAr: string; descEn: string; descAr: string; tags: string;
    offers: { retailer: string; price: number; inStock?: boolean; shipping?: string; url: string; commission?: number }[];
  };

  const products: P[] = [
    {
      slug: "noor-abaya", brand: "mashreq-modest", category: "abaya", image: "/products/abaya-black.png",
      nameEn: "Noor Open Abaya", nameAr: "عباية نور المفتوحة",
      descEn: "Fluid crepe abaya with satin-trim cuffs. Runs true to size; size up for a fuller drape.",
      descAr: "عباية كريب انسيابية بأكمام مشطوفة بالساتان. مقاسها مضبوط؛ اختر مقاسًا أكبر لانسيابية أوسع.",
      tags: "abaya,modest,black,evening",
      offers: [
        { retailer: "namshi", price: 429, shipping: "Free", url: "https://www.namshi.com", commission: 0.05 },
        { retailer: "ounass", price: 459, shipping: "Free", url: "https://www.ounass.com", commission: 0.07 },
      ],
    },
    {
      slug: "dune-blazer", brand: "atelier-riyadh", category: "blazer", image: "/products/blazer-cream.png",
      nameEn: "Dune Oversized Blazer", nameAr: "بليزر دون أوفرسايز",
      descEn: "Ivory wool-blend tailored blazer with soft shoulder. Fits generously — true to size.",
      descAr: "بليزر عاجي بخامة صوف مخصص بكتف ناعم. قصّة واسعة — مقاسه مضبوط.",
      tags: "blazer,workwear,cream,tailored",
      offers: [
        { retailer: "ounass", price: 899, shipping: "Free", url: "https://www.ounass.com", commission: 0.07 },
        { retailer: "namshi", price: 849, inStock: false, shipping: "Free", url: "https://www.namshi.com", commission: 0.05 },
      ],
    },
    {
      slug: "base-sneaker", brand: "sada-studio", category: "shoes", image: "/products/sneakers-white.png",
      nameEn: "Base Leather Sneaker", nameAr: "حذاء بيس الجلدي",
      descEn: "Minimal full-grain leather sneaker, cupsole. Fits half a size large.",
      descAr: "حذاء جلد طبيعي بتصميم بسيط. المقاس أكبر بنصف رقم.",
      tags: "sneakers,white,leather,everyday",
      offers: [
        { retailer: "namshi", price: 389, shipping: "Free", url: "https://www.namshi.com" },
        { retailer: "centrepoint", price: 359, shipping: "15 SAR", url: "https://www.centpoint.com.sa", commission: 0.04 },
      ],
    },
    {
      slug: "sahra-tote", brand: "atelier-riyadh", category: "bags", image: "/products/bag-tote.png",
      nameEn: "Sahra Leather Tote", nameAr: "حقيبة صحرا الجلدية",
      descEn: "Structured sand leather tote, fits a 14-inch laptop. Scratch-resistant grain.",
      descAr: "حقيبة يد رملية بتصميم منظم تتسع للابتوب ١٤ إنش. جلد مقاوم للخدش.",
      tags: "bag,tote,leather,sand,work",
      offers: [
        { retailer: "ounass", price: 1150, shipping: "Free", url: "https://www.ounass.com" },
        { retailer: "namshi", price: 1090, shipping: "Free", url: "https://www.namshi.com" },
      ],
    },
    {
      slug: "wadi-dress", brand: "layl-linen", category: "dresses", image: "/products/dress-olive.png",
      nameEn: "Wadi Wrap Midi Dress", nameAr: "فستان وادي الملتف",
      descEn: "Olive viscose wrap dress with adjustable tie. True to size.",
      descAr: "فستان ملفوف بلون الزيتون برباط قابل للتعديل. مقاسه مضبوط.",
      tags: "dress,olive,midi,day",
      offers: [
        { retailer: "namshi", price: 399, shipping: "Free", url: "https://www.namshi.com" },
        { retailer: "centrepoint", price: 379, inStock: false, shipping: "Free", url: "https://www.centpoint.com.sa" },
      ],
    },
    {
      slug: "haleem-scarf", brand: "layl-linen", category: "accessories", image: "/products/scarf-cashmere.png",
      nameEn: "Haleem Cashmere Scarf", nameAr: "وشاح حليم الكشمير",
      descEn: "Featherweight two-ply cashmere, generous 200cm length.",
      descAr: "وشاح كشمير خفيف بطبقتين بطول ٢٠٠ سم.",
      tags: "scarf,cashmere,taupe,accessory,gift",
      offers: [
        { retailer: "ounass", price: 520, shipping: "Free", url: "https://www.ounass.com" },
      ],
    },
    {
      slug: "riff-jacket", brand: "sada-studio", category: "outerwear", image: "/products/jacket-denim.png",
      nameEn: "Riff Denim Jacket", nameAr: "جاكيت ريف الجينز",
      descEn: "Light-wash rigid denim jacket, boxy cut. Size up for layering.",
      descAr: "جاكيت جينز فاتح بقصة صندوقية. اختر مقاسًا أكبر للطبقات.",
      tags: "jacket,denim,outerwear,casual",
      offers: [
        { retailer: "namshi", price: 299, shipping: "Free", url: "https://www.namshi.com" },
        { retailer: "centrepoint", price: 275, shipping: "15 SAR", url: "https://www.centpoint.com.sa" },
      ],
    },
    {
      slug: "rimal-skirt", brand: "atelier-riyadh", category: "skirts", image: "/products/skirt-pleated.png",
      nameEn: "Rimal Pleated Skirt", nameAr: "تنورة رمال المطوية",
      descEn: "Ivory satin-finish pleated midi skirt with elasticated waist.",
      descAr: "تنورة ميدي مطوية بلمسة ساتان وخصر مطاطي.",
      tags: "skirt,pleated,ivory,midi",
      offers: [
        { retailer: "ounass", price: 465, shipping: "Free", url: "https://www.ounass.com" },
        { retailer: "namshi", price: 439, shipping: "Free", url: "https://www.namshi.com" },
      ],
    },
    {
      slug: "aseel-shirt", brand: "sada-studio", category: "shirts", image: "/products/shirt-white.png",
      nameEn: "Aseel Oversized Shirt", nameAr: "قميص أصيل أوفرسايز",
      descEn: "Crisp Egyptian-cotton shirt with a relaxed drape. Unisex fit.",
      descAr: "قميص قطن مصري بانسيابية مريحة. قصّة للجنسين.",
      tags: "shirt,white,cotton,unisex,essential",
      offers: [
        { retailer: "namshi", price: 219, shipping: "Free", url: "https://www.namshi.com" },
        { retailer: "centrepoint", price: 199, shipping: "15 SAR", url: "https://www.centpoint.com.sa" },
      ],
    },
    {
      slug: "tawil-loafer", brand: "atelier-riyadh", category: "shoes", image: "/products/loafers-suede.png",
      nameEn: "Tawil Suede Loafer", nameAr: "حذاء طويل السويد",
      descEn: "Hand-finished suede tassel loafer with leather sole. True to size.",
      descAr: "حذاء لوفر سويد بشراشيب ونعل جلدي. مقاسه مضبوط.",
      tags: "loafers,suede,brown,formal,men",
      offers: [
        { retailer: "ounass", price: 640, shipping: "Free", url: "https://www.ounass.com" },
        { retailer: "namshi", price: 599, inStock: false, shipping: "Free", url: "https://www.namshi.com" },
      ],
    },
  ];

  for (const p of products) {
    await db.product.create({
      data: {
        slug: p.slug, brandId: B[p.brand], category: p.category,
        nameEn: p.nameEn, nameAr: p.nameAr, descEn: p.descEn, descAr: p.descAr,
        imageUrl: p.image, tags: p.tags,
        offers: {
          create: p.offers.map((o) => ({
            retailerId: R[o.retailer], price: o.price, inStock: o.inStock ?? true,
            shipping: o.shipping ?? "", url: o.url, currency: "SAR",
            // Mixed affiliate demo (#63): undefined → NULL = no affiliate
            // relationship (absence is honest, never a fabricated rate).
            commission: o.commission ?? null,
          })),
        },
      },
    });
  }
  console.log(`Seeded ${products.length} demo products.`);
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
