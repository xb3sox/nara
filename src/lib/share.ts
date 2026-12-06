import type { Lang } from "@/lib/i18n";
import { categories } from "@/lib/i18n";
import type { Request } from "@/lib/store";
import type { RequestMatch } from "@/lib/matching";

// #64 — Reverse shopping pilot: the sanitized shareable request.
//
// The Requests tab is the shopper side of reverse shopping; this builder is
// the pilot bridge — copy a bilingual "find me this" text the guest can paste
// into any channel (WhatsApp, iMessage, email…).
//
// ZERO PII, by construction: the input Request carries an id, createdAt,
// expiresAt and seenSlugs — NONE of them are read here. Only the product
// requirements (title, category, brand, budget, size, note — all
// user-typed intent) and current public offer links are emitted. The
// sanitization is enforced by src/lib/share.test.ts (no id, no ISO
// timestamps, no seenSlugs content in the output).

/** Max matches included — keeps the text pasteable (chat-friendly). */
const MAX_SHARE_MATCHES = 3;

const LABELS = {
  en: {
    header: "nara — could you help me find this?",
    category: (c: string) => `Category: ${c}`,
    brand: (b: string) => `Brand: ${b}`,
    budget: (v: string) => `Budget: up to ${v}`,
    size: (s: string) => `Size: ${s}`,
    note: "Note",
    offers: "Current offers I found (demo catalogue):",
    offer: (name: string, price: string, retailer: string, url: string) =>
      `• ${name} — ${price} at ${retailer} ${url}`,
    footer: "Sent via nara — shopping that comes to you.",
    budgetValue: (v: number) => `SAR ${v}`,
  },
  ar: {
    header: "نارة — ممكن تساعدني ألقى هذا؟",
    category: (c: string) => `الفئة: ${c}`,
    brand: (b: string) => `الماركة: ${b}`,
    budget: (v: string) => `الميزانية: حتى ${v}`,
    size: (s: string) => `المقاس: ${s}`,
    note: "ملاحظة",
    offers: "عروض حالية وجدتها (كتالوج تجريبي):",
    offer: (name: string, price: string, retailer: string, url: string) =>
      `• ${name} — ${price} من ${retailer} ${url}`,
    footer: "أُرسل عبر نارة — تسوّق يوصل إليك.",
    budgetValue: (v: number) => `${v} ر.س`,
  },
} as const;

/**
 * Build the sanitized share text for a request (EN/AR).
 *
 * @param request  the on-device request — only requirement fields are read
 * @param matches  current qualified matches (best offer per product used);
 *                 [] or undefined → requirements-only text (honest minimum,
 *                 never a fabricated match)
 */
export function buildShareText(
  request: Pick<Request, "title" | "category" | "brand" | "budgetCap" | "size" | "note">,
  matches: RequestMatch[],
  lang: Lang
): string {
  const L = LABELS[lang];
  const lines: string[] = [L.header, request.title];

  const cat = request.category
    ? categories.find((c) => c.key === request.category)
    : undefined;
  const reqLines = [
    cat ? L.category(lang === "ar" ? cat.ar : cat.en) : "",
    request.brand ? L.brand(request.brand) : "",
    request.budgetCap != null ? L.budget(L.budgetValue(request.budgetCap)) : "",
    request.size ? L.size(request.size) : "",
  ].filter(Boolean);
  if (reqLines.length) lines.push(reqLines.join(" · "));
  if (request.note) lines.push(`${L.note}: ${request.note}`);

  const top = matches.slice(0, MAX_SHARE_MATCHES);
  if (top.length) {
    lines.push("", L.offers);
    for (const m of top) {
      const name = lang === "ar" ? m.product.nameAr : m.product.nameEn;
      const retailer =
        lang === "ar" ? m.bestOffer.retailer.nameAr : m.bestOffer.retailer.nameEn;
      const price = L.budgetValue(m.bestOffer.price);
      lines.push(L.offer(name, price, retailer, m.bestOffer.url));
    }
  }

  lines.push("", L.footer);
  return lines.join("\n");
}
