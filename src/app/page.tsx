"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { ClipboardList, Compass, Heart, Package, UserRound, Languages } from "lucide-react";
import { cn } from "@/lib/utils";
import { dict, type Lang } from "@/lib/i18n";
import { todayIso } from "@/lib/dates";
import { isRequestExpired, useNara } from "@/lib/store";
import { unseenMatchSlugs } from "@/lib/matching";
import { useIsMobile } from "@/hooks/use-mobile";
import { useRequestMatches } from "@/hooks/use-request-matches";
import { parseSharedProductParam, withoutProductParam } from "@/lib/deeplink";
import { DiscoverTab } from "@/components/nara/discover-tab";
import { ProductSheet } from "@/components/nara/product-sheet";
import { SavedTab } from "@/components/nara/saved-tab";
import { RequestsTab } from "@/components/nara/requests-tab";
import { OrdersTab } from "@/components/nara/orders-tab";
import { YouTab } from "@/components/nara/you-tab";

type Tab = "discover" | "saved" | "requests" | "orders" | "you";

export default function NaraApp() {
  const lang = useNara((s) => s.lang);
  const setLang = useNara((s) => s.setLang);
  const savedCount = useNara((s) => s.saved.length);
  const ordersCount = useNara((s) => s.orders.length);
  const requests = useNara((s) => s.requests);
  const t = dict[lang];
  const isMobile = useIsMobile();

  // Unseen matches across active, unexpired requests — the honest "new match"
  // signal (identity-based: current qualified slugs minus what the user has
  // actually seen). Computed at render time off the shared match hook — plain
  // code, no memo; unknown (loading/error/no catalogue) simply contributes 0.
  // Never fabricated: the badge can't exceed the real match set.
  const { matchesById } = useRequestMatches();
  const today = todayIso();
  const unseenMatches = requests.reduce(
    (sum, r) =>
      r.status === "active" && !isRequestExpired(r, today)
        ? sum + unseenMatchSlugs(matchesById.get(r.id) ?? [], r.seenSlugs).length
        : sum,
    0
  );

  const [tab, setTab] = useState<Tab>("discover");
  const [openSlug, setOpenSlug] = useState<string | null>(null);
  // True only when the sheet was opened by a shared link — the one flag the
  // save prompt inside the sheet keys off. Manual opens always leave it false.
  const [viaShare, setViaShare] = useState(false);

  // Persisted counts (saved/orders/requests) rehydrate after mount — suppress badges until then
  // so SSR HTML and the first client render always agree (no hydration mismatch).
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  // Shared-product deep link (issue #27): `/?product=<slug>` opens that
  // product's sheet once on mount. The param is stripped via replaceState so
  // a reload never re-opens the sheet (one-shot). Runs client-side only, so
  // SSR renders nothing extra (no hydration risk). No useSearchParams on
  // purpose — it would force the page out of static rendering.
  useEffect(() => {
    const slug = parseSharedProductParam(window.location.search);
    if (slug) {
      setOpenSlug(slug);
      setViaShare(true);
      window.history.replaceState(null, "", withoutProductParam(new URL(window.location.href)));
    }
  }, []);

  // Manual opens (tabs, similar items) never show the share hint — only the
  // deep-link effect above sets viaShare true.
  const openProduct = (slug: string) => {
    setOpenSlug(slug);
    setViaShare(false);
  };

  // RTL / lang on <html>
  useEffect(() => {
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.documentElement.lang = lang;
  }, [lang]);

  const tabs: { key: Tab; label: string; icon: typeof Compass; badge?: number }[] = [
    { key: "discover", label: t.discover, icon: Compass },
    { key: "saved", label: t.savedTab, icon: Heart, badge: mounted ? savedCount : 0 },
    // Badge = UNSEEN MATCH count (not the active-request count — that stays
    // visible in-tab via requestsCount). Appears only when something real
    // happened; clears when the user actually views the matches.
    { key: "requests", label: t.requests, icon: ClipboardList, badge: mounted ? unseenMatches : 0 },
    { key: "orders", label: t.orders, icon: Package, badge: mounted ? ordersCount : 0 },
    { key: "you", label: t.you, icon: UserRound },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* header */}
      <header className="sticky top-0 z-40 border-b border-border/70 bg-ivory/90 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-4">
          {/* Polite live region — the calm, text-only announcement of unseen
              matches (mounted-gated so SSR and first client render agree on "").
              Content changes announce once per change; clearing announces
              nothing. The mobile badge has no text label, so this carries the
              meaning for screen-reader users. */}
          <span role="status" className="sr-only">
            {mounted && unseenMatches > 0 ? t.newMatchesAnnouncement(unseenMatches) : ""}
          </span>
          {/* Wordmark = "go to Discover" (a11y #45): no aria-label — the
              content name IS the visible label ("nara."), so WCAG 2.5.3 Label
              in Name holds by construction. */}
          <button
            type="button"
            onClick={() => setTab("discover")}
            className="nara-wordmark text-xl"
          >
            nara<span className="text-forest">.</span>
          </button>

          {/* desktop tabs */}
          <nav aria-label="primary" className="hidden gap-1 md:flex">
            {tabs.map((tb) => (
              <button
                key={tb.key}
                onClick={() => setTab(tb.key)}
                // "true", not "page" (a11y #45): tabs are client state, not
                // routes (ADR-003) — announcing a page change would be a lie.
                aria-current={tab === tb.key ? "true" : undefined}
                className={cn(
                  "flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm transition-colors",
                  tab === tb.key ? "bg-ink text-ivory" : "text-ink/70 hover:bg-sand"
                )}
              >
                <tb.icon className="size-4" aria-hidden />
                {tb.label}
                {!!tb.badge && (
                  <span className={cn(
                    "rounded-full px-1.5 text-[10px] font-semibold",
                    tab === tb.key ? "bg-ivory/20" : "bg-sand text-ink"
                  )}>
                    {tb.badge}
                  </span>
                )}
              </button>
            ))}
          </nav>

          {/* Language toggle (a11y #45): the accessible name carries the visible
              target-language word (WCAG 2.5.3 Label in Name) AND the action —
              a bare "Language" name conveyed neither the current state nor
              what pressing the button does. */}
          <button
            type="button"
            onClick={() => setLang(lang === "en" ? "ar" : "en")}
            aria-label={lang === "en" ? `عربي — ${t.switchToArabic}` : `EN — ${t.switchToEnglish}`}
            className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-medium text-ink/80 transition-colors hover:border-ink/40"
          >
            <Languages className="size-3.5" aria-hidden />
            {lang === "en" ? "عربي" : "EN"}
          </button>
        </div>
      </header>

      {/* main */}
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-4 md:pb-8">
        {tab === "discover" && (
          <>
            {/* The app's one visible top-level heading (a11y #45, WCAG 1.3.1) —
                every other heading on this surface descends from it. */}
            <h1 className="mb-4 text-balance text-2xl font-semibold leading-tight tracking-tight md:text-3xl">
              {t.tagline}
            </h1>
            <DiscoverTab lang={lang} t={t} onOpen={openProduct} />
          </>
        )}
        {tab === "saved" && (
          <SavedTab lang={lang} t={t} onOpen={openProduct} goDiscover={() => setTab("discover")} />
        )}
        {tab === "requests" && (
          <RequestsTab lang={lang} t={t} goDiscover={() => setTab("discover")} onOpen={openProduct} />
        )}
        {tab === "orders" && (
          <OrdersTab lang={lang} t={t} goDiscover={() => setTab("discover")} onOpen={openProduct} />
        )}
        {tab === "you" && <YouTab t={t} />}
      </main>

      {/* footer */}
      <footer className="mt-auto border-t border-border/70 bg-ivory pb-20 pt-5 md:pb-5">
        <div className="mx-auto flex w-full max-w-5xl flex-col items-center gap-2 px-4 text-center">
          <span className="nara-wordmark text-sm">
            nara<span className="text-forest">.</span>
          </span>
          <p className="max-w-lg text-[11px] leading-relaxed text-muted-foreground">{t.footer}</p>
          {/* ink/70 on sand = 5.8:1 (a11y #45) — ink/60 was 4.26:1, under the
              4.5:1 AA threshold for normal text. */}
          <span className="rounded-full bg-sand px-2.5 py-0.5 text-[10px] font-medium text-ink/70">
            {t.guest} · {t.demoBadge}
          </span>
        </div>
      </footer>

      {/* mobile bottom nav */}
      <nav
        aria-label="primary mobile"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border/70 bg-ivory/95 backdrop-blur md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="grid grid-cols-5">
          {tabs.map((tb) => (
            <button
              key={tb.key}
              onClick={() => setTab(tb.key)}
              aria-current={tab === tb.key ? "true" : undefined}
              className={cn(
                // ink/65 on ivory = 5.3:1 (a11y #45) — ink/50 was 3.3:1,
                // under the 4.5:1 AA threshold for the 10px labels.
                "flex min-h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors",
                tab === tb.key ? "text-forest" : "text-ink/65"
              )}
            >
              <span className="relative">
                <tb.icon className={cn("size-5", tab === tb.key && "fill-forest/15")} aria-hidden />
                {!!tb.badge && (
                  <span className="absolute -top-1 -end-1.5 grid size-4 place-items-center rounded-full bg-forest text-[9px] font-bold text-ivory">
                    {tb.badge}
                  </span>
                )}
              </span>
              {tb.label}
            </button>
          ))}
        </div>
      </nav>

      {/* product sheet */}
      <ProductSheet
        open={!!openSlug}
        slug={openSlug}
        lang={lang}
        t={t}
        isMobile={isMobile}
        viaShare={viaShare}
        onClose={() => {
          setOpenSlug(null);
          setViaShare(false);
        }}
        onOpen={openProduct}
      />
    </div>
  );
}
