"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CalendarClock,
  ClipboardCheck,
  ClipboardList,
  ClipboardPen,
  Pause,
  Play,
  Plus,
  SearchCheck,
  Trash2,
} from "lucide-react";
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
import { categories, type Dict, type Lang } from "@/lib/i18n";
import { formatDate, todayIso } from "@/lib/dates";
import { formatPriceExact, isRequestExpired, useNara, type Request } from "@/lib/store";
import type { MatchProduct } from "@/lib/catalogue";
import { matchRequest, type RequestMatch } from "@/lib/matching";
import { cn } from "@/lib/utils";
import { RequestFormDialog } from "./request-form-dialog";
import { RequestMatches } from "./request-matches";

export function RequestsTab({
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
  const requests = useNara((s) => s.requests);
  const today = todayIso();

  // Actionable first (active → paused → expired, expiry is derived), then newest first.
  const statusPriority = (r: Request) => (isRequestExpired(r, today) ? 2 : r.status === "active" ? 0 : 1);
  const sorted = [...requests].sort(
    (a, b) =>
      statusPriority(a) - statusPriority(b) ||
      (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0)
  );

  // Matches are derived state (request × public catalogue at render time) — never
  // stored, never ranked by affinity, never gated by the learning toggle.
  // The catalogue fetch is public data with ZERO request data in the URL — requests
  // never leave this device.
  const hasActiveRequests = sorted.some((r) => r.status === "active" && !isRequestExpired(r, today));
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["match-catalogue"],
    enabled: hasActiveRequests,
    queryFn: async () => {
      const r = await fetch("/api/products?include=offers");
      if (!r.ok) throw new Error("catalogue_unavailable");
      return (await r.json()) as { products: MatchProduct[] };
    },
  });
  const catalogue = data?.products;
  const matching = isPending && hasActiveRequests;
  const retryMatch = () => refetch();

  // Keyed by request id. Expiry is NOT re-checked here on purpose: each card
  // already derives `expired` from a fresh `today` at render time and hides the
  // match section for expired requests — the map is a conservative superset and
  // display gating stays exact (expiry is derived truth, never stored).
  const matchesById = useMemo(() => {
    if (!catalogue) return new Map<string, RequestMatch[]>();
    return new Map(
      requests
        .filter((r) => r.status === "active")
        .map((r) => [r.id, matchRequest(r, catalogue)] as const)
    );
  }, [requests, catalogue]);

  const steps = [
    { icon: ClipboardPen, text: t.requestsStep1 },
    { icon: ClipboardCheck, text: t.confirmRequirements },
    { icon: SearchCheck, text: t.requestsStepMatch },
    { icon: CalendarClock, text: t.requestsStep3 },
  ];

  return (
    <section aria-label={t.requests} className="space-y-4">
      {sorted.length === 0 ? (
        <>
          <div className="flex flex-col items-center gap-2 py-10 text-center">
            <ClipboardList className="size-8 text-sand" aria-hidden />
            <p className="font-medium">{t.requestsEmpty}</p>
            <p className="max-w-xs text-sm text-muted-foreground">{t.requestsEmptyHint}</p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button size="sm" onClick={() => setFormOpen(true)} className="gap-1.5">
              <Plus className="size-4" aria-hidden />
              {t.newRequest}
            </Button>
            <Button size="sm" variant="outline" onClick={goDiscover}>
              {t.discover}
            </Button>
          </div>
        </>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">{t.requestsCount(sorted.length)}</p>
            <Button size="sm" variant="outline" onClick={() => setFormOpen(true)} className="gap-1.5">
              <Plus className="size-4" aria-hidden />
              {t.newRequest}
            </Button>
          </div>
          <ul className="space-y-3">
            {sorted.map((r) => (
              <RequestCard
                key={r.id}
                request={r}
                lang={lang}
                t={t}
                today={today}
                matches={matchesById.get(r.id) ?? []}
                matching={matching}
                matchError={isError}
                retryMatch={retryMatch}
                onOpen={onOpen}
              />
            ))}
          </ul>
        </>
      )}

      <div className="rounded-2xl border bg-card p-5">
        <h3 className="mb-3 text-sm font-semibold">{t.requestsHow}</h3>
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
        <p className="mt-3 text-xs text-muted-foreground">{t.requestsSoon}</p>
      </div>

      <RequestFormDialog open={formOpen} onOpenChange={setFormOpen} lang={lang} t={t} />
    </section>
  );
}

function RequestCard({
  request,
  lang,
  t,
  today,
  matches,
  matching,
  matchError,
  retryMatch,
  onOpen,
}: {
  request: Request;
  lang: Lang;
  t: Dict;
  today: string;
  matches: RequestMatch[];
  matching: boolean;
  matchError: boolean;
  retryMatch: () => void;
  onOpen: (slug: string) => void;
}) {
  const toggleRequestStatus = useNara((s) => s.toggleRequestStatus);
  const deleteRequest = useNara((s) => s.deleteRequest);
  const { toast } = useToast();

  // Expiry is derived on-device truth — never a stored status.
  const expired = isRequestExpired(request, today);
  const paused = request.status === "paused";

  const chipClass = expired
    ? "bg-muted text-muted-foreground" // neutral-honest: expiry is a rule, not an error
    : paused
      ? "bg-sand text-ink/70"
      : "bg-forest/10 text-forest";
  const chipLabel = expired ? t.requestExpired : paused ? t.requestPaused : t.requestActive;

  // "" = any category — the categories list also has a key:"" ("All") entry, so
  // guard explicitly; an any-category request simply drops category from the summary.
  const cat = request.category ? categories.find((c) => c.key === request.category) : undefined;
  const parts = [
    cat ? (lang === "ar" ? cat.ar : cat.en) : "",
    request.brand,
    request.size,
    request.budgetCap != null ? formatPriceExact(request.budgetCap, lang) : "",
  ].filter(Boolean);

  return (
    <li className="rounded-2xl border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <p className="truncate text-start text-sm font-medium">{request.title}</p>
          <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium", chipClass)}>
            {chipLabel}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {/* Pause/resume is hidden once expired — the store toggle is a no-op there anyway. */}
          {!expired && (
            <Button
              variant="ghost"
              size="icon"
              aria-label={paused ? t.resumeRequest : t.pauseRequest}
              onClick={() => {
                // Fresh read at click time — if the request expired between render
                // and click, the store no-ops and we must not toast a lie.
                if (isRequestExpired(request, todayIso())) return;
                toggleRequestStatus(request.id);
                toast({ description: paused ? t.requestResumedToast : t.requestPausedToast });
              }}
            >
              {paused ? <Play className="size-4" aria-hidden /> : <Pause className="size-4" aria-hidden />}
            </Button>
          )}
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" size="icon" className="text-destructive" aria-label={t.deleteRequest}>
                <Trash2 className="size-4" aria-hidden />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t.deleteRequest}</AlertDialogTitle>
                <AlertDialogDescription>{t.deleteRequestConfirm}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t.cancel}</AlertDialogCancel>
                <AlertDialogAction
                  className="bg-destructive text-white hover:bg-destructive/90"
                  onClick={() => {
                    deleteRequest(request.id);
                    toast({ description: t.requestDeleted });
                  }}
                >
                  {t.delete}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
      {parts.length > 0 && <p className="mt-1 text-xs text-muted-foreground">{parts.join(" · ")}</p>}
      <p className="mt-1 text-xs text-muted-foreground">
        {expired
          ? t.expiredOn(formatDate(request.expiresAt, lang))
          : t.expiresOn(formatDate(request.expiresAt, lang))}
      </p>
      {request.note ? <p className="mt-2 text-xs text-muted-foreground">{request.note}</p> : null}

      {/* Match section — active & unexpired requests only. Paused → muted notice
          (explicit user choice, no matches shown). Expired → nothing (terminal,
          matching M1's pause/delete semantics). */}
      {expired ? null : paused ? (
        <p className="mt-3 border-t pt-3 text-xs text-muted-foreground">{t.matchesPaused}</p>
      ) : (
        <div className="mt-3 border-t pt-3">
          <RequestMatches
            matches={matches}
            loading={matching}
            error={matchError}
            retry={retryMatch}
            lang={lang}
            t={t}
            onOpen={onOpen}
          />
        </div>
      )}
    </li>
  );
}
