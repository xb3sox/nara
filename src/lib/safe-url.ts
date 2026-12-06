/**
 * Render-time defense-in-depth for external links (#46).
 *
 * The intake/edit forms already validate tracking URLs at input time
 * (`https?://` + length cap), and offer URLs are seed-controlled — but
 * persisted data can be hand-edited via devtools or arrive from an older
 * migration. Every user-sourced external anchor is therefore guarded at
 * render too: if the stored value isn't a plain http(s) URL of sane length,
 * the link simply doesn't render (honest: no silent navigation, no
 * `javascript:` scheme ever reaching an href).
 */

const EXTERNAL_URL_RE = /^https?:\/\//i;

/** Max tracking-URL length — mirrors the order edit form's input validation. */
export const MAX_EXTERNAL_URL = 500;

/** Return the URL iff it is a plain http(s) link of sane length, else null. */
export function safeExternalUrl(url: string): string | null {
  const u = url.trim();
  if (!u || u.length > MAX_EXTERNAL_URL) return null;
  if (!EXTERNAL_URL_RE.test(u)) return null;
  return u;
}
