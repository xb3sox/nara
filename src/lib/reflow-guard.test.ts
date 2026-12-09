/// <reference types="bun-types" /> // "bun:test" types for `bun test` (Bun's built-in runner — zero new deps)
import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Reflow guard (#52 — full zoom/reflow matrix, AUDIT-A11Y §8; WCAG 1.4.10).
 *
 * The pre-fix audit run (headless browser, 640×800 + 320×800, EN + AR)
 * surfaced three reflow failures at 320px. All three are fixed in this PR,
 * and this source-scan test pins each fix so it can't silently regress:
 *
 * 1. R-1 (WCAG 1.4.10 — the real failure): at 320px the offer retailer name
 *    collapsed to 0px width (right block `shrink-0` ≈174px in a 280px row;
 *    the name `p.truncate` was the only shrinkable item and ended up 0–3px).
 *    Fix: the offer `li` stacks vertically below 420px — name row on top at
 *    full width, price + CTA under it, logical-start aligned — while ≥421px
 *    keeps the horizontal row byte-identical (the 640px side sheet must
 *    never stack: `max-[420px]:` cannot match above the breakpoint).
 * 2. R-2 (1px EN-320 page overflow): `<SelectValue className="…">` never
 *    worked — Radix's Value destructures `className` out and never forwards
 *    it, so a 0-width value span stayed in the trigger's flex row and pushed
 *    the chevron 1px past the viewport. Fix: a real wrapper span
 *    `<span className="hidden sm:block"><SelectValue /></span>` (icon-only
 *    trigger below sm, value text at sm+). `ui/select.tsx` is never touched
 *    (out of edit scope per AGENTS.md).
 * 3. R-3 (RTL corner overlap): the sheet close X (`absolute top-3 end-3`,
 *    24×24 ≈ 12–36px from the inline-end edge) could overlap the header Save
 *    button when the sheet body was scrolled (AR 320: 16×5.7px measured).
 *    Fix: the header title/Save row carries `pe-12` (48px), so no header
 *    control ever enters the close-X zone — symmetric in EN and AR.
 */

const naraDir = join(import.meta.dir, "../components/nara");
const read = (p: string) => readFileSync(join(naraDir, p), "utf8");

describe("reflow guard (#52 — WCAG 1.4.10 / audit §8 matrix)", () => {
  it("product-sheet: offer row stacks at ≤420px (name over price, full-width blocks)", () => {
    const sheet = read("product-sheet.tsx");
    // The exact offer-li class string: the horizontal row at ≥421px with the
    // narrow-stack variants appended — stacking only ever applies below 420px.
    expect(sheet).toContain(
      '"flex items-center justify-between gap-3 rounded-xl border p-3 max-[420px]:flex-col max-[420px]:items-stretch"'
    );
    // The two variants individually, so a failure names the missing one.
    expect(sheet).toContain("max-[420px]:flex-col");
    expect(sheet).toContain("max-[420px]:items-stretch");
    // The stack must live on the offer li (the cn() call inside the offers
    // map), not on some unrelated element that happens to reuse the string.
    expect(sheet).toMatch(
      /className=\{cn\(\s*\/\* #52 R-1[\s\S]*?max-\[420px\]:flex-col max-\[420px\]:items-stretch"/
    );
  });

  it("discover-tab: sort value is wrapped in a real hidden-below-sm span (no dropped className)", () => {
    const tab = read("discover-tab.tsx");
    // The antipattern: SelectValue (Radix Value) destructures className out
    // and never forwards it — any className on it is silently dropped.
    expect(tab).not.toContain("SelectValue className=");
    // The fix: the responsive class lives on a plain DOM span we control.
    expect(tab).toMatch(/<span className="hidden sm:block">\s*<SelectValue \/>\s*<\/span>/);
  });

  it("product-sheet: header title/Save row clears the close-X zone (pe-12)", () => {
    const sheet = read("product-sheet.tsx");
    // The header row that holds justify-between title + Save must reserve
    // 48px of inline-end padding so it can never scroll under the 24×24
    // OverlayClose parked at top-3 end-3.
    expect(sheet).toContain('className="flex items-start justify-between gap-3 pe-12"');
  });
});
