# MAVO basemap

The home and neighborhood listing maps load one local style, `mavo-listings-day.json` (06:00–18:59 local time) or `mavo-listings-night.json` (19:00–05:59 local time), following local time of day rather than the OS dark-mode toggle. Both use the same OpenFreeMap data and Hebrew label priorities as the Closer design. The region picker retains `mavo-light.json`. The Leaflet legend and markers use charcoal for housing and gold for commercial listings in both themes.

OpenFreeMap vector data, rendered with MapLibre GL JS 5.6.2 and the Leaflet bridge 0.0.22. Local style derives from OpenMapTiles Positron, recolored for light streets, pale blue water and soft green parks. Original source: https://tiles.openfreemap.org/styles/positron . Data requests need no API key. Provider information: https://openfreemap.org/ . This is a visual approximation, not CARTO Voyager.

The bundled Mapbox RTL text plugin 0.3.0 supports Hebrew with MapLibre 5, and Leaflet 1.9.4 (`leaflet.js`, `leaflet.css`, `images/`) is hosted locally here so maps require no third-party CDN. Licenses are included alongside these files. Leaflet owns all markers, filters, scrolling and gestures; one touch scrolls the page, two touches translate/zoom the map. Physical phone QA is still needed; Chromium touch emulation passed.
