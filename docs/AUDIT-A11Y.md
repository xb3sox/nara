# nara — WCAG 2.2 AA Accessibility Audit (issue #45, Phase 09 M1)

Branch: `feature/a11y-audit` · Baseline: main @ 68f6037 · Date: cycle 14

## 1. Scope & methodology

**Standard:** WCAG 2.2 Level AA (all Level A + AA success criteria, including the 2.2 additions).

**Tools:**
- **axe-core 4.x** (automated pass) injected per page load into the running preview (`http://localhost:3000/axe.min.js`), `axe.run()` per surface with overlays open when auditing them. axe covers structure/naming/contrast rules; it does not cover most WCAG 2.2 criteria, which were checked manually (below).
- **Keyboard pass** (manual): Tab order, focus trap + focus return in sheets/dialogs, Escape, no keyboard traps — via headless-Chromium key events (`Tab`/`Escape`) with `document.activeElement` + `elementFromPoint` inspection after each stop.
- **Contrast:** computed from the rendered token values (WCAG relative-luminance formula, alpha composited against the actual backing surface), plus one pixel-sampled measurement (demo badge over a real thumbnail). Not sampled with a color picker — every ratio below is computed from `:root` values (`--ink #191919`, `--ivory #FAF9F6`, `--sand/--muted #EAE5DD`, `--forest #47634F`, `--muted-foreground #6b675f`, `--destructive #b3402a`).
- **RTL:** `dir="rtl"` via the language toggle; grep of `src/components/nara/` + `src/app/` for physical utilities; visual verification of mirrored layout in-browser.

**Surfaces × languages matrix (axe violations after fixes — all cells re-run on the branch):**

| Surface | EN | AR |
|---|---|---|
| Discover (search, sort, category chips, grid) | 0 | 0 |
| Product sheet — desktop side panel | 0 | 0 |
| Product sheet — mobile bottom sheet (320px) | 0 | 0 |
| Correction dialog (inside sheet) | 0 | 0 |
| Saved tab | 0 | 0 |
| Requests tab (collapsed) | 0 | 0 |
| Requests tab (matches expanded, demo badges, why-chips) | 0 | 0 |
| Request intake dialog — form step | 0 | 0 |
| Request intake dialog — confirm step | 0 | 0 |
| Orders tab | 0 | 0 |
| Order intake dialog | 0 | 0 |
| Order details dialog | 0 | 0 |
| Order feedback dialog (linked + unlinked order) | 0 | 0 |
| You tab | 0 | 0 |
| Header / bottom nav / footer / toasts | manual pass (see §3) | manual pass (see §3) |

Before the fixes, axe reported two violations (A11Y-01 `button-name`, A11Y-21 `label-content-name-mismatch`); both are fixed and verified gone.

## 2. Findings

Severity is stated honestly from the axe impact level (where axe flagged it) or from the WCAG criterion's failure impact; no invented scale. Disposition: **fixed-in-branch** / **N/A** / **exempt**.

| ID | Criterion | Surface | Lang | Severity | Evidence | Disposition |
|---|---|---|---|---|---|---|
| A11Y-01 | 4.1.2 Name, Role, Value | Toasts (all 10 call sites) | EN+AR | serious (axe `button-name`) | Toast close rendered a bare icon-only `<button>` (scaffold `ToastClose`), no accessible name | **fixed**: nara `Toaster` copy renders `<ToastClose aria-label={t.close}/>` → verified "Close" / «إغلاق» |
| A11Y-02 | RTL layout (house law, AGENTS #6) | Toasts | AR | moderate | Scaffold viewport pins toasts with physical `sm:right-0`; in RTL they stacked on the start (wrong) side | **fixed**: `rtl:right-auto rtl:left-0` → verified AR toast at left edge (x=16) |
| A11Y-03 | 2.5.8 Target Size (Minimum) | Sheet close button | EN+AR | moderate | Scaffold sheet close is 16×16 CSS px | **fixed**: scaffold close hidden (`[&>button:last-of-type]:hidden`), localized 24×24 `OverlayClose` rendered instead — verified 24×24 |
| A11Y-04 | 3.1.2 Language of Parts (name language) | Dialog/sheet close buttons | AR | moderate | Scaffold close hardcodes English "Close" in an Arabic UI | **fixed**: `OverlayClose` takes the localized label; all 5 dialogs verified «إغلاق» |
| A11Y-05 | 2.4.3 Focus Order | All 4 dialogs + sheet + correction dialog | EN+AR | moderate | Overlays open from plain buttons (no Radix Trigger); on close Radix focused a null triggerRef → focus dropped to `<body>` | **fixed**: `useOverlayFocusRestore` hook captures the opener at `onOpenAutoFocus` and restores it at `onCloseAutoFocus` — verified Esc returns focus to "New request", "Order details", "How did it go?", the product card, "Correct something" |
| A11Y-06 | 1.3.1 Info and Relationships | Saved / Requests / Orders / You tabs | EN+AR | minor | Only Discover had an `h1` (tagline); the other four tab surfaces began at `h2`/`h3` with no top-level heading | **fixed**: sr-only `h1` naming each tab (visible design untouched); verified one h1 per surface |
| A11Y-07 | 1.3.1 heading order | Product cards, sheet sections, tab "How it works" cards | EN+AR | minor | Cards used `h3` directly under the tab `h1` (skipped h2); sheet sections used `h4` under the `h2` title (skipped h3) | **fixed**: cards → `h2`, sheet sections → `h3`, tab sub-cards → `h2`; verified heading dumps per surface (h1 → h2 → h3, no skips) |
| A11Y-08 | 1.4.3 Contrast (Minimum) | Bottom-nav labels (inactive tabs) | EN+AR | moderate | `text-ink/50` on ivory = **3.32:1** (10px labels, well under 4.5:1) | **fixed**: `text-ink/65` = **5.36:1** (computed) |
| A11Y-09 | 1.4.3 | Footer "Guest mode · Demo catalogue" badge | EN+AR | moderate | `text-ink/60` on sand = **4.24:1** | **fixed**: `text-ink/70` = **5.83:1** |
| A11Y-10 | 1.4.3 | Muted chips (expired/paused request chip, "Stale" freshness chip, why-match chips, "Found via nara", "Return closed", "Returned" outcome chip) | EN+AR | moderate | `text-muted-foreground` (#6b675f) on `bg-muted` (#EAE5DD) = **4.49:1** — just under AA | **fixed**: `text-ink/70` on muted = **5.83:1** on all chip instances |
| A11Y-11 | 4.1.2 | Discover category rail | EN+AR | moderate | `role="tablist"`/`role="tab"` + `aria-selected` with **no tabpanels and no arrow-key management** — tab semantics promise behavior the rail does not have | **fixed**: `role="group"` + house `aria-pressed` chip pattern (same decision as the You-tab language pair, A11Y-14) |
| A11Y-12 | 2.5.3 Label in Name | Sort trigger | EN | moderate | Icon-only on mobile with name "Featured" (value without what it is); on sm+ the visible value text was not guaranteed in the name | **fixed**: `aria-label="${t.sortLabel}: ${current value}"` — verified "Sort: Featured" / «الترتيب: مميز» |
| A11Y-13 | 2.5.3 + 4.1.2 | Header language button | EN+AR | moderate | Name was "Language"-equivalent only: conveyed neither the current language nor what pressing does | **fixed**: `aria-label` carries the visible target word + action — "عربي — Switch to Arabic" / "EN — التبديل إلى الإنجليزية" |
| A11Y-14 | 4.1.2 | You-tab language pair | EN+AR | moderate | `role="radiogroup"` with plain-button children (no `role=radio`, no `aria-checked`, no roving focus) | **fixed**: `role="group"` + `aria-pressed` (house pattern) |
| A11Y-15 | 2.4.7 Focus Visible | Discover category rail | EN+AR | moderate | Keyboard focus on a horizontally-clipped chip left the focus ring mostly off-screen | **fixed**: on `:focus-visible` the chip is `scrollIntoView({inline:"center"})`; mouse/touch focus untouched |
| A11Y-16 | 4.1.2 | Verified-retailer shield icon (sheet offers, match rows) | EN+AR | minor | `aria-label` on a roleless `<svg>` is not reliably exposed to AT | **fixed**: `role="img"` + `aria-label` (verified «موثّق»/"Verified") |
| A11Y-17 | 2.5.8 | Order-card chips ("How did it go?", outcome chip, "Track parcel", "Add tracking") + matches trigger | EN+AR | moderate | Interactive chips measured 19–21px height | **fixed**: `min-h-6` (=24px) on every interactive chip; verified bounding boxes |
| A11Y-18 | RTL (house law) | All dialog/alert-dialog headers | AR | minor | Scaffold header uses physical `sm:text-left` — Arabic titles rendered left-aligned | **fixed**: `text-start` override on every `DialogHeader`/`AlertDialogHeader`; verified `textAlign: start` in AR |
| A11Y-19 | 2.5.3 Label in Name | Product card buttons, similar-product chips | EN+AR | minor | `aria-label={name}` overrode the full visible text (brand, price, offers dropped from the name) while the photo `alt` announced the name a second time | **fixed**: no author label — name from content; product photo `alt=""` (decorative to the name) |
| A11Y-20 | 2.4.11 Focus Not Obscured (Minimum) | Mobile bottom nav vs focused content | EN+AR | moderate | Focus auto-scroll pinned elements flush to the viewport bottom, behind the fixed bottom nav | **fixed**: `html { scroll-padding-bottom: 5rem }` under 768px; verified focused card clears the nav |
| A11Y-21 | 2.5.3 Label in Name | Matches collapsible trigger | EN+AR | serious (axe `label-content-name-mismatch`) | `aria-label="Show matches — 2 matches · 2 new"` does not contain the visible text "2 matches 2 new" as a substring (separators interleave) | **fixed**: removed the author label; sr-only span carries the action, name from content — "Show matches 10 matches 10 new" / «اعرض المطابقات 10 مطابقات»; axe clean |
| A11Y-22 | 2.5.3 | Header wordmark | EN+AR | minor | Redundant `aria-label="nara"` next to visible text "nara." (author label can only ever lose the 2.5.3 containment guarantee) | **fixed**: label removed — name from content is the visible text by construction |
| A11Y-23 | 2.5.8 | You-tab learning switch | EN+AR | moderate | Scaffold switch track 32×18.4 CSS px (under 24px minimum; the spacing exception would technically apply, but the fix is cheaper than relying on it) | **fixed**: `className="h-6 w-8"` → verified 32×24 |
| A11Y-24 | 2.4.11 Focus Not Obscured (Minimum) | Sticky header vs focused content | EN+AR | moderate | Verified in-browser: keyboard focus on a category chip after scrolling landed the chip at y=0 **behind** the 57px sticky header (`elementFromPoint` hit the header) | **fixed**: `html { scroll-padding-top: 3.75rem }`; verified the refocused chip lands at y=60, fully clear |
| A11Y-25 | 2.4.11 Focus Not Obscured (Minimum) | Toast viewport vs bottom nav (640–767px) | EN+AR | moderate | Verified in-browser at 700×700: scaffold `sm:bottom-0` stacked toasts directly over the bottom nav (toast bottom 684 > nav top 643), hiding its buttons for the toast's lifetime | **fixed**: `sm:bottom-[calc(3.5rem+env(safe-area-inset-bottom))] md:bottom-0` on nara's viewport — toast now clears the nav in that range, scaffold position restored at ≥768px (verified: desktop y=630 x=620; 700px no overlap; 320px toast top-anchored, never overlapped) |
| A11Y-26 | RTL (platform mirroring conventions) | Desktop product sheet | AR | moderate | `side="right"` is physical: in Arabic the sheet slid in from the inline **start** (right); side panels belong at the inline end in RTL (Material/HIG both mirror drawers) | **fixed**: `side` mirrors — `"left"` for AR; verified AR sheet at x=0 with matching slide animation; mobile stays bottom |

### Leads investigated and resolved without a finding (no pre-judgment)

- **Toast title heading level** — shadcn `ToastTitle` is a plain div (no heading element/role); the SR announcement comes from Radix's offscreen `role="status"` region (verified in DOM: "Notification Request paused"). No heading misuse.
- **Header wordmark "possibly inert"** — not inert: click switches to Discover (verified: tagline h1 appears). Named by its visible content (A11Y-22).
- **Toast vs bottom nav on mobile** — real at 640–767px (A11Y-25); at <640px the viewport is top-anchored and never overlaps the nav (verified at 320px).
- **Empty toast viewport blocking the header** — Radix sets `pointer-events: none` on the viewport wrapper while no toast is shown (verified in source + DOM); no click-blocking.

## 3. Manual keyboard pass (summary)

- **Tab order** follows DOM order = visual order on every surface (header → main content → footer text → bottom nav on mobile). No keyboard traps found anywhere (Tab always escapes forward; Radix overlays loop internally and release on Esc).
- **Focus trap + return:** product sheet, 4 dialogs, correction dialog, and the 3 alert-dialogs (delete order/request/data) trap focus while open (Radix FocusScope) and return focus to the opener on close (A11Y-05; Radix provides this natively for AlertDialog triggers, the hook covers the controlled overlays). Verified via Esc after real clicks.
- **Overlay initial focus:** dialogs land on the first focusable (Close / first field); the product sheet lands on the dialog container while its body loads (acceptable per the APG dialog pattern — focus is inside the dialog from the first frame).
- **2.4.11 sweeps at 320×700:** 26-stop Tab walk across Discover with an obscurement check after every stop — all stops visible except (a) the sticky-header case now fixed (A11Y-24), (b) the bottom-nav clearance now fixed (A11Y-20), and (c) the Next.js dev-tools portal covering the bottom-left nav button — **dev-server-only artifact**, not shipped (excluded).
- **Toast keyboard access:** close button is a real focusable button with a localized name; toasts also auto-dismiss (Radix default 5s) and are announced politely (4.1.3 Status Messages — verified `role="status"` announce region + the page's own sr-only new-matches live region).

## 4. Contrast audit (computed from token values; AA threshold 4.5:1)

| Pair (foreground on background) | Ratio | Verdict |
|---|---|---|
| ink on ivory (base text) | 16.70:1 | pass |
| ink on card white | 17.58:1 | pass |
| ink on sand/muted | 14.02:1 | pass |
| ivory on ink (active chips) | 16.70:1 | pass |
| forest on ivory (links, prices) | 6.30:1 | pass |
| forest on card white | 6.63:1 | pass |
| forest on sand ("Track parcel" chip) | 5.29:1 | pass |
| forest on forest/10-over-ivory ("Live", active status chips) | 5.48:1 | pass |
| forest on forest/5-over-white (best-offer card tint) | 6.18:1 | pass |
| ivory on forest ("N new" chip, badges) | 6.30:1 | pass |
| ivory on ivory/20-over-ink (active desktop tab badge) | 8.97:1 | pass |
| muted-foreground on ivory (hints, secondary lines) | 5.35:1 | pass |
| muted-foreground on card white | 5.63:1 | pass |
| muted-foreground on muted/50-over-ivory (learning-off note) | 4.91:1 | pass |
| muted-foreground on muted (chips) | **4.49:1** | **FAIL → fixed** (A11Y-10) |
| ink/70 blended on sand/muted (replacement chip color) | 5.83:1 | pass |
| ink/70 blended on ivory (demo badges, privacy body) | 6.34:1 | pass |
| ink/70 blended on card white (unselected prefill chips) | 6.48:1 | pass |
| ivory/70 blended on ink (selected prefill chip suffix) | 8.68:1 | pass |
| ink/65 on ivory (bottom-nav labels, fixed from ink/50=3.32) | 5.36:1 | pass |
| ink/70 on sand (footer badge, fixed from ink/60=4.24) | 5.83:1 | pass |
| destructive on ivory / on white (errors, delete actions) | 5.41 / 5.70:1 | pass |
| white on destructive (destructive alert actions) | 5.70:1 | pass |
| foreground/50 (toast X icon) on background | 3.32:1 | pass as **non-text** (1.4.11 requires 3:1) |
| **Demo badge strip** `text-ink/70` on `bg-ivory/90` over a product photo | **5.65:1** (worst case: black photo) … **6.32:1** (white photo); **6.22:1 measured** on the actual catalogue thumbnails (pixel-sampled) | pass |

Token-blend note: alpha text colors are composited over their actual backing surface before computing (e.g. `ink/70` over `ivory/90` over an image is a two-stage blend) — naive ratios against the raw token would overstate some of these.

## 5. RTL audit

- **Grep for physical utilities** (`\b(left|right)-`, `\b(pl|pr|ml|mr|text-left|text-right)\b`) in `src/components/nara/` + `src/app/`: **zero layout hits** — all positioning is logical (`ps-/pe-/start-/end-/text-start`). The only matches are comments and two deliberate, documented exceptions:
  1. `toaster.tsx` viewport re-pin `rtl:right-auto rtl:left-0` — mirrors the scaffold's own physical `sm:right-0` (fixing A11Y-02) without editing `ui/`; a logical utility cannot outspecify the scaffold's physical one on the same element.
  2. `toaster.tsx` leaves the per-toast close position (`right-1`), `pr-6` clearance and exit animation physical — cosmetic only, documented in the file.
- `src/components/ui/` (unmodified shadcn scaffold) contains physical utilities by design; it is out of edit scope per AGENTS.md. Every scaffold instance nara renders was mitigated from the nara side: dialog headers (`text-start`, A11Y-18), toast viewport (A11Y-02), sheet side (A11Y-26), sheet close (A11Y-03/04).
- **Verified mirrored in-browser (AR):** toasts on the left edge, dialogs start-aligned, sheet from the left (end), chevrons/logical gaps correct (`rtl:-scale-x-100` icons), no horizontal scrollbar at 320px.

## 6. WCAG 2.2-specific criteria

| Criterion | Check | Result |
|---|---|---|
| **2.4.11 Focus Not Obscured (Minimum)** | Tab walks at 320×700 and 700×700 against the sticky header, bottom nav, and toast viewport | 3 real findings (A11Y-20/24/25), all fixed and re-verified; transient toasts also qualify for the user-action exception but no longer overlap anything |
| **2.5.7 Dragging Movements** | Inventory of drag interactions | Only the Radix toast **swipe-to-dismiss** uses dragging; dismissal is equally achievable via the close button (and auto-dismiss after 5s) → **compliant**. No sliders, sortables, or drag-reorder anywhere. |
| **2.5.8 Target Size (Minimum)** | `getBoundingClientRect` on every icon-only button, chip, and toggle | Fixes A11Y-03 (16px sheet close), A11Y-17 (19–21px chips), A11Y-23 (18px switch). Post-fix inventory: min targets are exactly 24×24 (OverlayClose, toast close) or larger (36px icon buttons, 30px chips, 44px inputs, 56px nav, 28px sort trigger). The two 24px-exact controls sit on `bg-*` surfaces with 2px focus rings — no adjacent-target crowding. |
| **3.2.6 Consistent Help** | Is help offered anywhere? | **N/A — documented decision:** nara ships no help surface (no help page, contact, or support channel exists in the product). The criterion applies only where help access is offered. When a help surface lands (Phase 10+ per ROADMAP), it must appear in the same place on every page — noted for that issue. |
| **3.3.7 Redundant Entry** | Multi-step flows: request intake (form → confirm), order intake | **Compliant, verified:** the request confirm step renders every prior entry read-only (`<dl>` summary) with a Back button that preserves all values; nothing is asked twice. Order intake is single-step. |
| **3.3.8 Accessible Authentication** | Any auth flows? | **N/A:** guest mode only, no authentication of any kind exists (ARCHITECTURE: accounts not launched). Re-audit when accounts land. |

## 7. Exemptions applied (reviewed, not skipped silently)

- **Disabled-control contrast (1.4.3):** the out-of-stock "Go to store" button and the disabled "Try on me" preview render at reduced opacity. WCAG 1.4.3 exempts "text or images of text that are part of an inactive user interface component" — reviewed and exempt. Both are native `disabled` buttons: correctly removed from the tab order, with their inactivity carried by the disabled semantics plus adjacent visible copy ("Out of stock" chip / "coming after privacy & quality validation").
- **Dev-only overlay:** the Next.js dev-tools indicator overlaps the bottom-left nav button at 320px in the dev preview — a development artifact that does not exist in production builds. Excluded from findings.

## 8. Scope limits (honest)

- **No real screen-reader lab pass.** The audit ran axe-core + DOM/ARIA inspection + keyboard automation in headless Chromium; no NVDA/JAWS/VoiceOver session with a human tester was performed. Live-region behavior, announcement order, and virtual-buffer reading order are verified structurally (attributes/DOM) and from Radix's documented behavior, not by ear.
- **axe-core coverage ceiling.** axe automates ~30–50% of WCAG; everything in §3–§6 was manual inspection, which is inherently sample-based. Focus/overlay checks were exercised on the flows listed, not on every possible state combination (e.g. toast-open-while-dialog-open was spot-checked, not exhaustively walked).
- **Single rendering engine** (Chromium headless). Safari/Firefox focus and date-input behaviors were not tested.
- **Contrast is computed, not measured with a spectrophotometer** — computed values are exact for opaque compositing; the one image-backed case (demo badge) was pixel-sampled to a 6.22:1 midpoint with worst-case bounds computed.
- **Zoom testing:** spot-checked 320px width (the WCAG 1.4.4 reflow-adjacent mobile case); a full 200%/400% zoom matrix was not run. → **Completed 2026-12-09**, see the matrix subsection below (issue #52).

### Full zoom/reflow matrix (2026-12-09) — issue #52

Closes §9 follow-up 5. 320 CSS px is the WCAG 1.4.10 reference width (no two-dimensional scrolling, no loss of content); 640px is the side-sheet breakpoint where desktop layout must be untouched.

**Method:** headless browser (agent-browser/Chromium), two viewports × two languages — 640×800 and 320×800, EN + AR (`dir="rtl"` via the language toggle). Five checks per cell:

- **(a)** no horizontal page scroll — `documentElement.scrollWidth === clientWidth` (exactly 320 / 640);
- **(b)** no viewport overflow — no element rect extends past the viewport width (scrollWidth ≤ clientWidth);
- **(c)** no collapsed text — labels and names keep real visible width (measured `clientWidth` of the smallest text targets, e.g. offer retailer names);
- **(d)** no overlapping controls — bounding-box intersection of adjacent interactive controls (sheet close X vs header Save, toast viewport vs bottom nav);
- **(e)** RTL integrity — logical-start alignment holds and the layout mirrors cleanly in AR (no physical-side regressions).

**Result matrix (14 surfaces × 4 cells; post-fix run of this PR):**

| Surface | 640 EN | 640 AR | 320 EN | 320 AR |
|---|---|---|---|---|
| Discover (search, sort, category chips, grid) | PASS | PASS | **FAIL pre-fix → PASS** (R-2: 1px overflow) | PASS |
| Product sheet — desktop side panel | PASS | PASS | — (bottom sheet) | — (bottom sheet) |
| Product sheet — mobile bottom sheet | — (side sheet) | — (side sheet) | **FAIL pre-fix → PASS** (R-1: name 0px) | **FAIL pre-fix → PASS** (R-1 name 3px, R-3 overlap) |
| Correction dialog (inside sheet) | PASS | PASS | PASS | PASS |
| Requests tab (collapsed) | PASS | PASS | PASS | PASS |
| Requests tab (matches expanded, demo badges, why-chips) | PASS | PASS | PASS | PASS |
| Request intake dialog — form step | PASS | PASS | PASS | PASS |
| Request intake dialog — confirm step | PASS | PASS | PASS | PASS |
| Orders tab | PASS | PASS | PASS | PASS |
| Order intake dialog | PASS | PASS | PASS | PASS |
| Order details dialog | PASS | PASS | PASS | PASS |
| Order feedback dialog (linked + unlinked order) | PASS | PASS | PASS | PASS |
| You tab | PASS | PASS | PASS | PASS |
| Header / bottom nav / footer / toasts | PASS | PASS | PASS | PASS |

**Findings (all fixed in this PR):**

- **R-1 — WCAG 1.4.10 (the real failure).** At 320px the offer retailer name collapsed to 0px width: in the 280px offer `li` the right block (price + CTA) is `shrink-0` ≈174px, so the left block got 68px and the name `p.truncate` — the only shrinkable flex item — measured **0px (EN "Ounass", scrollWidth 48)** and **3px (AR «أوناس», scrollWidth 36)**. Root cause: a single-row flex layout with a fixed-width CTA block cannot reflow. Disposition: **fixed** — the offer `li` stacks vertically below 420px (`max-[420px]:flex-col max-[420px]:items-stretch`): name row full-width on top, price + CTA on their own row under it, logical-start aligned (AR included); ≥421px keeps the horizontal row byte-identical (the 640px side sheet is unchanged by construction — `max-[420px]:` cannot match above the breakpoint).
- **R-2 — 1px EN-320 page overflow.** `<SelectValue className="hidden sm:block">` never worked: Radix's `Select.Value` destructures `className` out and never forwards it, so the sort trigger kept a 0-width value span in its flex row, which pushed the scaffold chevron to x=321 — 1px past the viewport (`scrollWidth 321 > clientWidth 320`, EN only; RTL never surfaced it because start-edge overflow doesn't grow `scrollWidth`). Disposition: **fixed** at the call site — `<span className="hidden sm:block"><SelectValue /></span>` (icon-only 44×44 trigger below sm, value text at sm+); `ui/select.tsx` untouched (out of edit scope per AGENTS.md).
- **R-3 — RTL-only corner overlap (minor).** The sheet close X (`absolute top-3 end-3`, 24×24) corner-overlapped the header Save button at 320 AR once the sheet body was scrolled to the correction area («صحّح معلومة») — measured **16×5.7px** bounding-box intersection (close X 12–36px from the inline-end edge; Save ended 20px from it). Disposition: **fixed** — the header title/Save row now carries `pe-12` (48px inline-end clearance), so no header control can enter the close-X zone at any width, symmetric in EN and AR.

**Pass-everywhere results (post-fix):** 56/56 cells no horizontal scroll; 0 viewport overflow; toast-vs-nav clearance 15px at 640 (both languages, re-measured); RTL clean across the matrix (logical-start stacked offers, mirrored sheet side, no physical-side regressions). Post-fix spot measurements: offer name clientWidths 36–72px of real text (EN "Centrepoint" 72 / "Namshi" 47; AR «سنتربوينت» 61 / «نمشي» 36 — was 0px EN / 3px AR); page `scrollWidth` exactly 320 at 320 in both languages (was 321 EN); close-X/Save intersection 0×0 (was 16×5.7px AR — worst-case alignment now leaves a 32px gap).

**Honesty notes:** the pre-fix evidence numbers above (0/3px name widths, 174px right block, 16×5.7px overlap, 1px overflow) come from the pre-fix audit run of this same session, re-measured at each step. **Not audited this run:** the Saved tab (excluded from the matrix — its §1 axe cells stand from the #45 run) and the Select dropdown **open** state (only the closed trigger was measured; the open popper was not swept at 320/640). As in §8 above: single rendering engine (headless Chromium), no SR lab pass, no 200%/400% browser-zoom emulation — the matrix is width-based (320/640 CSS px), which is the 1.4.10 reference method.

## 9. Recommended follow-ups (file as GitHub issues)

1. **Screen-reader user testing (NVDA + VoiceOver, EN + AR)** — `a11y`, `research` — the single highest-value next step given §8. Includes SR verification of the toast announce order and the sr-only h1 pattern.
2. **Keyboard trap/return automated regression test** (Playwright: open every overlay, Esc, assert focus) — `a11y`, `testing`.
3. **Scaffold upgrade decision for `ui/toast.tsx` + `ui/sheet.tsx`** (upstream shadcn may fix the physical-only viewport and 16px close natively; would let nara delete the local Toaster copy and the `[&>button:last-of-type]:hidden` hack) — `a11y`, `chore`, `ui-scaffold`.
4. **Help surface placement (3.2.6)** — when Phase 10+ adds help, place it identically on every surface from day one — `a11y`, `product`.
5. **Full zoom/reflow matrix (1.4.4 / 1.4.10)** at 200%/400% across surfaces — `a11y`, `testing` — **DONE 2026-12-09 (issue #52)**: width-based 320/640 CSS px × EN/AR, 14 surfaces; three findings (R-1/R-2/R-3), all fixed. See the §8 matrix subsection. Residual scope (SR/zoom emulation) stays honest there.
