# Property links on the public catalog

GitHub Pages currently serves a static home page. A social crawler requesting
`/?prop=N` cannot see client-side changes to metadata. The two delivery modes
below have different deployment requirements.

* Existing Pages hosting can serve the generated `/property/N/` entries.
  The Liquid layout carries only an integer. Its image is the catalog Worker's
  `/share-cover/N.jpg`. The same Office visibility check, active D1 row,
  gated R2 read, selected cover and V5 renderer apply before and after rendering.
  The HTML sends a person to the existing viewer. The viewer replaces the
  address only while a verified listing is open. Closing restores the page.
* For existing query links the public hostname must route through the
  preview handler. Publishing the catalog Worker alone does not intercept
  requests to GitHub Pages. The same applies to the Office preview hostname.
  Do not change DNS or other Office routes as part of a Pages release.

The static route range is 1 through LAST_PROPERTY_PATH in public-media.js.
Increase it ahead of exhaustion and rebuild. It is independent of actual
listing status. Normal WhatsApp links use the same property path for both legacy and
explicit media and use the Office preview for numbers beyond this range.
The static layout deliberately stores no private facts, listing descriptions,
photo snapshots or revision URLs. If the listing is unavailable the image is
denied. External clients may retain previously downloaded cards.

## Release checks

Run npm run check and node --test cloudflare/tests/*.test.mjs. Confirm provider
configuration, current live source and rollback copies before approved deployment.
Verify the image endpoint first, including two active selections, MIME, bytes
and a denied inactive number. Verify the Pages build actually uses Jekyll and
serves the generated permalinks before relying on address bar links. Check
the original query link separately. Test WhatsApp's composer without sending.
Roll back the Pages client before removing its image route.
