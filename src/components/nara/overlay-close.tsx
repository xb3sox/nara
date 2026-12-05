"use client";

import { useRef } from "react";
import { XIcon } from "lucide-react";
import { DialogClose } from "@/components/ui/dialog";

/** Localized, 24×24 overlay close button (a11y #45).
 *
 * Why this exists instead of the shadcn built-ins:
 * - the scaffold's close button labels itself with a hardcoded English
 *   "Close" (wrong language in AR — WCAG 3.1.2 / house i18n law), and
 * - the sheet variant renders a 16×16 hit area (WCAG 2.5.8 needs ≥ 24×24).
 *
 * `src/components/ui/` stays untouched: dialogs hide their built-in via
 * `showCloseButton={false}` and render this instead; the sheet hides its
 * built-in with a `[&>button:last-of-type]:hidden` override on SheetContent
 * and renders this. `DialogClose` is Radix `DialogPrimitive.Close`, which
 * closes both Dialog and Sheet overlays (the sheet is a dialog).
 */
export function OverlayClose({ label }: { label: string }) {
  return (
    <DialogClose
      aria-label={label}
      className="ring-offset-background focus:ring-ring absolute top-3 end-3 grid size-6 place-items-center rounded-xs opacity-70 transition-opacity hover:opacity-100 focus:ring-2 focus:ring-offset-2 focus:outline-hidden"
    >
      <XIcon className="size-4" aria-hidden />
    </DialogClose>
  );
}

/** Focus restoration for controlled overlays (a11y #45, WCAG 2.4.3).
 *
 * nara's dialogs and the product sheet are opened by plain buttons OUTSIDE
 * the overlay (no Radix Trigger), so Radix's built-in close handler focuses
 * a null triggerRef and focus silently drops to `<body>`. This hook captures
 * the opener in `onOpenAutoFocus` — which Radix fires during its mount
 * effect, BEFORE it moves focus into the overlay, i.e. the last moment the
 * opener is still the active element — and returns an `onCloseAutoFocus`
 * handler that puts focus back on it when the overlay closes. (Refs are only
 * written inside those event handlers, never during render.)
 */
export function useOverlayFocusRestore() {
  const openerRef = useRef<HTMLElement | null>(null);
  const onOpenAutoFocus = () => {
    openerRef.current =
      typeof document !== "undefined" && document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
  };
  const onCloseAutoFocus = (e: Event) => {
    e.preventDefault(); // suppress Radix's null-trigger focus
    openerRef.current?.focus();
  };
  return { onOpenAutoFocus, onCloseAutoFocus };
}
