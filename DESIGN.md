---
name: "MAVO Real Estate (מבוא נכסים)"
description: "Warm architectural cream, charcoal, and bronze-gold RTL design system for MAVO Real Estate's public catalog and regional atlas intake."
colors:
  architectural-gold: "#C8A052"
  gold-hover: "#D7B46D"
  gold-soft: "#F4E8CF"
  bronze-deep: "#7C5C1C"
  bronze-warm: "#8C6B2F"
  bronze-ink: "#4F3910"
  atlas-night-canvas: "#151821"
  atlas-night-surface: "#1D2230"
  atlas-night-sea: "#0C1320"
  atlas-day-canvas: "#EFE7D8"
  atlas-day-sea: "#D4E0E7"
  amenity-emerald: "#087740"
  terracotta-danger: "#8E3623"
  terracotta-danger-bg: "#FDF2EE"
  limestone-cream: "#F8F3E9"
  warm-ivory: "#FFFDF8"
  woven-sand: "#EDE5D7"
  hairline-parchment: "#DFD5C3"
  warm-stone: "#C8BBA5"
  muted-stone: "#645E54"
  charcoal-ink: "#242424"
  charcoal-hover: "#38332B"
  obsidian-footer: "#1D1D1B"
  parchment-on-dark: "#D4CDBF"
typography:
  display:
    fontFamily: "Heebo, 'Heebo Fallback', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "clamp(48px, min(5.5vw, 8svh), 80px)"
    fontWeight: 800
    lineHeight: 1.08
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Heebo, 'Heebo Fallback', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "clamp(1.75rem, 2.5vw, 2.3rem)"
    fontWeight: 800
    lineHeight: 1.14
    letterSpacing: "-0.03em"
  title:
    fontFamily: "Heebo, 'Heebo Fallback', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  figure:
    fontFamily: "Heebo, 'Heebo Fallback', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "1.35rem"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "-0.01em"
    fontFeature: '"tnum" 1'
  body:
    fontFamily: "Heebo, 'Heebo Fallback', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: "0em"
  label:
    fontFamily: "Heebo, 'Heebo Fallback', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "0.875rem"
    fontWeight: 700
    lineHeight: 1.35
    letterSpacing: "0em"
  caption:
    fontFamily: "Heebo, 'Heebo Fallback', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "0.78rem"
    fontWeight: 500
    lineHeight: 1.45
    letterSpacing: "0em"
rounded:
  xs: "7px"
  sm: "10px"
  md: "12px"
  lg: "14px"
  xl: "18px"
  pill: "999px"
spacing:
  2xs: "4px"
  xs: "6px"
  sm: "8px"
  md: "12px"
  base: "16px"
  lg: "20px"
  xl: "24px"
  2xl: "48px"
components:
  button-primary:
    backgroundColor: "{colors.charcoal-ink}"
    textColor: "{colors.limestone-cream}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "12px 22px"
    height: "52px"
  button-primary-hover:
    backgroundColor: "{colors.charcoal-hover}"
    textColor: "{colors.limestone-cream}"
  button-catalog-primary:
    backgroundColor: "{colors.architectural-gold}"
    textColor: "{colors.charcoal-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "12px 24px"
    height: "50px"
  button-catalog-primary-hover:
    backgroundColor: "{colors.gold-hover}"
    textColor: "{colors.charcoal-ink}"
  button-secondary:
    backgroundColor: "{colors.warm-ivory}"
    textColor: "{colors.charcoal-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "12px 22px"
    height: "52px"
  button-secondary-hover:
    backgroundColor: "{colors.woven-sand}"
    textColor: "{colors.charcoal-ink}"
  input-field:
    backgroundColor: "{colors.warm-ivory}"
    textColor: "{colors.charcoal-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "10px 14px"
    height: "48px"
  input-budget:
    backgroundColor: "{colors.warm-ivory}"
    textColor: "{colors.charcoal-ink}"
    typography: "{typography.figure}"
    rounded: "{rounded.sm}"
    padding: "10px 14px"
    height: "54px"
  segmented-switcher:
    backgroundColor: "{colors.woven-sand}"
    textColor: "{colors.charcoal-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "4px"
    height: "52px"
  segmented-switcher-active:
    backgroundColor: "{colors.charcoal-ink}"
    textColor: "{colors.limestone-cream}"
  quick-region-pill:
    backgroundColor: "{colors.warm-ivory}"
    textColor: "{colors.charcoal-ink}"
    typography: "{typography.caption}"
    rounded: "{rounded.pill}"
    padding: "6px 12px"
    height: "36px"
  quick-region-pill-active:
    backgroundColor: "{colors.charcoal-ink}"
    textColor: "{colors.limestone-cream}"
  region-chip:
    backgroundColor: "{colors.gold-soft}"
    textColor: "{colors.bronze-ink}"
    typography: "{typography.caption}"
    rounded: "{rounded.pill}"
    padding: "5px 11px"
    height: "34px"
  property-card:
    backgroundColor: "{colors.warm-ivory}"
    textColor: "{colors.charcoal-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "18px"
  topbar-intake:
    backgroundColor: "{colors.limestone-cream}"
    textColor: "{colors.charcoal-ink}"
    typography: "{typography.title}"
    padding: "0 36px"
    height: "64px"
  atlas-studio:
    backgroundColor: "{colors.atlas-night-canvas}"
    textColor: "{colors.limestone-cream}"
    typography: "{typography.label}"
    padding: "14px 20px"
  atlas-studio-day:
    backgroundColor: "{colors.atlas-day-canvas}"
    textColor: "{colors.charcoal-ink}"
  region-drawer:
    backgroundColor: "{colors.limestone-cream}"
    textColor: "{colors.charcoal-ink}"
    typography: "{typography.body}"
    width: "860px"
---

# Design System: MAVO Real Estate (מבוא נכסים)

## Overview

**Creative North Star: "The Tel Aviv Architectural Atlas"**

MAVO Real Estate pairs the warmth of Tel Aviv limestone and parchment ledgers with the precision of an architectural city atlas. Across the public property catalog and the asymmetric search-intake split, surfaces remain calm, hairline-ruled, and scannable in Hebrew RTL—letting real neighborhood boundaries, property photography, and tabular shekel figures carry visual authority instead of decorative chrome.

The system operates in two complementary registers: a sunlit Limestone Cream (`#F8F3E9`) and Warm Ivory (`#FFFDF8`) workspace anchored by Charcoal Ink (`#242424`) and Deep Bronze (`#7C5C1C`), contrasted against a dark-navy and charcoal cartographic register (`#151821` / `#242424`) accented in Architectural Gold (`#C8A052`). On the search-intake page (`looking.html`), the shipped desktop layout lands as a 45% right-hand cream intake ledger beside a sticky 55% left-hand projected SVG municipal atlas with a Morning/Night switcher, handing off to the lazy-loaded GPU MapLibre GL region drawer for full 5-city, 150-zone pan and zoom—balancing immediate first paint with full vector cartography.

Confirmed visual rejections are enforced across shipped surfaces: no legacy bright blue (`#1565C0`) or emerald (`#10b981`) portal styling, no stacked drop-shadow card boxes around form bands, no `backdrop-filter` blur over WebGL map canvases, no enclosing tiles or animated glows behind brand marks, and no fabricated listing counts or decorative eyebrow tags.

**Key Characteristics:**
- Limestone-cream (`#F8F3E9`) ground with warm ivory (`#FFFDF8`) interactive surfaces and `1px` hairline parchment (`#DFD5C3`) dividers.
- High-contrast charcoal (`#242424`) primary intake actions paired with architectural gold (`#C8A052`) catalog CTAs and cartographic selection fills.
- Self-hosted Hebrew RTL Heebo typography with strict tabular numerals (`tabular-nums`) and a `16px` input floor for iOS keyboard safety.
- Dual Night (`#151821`) and Day (`#EFE7D8`) cartographic registers with synchronized quick-pick pills, polygon highlights, and removable chips.
- Flat, low-noise elevation by default, reserving warm charcoal shadows strictly for floating map controls, tooltips, and overlay dialogs.

## Colors

Warm Tel Aviv limestone, woven sand, and charcoal neutrals frame a disciplined architectural gold and deep bronze accent register, paired with dark-navy and daylight cartographic surfaces.

### Primary
- **Architectural Gold** (`#C8A052`): Primary brand accent (`--gold`), catalog primary CTA fills, active catalog filter/tab states, active studio theme and city pills, map studio expand CTA, and selected municipal polygon fills.
- **Gold Hover** (`#D7B46D`): Hover fill for architectural-gold buttons across the catalog (`brand.css`), paired closely with `#D9B56A` on the studio expand CTA hover (`looking.css`).
- **Gold Soft** (`#F4E8CF`): Tinted selection surface (`--gold-soft`) for checked amenity tiles, removable region chips, header back-link hover, and the intake success emblem.
- **Deep Bronze** (`#7C5C1C`): Accessible accent ink on cream and ivory (`--bronze`, `--region-bronze`), headline accent spans, required asterisks, active step underline, input focus borders, `:focus-visible` outlines, and day-mode map selection borders.
- **Warm Bronze** (`#8C6B2F`): Catalog focus rings, commercial property map pin fills, card hover price emphasis, form checkbox/radio `accent-color` in the catalog, and day-mode base neighborhood boundaries in MapLibre GL.
- **Bronze Ink** (`#4F3910`): High-contrast dark bronze text inside Gold Soft (`#F4E8CF`) removable region chips (paired with `#4A350E` on checked amenities and city quick-pick pills).

### Secondary
- **Atlas Night Canvas** (`#151821`): Default night background and bottom HUD surface (`--st-bg`) of the split municipal atlas studio (`looking.css`), pairing with `#141925` in MapLibre night mode.
- **Atlas Night Surface** (`#1D2230`): Night studio header bar and peripheral 5-city rail surface (`--st-surface`), separated by hairline gold borders (`rgba(232, 199, 122, 0.22)`).
- **Atlas Night Sea** (`#0C1320`): Mediterranean Sea water fill (`--st-sea`) in both the projected SVG atlas and the MapLibre night style.
- **Atlas Day Canvas** (`#EFE7D8`): Daylight cartographic studio ground (`--st-bg` when `data-theme="day"`), pairing with `#F4EDE0` / `#F7EFE0` in the MapLibre day drawer.
- **Atlas Day Sea** (`#D4E0E7`): Daylight Mediterranean Sea water fill (`--st-sea` in day mode), pairing with `#CEDBE2` in MapLibre day water layers.
- **Amenity Emerald** (`#087740`): Verified property amenity icons and modal feature tags (`--amenity-ink` in `brand.css`; lightens to `#6EE7A6` on night map cards).
- **Terracotta Danger** (`#8E3623`): Form validation alert ink and `1px` border (`--danger` in `looking.css`).
- **Terracotta Danger Tint** (`#FDF2EE`): Soft validation alert background (`--danger-bg` in `looking.css`).

### Neutral
- **Limestone Cream** (`#F8F3E9`): Primary light page ground (`--cream`, `--light`, `--region-cream`), sticky intake header, region drawer shell, and light text on charcoal surfaces.
- **Warm Ivory** (`#FFFDF8`): Interactive light surface (`--ivory`, `--region-surface`) for inputs, quick-pick pills, option tiles, catalog listing cards, day studio bars, and floating map buttons.
- **Woven Sand** (`#EDE5D7`): Recessed tray surface (`--sand`) for segmented control tracks, city quick-pick pills, and secondary button hover fills.
- **Hairline Parchment** (`#DFD5C3`): Primary `1px` structural divider (`--line`) separating ledger bands, headers, footers, room/amenity tiles, and cards.
- **Warm Stone** (`#C8BBA5`): Stronger `1px` control border (`--stone`) for text inputs, secondary button outlines, and city quick-pick borders (paired with `#C9BCA8` across `brand.css` and `region-drawer.css`).
- **Muted Stone** (`#645E54`): Secondary metadata ink (`--muted`) for lead copy, hints, inactive step labels, and footer credits (paired with `#6B655B` in `brand.css` and `region-drawer.css`).
- **Charcoal Ink** (`#242424`): Primary body and display ink (`--ink`, `--dark`, `--text`), primary intake and drawer CTA fill, active segmented/room/region selections, dark homepage bands, and residential map pins.
- **Charcoal Hover** (`#38332B`): Hover state for charcoal primary actions in `looking.css` (and `#38332C` on the region drawer confirmation CTA).
- **Obsidian Footer** (`#1D1D1B`): Deep charcoal ground for the full catalog footer and legal bar (`brand.css`).
- **Parchment on Dark** (`#D4CDBF`): Legible secondary copy and links on Charcoal Ink (`#242424`) and Obsidian Footer (`#1D1D1B`) bands.

### Named Rules

**The Warm Ground, Ink Accent Rule.** Architectural Gold (`#C8A052`) fills interactive controls with Charcoal Ink (`#242424`) text, highlights dark surfaces, and tints map polygons; Deep Bronze (`#7C5C1C`) and Bronze Ink (`#4F3910`) carry accessible text, required markers, borders, and focus outlines on cream and ivory surfaces. Never set body text or links in light gold (`#C8A052`) on cream (`#F8F3E9`).

**The Dual-Register Cartography Rule.** Every interactive map panel supports explicit Night (`#151821` canvas, `#0C1320` sea) and Day (`#EFE7D8` canvas, `#D4E0E7` sea) registers while keeping selected municipal zones unified in translucent gold fill with high-contrast perimeter strokes—pale gold (`#F6DE9B` / `#F7DF9F`) at night and deep bronze (`#6E4F16` / `#6F511A`) by day.

## Typography

**Display / Body / Figure Fonts:** Self-hosted variable `Heebo` (`assets/brand/Heebo-core.woff2` covering Latin/Hebrew/shekel glyphs plus extended `Heebo.woff2`, weights `100 900`, `font-display: swap`), backed by metric-adjusted `'Heebo Fallback'` (`Arial Hebrew`, `Arial`, `Helvetica Neue` with `size-adjust: 97%`) and system sans-serif. Every surface runs strictly in Hebrew RTL (`dir="rtl"`, `lang="he"`) with tight negative tracking on large display weights and clean LTR handling for phone numbers (`dir="ltr"`) and map attributions.

### Hierarchy
- **Display** (`800`, `clamp(48px, min(5.5vw, 8svh), 80px)`, `1.08` line-height, `-0.025em` tracking): Homepage hero headline above the search console (`brand.css`).
- **Headline** (`800`, `clamp(1.75rem, 2.5vw, 2.3rem)`, `1.14` line-height, `-0.03em` tracking, `text-wrap: balance`): Primary page title on `looking.html` (`.ledger-head h1`) and catalog section titles (`clamp(28px, 3.1vw, 40px)` at `700`–`750` weight).
- **Title** (`700`, `1.25rem` / `20px`, `1.25` line-height, `-0.02em` tracking): Region drawer header (`1.25rem`, `800`), step-2 subsection headings (`1.4rem`), brand wordmark (`1.3rem` intake / `24px` catalog), and property card titles (`19px`, `650`).
- **Figure** (`800`, `1.35rem`, `1.2` line-height, `-0.01em` tracking, `font-variant-numeric: tabular-nums`): Hero shekel budget input (`.money-input input`), paired with tabular `26px` (`600`) listing prices on catalog cards.
- **Body** (`400`, `1rem` / `16px`, `1.6` line-height, `0em` tracking): Default readable prose, intake inputs (`16px` floor), region drawer text (`16px`, `1.45`), and lead copy (`0.93rem`, `max-width: 48ch`).
- **Label** (`700`, `0.875rem` / `14px`, `1.35` line-height, `0em` tracking): Band headings (`0.9rem`), CTA labels (`0.95rem`–`0.98rem`), segmented options, room/amenity tiles (`0.86rem`–`0.88rem`, `600`), and filter pills (`14px`, `600`).
- **Caption** (`500`, `0.78rem` / `12.5px`, `1.45` line-height, `0em` tracking): Optional-field markers, privacy copy, studio subtitle, removable selection chips (`0.78rem`, `600`), and map status/source captions (`0.73rem`).

### Named Rules

**The Tabular Shekel & iOS Floor Rule.** All prices, budget inputs, room selectors, and region selection tallies enforce `font-variant-numeric: tabular-nums` so numeric columns remain steady while typing or filtering. Every interactive `<input>` and `<select>` maintains a `16px` (`1rem`) minimum font size to prevent iOS Safari viewport zoom.

## Layout

Two primary architectural layout models share one spacing cadence and minimum `44px` touch-target discipline:

- **Asymmetric Intake Split (`looking.html`):** Beneath a sticky `64px` (`56px` at `<=600px`) header, `.looking-stage` renders a two-column RTL CSS Grid (`grid-template-columns: minmax(440px, 45%) minmax(0, 1fr)`, `min-height: calc(100dvh - 64px)`). The right (`inline-start`) intake column (`.form-shell`, `max-width: 660px`, centered with `clamp(20px, 3vw, 42px)` horizontal padding) flows as hairline-separated ledger bands (`16px` vertical padding), while the left (`inline-end`) `.map-studio` stays `position: sticky; top: 64px; height: calc(100dvh - 64px)`. At `<=980px`, the split collapses into a vertical flex column with the atlas stacked first (`order: -1`, `300px` SVG canvas); at `<=600px`, the SVG canvas hides to prioritize the peripheral 5-city quick buttons and full-width MapLibre drawer trigger above the form.
- **Public Catalog Grid (`index.html`, `search.html`, neighborhood pages):** Centered containers (`max-width: 1240px` general, `1312px` catalog page layout) with `24px` desktop (`16px` mobile) gutters, 3-column property and neighborhood grids (`gap: 22px`–`24px`) dropping to 2 columns at `<=1000px` (`<=800px` for neighborhood prints) and 1 column (or optional 2-column `.compact-gallery` toggle) at `<=600px`.
- **Region Drawer Overlay (`dialog.mavo-region-drawer`):** Anchored on desktop to the inline-end edge (`width: min(860px, 96vw)`, `height: 100dvh`) as a flex-column shell (header, toolbar, scrollable map/list content, selected-chips strip, sticky confirmation footer). At `<=640px`, it transforms into a `94dvh` bottom sheet. When `[data-keyboard="1"]` activates on mobile Safari, `--visible-top` and `--visible-height` pin the dialog cleanly inside the visual viewport while hiding secondary metadata so search input and results stay reachable.
- **Observed Breakpoints:** `1200px` (compact nav), `1000px` (2-col catalog), `980px` (intake split stack), `900px` (footer & filter drawer collapse), `768px` (mobile homepage/map controls), `640px` (region drawer bottom sheet), `600px` (compact mobile intake & single-column grids), `360px` (ultra-narrow phone tightening), plus short-height rules (`max-height: 680px`, `max-height: 520px`).
- **Spacing Rhythm:** Built on a compact architectural cadence: `4px` (`2xs`) segmented inset, `6px` (`xs`) pill/chip wrap gaps, `8px` (`sm`) grid gaps, `12px` (`md`) field-grid and compact bar spacing, `16px` (`base`) ledger band padding and mobile gutters, `20px` (`lg`) studio/drawer horizontal padding, `24px` (`xl`) desktop container gutters and card grids, and `48px` (`2xl`) section divider breathing room.

## Elevation & Depth

MAVO uses **flat tonal and hairline layering by default**, keeping intake bands, forms, quick picks, and listing cards grounded on Limestone Cream (`#F8F3E9`) with `1px` structural borders rather than ambient drop shadows. Elevation is reserved strictly for floating overlays, map controls, tooltips, and dialogs, tinted with warm charcoal/espresso alpha values (`rgba(24, 22, 18, ...)` / `#242424`) instead of cold black.

**Shadow Vocabulary:**
- **Drawer Side Sheet** (`-16px 0 56px rgba(24, 22, 18, 0.24)`): Desktop slide-over separation for `.mavo-region-drawer` over the page scrim (`rgba(20, 21, 24, 0.56)`).
- **Drawer Bottom Sheet** (`0 -10px 44px rgba(20, 24, 28, 0.28)`): Mobile (`<=640px`) upward sheet lift for `.mavo-region-drawer` (and `0 -2px 5px #21180512, 0 -12px 34px #21180524` for catalog `dialog.map-results`).
- **Floating Map Control** (`0 2px 8px rgba(24, 22, 18, 0.18)`): Crisp lift for MapLibre day/night, zoom, and fit buttons (`.mavo-region-map-controls button`).
- **Map Hover Pill** (`0 4px 14px rgba(20, 20, 20, 0.24)`): Floating charcoal region label pill (`.mavo-region-hover-tip`) above the MapLibre canvas.
- **Catalog Pin & Cover Stack** (`0 1px 2px #19140738, 0 3px 6px -1px #23170630, 0 7px 13px -6px #21150942` for `--pin-shadow`; `0 1px 2px #23170629, 0 4px 9px -2px #20160835, 0 11px 22px -7px #22160347` for `--cover-shadow`): Multi-layer warm cartographic lift for map price dots, preview cards, and zoom/lock buttons.
- **Catalog Card Hover** (`0 5px 18px #22222208`): Subtle hover lift on `.mavo-property-card:hover` paired with border darkening (`#CCC6BD`).
- **Comparison Overlay** (`0 8px 36px #22222222` on `.mavo-compare-tray`; `0 20px 70px #0003` on `dialog.mavo-comparison`): Elevated floating tray and desktop comparison modal.

### Named Rules

**The Zero-Blur Over WebGL Rule.** Map dialogs and regional overlays dim the background with solid translucent scrims such as `rgba(20, 21, 24, 0.56)` and never layer `backdrop-filter: blur()` over WebGL or MapLibre canvases, protecting touch-pan responsiveness on mobile Safari.

## Shapes

Corners follow a restrained, functional hierarchy from crisp inner controls to full pill selectors:

- **Inner Segmented Controls (`7px`–`9px`):** Active tab button inside `.mavo-region-tabs` (`7px`) and active segments inside `.segmented` (`9px`) nest cleanly inside their outer containers.
- **Standard Interactive Controls (`10px`–`12px`):** Room/amenity tiles, drawer region options, inputs (`10px`–`11px`), primary/secondary CTAs, segmented tracks, and the region-picker trigger (`12px`) maintain an architectural, crisp feel without looking pill-heavy.
- **Frames, Cards & Sheets (`14px`–`18px`):** MapLibre viewport container (`14px`), WhatsApp handoff callout (`14px`), catalog listing cards (`15px`–`18px`), filter panels (`18px`), and the mobile bottom-sheet drawer (`18px 18px 0 0`).
- **Pills & Selection Tokens (`999px`):** Header back-link, quick-pick neighborhood pills, removable selection chips, studio theme switcher, peripheral city pills, and floating map hover tooltips.
- **Architectural Guide Arch (`80px 14px 14px` desktop, `44px 12px 12px` mobile):** Asymmetric arched top-corner framing reserved for illustrated neighborhood guide prints (`.area-print`) to distinguish editorial illustrations from uncropped property photography.
- **Borders:** `1px` hairlines throughout (`#DFD5C3` structural dividers, `#C8BBA5` / `#C9BCA8` inputs and secondary buttons, `#D4B473` chip rims, `rgba(232, 199, 122, 0.22)` night studio rails). No heavy drop-shadow card stacking inside intake forms.

## Components

### Buttons
Decisive, full-height (`48px`–`52px`) touch-friendly actions that separate high-commitment charcoal intake submissions from warm architectural-gold catalog and map-expansion actions.
- **Charcoal Primary (`.primary`, `.mavo-region-done`):** `12px` radius, `#242424` fill, `#F8F3E9` text, `12px 22px` padding (`min-height: 52px` intake / `48px` drawer), zero border. Hover shifts to `#38332B` (`#38332C` drawer); `:focus-visible` shows `2px solid #7C5C1C` with `3px` offset; disabled reduces to `opacity: 0.62` with `cursor: wait`.
- **Architectural Gold Primary (`.btn-primary`, `.search-btn`, `.studio-expand-btn`):** `10px`–`12px` radius, `#C8A052` fill, `#242424` ink (`700`–`800` weight), `min-height: 50px` (`42px`–`46px` studio expand). Hover lightens cleanly to `#D7B46D` (`#D9B56A` studio); `:focus-visible` shows `2px`–`3px` bronze/gold outline.
- **Secondary Outlined (`.secondary`, `.back-link`):** `12px` radius (`999px` pill for `.back-link`), transparent or `#FFFDF8` fill, `1px solid #C8BBA5` (`#DFD5C3` for `.back-link`), `#242424` text. Hover warms to `#EDE5D7` (`#F4E8CF` with `#C8A052` border on `.back-link`).

### Inputs & Tabular Budget Field
Generous warm-ivory fields built for fast one-handed mobile typing and unmistakable numeric legibility.
- **Standard Text / Select / Search (`.field input`, `.mavo-region-query input`):** `10px`–`11px` radius, `#FFFDF8` background, `1px solid #C8BBA5` (`#C9BCA8` in drawer), `#242424` text at `16px` (`min-height: 48px` form / `42px` drawer), `#686155` placeholder, `caret-color: #7C5C1C`. Focus switches border to `#7C5C1C` with `box-shadow: 0 0 0 3px rgba(200, 160, 82, 0.22)` (`2px` ring in drawer).
- **Tabular Budget Input (`.money-input`):** `min-height: 54px`, `1.35rem` weight `800` `tabular-nums`, inline-end `₪` symbol in `#7C5C1C` (`1.2rem`, `800`) positioned at `inset-inline-end: 14px`.
- **Validation Error Banner (`.error`):** `11px` radius, `#FDF2EE` background, `1px solid #8E3623`, `#8E3623` text (`0.88rem`, `600`), `12px 14px` padding, announced via `role="alert"`.

### Segmented Switchers & Option Tiles
Tactile, low-friction radio and checkbox grids replacing native dropdowns for deal type, minimum rooms, and mandatory amenities.
- **Segmented Deal / Category Switcher (`.segmented`):** Two-column grid inside `#EDE5D7` tray (`4px` padding, `12px` radius, `1px solid #DFD5C3`). Items (`min-height: 44px`, `9px` radius) invert to `#242424` fill with `#F8F3E9` ink when checked; unselected hover tints to `rgba(255, 253, 248, 0.65)`.
- **Rooms & Amenities Grids (`.rooms-choices`, `.amenities`):** 4-column desktop grids (`7px` gap; amenities collapse to 2 columns at `<=600px`), `#FFFDF8` fill, `1px solid #DFD5C3`, `10px` radius, `min-height: 44px`. Checked rooms invert to `#242424` / `#F8F3E9`; checked amenities highlight in `#F4E8CF` with `#7C5C1C` border, `#4A350E` text, and an inline SVG checkmark. Hover warms to `#FCF7EC` with `#C8A052` border.

### Region Pills & Removable Chips
Synchronized geographic selectors bridging quick picks, the split atlas, and the MapLibre drawer.
- **Quick-Pick Pills (`.quick-region-pill`, `.quick-city-pill`):** `999px` pill, `6px 12px` padding (`min-height: 36px`), `#FFFDF8` fill (`#EDE5D7` with `#C8BBA5` border and `#4A350E` text for city pills). Active (`aria-pressed="true"`) inverts to `#242424` fill, `#F8F3E9` ink, and a gold (`#C8A052`) inline SVG checkmark.
- **Removable Selection Chips (`.chips button`, `.mavo-region-chips button`):** `999px` pill, `5px 11px` padding (`min-height: 34px`), `#F4E8CF` fill, `1px solid #D4B473`, `#4F3910` text (`0.78rem`, `600`) paired with an inline SVG close icon; hover deepens to `#ECD8B1` / `#EBD7AE`.

### Navigation & Architectural Header
Quiet sticky headers and hairline step indicators that stay out of the visitor's way.
- **Intake Header (`.page-header`):** Sticky `64px` (`56px` mobile) bar on `#F8F3E9` with `1px solid #DFD5C3` bottom hairline, transparent `48×38px` MAVO SVG mark + bold Hebrew wordmark on inline-start, and a pill `.back-link` on inline-end.
- **Step Indicator (`.steps`):** Horizontal flex list (`20px` gap) over a `1px solid #DFD5C3` baseline; the active step (`aria-current="step"`) shifts to `#242424` weight `800` with a `2px` `#7C5C1C` bottom bar.
- **Catalog Navbar (`.navbar`, `.mobile-menu`):** Fixed `72px` header transitioning to solid `#F8F3E9` on scroll or open mobile drawer, swapping light/dark transparent brand marks without tile backgrounds or glow filters.

### Catalog Property Cards
Clean ivory listing frames keeping uncropped photography, tabular prices, and quick comparison tools calm and readable.
- **Listing Card (`.mavo-property-card`):** `15px`–`18px` radius, `#FFFDF9` / `#FFFDF8` fill, `1px solid #E1DACD`, `4:3` uncropped photo frame (`object-fit: contain` over `#242424` when ready, `#F3F2EF` / sand placeholder otherwise), `18px` body padding, `26px` tabular price, `19px` title, `#087740` amenity icons, and hairline-divided compare/details footer. Selected comparison state adds `#9B845E` border and `0 0 0 2px #B3976522` halo; shimmer skeleton uses `#F0EDE7`–`#F7F5F0` sweep disabled under `prefers-reduced-motion`.

### Signature Component — Regional Atlas Studio (`.map-studio`)
A sticky architectural map companion pairing instant synchronous municipal cartography with zero-lag theme switching and direct form sync.
- **Anatomy:** Vertical flex panel pinned to `calc(100dvh - 64px)` beside the intake ledger, comprising a top `.studio-bar` (title, live hover subtitle, Morning/Night `999px` theme switcher), `.studio-canvas-wrap` rendering projected Tel Aviv municipal polygons (`<svg class="studio-atlas-svg">`) with dotted leader lines and haloed `12.5px` Heebo labels, a `.studio-cities` 5-city pill rail (`כל תל אביב`, `בת ים`, `רמת גן`, `גבעתיים`, `חולון`), and a `.studio-hud` displaying the live tabular selection count beside the Architectural Gold expand CTA.
- **States:** Night default (`#151821` canvas, `#0C1320` sea, `rgba(200, 160, 82, 0.11)` polygon fill, `#F6DE9B` selected stroke) and Day mode (`data-theme="day"`, `#EFE7D8` canvas, `#D4E0E7` sea, `#6E4F16` selected stroke). Hover/focus raises polygon fill opacity and `2px` stroke; `aria-pressed="true"` locks rich gold fill (`0.52`–`0.56` opacity), `2.3px` border, and highlighted label (`#FCE29B` night / `#4F3609` day).

### Signature Component — GPU MapLibre Region Drawer (`.mavo-region-drawer`)
Native `<dialog>` regional selector combining full 5-city / 150-zone vector cartography with an accessible searchable list and iOS keyboard resilience.
- **Anatomy:** Desktop `min(860px, 96vw)` side drawer (collapsing to `94dvh` bottom sheet at `<=640px`) on `#F8F3E9`, containing a hairline header + close button, toolbar (city `<select>`, whole-city toggle, Map/List segmented tabs, RTL search input with inline search SVG), flexible MapLibre GL canvas (`14px` radius, `1px solid #D5C9B5`) with top-left floating theme/zoom/fit square buttons (`38×38px` desktop, `42×42px` mobile) and top-center charcoal hover pill, selected chips tray, and full-width charcoal confirmation CTA.
- **States:** List mode switches to a 2-column (1-column mobile) checkable grid of `#FFFDF8` rows that invert to `#242424` with a gold SVG checkbox when `aria-pressed="true"`; MapLibre night mode switches canvas to `#14233C` and floating buttons to `#1B263B` with pale gold hover borders (`#E8C77A`); `[data-keyboard="1"]` compacts chrome to keep search and CTA pinned inside `visualViewport`.

## Do's and Don'ts

### Do:
- **Do** anchor light pages on Limestone Cream (`#F8F3E9`), reserve Warm Ivory (`#FFFDF8`) for interactive controls and cards, and divide intake bands with `1px` Hairline Parchment (`#DFD5C3`) rules.
- **Do** use Deep Bronze (`#7C5C1C`) or Bronze Ink (`#4F3910`) for accessible accent text, required indicators, active step underlines, and `2px`–`3px` `:focus-visible` outlines on cream and ivory grounds.
- **Do** maintain a `16px` (`1rem`) minimum font size on all `<input>` and `<select>` fields, at least `44px` touch height on interactive targets (`48px`–`54px` on primary inputs and CTAs), and `font-variant-numeric: tabular-nums` on every price, budget, and count.
- **Do** support both Night (`#151821` / `#0C1320`) and Day (`#EFE7D8` / `#D4E0E7`) registers on interactive map panels while keeping selected neighborhoods highlighted in Architectural Gold (`#C8A052`) synchronized with removable chips.
- **Do** write RTL-safe logical CSS properties (`inset-inline-start`, `padding-inline-end`, `border-inline-start`, `margin-inline-start`) and disable transitions and animations under `@media (prefers-reduced-motion: reduce)`.
- **Do** inline crisp `1.8px`–`2.4px` stroke SVG icons and SVG checkmarks directly in HTML/CSS without external icon fonts or third-party CDNs.

### Don't:
- **Don't** set body text, hints, or inline links in Architectural Gold (`#C8A052`) on Limestone Cream (`#F8F3E9`) or Warm Ivory (`#FFFDF8`) backgrounds; pair `#C8A052` fills with Charcoal Ink (`#242424`) text or use `#7C5C1C` / `#4F3910` for ink.
- **Don't** revive legacy pre-rebrand blue (`#1565C0`), bright yellow (`#F5B731`), emerald tab fills (`#10b981`), or uppercase eyebrow pill tags (`.section-tag`) from `style.css` defaults.
- **Don't** apply `backdrop-filter: blur()` over WebGL or MapLibre canvases or region drawer backdrops; use solid translucent scrims (`rgba(20, 21, 24, 0.56)`).
- **Don't** wrap individual intake form sections in stacked drop-shadow cards or enclose the transparent MAVO symbol in a background tile, border box, or animated glow.
- **Don't** use Unicode checkmark glyphs (`✓`) or cool-blue focus rings (`#2E7098`) in new controls; stay on inline SVG checkmarks and Deep Bronze (`#7C5C1C`) / Warm Bronze (`#8C6B2F`) focus outlines.
- **Don't** fabricate listing counts, testimonials, or unverified market statistics in static intake or catalog copy.
