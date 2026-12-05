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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { OverlayClose, useOverlayFocusRestore } from "@/components/nara/overlay-close";
import { useToast } from "@/hooks/use-toast";
import type { Dict, Lang } from "@/lib/i18n";
import { addDaysIso, formatDate, todayIso } from "@/lib/dates";
import { useNara, formatPriceExact, type Order } from "@/lib/store";

type FieldErrors = Partial<Record<"trackingUrl" | "returnBy", string>>;

/** Quick-pick return windows offered above the date field (days from today).
 *  They only PREFILL the visible, editable input — the user stays in charge. */
const QUICK_PICK_DAYS = [7, 14, 30] as const;

/** Read-only order summary + the only editable part of a record: what the user
 *  pastes after checkout (tracking link, return deadline, note). Intake fields
 *  render as facts; nara never invents a link or a deadline, and an empty
 *  field on save clears the stored value — absence stays absence.
 *
 *  The parent keys this component per open session (the React "reset state
 *  with a key" pattern), so the fields always start from the order's CURRENT
 *  values and a cancelled edit never leaks into the next session. */
export function OrderDetailsDialog({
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
  const updateOrder = useNara((s) => s.updateOrder);
  const { toast } = useToast();
  // a11y #45 (WCAG 2.4.3): restore focus to the opener on close (see hook).
  const { onOpenAutoFocus, onCloseAutoFocus } = useOverlayFocusRestore();

  const [trackingUrl, setTrackingUrl] = useState(order.trackingUrl);
  const [returnBy, setReturnBy] = useState(order.returnBy);
  const [note, setNote] = useState(order.note);
  const [errors, setErrors] = useState<FieldErrors>({});

  const trackingRef = useRef<HTMLInputElement>(null);
  const returnRef = useRef<HTMLInputElement>(null);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: FieldErrors = {};

    // Optional, but when present it must be an http(s) link of sane length.
    const url = trackingUrl.trim();
    if (url !== "" && !(/^https?:\/\//i.test(url) && url.length <= 500)) errs.trackingUrl = t.urlInvalid;

    // Optional, but when present it can't predate the purchase. PAST dates ≥
    // order date are allowed — the card then renders the honest "closed" state.
    // Real-date check (not just the shape): a regex-valid non-date like
    // "2025-13-45" parses to NaN and must never reach the store (parity with
    // the intake form's dateOk).
    const dateOk =
      /^\d{4}-\d{2}-\d{2}$/.test(returnBy) && !isNaN(new Date(`${returnBy}T00:00:00`).getTime());
    if (returnBy !== "" && !dateOk) errs.returnBy = t.fieldRequired;
    else if (dateOk && returnBy < order.date) errs.returnBy = t.returnBeforeOrder;

    setErrors(errs);
    if (errs.trackingUrl || errs.returnBy) {
      if (errs.trackingUrl) trackingRef.current?.focus();
      else returnRef.current?.focus();
      return;
    }

    // Empty = clears: an absent tracking link / deadline stays absent.
    updateOrder(order.id, { trackingUrl: url, returnBy, note: note.trim() });
    toast({ description: t.orderUpdated });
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
          <DialogTitle>{t.orderDetails}</DialogTitle>
          <DialogDescription>{t.orderDetailsDesc}</DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={onSubmit} className="space-y-4">
          {/* Intake facts — read-only. The record never rewrites its origin. */}
          <div className="rounded-lg bg-muted/50 p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-sm font-medium">{retailerName}</p>
              <span className="shrink-0 text-sm font-semibold">{formatPriceExact(order.total, lang)}</span>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {formatDate(order.date, lang)}
              {order.orderNumber ? ` · #${order.orderNumber}` : ""}
            </p>
            {order.productSlug !== "" && (
              <p className="mt-0.5 truncate text-xs text-muted-foreground">{productName}</p>
            )}
          </div>

          {/* tracking link — pasted by the user, never fetched or guessed */}
          <div className="space-y-2">
            <Label htmlFor="order-tracking">{`${t.trackingUrl} (${t.optional})`}</Label>
            <Input
              id="order-tracking"
              ref={trackingRef}
              type="url"
              inputMode="url"
              autoComplete="off"
              maxLength={500}
              placeholder={t.trackingUrlPlaceholder}
              value={trackingUrl}
              onChange={(e) => {
                setTrackingUrl(e.target.value);
                setErrors((er) => ({ ...er, trackingUrl: undefined }));
              }}
              aria-invalid={!!errors.trackingUrl}
              aria-describedby={`order-tracking-hint${errors.trackingUrl ? " order-tracking-error" : ""}`}
            />
            {errors.trackingUrl ? (
              <p id="order-tracking-error" className="text-xs text-destructive">
                {errors.trackingUrl}
              </p>
            ) : (
              <p id="order-tracking-hint" className="text-xs text-muted-foreground">
                {t.leaveEmptyToClear}
              </p>
            )}
          </div>

          {/* return-by deadline — from the receipt, not from nara */}
          <div className="space-y-2">
            <Label htmlFor="order-return">{`${t.returnBy} (${t.optional})`}</Label>
            <Input
              id="order-return"
              ref={returnRef}
              type="date"
              value={returnBy}
              min={order.date}
              onChange={(e) => {
                setReturnBy(e.target.value);
                setErrors((er) => ({ ...er, returnBy: undefined }));
              }}
              aria-invalid={!!errors.returnBy}
              aria-describedby={`order-return-hint${errors.returnBy ? " order-return-error" : ""}`}
            />
            {errors.returnBy ? (
              <p id="order-return-error" className="text-xs text-destructive">
                {errors.returnBy}
              </p>
            ) : (
              <p id="order-return-hint" className="text-xs text-muted-foreground">
                {t.leaveEmptyToClear}
              </p>
            )}
            {/* Quick picks prefill today+N as a VISIBLE EDITABLE value — the
                date field stays in the user's hands for adjusting. */}
            <div className="flex flex-wrap gap-2 pt-1">
              {QUICK_PICK_DAYS.map((n) => (
                <Button
                  key={n}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2.5 text-xs"
                  onClick={() => {
                    setReturnBy(addDaysIso(todayIso(), n));
                    setErrors((er) => ({ ...er, returnBy: undefined }));
                  }}
                >
                  {t.quickPick(n)}
                </Button>
              ))}
            </div>
          </div>

          {/* note — free text, stays on the device */}
          <div className="space-y-2">
            <Label htmlFor="order-note-edit">{`${t.orderNote} (${t.optional})`}</Label>
            <Textarea
              id="order-note-edit"
              rows={2}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              aria-describedby="order-note-edit-hint"
            />
            <p id="order-note-edit-hint" className="text-xs text-muted-foreground">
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
