"use client";

import { useState } from "react";
import Image from "next/image";
import { BookmarkPlus, Heart, Sparkles, ExternalLink, ShieldCheck, ThumbsUp, ThumbsDown, SquarePen, X } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { OverlayClose, useOverlayFocusRestore } from "@/components/nara/overlay-close";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { formatPrice, useNara } from "@/lib/store";
import type { Dict, Lang } from "@/lib/i18n";
import type { ProductDetail, ProductCard as Card } from "@/lib/catalogue";

export function ProductSheet({
  open,
  slug,
  lang,
  t,
  isMobile,
  viaShare,
  onClose,
  onOpen,
}: {
  open: boolean;
  slug: string | null;
  lang: Lang;
  t: Dict;
  isMobile: boolean;
  viaShare: boolean;
  onClose: () => void;
  onOpen: (slug: string) => void;
}) {
  const saved = useNara((s) => (slug ? s.saved.includes(slug) : false));
  const toggleSaved = useNara((s) => s.toggleSaved);
  // a11y #45 (WCAG 2.4.3): restore focus to the opener on close (see hook).
  const { onOpenAutoFocus, onCloseAutoFocus } = useOverlayFocusRestore();

  return (
    <Sheet open={open && !!slug} onOpenChange={(v) => !v && onClose()}>
      <SheetContent
        /* Desktop side mirrors in RTL (a11y #45, house RTL law): side="right"
           is PHYSICAL right — in Arabic that is the inline START, and side
           panels belong at the inline END. LTR keeps "right" (end); Arabic
           gets "left" (its end). Mobile stays "bottom" (no mirroring axis).
           Radix owns the matching slide animation per side. */
        side={isMobile ? "bottom" : lang === "ar" ? "left" : "right"}
        /* a11y #45: the built-in scaffold close button is 16×16 (WCAG 2.5.8)
           and hardcodes an English "Close" name — hide it and render the
           localized 24×24 OverlayClose inside the body instead. The scaffold
           close is always the last direct child, so this selector is stable. */
        className={cn(
          "flex flex-col gap-0 p-0 [&>button:last-of-type]:hidden",
          isMobile ? "h-[92vh] rounded-t-2xl" : "w-full max-w-md sm:max-w-lg"
        )}
        /* a11y #45 (WCAG 2.4.3): this sheet opens from buttons outside Radix
           (no SheetTrigger), so Radix's default close handler focuses a null
           triggerRef and drops focus on <body>. The hook-captured opener gets
           it back. */
        onOpenAutoFocus={onOpenAutoFocus}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <SheetBody
          slug={slug}
          lang={lang}
          t={t}
          viaShare={viaShare}
          saved={saved}
          onSave={() => slug && toggleSaved(slug)}
          onClose={onClose}
          onOpen={onOpen}
        />
      </SheetContent>
    </Sheet>
  );
}

function SheetBody({
  slug,
  lang,
  t,
  viaShare,
  saved,
  onSave,
  onClose,
  onOpen,
}: {
  slug: string | null;
  lang: Lang;
  t: Dict;
  viaShare: boolean;
  saved: boolean;
  onSave: () => void;
  onClose: () => void;
  onOpen: (slug: string) => void;
}) {
  const { data, loading, notFound, error, retry } = useProduct(slug);
  const learning = useNara((s) => s.learning);
  const preference = useNara((s) => (slug ? s.preferenceFor(slug) : null));
  const setPreference = useNara((s) => s.setPreference);
  const addCorrection = useNara((s) => s.addCorrection);
  const logHandoff = useNara((s) => s.logHandoff);
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [correctionNote, setCorrectionNote] = useState("");
  const [hintDismissed, setHintDismissed] = useState(false);
  const { toast } = useToast();
  const { onOpenAutoFocus: onCorrectionOpenAutoFocus, onCloseAutoFocus: onCorrectionCloseAutoFocus } =
    useOverlayFocusRestore();

  // Honest not-found: the sheet's own fetch IS the validation, so an unknown
  // slug gets a real "not found" state — never a fabricated product. Checked
  // before the skeleton (data is null on 404) and before the generic error
  // branch: a broken link is not a retryable catalogue failure.
  if (notFound) {
    return (
      <div className="flex flex-col items-center gap-3 p-10 text-center">
        <p className="text-sm font-semibold">{t.productNotFound}</p>
        <p className="text-sm leading-relaxed text-muted-foreground">{t.productNotFoundHint}</p>
        <Button variant="outline" size="sm" onClick={onClose}>
          {t.close}
        </Button>
      </div>
    );
  }
  // Generic failure (network/5xx) with no data: retryable. Checked before
  // the skeleton — on a failed fetch data stays undefined, so the skeleton
  // branch would otherwise swallow the error forever. A refetch failure
  // after success (stale data present) keeps rendering the data.
  if (error && !data) {
    return (
      <div className="flex flex-col items-center gap-3 p-10 text-center">
        <p className="text-sm text-muted-foreground">{t.error}</p>
        <Button variant="outline" size="sm" onClick={() => retry()}>
          {t.retry}
        </Button>
      </div>
    );
  }
  if (loading || !data) {
    return (
      <div className="space-y-3 p-5" aria-busy="true">
        <Skeleton className="aspect-[3/4] w-full rounded-xl" />
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-6 w-2/3" />
        <Skeleton className="h-20 w-full" />
      </div>
    );
  }

  const p = data.product;
  const name = lang === "ar" ? p.nameAr : p.nameEn;
  const brand = lang === "ar" ? p.brand.nameAr : p.brand.nameEn;
  const desc = lang === "ar" ? p.descAr : p.descEn;
  const liveOffers = p.offers.filter((o) => o.inStock);

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      {/* localized 24×24 close (a11y #45) — replaces the scaffold's built-in
          (see ProductSheet above); absolute against the fixed sheet content. */}
      <OverlayClose label={t.close} />
      <div className="relative aspect-[3/4] w-full shrink-0 bg-sand sm:aspect-square">
        <Image src={p.imageUrl} alt={name} fill sizes="(max-width: 640px) 100vw, 512px" className="object-cover" />
        <Badge variant="secondary" className="absolute top-3 start-3 bg-ivory/90 text-ink/70">
          {t.demoBadge}
        </Badge>
      </div>

      <SheetHeader className="p-5 pb-3 text-start">
        {/* #52 R-3: the 24×24 OverlayClose parks at top-3 end-3 (≈12–36px from
            the inline-end edge). Without end clearance the Save button could
            scroll up under it when the sheet body is scrolled (AR 320: a
            16×5.7px overlap was measured). pe-12 (48px) clears the close zone
            at every width, symmetric in EN and AR alike. */}
        <div className="flex items-start justify-between gap-3 pe-12">
          <div className="space-y-1">
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{brand}</p>
            <SheetTitle className="text-lg leading-tight">{name}</SheetTitle>
          </div>
          <Button
            variant={saved ? "secondary" : "outline"}
            size="sm"
            onClick={onSave}
            aria-pressed={saved}
            className="shrink-0 gap-1.5"
          >
            <Heart className={cn("size-4", saved && "fill-forest text-forest")} />
            {saved ? t.saved : t.save}
          </Button>
        </div>
        <SheetDescription className="text-sm leading-relaxed">{desc}</SheetDescription>
        <div className="flex items-center gap-2 pt-1">
          <span className="text-xs text-muted-foreground">{t.bestOffer}:</span>
          <span className="text-base font-semibold">
            {p.bestPrice != null ? formatPrice(p.bestPrice, lang) : t.outOfStock}
          </span>
        </div>
        {/* shared-link save prompt — only for deep-linked opens, and only
            until the user saves or dismisses it. Local state (hintDismissed)
            resets per open because Radix unmounts sheet content on close. */}
        {viaShare && !!data && !saved && !hintDismissed && (
          <div className="flex items-start gap-2 rounded-xl bg-sand p-3">
            <BookmarkPlus className="mt-0.5 size-4 shrink-0 text-forest" aria-hidden />
            <p className="min-w-0 flex-1 self-center text-xs leading-relaxed">{t.sharedProductHint}</p>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setHintDismissed(true)}
              aria-label={t.dismiss}
              className="h-7 w-7 shrink-0 p-0"
            >
              <X className="size-3.5" aria-hidden />
            </Button>
          </div>
        )}
      </SheetHeader>

      <div className="space-y-4 px-5 pb-6">
        {/* offers */}
        <section aria-label={t.retailer}>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t.retailer} · {t.price}
          </h3>
          <ul className="space-y-2">
            {p.offers.map((o, i) => {
              const retailerName = lang === "ar" ? o.retailer.nameAr : o.retailer.nameEn;
              const isBest = o.inStock && o.price === p.bestPrice && liveOffers.length > 1;
              return (
                <li
                  key={o.retailer.slug}
                  className={cn(
                    /* #52 R-1 (WCAG 1.4.10): at ≤420px the right block (price +
                       CTA, shrink-0 ~174px) starves the retailer name to 0px.
                       Stack instead: name row full-width on top, price + CTA
                       under it, logical-start aligned (works for AR). ≥421px
                       keeps today's horizontal row untouched (640 side sheet
                       renders byte-identical). items-stretch → full-width
                       blocks, so the truncate name finally has real space. */
                    "flex items-center justify-between gap-3 rounded-xl border p-3 max-[420px]:flex-col max-[420px]:items-stretch",
                    isBest && "border-forest/40 bg-forest/5"
                  )}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-sm font-medium">{retailerName}</p>
                      {/* role="img": an aria-label on a roleless <svg> is not
                          reliably exposed to AT (a11y #45, WCAG 4.1.2). */}
                      {o.retailer.verified && (
                        <ShieldCheck className="size-3.5 shrink-0 text-forest" role="img" aria-label={t.verified} />
                      )}
                      {isBest && (
                        <Badge className="bg-forest text-ivory hover:bg-forest" variant="default">
                          {t.bestOffer.split(" ")[0]}
                        </Badge>
                      )}
                      {/* #63 — per-offer affiliate disclosure: data-driven
                          (offer.isAffiliate), affiliate offers only. The
                          rate itself never leaves the server. */}
                      {o.isAffiliate && (
                        <span
                          title={t.affiliate}
                          className="rounded-full bg-muted px-1.5 py-px text-[10px] font-medium text-ink/70"
                        >
                          {t.affiliateOffer}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {o.inStock ? t.inStock : t.outOfStock}
                      {o.shipping ? ` · ${o.shipping}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className={cn("text-sm font-semibold", !o.inStock && "text-muted-foreground line-through")}>
                      {formatPrice(o.price, lang)}
                    </span>
                    {o.inStock ? (
                      <Button asChild size="sm">
                        <a
                          href={o.url}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          onClick={(e) => {
                            // Best-effort handoff capture — never preventDefault, so
                            // the anchor keeps working for middle-click / keyboard.
                            // Modified clicks (new tab / window) aren't the primary
                            // handoff intent: only the plain left-click is logged.
                            // (OOS offers never render an anchor at all — see below —
                            // so every click reaching here is a live handoff.)
                            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                            logHandoff({
                              productSlug: p.slug,
                              productNameEn: p.nameEn,
                              productNameAr: p.nameAr,
                              retailerSlug: o.retailer.slug,
                              retailerNameEn: o.retailer.nameEn,
                              retailerNameAr: o.retailer.nameAr,
                              url: o.url,
                            });
                          }}
                        >
                          <ExternalLink className="size-3.5" aria-hidden />
                          {t.goToStore}
                        </a>
                      </Button>
                    ) : (
                      // Native disabled button (not a styled-disabled anchor —
                      // <a disabled> never blocks activation). Same visual shape
                      // as the outline CTA, zero navigation, keyboard-safe.
                      <Button size="sm" variant="outline" disabled>
                        <ExternalLink className="size-3.5" aria-hidden />
                        {t.goToStore}
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          {/* Disclosure (#63): demo note always; affiliate sentence only when
              at least one offer in this view actually carries an affiliate
              relationship — data-driven, never a blanket claim. */}
          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
            {t.demoNote}
            {p.offers.some((o) => o.isAffiliate) && <> {t.affiliate}</>}
          </p>
        </section>

        {/* shopping memory — like / dislike / correction (on-device only, gated by the learning toggle) */}
        <section aria-label={t.feedbackTitle} className="rounded-xl border p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium">{t.feedbackTitle}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{t.feedbackDesc}</p>
            </div>
          </div>
          {learning ? (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button
                variant={preference === "like" ? "default" : "outline"}
                size="sm"
                aria-pressed={preference === "like"}
                onClick={() => slug && setPreference(slug, preference === "like" ? null : "like")}
                className="gap-1.5"
              >
                <ThumbsUp className={cn("size-3.5", preference === "like" && "fill-current")} aria-hidden />
                {t.like}
              </Button>
              <Button
                variant={preference === "dislike" ? "default" : "outline"}
                size="sm"
                aria-pressed={preference === "dislike"}
                onClick={() => slug && setPreference(slug, preference === "dislike" ? null : "dislike")}
                className="gap-1.5"
              >
                <ThumbsDown className={cn("size-3.5", preference === "dislike" && "fill-current")} aria-hidden />
                {t.dislike}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setCorrectionNote("");
                  setCorrectionOpen(true);
                }}
                className="ms-auto gap-1.5"
              >
                <SquarePen className="size-3.5" aria-hidden />
                {t.correctInfo}
              </Button>
            </div>
          ) : (
            <p className="mt-3 text-xs text-muted-foreground">{t.learningOff}</p>
          )}
        </section>

        {/* try-on (feature-flagged preview) */}
        <section className="rounded-xl border border-dashed p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 text-forest" aria-hidden />
              <div>
                <p className="text-sm font-medium">{t.tryOn}</p>
                <p className="text-xs text-muted-foreground">{t.tryOnSoon}</p>
              </div>
            </div>
            <Button size="sm" variant="secondary" disabled aria-disabled>
              {t.tryOn}
            </Button>
          </div>
        </section>

        {/* similar */}
        {data.similar.length > 0 && (
          <section aria-label={t.similar}>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t.similar}</h3>
            <div className="no-scrollbar -mx-1 flex gap-3 overflow-x-auto px-1 pb-1">
              {data.similar.map((s) => (
                <SimilarChip key={s.slug} product={s} lang={lang} t={t} onOpen={onOpen} />
              ))}
            </div>
          </section>
        )}
        <Separator />
        <p className="text-[11px] text-muted-foreground">{t.sizeGuidance}: {lang === "ar" ? p.descAr : p.descEn}</p>
      </div>

      {/* correction dialog — note stored on-device only, never sent */}
      <Dialog open={correctionOpen} onOpenChange={setCorrectionOpen}>
        <DialogContent
          className="max-w-sm"
          showCloseButton={false}
          onOpenAutoFocus={onCorrectionOpenAutoFocus}
          onCloseAutoFocus={onCorrectionCloseAutoFocus}
        >
          <OverlayClose label={t.close} />
          <DialogHeader className="text-start sm:text-start">
            <DialogTitle>{t.correctInfo}</DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">{t.correctInfoDesc}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label htmlFor="correction-note" className="text-xs font-medium">
              {t.correctionLabel}
            </label>
            <Textarea
              id="correction-note"
              value={correctionNote}
              onChange={(e) => setCorrectionNote(e.target.value)}
              placeholder={t.correctionPlaceholder}
              rows={3}
              dir="auto"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setCorrectionOpen(false)}>
              {t.cancel}
            </Button>
            <Button
              size="sm"
              disabled={!correctionNote.trim()}
              onClick={() => {
                if (!slug) return;
                addCorrection(slug, correctionNote);
                setCorrectionOpen(false);
                toast({ description: t.correctionSaved });
              }}
            >
              {t.saveCorrection}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SimilarChip({
  product,
  lang,
  t,
  onOpen,
}: {
  product: Card;
  lang: Lang;
  t: Dict;
  onOpen: (slug: string) => void;
}) {
  const name = lang === "ar" ? product.nameAr : product.nameEn;
  return (
    <button
      type="button"
      onClick={() => onOpen(product.slug)}
      className="w-28 shrink-0 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl"
    >
      <div className="relative aspect-[3/4] w-full overflow-hidden rounded-lg bg-sand">
        {/* alt="" — the product name is the visible text inside this button
            (same Label-in-Name treatment as the card grid, a11y #45). */}
        <Image src={product.imageUrl} alt="" fill sizes="112px" className="object-cover" />
      </div>
      <p className="mt-1 truncate text-xs font-medium">{name}</p>
      <p className="text-xs text-muted-foreground">
        {product.bestPrice != null ? formatPrice(product.bestPrice, lang) : "—"}
      </p>
    </button>
  );
}

// tiny fetch hook for the sheet (TanStack Query)
import { useQuery } from "@tanstack/react-query";
type DetailResponse = { product: ProductDetail; similar: Card[] };

// Sentinel returned (not thrown) on 404 — a stable identity, so `notFound`
// is a plain boolean cached per slug, and unlike a thrown error it never
// triggers query retries: a broken link is the honest answer, not a failure.
const NOT_FOUND = Symbol("product_not_found");

function useProduct(slug: string | null) {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["product", slug],
    enabled: !!slug,
    queryFn: async (): Promise<DetailResponse | typeof NOT_FOUND> => {
      // Unreachable while `enabled: !!slug` holds, but keeps the closure
      // type-safe: no slug means not-found, never a fabricated fetch.
      if (!slug) return NOT_FOUND;
      // encodeURIComponent keeps the sharer-controlled slug a single path
      // segment — `..%2F` stays encoded, so traversal like "../retailers"
      // can never escape the [slug] route (it just 404s honestly).
      const r = await fetch(`/api/products/${encodeURIComponent(slug)}`);
      if (r.status === 404) return NOT_FOUND; // the API is the only validator
      if (!r.ok) throw new Error("product_fetch_failed"); // network/5xx — retryable
      return (await r.json()) as DetailResponse;
    },
  });
  return {
    data: data && data !== NOT_FOUND ? data : null,
    loading: isPending && !!slug,
    notFound: data === NOT_FOUND,
    error: isError,
    retry: refetch,
  };
}
