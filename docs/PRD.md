# PRD — nara v0.1

## Vision
Shopping that comes to you. nara helps users discover products they love, find what they need, visualize clothing, compare offers and manage purchases across connected stores.

- Market: Saudi Arabia first, GCC later. Audience: busy professionals, fashion- and value-conscious shoppers.
- Languages: Arabic RTL + English LTR. Platform: mobile-first responsive PWA.
- Model: free for shoppers → affiliate commissions → merchant services. Ranking independent of commission.

## Journey
Discover → Find → Evaluate → Try on → Save or Buy → Track → Learn.
Five destinations only: **Discover · Saved · Requests · Orders · You**. Guest browsing immediately; registration only when necessary. AI contextual, never forced.

## Shipped in this slice (Phase 00–05 partial)
- Discover: bilingual search (EN/AR names, brands, tags), category chips, price sorting, editorial feed.
- Evaluate: product sheet with per-retailer offers — price, shipping, stock, verified badge, best-offer highlight, affiliate disclosure, demo-data label, size guidance from evidence text only.
- Save: guest saves via persisted local store (heart + Saved tab + badge counts).
- Orders: manual order confirmation — guest receipt intake (retailer, date, total, note), on-device records + honest empty state + how-it-works (Phase 06 preview).
- Requests: persistent shopping requests («دوّر لي») — bilingual intake with requirements confirm step, pause/resume, 30-day on-device expiry; qualified matching against the shared catalogue (computed on-device, zero PII off-device): hard constraints only (category, brand, budget, in-stock SAR offers) — never relaxed, never auto-purchased; "why this match" evidence in EN/AR, offer freshness (live/stale) and demo labelling, external retailer handoff only.
- You: language, Shopping Memory toggle, export/delete data, privacy note. All local-only.
- Try-on: feature-flagged placeholder (disabled) until provider validated.

## Next (by phase — see ROADMAP)
- Phase 02: one authorized connector (Salla/Zid/Shopify) replacing demo catalogue.
- Phase 03: guest discovery polish, comparisons.
- Phase 04: Shopping Memory imports (receipts/shares), feedback learning.
- Phase 05: autonomous shopping requests + shared monitoring.
- Phase 06: purchase records, attribution, return reminders.
- Phase 07: virtual try-on behind flag after privacy/quality/cost validation.
- Phase 08: merchant offers / reverse shopping pilots.

## Guardrails (non-negotiable)
- No fabricated data; distinguish live / stale / unknown / demo.
- No retailer credentials or scraping of private sessions; authorized access only.
- Explicit consent for photos; deletion supported; quotas and cost caps on generation.
- Never silently relax request requirements; never auto-purchase.
