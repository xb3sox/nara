"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { ChevronDown, ExternalLink, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { categories, type Dict, type Lang } from "@/lib/i18n";
import { formatDate, toLocalIsoDate } from "@/lib/dates";
import { formatPriceExact, useNara } from "@/lib/store";
import { offerFreshness, unseenMatchSlugs, type RequestMatch, type WhyRow } from "@/lib/matching";

/** Per-request match section, rendered inside a RequestCard (active, unexpired
 *  requests only). Matches are DERIVED client-side from the public catalogue —
 *  nothing about the request is ever sent anywhere, and only the SEEN SLUGS are
 *  stored (on-device, in the request itself). Rendering is interaction-gated
 *  (Requests tab) + client-data-only, so it can never cause a hydration
 *  mismatch. */
export function RequestMatches({
  matches,
  loading,
  error,
  retry,
  requestId,
  seenSlugs,
  lang,
  t,
  onOpen,
}: {
  matches: RequestMatch[];
  loading: boolean;
  error: boolean;
  retry: () => void;
  requestId: string;
  seenSlugs: string[];
  lang: Lang;
  t: Dict;
  onOpen: (slug: string) => void;
}) {
  if (loading) {
    return (
      <div className="space-y-2" aria-busy="true">
        {/* No count while loading — a rendered "0 matches" would be a lie. */}
        <p className="text-xs text-muted-foreground">{t.matchesChecking}</p>
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-24 w-full rounded-xl" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-xs text-muted-foreground">{t.error}</p>
        <Button variant="outline" size="sm" onClick={retry}>
          {t.retry}
        </Button>
      </div>
    );
  }

  if (matches.length === 0) {
    // The honest zero state — no chevron, no guessed match. nara keeps watching.
    return (
      <div className="space-y-1">
        <p className="text-xs font-medium">{t.matchesEmpty}</p>
        <p className="text-xs leading-relaxed text-muted-foreground">{t.matchesEmptyHint}</p>
      </div>
    );
  }

  return (
    <MatchList
      matches={matches}
      requestId={requestId}
      seenSlugs={seenSlugs}
      lang={lang}
      t={t}
      onOpen={onOpen}
    />
  );
}

function MatchList({
  matches,
  requestId,
  seenSlugs,
  lang,
  t,
  onOpen,
}: {
  matches: RequestMatch[];
  requestId: string;
  seenSlugs: string[];
  lang: Lang;
  t: Dict;
  onOpen: (slug: string) => void;
}) {
  // Collapsed by default — the count chip is the honest top-line signal and a
  // multi-request list stays scannable.
  const [open, setOpen] = useState(false);

  // Unseen = current match-set identity minus the seen set (pure, render-time —
  // no memo: fresh identity per render is exactly the semantics we want).
  const unseen = unseenMatchSlugs(matches, seenSlugs);

  // Mark-seen: a match is seen when its section is EXPANDED — and continuously
  // while it stays open (a match delivered into a list the user is staring at
  // is seen by definition; leaving a "new" chip on it would be a stale lie).
  // The action union-adds and early-returns the same state when nothing is
  // new, so repeated fires are free (no re-render, no loop).
  const markMatchesSeen = useNara((s) => s.markMatchesSeen);
  const matchSlugs = matches.map((m) => m.product.slug);
  useEffect(() => {
    if (open) markMatchesSeen(requestId, matchSlugs);
  }, [open, requestId, matchSlugs, markMatchesSeen]);

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      {/* The action word is sr-only content, not an aria-label (a11y #45, WCAG
          2.5.3 Label in Name): an aria-label that interleaves the chips with
          separators ("Show matches — 2 matches · 2 new") does not contain the
          button's visible text ("2 matches 2 new") as a substring, so axe's
          label-content-name-mismatch flags it. With the sr-only span the name
          comes from content: "Show matches, 2 matches, 2 new" — action AND
          counts, with every visible word present. */}
      <CollapsibleTrigger
        className="flex min-h-6 w-full items-center justify-between gap-2 rounded-lg text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="sr-only">{open ? t.hideMatches : t.showMatches}</span>
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-forest/10 px-2 py-0.5 text-[11px] font-medium text-forest">
            {t.matchesCount(matches.length)}
          </span>
          {/* "N new" — solid forest/ivory, distinct from the soft count chip.
              Renders only when something is genuinely unseen (never a bare
              "0 new" lie). RTL-safe inline chip (logical layout only). */}
          {unseen.length > 0 && (
            <span className="rounded-full bg-forest px-2 py-0.5 text-[11px] font-medium text-ivory">
              {t.newMatches(unseen.length)}
            </span>
          )}
        </span>
        <ChevronDown
          className={cn(
            "size-4 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-180"
          )}
          aria-hidden
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="mt-3 space-y-3">
        <ul className="space-y-3">
          {matches.map((m) => (
            <MatchRow key={m.product.slug} match={m} lang={lang} t={t} onOpen={onOpen} />
          ))}
        </ul>
        {/* Disclosure footer — verbatim product-sheet pattern (#63):
            demo always; affiliate sentence only if a visible best offer is
            actually affiliate (data-driven, never a blanket claim). */}
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          {t.demoNote}
          {matches.some((m) => m.bestOffer.isAffiliate) && <> {t.affiliate}</>}
        </p>
      </CollapsibleContent>
    </Collapsible>
  );
}

function MatchRow({
  match,
  lang,
  t,
  onOpen,
}: {
  match: RequestMatch;
  lang: Lang;
  t: Dict;
  onOpen: (slug: string) => void;
}) {
  const { product, bestOffer, why } = match;
  const logHandoff = useNara((s) => s.logHandoff);
  const name = lang === "ar" ? product.nameAr : product.nameEn;
  const brand = lang === "ar" ? product.brand.nameAr : product.brand.nameEn;
  const retailer = lang === "ar" ? bestOffer.retailer.nameAr : bestOffer.retailer.nameEn;
  const fresh = offerFreshness(bestOffer.verifiedAt, new Date());
  const checkedOn = formatDate(toLocalIsoDate(new Date(bestOffer.verifiedAt)), lang);

  return (
    <li className="flex gap-3 rounded-xl border p-3">
      {/* thumbnail — demo-labelled, never hidden (label, don't hide) */}
      <div className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-sand">
        <Image src={product.imageUrl} alt={name} fill sizes="56px" className="object-cover" />
        {product.isDemo && (
          <span className="absolute inset-x-0 bottom-0 truncate bg-ivory/90 px-0.5 py-px text-center text-[10px] font-medium leading-tight text-ink/70">
            {t.demoShort}
          </span>
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        <div>
          <p className="truncate text-sm font-medium">{name}</p>
          <p className="text-[11px] text-muted-foreground">{brand}</p>
        </div>

        {/* best qualifying offer line: retailer · verified · freshness · checked date */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          <span className="text-muted-foreground">{retailer}</span>
          {/* role="img": an aria-label on a roleless <svg> is not reliably
              exposed to AT (a11y #45, WCAG 4.1.2). */}
          {bestOffer.retailer.verified && (
            <ShieldCheck className="size-3.5 shrink-0 text-forest" role="img" aria-label={t.verified} />
          )}
          {/* #63 — per-offer affiliate chip, same pattern as the product sheet. */}
          {bestOffer.isAffiliate && (
            <span
              title={t.affiliate}
              className="rounded-full bg-muted px-1.5 py-px text-[10px] font-medium text-ink/70"
            >
              {t.affiliateOffer}
            </span>
          )}
          {/* ink/70 on muted = 5.8:1 (a11y #45) — muted-foreground on muted
              measured 4.49:1, just under the 4.5:1 AA threshold. */}
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[10px] font-medium",
              fresh === "live" ? "bg-forest/10 text-forest" : "bg-muted text-ink/70"
            )}
          >
            {fresh === "live" ? t.offerLive : t.offerStale}
          </span>
          <span className="text-muted-foreground">{t.offerChecked(checkedOn)}</span>
        </div>

        {/* price + retailer handoff (external deep link, same rel as the sheet) */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold">{formatPriceExact(bestOffer.price, lang)}</span>
          <Button asChild size="sm" className="gap-1.5">
            <a
              href={bestOffer.url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              onClick={(e) => {
                // Best-effort handoff capture — same contract as the product
                // sheet: never preventDefault, and only the plain left-click
                // (modified clicks aren't the primary handoff intent).
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                logHandoff({
                  productSlug: product.slug,
                  productNameEn: product.nameEn,
                  productNameAr: product.nameAr,
                  retailerSlug: bestOffer.retailer.slug,
                  retailerNameEn: bestOffer.retailer.nameEn,
                  retailerNameAr: bestOffer.retailer.nameAr,
                  url: bestOffer.url,
                });
              }}
            >
              <ExternalLink className="size-3.5 rtl:-scale-x-100" aria-hidden />
              {t.goToStore}
            </a>
          </Button>
        </div>

        {/* why this match — constraint evidence, one chip per WhyRow.
            Flex order is RTL-safe: chips wrap, no string joining. */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-muted-foreground">{t.whyMatch}:</span>
          {why.map((w, i) => (
            <span
              key={i}
              className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-ink/70"
            >
              {whyRowText(w, lang, t)}
            </span>
          ))}
        </div>

        {/* full evaluation surface — all offers, affiliate disclosure, demo note */}
        <div>
          <Button variant="ghost" size="sm" onClick={() => onOpen(product.slug)}>
            {t.viewProduct}
          </Button>
        </div>
      </div>
    </li>
  );
}

/** Render one structured WhyRow in the current language. Every row is pass
 *  evidence — matches only exist when every applied constraint passes. */
function whyRowText(w: WhyRow, lang: Lang, t: Dict): string {
  switch (w.kind) {
    case "category": {
      const cat = w.categoryKey ? categories.find((c) => c.key === w.categoryKey) : undefined;
      return `${t.category}: ${cat ? (lang === "ar" ? cat.ar : cat.en) : t.anyCategory}`;
    }
    case "brand":
      return `${t.brand}: ${lang === "ar" ? w.brandNameAr : w.brandNameEn}`;
    case "budget":
      return t.whyBudget(formatPriceExact(w.price, lang), formatPriceExact(w.cap, lang));
    case "stock":
      return t.inStock;
  }
}
