"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { todayIso } from "@/lib/dates";
import { isRequestExpired, useNara } from "@/lib/store";
import type { MatchProduct } from "@/lib/catalogue";
import { matchRequest, type RequestMatch } from "@/lib/matching";

/** Shared request→catalogue matching, lifted verbatim from RequestsTab so the
 *  page-level tab badge can compute unseen matches while the user is on any
 *  tab (the badge must inform BEFORE the user visits Requests — visiting is
 *  what clears it). Both consumers call this hook; TanStack Query dedupes the
 *  fetch by the single `["match-catalogue"]` key → one fetch, one source of
 *  truth. Page-level mounting also loads the catalogue on app start whenever
 *  active requests exist.
 *
 *  Matches are derived state (request × public catalogue at render time) —
 *  never stored, never ranked by affinity, never gated by the learning toggle.
 *  The catalogue fetch is public data with ZERO request data in the URL —
 *  requests never leave this device. */
export function useRequestMatches() {
  const requests = useNara((s) => s.requests);
  const today = todayIso(); // render-time clock read — NEVER a memo dep
  const hasActiveRequests = requests.some((r) => r.status === "active" && !isRequestExpired(r, today));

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

  // Keyed by request id. Expiry is NOT re-checked here on purpose: each card
  // (and the page badge) derives `expired` from a fresh `today` at render time
  // and hides/excludes the match section for expired requests — the map is a
  // conservative superset and display gating stays exact (expiry is derived
  // truth, never stored). Pure deps only — the memo never touches the clock.
  const matchesById = useMemo(() => {
    if (!catalogue) return new Map<string, RequestMatch[]>();
    return new Map(
      requests
        .filter((r) => r.status === "active")
        .map((r) => [r.id, matchRequest(r, catalogue)] as const)
    );
  }, [requests, catalogue]);

  return {
    matchesById,
    matching: isPending && hasActiveRequests,
    isError,
    refetch,
  };
}
