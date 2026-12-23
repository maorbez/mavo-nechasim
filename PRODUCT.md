# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary users are residential and commercial property seekers (renters and buyers) searching in Tel Aviv-Yafo, Bat Yam, Ramat Gan, Givatayim, and Holon — predominantly on mobile (iPhone Safari / WhatsApp in-app browser) and desktop web in Hebrew RTL.

## Product Purpose

MAVO Real Estate (`מבוא נכסים`, `mavorealestate.com`) provides a public catalog of verified listings and a dedicated search-request surface (`looking.html`) where seekers define what they are looking for (deal type, category, neighborhoods/cities on an interactive municipal map or quick picks, budget, optional minimum rooms, amenities, move-in date, and contact details) so the office and automated WhatsApp bot (`053-554-2002`) can match them to current and upcoming apartments.

## Positioning

Boutique Tel Aviv brokerage with direct municipal neighborhood precision across five cities, real Office CRM integration (no dead email black hole), verified WhatsApp rental communities, and immediate bot follow-up against live available inventory.

## Operating Context

- Public read-only GitHub Pages static site (`mavorealestate.com`) posting write-only JSON to `https://forms.mavorealestate.com/public/search-requests`.
- Submissions persist into Office CRM (`office_public_search_requests`, `office_crm_contacts`, `office_crm_searches`) and trigger bot WhatsApp outreach (`053-554-2002`), Telegram `"מיילר"` alerts, and the private `"לידים ושיחות"` board.
- Real-world mobile usage frequently opens `looking.html` directly from Instagram, Facebook, Yad2, or WhatsApp links in bright daylight or evening light, often one-handed with the iOS virtual keyboard open.

## Capabilities and Constraints

- Strict RTL Hebrew (`dir="rtl"`, `lang="he"`), self-hosted Heebo font, zero external CDNs or third-party tracking scripts.
- Official municipal neighborhood catalog (`neighborhood-catalog-2026-10-08.json` / simplified map geometry `neighborhood-catalog-map-2026-10-08.json`) across 5 cities (`5000` Tel Aviv-Yafo, `6200` Bat Yam, `8600` Ramat Gan, `6300` Givatayim, `6600` Holon); canonical IDs and serialization contract must remain exact.
- Lazy map/catalog loading on initial page load (performance contract enforced by `scripts/check-public.cjs` and `tests/performance-contract.test.js`).
- Strict write-only intake payload schema (`schema_version: 1`, `idempotency_key`, `contact`, `search`, `consent`, `source: 'mavo_public_search'`, honeypot `website`).
- Never invent listing counts, testimonials, prices, or unavailable capabilities; never expose internal Office CRM data or non-public keys.
- Inferred after user skipped A2/A3 in init probe: retain existing MAVO Real Estate brand commitments (cream/gold/charcoal palette, logo, Heebo typography) and prioritize immediate low-friction neighborhood selection + fast sub-minute completion.

## Brand Commitments

- Name: **מבוא נכסים** (`MAVO Real Estate`).
- Existing assets in `assets/brand/`: `symbol-header.svg`, `logo-hebrew-transparent.svg`, `mavo-skyline-cream.webp`, `mavo-skyline-night.webp`, self-hosted `Heebo` / `Heebo-core.woff2`.
- Incumbent palette across `brand.css`: warm sand/cream ground (`#F8F3E9`), warm ivory surfaces (`#FFFDF8`), charcoal ink (`#242424`), muted stone (`#6B655B` / `#C9BCA8`), architectural gold accent (`#C8A052`) and deep bronze-gold (`#7C5C1C` / `#8C6B2F`) for accessible text/controls.

## Evidence on Hand

- Municipal neighborhood polygons and label points for 5 cities (`assets/regions/neighborhood-catalog-2026-10-08.json`, simplified map layer `assets/regions/neighborhood-catalog-map-2026-10-08.json`).
- Self-hosted MapLibre GL vector styles (`assets/maps/mavo-listings-day.json`, `assets/maps/mavo-listings-night.json`) and local MapLibre bundle (`assets/maps/maplibre-gl.js`, `assets/maps/maplibre-gl.css`).
- Verified WhatsApp bot number (`053-554-2002` / `972535542002`) and office contact (`054-802-6123`).
- Absence not to fabricate: no live property counts per neighborhood inside `looking.html` (intake is write-only and static), no fake reviews or inflated market claims.

## Product Principles

- **Zero lag, zero friction:** instant first paint, GPU-smooth map interaction, and one-tap shortcuts for the most searched Tel Aviv neighborhoods and cities.
- **Map clarity over cartographic noise:** every neighborhood boundary, label, and selection state must read effortlessly on a 390px phone screen without overlapping clutter.
- **Canonical truth on every submission:** exact municipal geography IDs, exact budget in shekels, honest routing feedback, and zero silent coercion.
- **Respect the visitor's time:** optional details (rooms, move-in date, notes) stay effortless and never block quick submission.

## Accessibility & Inclusion

- Hebrew RTL reading order with safe mixed LTR numbers/shekels/phones (`tabular-nums`, proper bidi).
- Minimum 44px touch targets, visible `:focus-visible` states, keyboard navigation, `aria-live` status announcements, `prefers-reduced-motion` support, and iOS keyboard viewport safety (16px+ inputs, no viewport zoom lock).
