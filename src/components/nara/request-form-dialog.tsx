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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { OverlayClose, useOverlayFocusRestore } from "@/components/nara/overlay-close";
import { useToast } from "@/hooks/use-toast";
import { categories, type Dict, type Lang } from "@/lib/i18n";
import { formatDate } from "@/lib/dates";
import { formatPriceExact, requestExpiryIso, useNara } from "@/lib/store";

type FieldErrors = Partial<Record<"title" | "budgetCap", string>>;

// Radix Select forbids empty item values — sentinel for the explicit "Any category"
// choice, which is stored as "" (a chosen value, not an assumption).
const ANY_CATEGORY = "__any__";

export function RequestFormDialog({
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
  const addRequest = useNara((s) => s.addRequest);
  const { toast } = useToast();
  // a11y #45 (WCAG 2.4.3): restore focus to the opener on close (see hook).
  const { onOpenAutoFocus, onCloseAutoFocus } = useOverlayFocusRestore();

  const [step, setStep] = useState<"form" | "confirm">("form");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(""); // "" = any category (explicit choice)
  const [brand, setBrand] = useState("");
  const [budgetCap, setBudgetCap] = useState("");
  const [size, setSize] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  // Expiry shown on the confirm step, snapshotted when entering it — the date
  // the user confirms is frozen, not recomputed on every render.
  const [confirmExpiry, setConfirmExpiry] = useState("");

  const titleRef = useRef<HTMLInputElement>(null);
  const budgetRef = useRef<HTMLInputElement>(null);

  const resetAll = () => {
    setStep("form");
    setConfirmExpiry("");
    setTitle("");
    setCategory("");
    setBrand("");
    setBudgetCap("");
    setSize("");
    setNote("");
    setErrors({});
  };

  // Closing the dialog (Esc / X / Cancel) cancels the whole intake — even at the
  // confirm step nothing is stored.
  const handleOpenChange = (v: boolean) => {
    if (!v) resetAll();
    onOpenChange(v);
  };

  const parseBudget = (raw: string): number | null => {
    if (!raw.trim()) return null;
    const n = Number(raw);
    if (!Number.isFinite(n)) return null;
    // Round at intake: sub-cent caps like 0.001 round to 0 and break the `> 0` invariant.
    return Math.round(n * 100) / 100;
  };

  const onContinue = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: FieldErrors = {};

    if (!title.trim()) errs.title = t.fieldRequired;

    const budget = parseBudget(budgetCap);
    if (budgetCap.trim() && (budget === null || budget <= 0)) errs.budgetCap = t.totalPositive;

    setErrors(errs);
    if (errs.title || errs.budgetCap) {
      if (errs.title) titleRef.current?.focus();
      else if (errs.budgetCap) budgetRef.current?.focus();
      return;
    }
    setConfirmExpiry(requestExpiryIso(new Date()));
    setStep("confirm");
  };

  // The ONLY call site of addRequest — activation is bound to this explicit
  // confirm action. Requirements are never silently relaxed.
  const onConfirm = () => {
    addRequest({
      title: title.trim(),
      category,
      brand: brand.trim(),
      budgetCap: parseBudget(budgetCap),
      size: size.trim(),
      note: note.trim(),
    });
    toast({ description: t.requestAdded });
    resetAll();
    onOpenChange(false);
  };

  // Visible expiry rule: the user sees the exact end date before activating.
  const expiresAt = confirmExpiry;

  // "" = any category — guard explicitly: the categories list also has a key:"" ("All")
  // entry which must not leak into the confirm summary.
  const cat = category ? categories.find((c) => c.key === category) : undefined;
  const summaryRows: { label: string; value: string }[] = [
    { label: t.lookingFor, value: title.trim() },
    { label: t.category, value: cat ? (lang === "ar" ? cat.ar : cat.en) : t.anyCategory },
    // Empty optionals are stated explicitly — never dropped silently.
    { label: t.brand, value: brand.trim() || t.noPreference },
    {
      label: t.budgetCap,
      value: (() => {
        const b = parseBudget(budgetCap);
        return b !== null ? formatPriceExact(b, lang) : t.notSet;
      })(),
    },
    { label: t.requestSize, value: size.trim() || t.notSet },
    { label: t.requestNote, value: note.trim() || t.notSet },
  ];

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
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
          <DialogTitle>{step === "form" ? t.newRequest : t.confirmRequirements}</DialogTitle>
          <DialogDescription>
            {step === "form" ? t.newRequestDesc : t.confirmRequirementsDesc}
          </DialogDescription>
        </DialogHeader>

        {step === "form" ? (
          <form noValidate onSubmit={onContinue} className="space-y-4">
            {/* what are you looking for */}
            <div className="space-y-2">
              <Label htmlFor="request-title">{t.requestTitleLabel}</Label>
              <Input
                id="request-title"
                ref={titleRef}
                maxLength={80}
                placeholder={t.requestTitlePlaceholder}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setErrors((er) => ({ ...er, title: undefined }));
                }}
                aria-invalid={!!errors.title}
                aria-describedby={errors.title ? "request-title-error" : undefined}
              />
              {errors.title && (
                <p id="request-title-error" className="text-xs text-destructive">
                  {errors.title}
                </p>
              )}
            </div>

            {/* category */}
            <div className="space-y-2">
              <Label htmlFor="request-category">{t.category}</Label>
              <Select
                value={category || ANY_CATEGORY}
                onValueChange={(v) => setCategory(v === ANY_CATEGORY ? "" : v)}
              >
                <SelectTrigger id="request-category" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ANY_CATEGORY}>{t.anyCategory}</SelectItem>
                  {categories
                    .filter((c) => c.key)
                    .map((c) => (
                      <SelectItem key={c.key} value={c.key}>
                        {lang === "ar" ? c.ar : c.en}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            {/* brand */}
            <div className="space-y-2">
              <Label htmlFor="request-brand">{`${t.brand} (${t.optional})`}</Label>
              <Input
                id="request-brand"
                maxLength={40}
                placeholder={t.brandPlaceholder}
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
              />
            </div>

            {/* budget cap */}
            <div className="space-y-2">
              <Label htmlFor="request-budget">{`${t.budgetCap} (${t.optional})`}</Label>
              <Input
                id="request-budget"
                ref={budgetRef}
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                placeholder="350"
                value={budgetCap}
                onChange={(e) => {
                  setBudgetCap(e.target.value);
                  setErrors((er) => ({ ...er, budgetCap: undefined }));
                }}
                aria-invalid={!!errors.budgetCap}
                aria-describedby={`request-budget-hint${errors.budgetCap ? " request-budget-error" : ""}`}
              />
              <p id="request-budget-hint" className="text-xs text-muted-foreground">
                {t.budgetHint}
              </p>
              {errors.budgetCap && (
                <p id="request-budget-error" className="text-xs text-destructive">
                  {errors.budgetCap}
                </p>
              )}
            </div>

            {/* size / variant */}
            <div className="space-y-2">
              <Label htmlFor="request-size">{`${t.requestSize} (${t.optional})`}</Label>
              <Input
                id="request-size"
                maxLength={40}
                placeholder={t.sizePlaceholder}
                value={size}
                onChange={(e) => setSize(e.target.value)}
              />
            </div>

            {/* note */}
            <div className="space-y-2">
              <Label htmlFor="request-note">{`${t.requestNote} (${t.optional})`}</Label>
              <Textarea
                id="request-note"
                rows={2}
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                aria-describedby="request-note-hint"
              />
              <p id="request-note-hint" className="text-xs text-muted-foreground">
                {t.noteHint}
              </p>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
                {t.cancel}
              </Button>
              <Button type="submit">{t.continueToConfirm}</Button>
            </DialogFooter>
          </form>
        ) : (
          <div className="space-y-3">
            <dl className="space-y-2.5 rounded-xl border bg-muted/30 p-4">
              {summaryRows.map((row) => (
                <div key={row.label} className="flex items-baseline justify-between gap-4 text-sm">
                  <dt className="shrink-0 text-muted-foreground">{row.label}</dt>
                  <dd className="text-end font-medium">{row.value}</dd>
                </div>
              ))}
            </dl>

            <div className="space-y-1 rounded-xl bg-sand/60 p-4">
              <p className="text-sm font-medium">{t.expiresOn(formatDate(expiresAt, lang))}</p>
              <p className="text-xs text-muted-foreground">{t.expiryRule}</p>
            </div>

            <p className="text-xs text-muted-foreground">{t.requestGuardrail}</p>

            <DialogFooter>
              {/* Back returns to the form with all values preserved — editing is always possible pre-activation. */}
              <Button type="button" variant="outline" onClick={() => setStep("form")}>
                {t.back}
              </Button>
              <Button type="button" onClick={onConfirm}>
                {t.confirmRequestSubmit}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
