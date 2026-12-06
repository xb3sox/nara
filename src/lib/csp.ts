/**
 * Content-Security-Policy builder (#57) — pure so tests (and CI) can pin
 * every directive. The middleware (src/middleware.ts) generates a fresh
 * nonce per request, forwards it to Next via request headers (the documented
 * pattern — Next applies the nonce to its own bootstrap scripts), and sets
 * the same policy on the response.
 *
 * Honesty rules (why each directive is what it is):
 * - `script-src 'self' 'nonce-…' 'strict-dynamic'` — no `unsafe-inline`
 *   for scripts; that would be security theater. `strict-dynamic` lets
 *   nonce-bearing scripts (Next's loader) load their dependants.
 * - `'unsafe-eval'` is DEV-ONLY (React refresh / Turbopack HMR need it);
 *   it must never appear in a production policy.
 * - `style-src 'unsafe-inline'` — React sets inline `style` attributes and
 *   Tailwind/Next inject runtime styles; nonce-plumbing every style attr is
 *   not possible with React's hydration. Scripts are the dangerous vector;
 *   this is the standard, documented trade-off.
 * - `connect-src 'self'` — the zero-PII posture made executable: the app
 *   may only talk to its own origin.
 * - `frame-ancestors 'none'` + `X-Frame-Options: DENY` (config) — both,
 *   for older browsers.
 * - `form-action 'self'` — there are no form posts anywhere, and none may
 *   appear without revisiting this policy.
 * - `img-src 'self' data: blob:` — locally generated catalogue images
 *   (served same-origin), data-URI placeholders, and client-side blobs
 *   (e.g. export download previews).
 * - `worker-src 'self' blob:` — Turbopack dev workers (harmless in prod).
 * - No `upgrade-insecure-requests`: the sandbox serves over http by design;
 *   a directive that would break the app is worse than one we omit.
 */

export type CspOptions = {
  /** Per-request nonce (base64). Generated in the middleware, never cached. */
  nonce: string;
  /** Development mode relaxations (unsafe-eval for HMR). */
  isDev: boolean;
};

/** Header name on both the forwarded request (Next reads it) and the response. */
export const CSP_HEADER = "Content-Security-Policy";
/** Request header carrying the raw nonce (convention from the Next.js pattern). */
export const NONCE_HEADER = "x-nonce";

export function buildCsp({ nonce, isDev }: CspOptions): string {
  const scriptSrc = [
    "'self'",
    `'nonce-${nonce}'`,
    "'strict-dynamic'",
    // Dev-only: React refresh / Turbopack HMR evaluate code from strings.
    ...(isDev ? ["'unsafe-eval'"] : []),
  ].join(" ");

  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}
