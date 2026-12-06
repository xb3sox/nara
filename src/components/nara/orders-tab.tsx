"use client";

import { useState } from "react";
import { ChevronRight, Info, PackageSearch, Plus, ReceiptText, Trash2, Truck } from "lucide-react";
import { safeExternalUrl } from "@/lib/safe-url";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import type { Dict, Lang } from "@/lib/i18n";
import { formatDate, todayIso } from "@/lib/dates";
import { formatPriceExact, useNara, type Order } from "@/lib/store";
import { daysLeft, returnState } from "@/lib/order-lifecycle";
import { OrderFormDialog } from "./order-form-dialog";
import { OrderDetailsDialog } from "./order-details-dialog";
import { OrderFeedbackDialog } from "./order-feedback-dialog";

export function OrdersTab({
  lang,
  t,
  goDiscover,
  onOpen,
}: {
  lang: Lang;
  t: Dict;
  goDiscover: () => void;
  onOpen: (slug: string) => void;
}) {
  const [formOpen, setFormOpen] = useState(false);
  const orders = useNara((s) => s.orders);

  // ISO lexicographic compare: date desc, then createdAt desc.
  const sorted = [...orders].sort(
    (a, b) =>
      (a.date < b.date ? 1 : a.date > b.date ? -1 : 0) ||
      (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0)
  );

  // Return-window counts are DERIVED at render — one clock read, pure functions.
  const today = todayIso();
  const openReturns = sorted.filter((o) => {
    const st = returnState(o, today);
    return st === "open" || st === "lastday";
  }).length;
  const closingSoon = sorted.filter((o) => {
    const d = daysLeft(o, today);
    return d !== null && d >= 0 && d <= 3;
  }).length;

  const steps = [
    { icon: ReceiptText, text: t.ordersStep1 },
    { icon: Truck, text: t.ordersStep3 },
    { icon: PackageSearch, text: t.ordersStep2 },
  ];

  return (
    <section aria-label={t.orders} className="space-y-4">
      {/* One h1 per surface (a11y #45) — Discover's is the visible tagline;
          the other tabs carry a sr-only h1 naming the tab. */}
      <h1 className="sr-only">{t.orders}</h1>
      {sorted.length === 0 ? (
        <>
          <div className="flex flex-col items-center gap-2 py-10 text-center">
            <PackageSearch className="size-8 text-sand" aria-hidden />
            <p className="font-medium">{t.ordersEmpty}</p>
            <p className="max-w-xs text-sm text-muted-foreground">{t.ordersEmptyHint}</p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button size="sm" onClick={() => setFormOpen(true)} className="gap-1.5">
              <Plus className="size-4" aria-hidden />
              {t.confirmOrder}
            </Button>
            <Button size="sm" variant="outline" onClick={goDiscover}>
              {t.discover}
            </Button>
          </div>
        </>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">{t.ordersCount(sorted.length)}</p>
            <Button size="sm" variant="outline" onClick={() => setFormOpen(true)} className="gap-1.5">
              <Plus className="size-4" aria-hidden />
              {t.confirmOrder}
            </Button>
          </div>
          {openReturns > 0 && (
            <p className="w-fit rounded-full bg-forest/10 px-3 py-1 text-xs font-medium text-forest">
              {t.openReturns(openReturns)}
              {closingSoon > 0 ? ` · ${t.closingSoon(closingSoon)}` : ""}
            </p>
          )}
          <ul className="space-y-3">
            {sorted.map((o) => (
              <OrderCard key={o.id} order={o} today={today} lang={lang} t={t} onOpen={onOpen} />
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">{t.ordersOnDevice}</p>
        </>
      )}

      <div className="rounded-2xl border bg-card p-5">
        <h2 className="mb-3 text-sm font-semibold">{t.ordersHow}</h2>
        <ol className="space-y-3">
          {steps.map((s, i) => (
            <li key={i} className="flex items-center gap-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-sand text-forest">
                <s.icon className="size-4" aria-hidden />
              </span>
              <p className="text-sm text-ink/80">{s.text}</p>
            </li>
          ))}
        </ol>
      </div>

      <OrderFormDialog open={formOpen} onOpenChange={setFormOpen} lang={lang} t={t} />
    </section>
  );
}

function OrderCard({
  order,
  today,
  lang,
  t,
  onOpen,
}: {
  order: Order;
  today: string; // single clock read per render (OrdersTab) — states stay pure
  lang: Lang;
  t: Dict;
  onOpen: (slug: string) => void;
}) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [detailsSession, setDetailsSession] = useState(0); // remount key — fresh form state per open
  const openDetails = () => {
    setDetailsSession((n) => n + 1);
    setDetailsOpen(true);
  };
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackSession, setFeedbackSession] = useState(0); // remount key — fresh answer state per open
  const openFeedback = () => {
    setFeedbackSession((n) => n + 1);
    setFeedbackOpen(true);
  };
  const deleteOrder = useNara((s) => s.deleteOrder);
  const { toast } = useToast();
  const retailerName = lang === "ar" ? order.retailerNameAr : order.retailerNameEn;
  const productName = lang === "ar" ? order.productNameAr : order.productNameEn;

  // Derived at render, never stored — the chip follows whatever the record says.
  const rState = returnState(order, today);
  const left = daysLeft(order, today);
  const fitText =
    order.fit === "small" ? t.fitSmall : order.fit === "large" ? t.fitLarge : order.fit === "true" ? t.fitTrue : null;

  return (
    <li className="rounded-2xl border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="truncate text-start text-sm font-medium">{retailerName}</p>
            {order.source === "handoff" && (
              <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-ink/70">
                {t.viaNara}
              </span>
            )}
          </div>
          {/* Linked item — name snapshot at intake, opens the product sheet.
              A dead slug shows the sheet's honest not-found state (already
              shipped) — nothing fabricated here. */}
          {order.productSlug !== "" && (
            <button
              type="button"
              onClick={() => onOpen(order.productSlug)}
              className="mt-0.5 flex w-full items-center gap-1 rounded-sm text-start text-sm text-ink/80 underline-offset-4 transition-colors hover:text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="sr-only">{t.itemLabel}: </span>
              <span className="truncate">{productName}</span>
              <ChevronRight
                className="size-3.5 shrink-0 text-muted-foreground rtl:-scale-x-100"
                aria-hidden
              />
            </button>
          )}
          <p className="mt-0.5 text-xs text-muted-foreground">
            {formatDate(order.date, lang)}
            {order.orderNumber ? ` · #${order.orderNumber}` : ""}
          </p>
          {/* Return window + tracking + outcome — user-entered values, derived
              states. Chips follow the viaNara chip language (rounded-full px-2
              py-0.5 text-[10px] font-medium) with a min-h-6 target on every
              interactive chip (WCAG 2.5.8, a11y #45 — they measured 19–21px).
              The outcome chip leads: what happened to the purchase is the
              headline fact (issue #37). */}
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {order.outcome === null ? (
              <button
                type="button"
                onClick={openFeedback}
                className="inline-flex min-h-6 items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:border-ink/30 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Plus className="size-3" aria-hidden />
                {t.feedbackCTA}
              </button>
            ) : (
              <button
                type="button"
                onClick={openFeedback}
                className={cn(
                  "inline-flex min-h-6 items-center rounded-full px-2 py-0.5 text-[10px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  order.outcome === "kept"
                    ? "bg-forest/10 text-forest hover:bg-forest/20"
                    : "bg-muted text-ink/70 hover:text-ink"
                )}
              >
                {order.outcome === "kept" ? t.kept : t.returned}
              </button>
            )}
            {rState === "open" && left !== null && (
              <span className="rounded-full bg-forest/10 px-2 py-0.5 text-[10px] font-medium text-forest">
                {t.daysLeft(left)}
              </span>
            )}
            {rState === "lastday" && (
              <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[10px] font-medium text-destructive">
                {t.returnLastDay}
              </span>
            )}
            {rState === "closed" && (
              <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-ink/70">
                {t.returnClosed}
              </span>
            )}
            {/* Render-time guard (#46): the stored tracking URL is user-entered
                data — if it isn't a plain http(s) link, no anchor renders at all
                (input-time validation already blocks this; this is defense-in-depth
                against hand-edited or migrated storage). */}
            {(() => {
              const trackUrl = safeExternalUrl(order.trackingUrl);
              return trackUrl ? (
                <a
                  href={trackUrl}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="inline-flex min-h-6 items-center gap-1 rounded-full bg-sand px-2 py-0.5 text-[10px] font-medium text-forest transition-colors hover:bg-sand/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Truck className="size-3" aria-hidden />
                  {t.trackParcel}
                </a>
              ) : null;
            })()}
            {rState === "none" && order.trackingUrl === "" && (
              <button
                type="button"
                onClick={openDetails}
                className="inline-flex min-h-6 items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:border-ink/30 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Plus className="size-3" aria-hidden />
                {t.addTracking}
              </button>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <span className="text-sm font-semibold">{formatPriceExact(order.total, lang)}</span>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t.orderDetails}
            onClick={openDetails}
          >
            <Info className="size-4" aria-hidden />
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" size="icon" className="text-destructive" aria-label={t.deleteOrder}>
                <Trash2 className="size-4" aria-hidden />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              {/* text-start override (a11y #45): physical sm:text-left
                  left-aligns Arabic titles in RTL. */}
              <AlertDialogHeader className="text-start sm:text-start">
                <AlertDialogTitle>{t.deleteOrder}</AlertDialogTitle>
                <AlertDialogDescription>{t.deleteOrderConfirm}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t.cancel}</AlertDialogCancel>
                <AlertDialogAction
                  className="bg-destructive text-white hover:bg-destructive/90"
                  onClick={() => {
                    deleteOrder(order.id);
                    toast({ description: t.orderDeleted });
                  }}
                >
                  {t.delete}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
      {/* Muted fact lines — fit (product-linked answered orders only), the
          intake note, and the outcome note; each renders only when present. */}
      {(order.fit !== null || order.note !== "" || order.outcomeNote !== "") && (
        <div className="mt-2 space-y-1">
          {fitText !== null && (
            <p className="text-xs text-muted-foreground">{`${t.fitLabel}: ${fitText}`}</p>
          )}
          {order.note !== "" && <p className="text-xs text-muted-foreground">{order.note}</p>}
          {order.outcomeNote !== "" && <p className="text-xs text-muted-foreground">{order.outcomeNote}</p>}
        </div>
      )}
      {/* Keyed per open session: the forms inside always start from the
          order's current values — a cancelled edit never leaks. */}
      <OrderDetailsDialog
        key={`details-${detailsSession}`}
        order={order}
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
        lang={lang}
        t={t}
      />
      <OrderFeedbackDialog
        key={`feedback-${feedbackSession}`}
        order={order}
        open={feedbackOpen}
        onOpenChange={setFeedbackOpen}
        lang={lang}
        t={t}
      />
    </li>
  );
}
