"use client";

import { useState } from "react";
import { PackageSearch, Plus, ReceiptText, Trash2, Truck } from "lucide-react";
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
import { useToast } from "@/hooks/use-toast";
import type { Dict, Lang } from "@/lib/i18n";
import { formatPriceExact, useNara, type Order } from "@/lib/store";
import { OrderFormDialog } from "./order-form-dialog";

// "ar-SA-u-ca-gregory" is critical — plain ar-SA silently renders Hijri dates.
function formatDate(iso: string, lang: Lang) {
  const d = new Date(`${iso}T00:00:00`);
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-SA-u-ca-gregory" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(d);
}

export function OrdersTab({ lang, t, goDiscover }: { lang: Lang; t: Dict; goDiscover: () => void }) {
  const [formOpen, setFormOpen] = useState(false);
  const orders = useNara((s) => s.orders);

  // ISO lexicographic compare: date desc, then createdAt desc.
  const sorted = [...orders].sort(
    (a, b) =>
      (a.date < b.date ? 1 : a.date > b.date ? -1 : 0) ||
      (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0)
  );

  const steps = [
    { icon: ReceiptText, text: t.ordersStep1 },
    { icon: Truck, text: t.ordersStep3 },
    { icon: PackageSearch, text: t.ordersStep2 },
  ];

  return (
    <section aria-label={t.orders} className="space-y-4">
      {sorted.length === 0 ? (
        <>
          <div className="flex flex-col items-center gap-2 py-10 text-center">
            <PackageSearch className="size-8 text-sand" aria-hidden />
            <p className="font-medium">{t.ordersEmpty}</p>
            <p className="max-w-xs text-sm text-muted-foreground">{t.ordersEmptyHint}</p>
            <p className="max-w-xs text-xs text-muted-foreground">{t.ordersSoon}</p>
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
          <ul className="space-y-3">
            {sorted.map((o) => (
              <OrderCard key={o.id} order={o} lang={lang} t={t} />
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">{t.ordersSoon}</p>
        </>
      )}

      <div className="rounded-2xl border bg-card p-5">
        <h3 className="mb-3 text-sm font-semibold">{t.ordersHow}</h3>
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

function OrderCard({ order, lang, t }: { order: Order; lang: Lang; t: Dict }) {
  const deleteOrder = useNara((s) => s.deleteOrder);
  const { toast } = useToast();
  const retailerName = lang === "ar" ? order.retailerNameAr : order.retailerNameEn;

  return (
    <li className="rounded-2xl border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-start text-sm font-medium">{retailerName}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {formatDate(order.date, lang)}
            {order.orderNumber ? ` · #${order.orderNumber}` : ""}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="text-sm font-semibold">{formatPriceExact(order.total, lang)}</span>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" size="icon" className="text-destructive" aria-label={t.deleteOrder}>
                <Trash2 className="size-4" aria-hidden />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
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
      {order.note ? <p className="mt-2 text-xs text-muted-foreground">{order.note}</p> : null}
    </li>
  );
}
