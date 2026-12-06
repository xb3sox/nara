import { categories } from "@/lib/i18n";

/**
 * Server-side input validation for the catalogue API (#46).
 *
 * Golden rule: honest + stable errors. Every rejected parameter returns
 * `400 { error: "invalid_param", param }` (or `conflicting_params` when
 * mutually exclusive params are combined) — never a silent fallback to a
 * default that the caller didn't ask for. All Prisma access stays in the
 * query builder (parameterized; no raw SQL anywhere in this codebase).
 */

/** Category enum — single source of truth is the i18n category list ("" = All/absent). */
export const CATEGORY_KEYS = new Set(categories.map((c) => c.key).filter(Boolean));

/** Sort enum — mirrors the Discover sort toggle. Unknown values are rejected, not defaulted. */
export const SORT_KEYS = new Set(["featured", "price-asc", "price-desc", "offers"]);

/** Slug shape: product slugs are lowercase kebab-case (seed-controlled). */
const SLUG_RE = /^[a-z0-9-]{1,128}$/;

/** Honest bounds: search strings and slug lists are bounded so a hostile URL
 *  can't turn a cheap query into an expensive one. */
export const MAX_Q = 120;
export const MAX_SLUGS = 50;
export const MAX_TRACKING_URL = 500;

export type ParsedProductsQuery = {
  mode: "match" | "browse";
  /** browse mode only: trimmed lowercase search term ("" = no filter) */
  q: string;
  /** browse mode only: original-cased trimmed term (Arabic `contains`) */
  qRaw: string;
  /** browse mode only: category key ("" = all) */
  category: string;
  /** browse mode only: sort key */
  sort: string;
  /** browse mode only: slug filter (empty = none) */
  slugs: string[];
};

export type ApiError =
  | { status: 400; body: { error: "invalid_param"; param: string } }
  | { status: 400; body: { error: "conflicting_params"; param: string } };

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: ApiError };

const invalid = (param: string): ApiError => ({ status: 400, body: { error: "invalid_param", param } });
const conflicting = (param: string): ApiError => ({ status: 400, body: { error: "conflicting_params", param } });

/**
 * Validate `GET /api/products` params.
 *
 * Modes are mutually exclusive: `include=offers` (request matching — full
 * catalogue, no other params allowed, request data must never appear in a
 * URL) vs browse mode (`q`/`category`/`sort`/`slugs`).
 */
export function parseProductsQuery(sp: URLSearchParams): ParseResult<ParsedProductsQuery> {
  const include = sp.get("include");
  if (include !== null && include !== "offers") return { ok: false, error: invalid("include") };

  const hasQ = sp.get("q") !== null;
  const hasCategory = sp.get("category") !== null;
  const hasSort = sp.get("sort") !== null;
  const hasSlugs = sp.get("slugs") !== null;

  if (include === "offers") {
    // Matching mode scans the whole catalogue by design; any other param is
    // a caller bug (or a probe) — reject rather than silently ignore.
    for (const [ok, param] of [
      [!hasQ, "q"],
      [!hasCategory, "category"],
      [!hasSort, "sort"],
      [!hasSlugs, "slugs"],
    ] as const) {
      if (!ok) return { ok: false, error: conflicting(param) };
    }
    return { ok: true, value: { mode: "match", q: "", qRaw: "", category: "", sort: "featured", slugs: [] } };
  }

  // Browse mode.
  const qTrimmed = (sp.get("q") ?? "").trim();
  if (qTrimmed.length > MAX_Q) return { ok: false, error: invalid("q") };

  const category = sp.get("category") ?? "";
  if (category !== "" && !CATEGORY_KEYS.has(category)) return { ok: false, error: invalid("category") };

  const sort = sp.get("sort") ?? "featured";
  if (!SORT_KEYS.has(sort)) return { ok: false, error: invalid("sort") };

  const slugs = sp.get("slugs")?.split(",").filter(Boolean) ?? [];
  if (slugs.length > MAX_SLUGS) return { ok: false, error: invalid("slugs") };
  if (slugs.some((s) => !SLUG_RE.test(s))) return { ok: false, error: invalid("slugs") };

  return { ok: true, value: { mode: "browse", q: qTrimmed.toLowerCase(), qRaw: qTrimmed, category, sort, slugs } };
}

/** Validate the `[slug]` path segment — shape only; existence is a 404, not a 400. */
export function parseSlugParam(slug: string): ParseResult<string> {
  if (!SLUG_RE.test(slug)) return { ok: false, error: invalid("slug") };
  return { ok: true, value: slug };
}
