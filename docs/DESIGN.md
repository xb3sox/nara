# Design System — nara

## Brand
lowercase `nara` wordmark + forest dot: `nara.` — Geist (Latin), IBM Plex Sans Arabic (Arabic).

## Tokens (Tailwind / CSS vars)
| Token | Value | Use |
|---|---|---|
| `--ink` | `#191919` | text, primary buttons, active nav |
| `--ivory` | `#FAF9F6` | app background, header/footer |
| `--sand` | `#EAE5DD` | chips, image placeholder bg, panels |
| `--forest` | `#47634F` | accents, verified/saved, focus ring, badges |
| White | `#FFFFFF` | cards, sheets |

Semantic mapping: `background`=ivory, `foreground`=ink, `primary`=ink/ivory, `secondary`/`muted`=sand, `ring`=forest. Dark mode: ink-first inverted (background `#141414`, foreground sand).

No indigo/blue anywhere. Contrast: ink-on-ivory = 15.9:1 (AAA); forest-on-ivory = 6.4:1 (AA, used ≥12px).

## Type
- Display/wordmark: Geist 600, `-0.02em` tracking (Arabic: tracking 0)
- Body: Geist / IBM Plex Sans Arabic 400; prices 600
- Micro-labels (brand, sections): 11px uppercase tracking-wide (Latin only)

## Layout
- Mobile-first; bottom tab bar (4 destinations, min-h 56px, safe-area padding) below md; pill tabs in header ≥md.
- Max width 5xl; grid 2-col mobile → 3-col sm → 4-col lg; cards `aspect-[3/4]` imagery.
- Sticky footer: root `min-h-screen flex flex-col`, footer `mt-auto`.
- Sheet: bottom on mobile (92vh, rounded-t-2xl), right side panel ≥sm.

## Components (shadcn/ui + conventions)
Product card (image, brand, name, "from" price, offer count, heart), offer row (retailer, verified shield, stock, shipping, price, CTA), category chip rail (scrollable, no scrollbar), language toggle pill, empty states with icon+hint+CTA.

## Interaction rules
- 44px touch targets; heart = 36px visual on 36px hit area within card corner.
- Loading: skeletons matching final layout; errors: message + Retry button.
- Arabic RTL: `dir="rtl"` on `<html>` + logical properties (`ps-`, `pe-`, `start-`, `end-`); numbers stay Western Arabic numerals via Intl (`ar-SA-u-nu-latn` — see `src/lib/numerals.ts`, the single source of the numerals policy).

## Imagery
Editorial fashion photography style (ivory studio, soft light). All demo product images AI-generated and clearly labelled "Demo catalogue".
