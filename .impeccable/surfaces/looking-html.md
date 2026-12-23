---
version: 1
slug: "looking-html"
primary_target: "looking.html"
related_targets: ["looking.css","looking.js","region-drawer.css","region-drawer.js"]
---

# Surface Brief: looking.html

- **Scope:** Public property-search intake page and interactive municipal neighborhood map (`looking.html`, `looking.css`, `looking.js`, `region-drawer.css`, `region-drawer.js`).
- **Mode:** persuade (public conversion + tactile geographic selection).
- **Audience:** Residential and commercial renters/buyers searching in Tel Aviv-Yafo, Bat Yam, Ramat Gan, Givatayim, and Holon on mobile and desktop (Hebrew RTL).
- **Job:** Define deal type, target neighborhoods/cities, budget, optional minimum rooms/amenities/move-in date, and contact details in under a minute so MAVO Office CRM and bot (`053-554-2002`) match and reply immediately.
- **Proof:** Canonical 5-city municipal boundaries rendered on GPU MapLibre GL, instant city/neighborhood selection synced 1:1 with exact Office CRM intake receipts, verified WhatsApp groups, zero fabricated listing counts.
- **Constraints:** Preserve MAVO brand identity (`#F8F3E9` cream, `#FFFDF8` ivory, `#1E1D1A`/`#242424` charcoal, `#C8A052`/`#7C5C1C` gold, Heebo RTL), preserve exact `/public/search-requests` payload schema, canonical geography IDs, performance/lazy-load contracts, iOS keyboard viewport discipline, and all 301 unit/contract tests.

## Direction contract

- **THESIS:** Make choosing a Tel Aviv neighborhood feel like marking an architectural city atlas right beside your search brief — refusing cluttered multi-box modal forms and flat beige pill soup.
- **OWN-WORLD:** High-contrast architectural split pairing a tactile MapLibre GL neighborhood studio (with instant day/night map switcher, gold-outlined selected polygons, floating city rail, and crisp search/zoom controls) against a warm cream (`#F8F3E9`) & ivory (`#FFFDF8`) single-rhythm intake ledger with hairline stone dividers (`#D6CBB8`), deep bronze-gold (`#7C5C1C`) focus/active states, and tabular shekel figures.
- **STORY:** Visitor immediately sees the 5-city municipal map alongside a clean deal/budget/quick-pick bar, taps neighborhoods directly on the map or quick bar with instant visual feedback, completes optional rooms/move-in/contact without leaving context, and receives an exact receipt plus WhatsApp bot (`053-554-2002`) handoff.
- **FIRST VIEWPORT:** Asymmetric RTL desktop split (1440×900): crisp minimal MAVO topbar above a 56% left MapLibre neighborhood studio (city rail + day/night toggle + interactive polygon canvas + selection counter) paired with a 44% right warm-cream intake ledger showing deal type, big tabular budget field, quick-pick neighborhood bar, and primary submit flow. On mobile (390×844): compact interactive map card / full-height map sheet toggle directly above the focused cream form with zero horizontal overflow and iOS-safe sticky actions.
- **FORM:** Architectural Split — Map Studio + Warm Cream Ledger (index 6 of 7; user steered day/night map toggle), seed:5833c2962ee336d6.
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
