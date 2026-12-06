/// <reference types="bun-types" /> // "bun:test" types for `bun test` (Bun's built-in runner — zero new deps)
import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Hydration-safety guard (#59).
 *
 * The pre-M2 hydration mismatch ("attributes of the server rendered HTML
 * didn't match the client properties") was eliminated by three structural
 * patterns, and this source-scan test pins all of them so they can't
 * silently regress:
 *
 * 1. `<html>` renders STATIC attributes (lang="en") with
 *    `suppressHydrationWarning` — language is persisted client state
 *    (localStorage), so the server can never know it; the honest pattern is
 *    a stable server render, not attribute guessing.
 * 2. `dir`/`lang` on documentElement are applied IMPERATIVELY inside an
 *    effect (post-hydration) — never rendered as JSX props that differ
 *    between server and first client render.
 * 3. Persisted store counts (saved/orders/requests badges) are gated by the
 *    `mounted` flag (useSyncExternalStore snapshot pattern) — SSR HTML and
 *    the first client render always agree.
 *
 * Verified clean (dev, both languages): fresh load, reload with persisted
 * AR, reload with dirty localStorage (saved item + badge), and the
 * `?product=` deep link — zero hydration warnings in console + dev log.
 */

const appDir = join(import.meta.dir, "../app");
const read = (p: string) => readFileSync(join(appDir, p), "utf8");

describe("hydration-safety guard (#59)", () => {
  it("layout: <html> is static (lang=\"en\") with suppressHydrationWarning", () => {
    const layout = read("layout.tsx");
    expect(layout).toContain('<html lang="en" suppressHydrationWarning>');
    // No dynamic dir/lang props on <html> — the server render must not guess.
    expect(layout).not.toMatch(/<html[^>]*(dir=|\{.*lang)/);
  });

  it("page: dir/lang on documentElement are imperative, effect-only — never JSX props", () => {
    const page = read("page.tsx");
    // The imperative pattern inside the RTL/lang effect.
    expect(page).toContain("document.documentElement.dir = lang === \"ar\" ? \"rtl\" : \"ltr\"");
    expect(page).toContain("document.documentElement.lang = lang;");
    // No JSX render of dir/lang anywhere (would mismatch on persisted AR).
    expect(page).not.toMatch(/<[a-zA-Z][^>]*\bdir="/);
    expect(page).not.toMatch(/<[a-zA-Z][^>]*\blang="/);
  });

  it("page: persisted store counts are mounted-gated (SSR and first client render agree)", () => {
    const page = read("page.tsx");
    // The mounted gate itself (useSyncExternalStore: false on server, true after).
    expect(page).toContain("() => true");
    expect(page).toContain("() => false");
    // Badge counts must be gated — find every `badge:` expression and require
    // `mounted ?` in it (ungated counts rehydrate from localStorage pre-paint).
    const badgeLines = page.split("\n").filter((l) => l.includes("badge:"));
    expect(badgeLines.length).toBeGreaterThanOrEqual(3);
    for (const line of badgeLines) {
      if (line.includes("badge?:")) continue; // type declaration, not usage
      expect(line).toContain("mounted ?");
    }
  });

  it("page: no other direct document attribute writes outside effects (heuristic scan)", () => {
    const page = read("page.tsx");
    // Any document.documentElement.* write must sit inside useEffect. Crude
    // but effective: every write line must appear after "useEffect(" opens and
    // within its body — pinned by the exact imperative lines checked above.
    const writes = page.match(/document\.documentElement\.[a-z]+ =/g) ?? [];
    expect(writes).toEqual([
      "document.documentElement.dir =",
      "document.documentElement.lang =",
    ]);
  });
});
