"use client";

import { Languages, Download, Trash2, Brain, ShieldCheck } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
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
import type { Dict } from "@/lib/i18n";
import { useNara } from "@/lib/store";

export function YouTab({ t }: { t: Dict }) {
  const { lang, setLang, learning, toggleLearning, saved, orders, handoffs, requests, signals, clearAll } =
    useNara();
  const { toast } = useToast();

  const exportData = () => {
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        lang,
        learning,
        saved,
        orders,
        handoffs, // "Go to store" click facts — part of the guest's on-device data
        requests,
        signals,
      },
      null,
      2
    );
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "nara-my-data.json";
    a.click();
    URL.revokeObjectURL(url);
    toast({ description: t.dataExported });
  };

  const deleteData = () => {
    clearAll();
    toast({ description: t.dataDeleted });
  };

  return (
    <section aria-label={t.you} className="space-y-4">
      {/* language */}
      <div className="rounded-2xl border bg-card p-5">
        <div className="mb-3 flex items-center gap-2">
          <Languages className="size-4 text-forest" aria-hidden />
          <h3 className="text-sm font-semibold">{t.language}</h3>
        </div>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t.language}>
          <Button
            variant={lang === "en" ? "default" : "outline"}
            onClick={() => setLang("en")}
            aria-pressed={lang === "en"}
          >
            English
          </Button>
          <Button
            variant={lang === "ar" ? "default" : "outline"}
            onClick={() => setLang("ar")}
            aria-pressed={lang === "ar"}
          >
            العربية
          </Button>
        </div>
      </div>

      {/* memory */}
      <div className="rounded-2xl border bg-card p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-2">
            <Brain className="mt-0.5 size-4 shrink-0 text-forest" aria-hidden />
            <div>
              <h3 className="text-sm font-semibold">{t.learning}</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t.learningDesc}</p>
            </div>
          </div>
          <Switch checked={learning} onCheckedChange={toggleLearning} aria-label={t.learning} />
        </div>
        <p className="mt-3 text-xs text-muted-foreground">{t.signalsCount(signals.length)}</p>
      </div>

      {/* data controls */}
      <div className="rounded-2xl border bg-card p-5">
        <p className="mb-1 text-xs text-muted-foreground">
          {t.savedCount(saved.length)} · {t.ordersCount(orders.length)} · {t.requestsCount(requests.length)} ·{" "}
          {t.signalsCount(signals.length)}
        </p>
        <div className="flex flex-col gap-2">
          <Button variant="outline" onClick={exportData} className="justify-start gap-2">
            <Download className="size-4" aria-hidden />
            {t.exportData}
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="outline"
                className="justify-start gap-2 text-destructive hover:text-destructive"
              >
                <Trash2 className="size-4" aria-hidden />
                {t.clearData}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t.clearDataTitle}</AlertDialogTitle>
                <AlertDialogDescription>{t.clearDataConfirm}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t.cancel}</AlertDialogCancel>
                <AlertDialogAction
                  className="bg-destructive text-destructive-foreground hover:bg-destructive"
                  onClick={deleteData}
                >
                  {t.delete}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      <Separator />

      {/* privacy */}
      <div className="rounded-2xl bg-sand/60 p-5">
        <div className="mb-2 flex items-center gap-2">
          <ShieldCheck className="size-4 text-forest" aria-hidden />
          <h3 className="text-sm font-semibold">{t.privacyTitle}</h3>
        </div>
        <p className="text-xs leading-relaxed text-ink/70">{t.privacyBody}</p>
      </div>
    </section>
  );
}
