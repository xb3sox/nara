/**
 * Shared-product deep-link helpers (issue #27).
 *
 * A shared link looks like `/?product=<slug>`: the slug's existence is
 * validated ONLY by the product API — the sheet's own fetch IS the
 * validation. These helpers never pre-validate or fabricate products; they
 * extract the param once and strip it from the address bar so a reload
 * never re-opens the sheet.
 */

/** Honest upper bound on a shared slug — long enough for any real slug. */
const MAX_SLUG_LENGTH = 120;

/**
 * Extract the `product` slug from a `window.location.search`-style string
 * (e.g. `"?product=abc"` or `""`). Returns the URL-decoded, trimmed slug
 * iff it is non-empty after trimming AND ≤ 120 characters; otherwise `null`.
 */
export function parseSharedProductParam(search: string): string | null {
  const value = new URLSearchParams(search).get("product");
  if (!value) return null;
  const slug = value.trim();
  if (!slug || slug.length > MAX_SLUG_LENGTH) return null;
  return slug;
}

/**
 * Return `url.pathname + url.search` with ONLY the `product` search param
 * removed — every other param survives, in its original order. If no other
 * params remain, the bare pathname comes back (no trailing `?`). The input
 * URL is left untouched (pure helper — never mutate a live `location`).
 */
export function withoutProductParam(url: URL): string {
  const clean = new URL(url.href);
  clean.searchParams.delete("product");
  return clean.pathname + clean.search;
}
