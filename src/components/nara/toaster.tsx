"use client";

import { useToast } from "@/hooks/use-toast";
import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from "@/components/ui/toast";
import { dict } from "@/lib/i18n";
import { useNara } from "@/lib/store";

/** nara's toaster — a copy of the shadcn `Toaster` with the a11y fixes that
 *  cannot be expressed inside `src/components/ui/` (a11y #45):
 *
 *  1. ToastClose gets a localized accessible name (`t.close`) — the scaffold
 *     renders a bare icon-only X button (axe `button-name`, WCAG 4.1.2).
 *  2. The viewport mirrors in RTL: the scaffold pins it with the physical
 *     `sm:right-0`, so in Arabic toasts stack on the unmirrored (start) side.
 *     `rtl:right-auto rtl:left-0` re-pins them to the left edge only in RTL
 *     (the `rtl:` variant's `[dir=rtl]` selector outspecifies the base
 *     `sm:right-0`, so no `!important` is needed; LTR is untouched).
 *  3. In the sm–md range (640–767px) the scaffold's `sm:bottom-0` stacks
 *     toasts directly over the mobile bottom nav, hiding its buttons while a
 *     toast is up (a11y #45, WCAG 2.4.11 — a focused nav button must not be
 *     obscured). `sm:bottom-[calc(3.5rem+env(safe-area-inset-bottom))]`
 *     lifts the viewport above the nav only where both exist; `md:bottom-0`
 *     restores the scaffold position once the nav is gone (md:hidden).
 *
 *  Left physical on purpose (documented in AUDIT-A11Y.md): the close button's
 *  `right-1` position and the root's `pr-6` clearance inside each toast, and
 *  the exit slide animation (`slide-out-to-right-full`). Mixing a physical
 *  utility with a logical one on the same element lets the physical value win
 *  the cascade (verified in-browser), so mirroring those would mean editing
 *  the scaffold's variant map for purely cosmetic effect.
 */
export function Toaster() {
  const { toasts } = useToast();
  const lang = useNara((s) => s.lang);
  const t = dict[lang];

  return (
    <ToastProvider>
      {toasts.map(function ({ id, title, description, action, ...props }) {
        return (
          <Toast key={id} {...props}>
            <div className="grid gap-1">
              {title && <ToastTitle>{title}</ToastTitle>}
              {description && <ToastDescription>{description}</ToastDescription>}
            </div>
            {action}
            <ToastClose aria-label={t.close} />
          </Toast>
        );
      })}
      <ToastViewport className="rtl:right-auto rtl:left-0 sm:bottom-[calc(3.5rem+env(safe-area-inset-bottom))] md:bottom-0" />
    </ToastProvider>
  );
}
