"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { OverlayClose, useOverlayFocusRestore } from "@/components/nara/overlay-close";
import { useToast } from "@/hooks/use-toast";
import type { Dict, Lang } from "@/lib/i18n";
import { formatDate } from "@/lib/dates";
import { useNara, formatPriceExact, type Order, type OrderFit, type OrderOutcome } from "@/lib/store";

const FIT_VALUES = ["small", "true", "large"] as const;

/** Post-purchase feedback (issue #37): what actually happened to this order.
 *  The outcome is a FACT the user reports — it always records, never gated by
 *  the learning toggle (the gate lives in the store action, and only governs
 *  the purchase-signal propagation into shopping memory). Fit is a product
 *  fact — the section is hidden for unlinked orders. Returns emit nothing:
 *  a return is a fact, not taste.
 *
 *  The parent keys this component per open session (the React "reset state
 *  with a key" pattern), so the form always starts from the order's CURRENT
 *  answer and a cancelled edit never leaks into the next session. */
export function OrderFeedbackDialog({
  order,
  open,
  onOpenChange,
  lang,
  t,
}: {
  order: Order;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  lang: Lang;
  t: Dict;
}) {
  const setOrderOutcome = useNara((s) => s.setOrderOutcome);
  const learning = useNara((s) => s.learning);
  const { toast } = useToast();
  // a11y #45 (WCAG 2.4.3): restore focus to the opener on close (see hook).
  const { onOpenAutoFocus, onCloseAutoFocus } = useOverlayFocusRestore();

  const [outcome, setOutcome] = useState<OrderOutcome | null>(order.outcome);
  const [fit, setFit] = useState<OrderFit | null>(order.fit);
  const [outcomeNote, setOutcomeNote] = useState(order.outcomeNote);
  const [error, setError] = useState(false);

  const outcomeRef = useRef<HTMLButtonElement>(null);

  const linked = order.productSlug !== "";

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Outcome is the only required answer — everything else is optional fact.
    if (!outcome) {
      setError(true);
      outcomeRef.current?.focus();
      return;
    }
    setOrderOutcome(order.id, { outcome, fit, outcomeNote });
    toast({ description: t.feedbackSaved });
    onOpenChange(false);
  };

  const retailerName = lang === "ar" ? order.retailerNameAr : order.retailerNameEn;
  const productName = lang === "ar" ? order.productNameAr : order.productNameEn;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[85vh] max-w-md overflow-y-auto"
        showCloseButton={false}
        onOpenAutoFocus={onOpenAutoFocus}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <OverlayClose label={t.close} />
        {/* text-start override (a11y #45): the scaffold header is sm:text-left
            (physical), which left-aligns Arabic titles in RTL. */}
        <DialogHeader className="text-start sm:text-start">
          <DialogTitle>{t.orderFeedbackTitle}</DialogTitle>
          <DialogDescription>{t.orderFeedbackDesc}</DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={onSubmit} className="space-y-4">
          {/* Order facts — read-only. The answer attaches to this record. */}
          <div className="rounded-lg bg-muted/50 p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-sm font-medium">{retailerName}</p>
              <span className="shrink-0 text-sm font-semibold">{formatPriceExact(order.total, lang)}</span>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {formatDate(order.date, lang)}
              {order.orderNumber ? ` · #${order.orderNumber}` : ""}
            </p>
            {linked && <p className="mt-0.5 truncate text-xs text-muted-foreground">{productName}</p>}
          </div>

          {/* Learning off: the outcome STILL records (a fact, ungated) — only
              personalization pauses. Said plainly, before the user answers. */}
          {!learning && (
            <p className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">{t.learningOffFeedback}</p>
          )}

          {/* outcome — required. The one answer nara needs; everything else is optional. */}
          <div className="space-y-2">
            <p id="order-feedback-outcome-label" className="text-sm font-medium leading-none">
              {t.outcomeLabel}
            </p>
            <div role="group" aria-labelledby="order-feedback-outcome-label" className="grid grid-cols-2 gap-2">
              <Button
                ref={outcomeRef}
                type="button"
                variant={outcome === "kept" ? "default" : "outline"}
                aria-pressed={outcome === "kept"}
                aria-describedby={error && !outcome ? "order-feedback-outcome-error" : undefined}
                onClick={() => {
                  setOutcome("kept");
                  setError(false);
                }}
              >
                {t.kept}
              </Button>
              <Button
                type="button"
                variant={outcome === "returned" ? "default" : "outline"}
                aria-pressed={outcome === "returned"}
                aria-describedby={error && !outcome ? "order-feedback-outcome-error" : undefined}
                onClick={() => {
                  setOutcome("returned");
                  setError(false);
                }}
              >
                {t.returned}
              </Button>
            </div>
            {error && !outcome && (
              <p id="order-feedback-outcome-error" className="text-xs text-destructive" role="alert">
                {t.outcomeRequired}
              </p>
            )}
          </div>

          {/* fit — a product fact; unlinked orders have nothing to size. */}
          {linked && (
            <div className="space-y-2">
              <p id="order-feedback-fit-label" className="text-sm font-medium leading-none">{`${t.fitLabel} (${t.optional})`}</p>
              <div role="group" aria-labelledby="order-feedback-fit-label" className="grid grid-cols-3 gap-2">
                {FIT_VALUES.map((value) => (
                  <Button
                    key={value}
                    type="button"
                    variant={fit === value ? "default" : "outline"}
                    aria-pressed={fit === value}
                    onClick={() => setFit(fit === value ? null : value)} // re-tap clears — fit stays optional
                    className="px-2 text-xs"
                  >
                    {value === "small" ? t.fitSmall : value === "true" ? t.fitTrue : t.fitLarge}
                  </Button>
                ))}
              </div>
            </div>
          )}

          {/* outcome note — free text, stays on the device */}
          <div className="space-y-2">
            <Label htmlFor="order-outcome-note">{`${t.outcomeNoteLabel} (${t.optional})`}</Label>
            <Textarea
              id="order-outcome-note"
              rows={2}
              maxLength={500}
              value={outcomeNote}
              onChange={(e) => setOutcomeNote(e.target.value)}
              placeholder={t.outcomeNotePlaceholder}
              aria-describedby="order-outcome-note-hint"
            />
            <p id="order-outcome-note-hint" className="text-xs text-muted-foreground">
              {t.noteHint}
            </p>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t.cancel}
            </Button>
            <Button type="submit">{t.save}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
