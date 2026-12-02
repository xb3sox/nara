"use client";

import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import type { Dict, Lang } from "@/lib/i18n";
import type { RetailerView } from "@/lib/catalogue";
import { useNara } from "@/lib/store";

// Local "today" as YYYY-MM-DD. Never toISOString() — it's UTC and wrong after 21:00 Riyadh.
function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

type FieldErrors = Partial<Record<"retailer" | "date" | "total", string>>;

export function OrderFormDialog({
  open,
  onOpenChange,
  lang,
  t,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  lang: Lang;
  t: Dict;
}) {
  const addOrder = useNara((s) => s.addOrder);
  const { toast } = useToast();

  const [retailerSlug, setRetailerSlug] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [date, setDate] = useState(todayIso());
  const [total, setTotal] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});

  const retailerRef = useRef<HTMLButtonElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const totalRef = useRef<HTMLInputElement>(null);

  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["retailers"],
    enabled: open,
    queryFn: async () => {
      const r = await fetch("/api/retailers");
      if (!r.ok) throw new Error();
      return (await r.json()).retailers as RetailerView[];
    },
  });
  const retailers = data ?? [];

  const resetForm = () => {
    setRetailerSlug("");
    setOrderNumber("");
    setDate(todayIso());
    setTotal("");
    setNote("");
    setErrors({});
  };

  const handleOpenChange = (v: boolean) => {
    if (!v) resetForm();
    onOpenChange(v);
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: FieldErrors = {};

    if (!retailerSlug || !retailers.some((r) => r.slug === retailerSlug)) errs.retailer = t.fieldRequired;

    const dateOk = /^\d{4}-\d{2}-\d{2}$/.test(date) && !isNaN(new Date(`${date}T00:00:00`).getTime());
    if (!dateOk) errs.date = t.fieldRequired;
    else if (date > todayIso()) errs.date = t.dateFuture;

    const n = Number(total);
    // Validate the ROUNDED value: sub-cent totals like 0.001 round to 0 and break the `total > 0` invariant.
    const rounded = Math.round(n * 100) / 100;
    if (!total.trim()) errs.total = t.fieldRequired;
    else if (!Number.isFinite(n) || rounded <= 0) errs.total = t.totalPositive;

    setErrors(errs);
    if (errs.retailer || errs.date || errs.total) {
      if (errs.retailer) retailerRef.current?.focus();
      else if (errs.date) dateRef.current?.focus();
      else if (errs.total) totalRef.current?.focus();
      return;
    }

    const retailer = retailers.find((r) => r.slug === retailerSlug);
    if (!retailer) return;

    addOrder({
      retailerSlug: retailer.slug,
      retailerNameEn: retailer.nameEn,
      retailerNameAr: retailer.nameAr,
      orderNumber: orderNumber.trim(),
      date,
      total: rounded,
      note: note.trim(),
    });
    toast({ description: t.orderAdded });
    resetForm();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t.confirmOrder}</DialogTitle>
          <DialogDescription>{t.confirmOrderDesc}</DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={onSubmit} className="space-y-4">
          {/* retailer */}
          <div className="space-y-2">
            <Label htmlFor="order-retailer">{t.retailer}</Label>
            {isPending ? (
              <Select>
                <SelectTrigger disabled className="w-full">
                  <SelectValue placeholder={t.loading} />
                </SelectTrigger>
              </Select>
            ) : isError ? (
              <div className="flex items-center gap-2">
                <p className="text-xs text-muted-foreground">{t.error}</p>
                <Button type="button" variant="outline" size="sm" onClick={() => refetch()}>
                  {t.retry}
                </Button>
              </div>
            ) : (
              <Select
                value={retailerSlug}
                onValueChange={(v) => {
                  setRetailerSlug(v);
                  setErrors((er) => ({ ...er, retailer: undefined }));
                }}
              >
                <SelectTrigger
                  id="order-retailer"
                  ref={retailerRef}
                  className="w-full"
                  aria-invalid={!!errors.retailer}
                  aria-describedby={errors.retailer ? "order-retailer-error" : undefined}
                >
                  <SelectValue placeholder={t.selectRetailer} />
                </SelectTrigger>
                <SelectContent>
                  {retailers.map((r) => (
                    <SelectItem key={r.slug} value={r.slug}>
                      {lang === "ar" ? r.nameAr : r.nameEn}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {errors.retailer && (
              <p id="order-retailer-error" className="text-xs text-destructive">
                {errors.retailer}
              </p>
            )}
          </div>

          {/* order number */}
          <div className="space-y-2">
            <Label htmlFor="order-number">{`${t.orderNumber} (${t.optional})`}</Label>
            <Input
              id="order-number"
              maxLength={40}
              placeholder={t.orderNumberPlaceholder}
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
            />
          </div>

          {/* date */}
          <div className="space-y-2">
            <Label htmlFor="order-date">{t.orderDate}</Label>
            <Input
              id="order-date"
              ref={dateRef}
              type="date"
              value={date}
              max={todayIso()}
              onChange={(e) => {
                setDate(e.target.value);
                setErrors((er) => ({ ...er, date: undefined }));
              }}
              aria-invalid={!!errors.date}
              aria-describedby={errors.date ? "order-date-error" : undefined}
            />
            {errors.date && (
              <p id="order-date-error" className="text-xs text-destructive">
                {errors.date}
              </p>
            )}
          </div>

          {/* total */}
          <div className="space-y-2">
            <Label htmlFor="order-total">{t.orderTotal}</Label>
            <Input
              id="order-total"
              ref={totalRef}
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              placeholder="429"
              value={total}
              onChange={(e) => {
                setTotal(e.target.value);
                setErrors((er) => ({ ...er, total: undefined }));
              }}
              aria-invalid={!!errors.total}
              aria-describedby={`order-total-hint${errors.total ? " order-total-error" : ""}`}
            />
            <p id="order-total-hint" className="text-xs text-muted-foreground">
              {t.totalHint}
            </p>
            {errors.total && (
              <p id="order-total-error" className="text-xs text-destructive">
                {errors.total}
              </p>
            )}
          </div>

          {/* note */}
          <div className="space-y-2">
            <Label htmlFor="order-note">{`${t.orderNote} (${t.optional})`}</Label>
            <Textarea
              id="order-note"
              rows={2}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              aria-describedby="order-note-hint"
            />
            <p id="order-note-hint" className="text-xs text-muted-foreground">
              {t.noteHint}
            </p>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
              {t.cancel}
            </Button>
            <Button type="submit">{t.confirmOrderSubmit}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
