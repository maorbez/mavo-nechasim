# Public catalog audit, 20 December 2026

Local candidate against `b17c3d7`, which already includes the neighborhood pin fix. No production deployment, customer data or live form submission was needed. The counts below distinguish user-visible issues and defensive fixes found during code review from test counts. They are not a count of confirmed production incidents.

## How to reproduce

Run `npm ci`, `npm run build`, `npm run check` and `node --test cloudflare/tests/*.test.mjs`. The Pages checkout serves committed assets. Rebuild and commit the matching bundles and versioned HTML whenever a bundled source changes. `npm run check` fails on drift. The synthetic preview uses the same manifest to load only the individually sanitized scripts. Its guard runs first and the inline catalog request is omitted.

For the optional offline browser suite make Playwright 1.62.1 and sharp 0.35.6 available to Node, along with Chromium and WebKit for that Playwright release. No web server is needed.

```sh
node scripts/check-public.cjs
baseline=$(mktemp -d)
git archive b17c3d7 | tar -x -C "$baseline"
node scripts/audit-public.cjs "$baseline"
```

The fixture intercepts requests, including the catalog and image delivery. Each of 23 invented listings has 12 media URLs backed by the same local neighborhood illustration. The simulated provider advertises 384 px covers. It uses the full illustration for the original and a resized WebP for the thumbnail. The audit uses fresh Chromium contexts, a 390 × 844 viewport at 2×, reduced motion, a shared 5 Mbit/s queue and 70 ms base latency. Each build is measured three times on the same five routes. The final candidate was measured again after the last minor changes. Numbers include requests started by 2.3 seconds after load without scrolling. Bytes are gzip estimates for text plus binary bodies, excluding headers. FCP measures first content and LCP measures the largest visible element. Times are medians in milliseconds.

| Mobile entry | Requests | Transfer bytes | FCP in ms | LCP in ms |
| --- | ---: | ---: | ---: | ---: |
| `index.html` | 28 → 11 | 241,839 → 180,742 | 416 → 388 | 416 → 388 |
| `search.html` | 23 → 9 | 837,913 → 296,025 | 356 → 320 | 804 → 752 |
| `florentin.html` | 28 → 11 | 814,397 → 237,310 | 412 → 376 | 480 → 452 |
| `index.html?prop=61` | 35 → 18 | 1,269,141 → 517,514 | 416 → 396 | 900 → 852 |
| `looking.html` | 10 → 5 | 340,565 → 69,616 | 280 → 248 | 280 → 248 |

Summing one cold entry per route gives 124 → 54 requests (56.5% lower) and 3,503,855 → 1,301,207 bytes (62.9% lower). Per-route LCP fell by 5.3–11.4%. Home transfer fell by 25.3%. The deep link used 48.6% fewer requests. A 50% saving is not universal.

The configured public inventory API responded with HTTP 200 and advertised 384 px delivery in the exposed X-Mavo-Map-Cover header on 20 December. Only response headers were checked. With this capability disabled, a separate simulated deep-link visit transferred 1,208,044 bytes. No live image transformation or end-user speed was measured.

These are equally weighted cold visits. Real traffic depends on device, browsing mix, cache hits, catalog size, image dimensions and the availability of resized delivery. Scrolling and opening a map still fetch deferred content. The measurements cannot establish CDN costs, whole-repository shrinkage or real-user speed. The catalog stays on its 45 s refresh and 60 s expiry contract.

## Issue register

The following checks cover distinct failure modes. Some came from source inspection and simulated edge cases. Performance work such as bundling, font subsetting, lazy map styles and thumbnail delivery is separate.

### Search, prices and selection

1. Numeric property search matched part of a longer property number.
2. A number prefixed by # did not find the corresponding listing.
3. Hebrew vowel marks in a query excluded otherwise identical text.
4. A location separated by a vertical bar could be parsed as a single city.
5. The Lev HaIr page missed listings recorded under Lev Tel Aviv.
6. The Old North shortcut missed its northern and southern subdivisions.
7. The map and search filter used different alias rules for municipal areas such as central Bat Yam.
8. A decimal amount could become a much larger integer when non-digits were stripped.
9. A maximum budget of zero behaved like an unlimited budget.
10. A listing without a numeric price could pass a maximum-price filter.
11. Sorting from lowest price could put listings without a price first.
12. An exact fractional room filter discarded matching numeric strings.
13. A nonnumeric room count could pass the five-or-more filter.
14. A numeric price could hide a qualified commercial rate per square meter.
15. A nightly or daily rate could acquire a misleading monthly suffix.
16. A pin price could lose its unit when the label contained a slash.
17. Changes to search filters were lost after reload or navigation to a translated view.
18. Reset left the previous sort applied.
19. Reset could erase unrelated URL state, including the language or anchor.
20. A previously typed neighborhood query was still restricting the drawer after reopening it.

### Inventory, maps and cards

21. A failed inventory request could show a genuine no-results call to action.
22. Invalid geography could appear to be a valid search with no matching listings.
23. A failed map-label request was cached indefinitely, even after reconnection.
24. Pin offsets were not recalculated when a map changed size without changing zoom.
25. Tooltip placement used the geographic anchor instead of the displaced pin.
26. Modified clicks on map listing links were intercepted instead of allowing another tab.
27. One throwing catalog listener could block other views and the next expiry.
28. A pause triggered by a subscriber could still leave a renewal scheduled.
29. An identical refresh replaced the focused comparison controls.
30. Rebuilding the load-more button on refresh could lose keyboard focus.
31. A second initialization of pagination could override a filter applied during loading.
32. A video could be counted as an image in a mixed gallery.
33. Cards with no still image skipped the unavailable-photo callback.
34. Disposing a photo left a stale source identifier for gallery controls.

### Details, contact and keyboard access

35. A home without a room count could be marked as commercial.
36. A fallback phone number was visible but the actual dial link could be empty.
37. One Escape press could close the fullscreen image and the underlying property.
38. Escape with no property open could unlock scrolling behind another dialog.
39. Closed overlays could expose hidden controls to keyboard navigation.
40. Keyboard focus could escape an active property or fullscreen view.
41. Closing the property did not reliably restore focus to the invoking card.
42. The main gallery image could only be opened in fullscreen with a pointer.
43. A single image still offered navigation arrows to nonexistent neighbors.
44. Opening fullscreen video could leave the inline player running.
45. A new property could inherit the previous detail panel's scroll position.
46. The accessibility controls on neighborhood pages lacked the widget behavior.
47. A malformed saved accessibility setting could break widget startup.
48. A delayed accessibility focus callback could steal focus after the menu closed.
49. Form labels on the contact pages were not bound to their input controls.
50. The message prompt used subject keys that differed from the Hebrew option values.
51. An all-whitespace contact name could pass the required-field check.
52. Reentrant form submission could create a second inquiry while the first was in flight.
53. A late response for one property could close and clear a different property.
54. A stalled contact channel could leave the submit button disabled indefinitely.
55. Restoring submit text after a request discarded button icons.
56. An old notification timer could dismiss a newer message too early.
57. Hash-only links could produce an invalid CSS selector during navigation.
58. Blocked session storage could prevent the language picker from initializing.
59. A delayed translation callback could overwrite a newer language selection.
60. Animated counters ignored reduced-motion settings.

## Listing map follow-up

Repeating the five cold-entry checks with the new map and amenity controls gave 54 requests and 1,316,762 bytes across the five route medians. Relative to the same baseline, requests fell by 56.5% and transfer by 62.4%. Median LCP improved by 1.8% to 15.6% depending on the route. These entry measurements exclude subsequent interactive map use.

The updated local suites passed 289 site checks, 80 Worker and preview checks and 30 browser scenarios. The map checks include synchronized grid and full-screen filters, keeping the neighborhood map in view after the grid shrinks, and preserving a selected photo on an unchanged catalog refresh. An actual inventory change still invalidates the old popup.

Separate checks against a public catalog snapshot covered all 23 markers and 134 photo positions with test media. A read-only visual check used public thumbnails and live tiles for day, night and the combined amenity selection. Screen sizes and touch behavior were emulated.

## Boundaries of the original audit

The local suites passed 281 site and 80 Worker and preview checks. The browser regression run exercises ten scenarios at mobile width in Chromium and WebKit and desktop width in Chromium. It covers filters, saved items, comparison, keyboard navigation, map pins, the intake drawer and an empty gallery. Mutating requests fail the fixture. It does not contact translation services, download live tiles or confirm receipt in Office. Automated contrast checks on the initial off-screen home sections were repeated with the sections scrolled into view to verify their rendered backgrounds.
