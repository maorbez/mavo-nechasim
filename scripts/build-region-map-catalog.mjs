#!/usr/bin/env node
// Deterministic simplified geography file + real-coordinate Tel Aviv Studio Atlas SVG data.
// Preserves exact canonical version, cities, area IDs, names, aliases, and label points.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = resolve(root, 'assets/regions/neighborhood-catalog-2026-10-08.json');
const TARGET = resolve(root, 'assets/regions/neighborhood-catalog-map-2026-10-08.json');
const ATLAS_TARGET = resolve(root, 'studio-atlas-data.js');
const TOLERANCE = 0.00018; // ~18m in Israel — visually identical at neighborhood zoom, ~8x fewer vertices.

function sqSegDist(p, a, b) {
  let x = a[0], y = a[1];
  let dx = b[0] - x, dy = b[1] - y;
  if (dx !== 0 || dy !== 0) {
    const t = ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy);
    if (t > 1) { x = b[0]; y = b[1]; }
    else if (t > 0) { x += dx * t; y += dy * t; }
  }
  dx = p[0] - x; dy = p[1] - y;
  return dx * dx + dy * dy;
}

function simplifyDP(pts, tolSq) {
  if (pts.length <= 4) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = 1;
  keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [first, last] = stack.pop();
    let maxDist = tolSq, idx = -1;
    for (let i = first + 1; i < last; i++) {
      const d = sqSegDist(pts[i], pts[first], pts[last]);
      if (d > maxDist) { maxDist = d; idx = i; }
    }
    if (idx !== -1) {
      keep[idx] = 1;
      if (idx - first > 1) stack.push([first, idx]);
      if (last - idx > 1) stack.push([idx, last]);
    }
  }
  const out = [];
  for (let i = 0; i < pts.length; i++) if (keep[i]) out.push(pts[i]);
  return out;
}

const round4 = n => Math.round(n * 1e4) / 1e4;

function simplifyRing(ring) {
  if (!Array.isArray(ring) || ring.length < 4) return ring;
  const closed = ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1];
  const open = closed ? ring.slice(0, -1) : ring;
  const simplified = simplifyDP(open, TOLERANCE * TOLERANCE).map(([x, y]) => [round4(x), round4(y)]);
  const dedup = [];
  for (const pt of simplified) {
    const prev = dedup[dedup.length - 1];
    if (!prev || prev[0] !== pt[0] || prev[1] !== pt[1]) dedup.push(pt);
  }
  if (dedup.length < 3) return ring.map(([x, y]) => [round4(x), round4(y)]);
  dedup.push([dedup[0][0], dedup[0][1]]);
  return dedup;
}

function simplifyGeometry(geom) {
  if (!geom) return geom;
  if (geom.type === 'Polygon') return { type: 'Polygon', coordinates: geom.coordinates.map(simplifyRing) };
  if (geom.type === 'MultiPolygon') return { type: 'MultiPolygon', coordinates: geom.coordinates.map(poly => poly.map(simplifyRing)) };
  return geom;
}

export function buildRegionMapCatalog(catalog) {
  return {
    version: catalog.version,
    cities: catalog.cities,
    areas: catalog.areas.map(a => ({
      ...a,
      labelPoint: Array.isArray(a.labelPoint) ? [round4(a.labelPoint[0]), round4(a.labelPoint[1])] : a.labelPoint,
      geometry: simplifyGeometry(a.geometry),
    })),
  };
}

// Projected inline SVG paths from real Tel Aviv municipal coordinates (zero network fetch on first paint).
const ATLAS_GROUPS = [
  { key: 'ramat-aviv', label: 'רמת אביב', city_id: '5000', ids: ['tlv:10'], dx: 0, dy: -2 },
  { key: 'bavli', label: 'בבלי', city_id: '5000', ids: ['tlv:32'], dx: 34, dy: -4 },
  { key: 'old-north', label: 'הצפון הישן', city_id: '5000', ids: ['tlv:30', 'tlv:31'], dx: -56, dy: 0 },
  { key: 'new-north', label: 'הצפון החדש', city_id: '5000', ids: ['tlv:33', 'tlv:34', 'tlv:35'], dx: 54, dy: 2 },
  { key: 'sarona', label: 'גני שרונה', city_id: '5000', ids: ['tlv:40'], dx: 56, dy: -2 },
  { key: 'lev-tlv', label: 'לב תל אביב', city_id: '5000', ids: ['tlv:37'], dx: 12, dy: 6 },
  { key: 'kerem', label: 'כרם התימנים', city_id: '5000', ids: ['tlv:38'], dx: -74, dy: -8 },
  { key: 'neve-tzedek', label: 'נווה צדק', city_id: '5000', ids: ['tlv:39'], dx: -70, dy: 6 },
  { key: 'florentin', label: 'פלורנטין', city_id: '5000', ids: ['tlv:52'], dx: 58, dy: 8 },
  { key: 'jaffa', label: 'יפו', city_id: '5000', ids: ['tlv:42', 'tlv:44'], dx: -44, dy: 14 },
];

export function buildStudioAtlas(simplifiedCatalog) {
  const tlv = simplifiedCatalog.areas.filter(a => a.city_id === '5000' && a.geometry && a.geometry.coordinates);
  const minLon = 34.734, maxLon = 34.856, minLat = 32.025, maxLat = 32.150;
  const cosLat = Math.cos(32.085 * Math.PI / 180);
  const W = 500, H = 560, pad = 26;
  const spanX = (maxLon - minLon) * cosLat;
  const spanY = maxLat - minLat;
  const scale = Math.min((W - pad * 2) / spanX, (H - pad * 2) / spanY);
  const offX = (W - spanX * scale) / 2;
  const offY = (H - spanY * scale) / 2;
  const proj = ([lon, lat]) => [
    +((lon - minLon) * cosLat * scale + offX).toFixed(1),
    +((maxLat - lat) * scale + offY).toFixed(1),
  ];
  const coastPts = [
    [34.790, 32.154], [34.784, 32.132], [34.779, 32.114], [34.774, 32.099],
    [34.769, 32.086], [34.763, 32.072], [34.757, 32.056], [34.750, 32.045],
    [34.742, 32.031], [34.737, 32.020],
  ].map(proj);
  const seaPath = `M-1200,-1200L${coastPts[0][0]},-1200` + coastPts.map(p => `L${p[0]},${p[1]}`).join('') + `L${coastPts[coastPts.length - 1][0]},1800L-1200,1800Z`;
  const ringToD = ring => {
    const pts = ring.map(proj);
    const out = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const prev = out[out.length - 1];
      if (Math.hypot(pts[i][0] - prev[0], pts[i][1] - prev[1]) >= 4.2) out.push(pts[i]);
    }
    if (out.length < 3) return '';
    return 'M' + out.map(p => p[0] + ',' + p[1]).join('L') + 'Z';
  };
  const geomToD = g => {
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    return polys.map(p => ringToD(p[0])).filter(Boolean).join('');
  };
  const groupIds = new Set(ATLAS_GROUPS.flatMap(g => g.ids));
  const bg = tlv.filter(a => !groupIds.has(a.id)).map(a => geomToD(a.geometry)).filter(Boolean).join('');
  const groups = ATLAS_GROUPS.map(g => {
    const matching = tlv.filter(a => g.ids.includes(a.id));
    const d = matching.map(a => geomToD(a.geometry)).filter(Boolean).join('');
    const pts = matching.map(a => proj([a.labelPoint[0], a.labelPoint[1]]));
    const cx = +(pts.reduce((s, p) => s + p[0], 0) / pts.length).toFixed(1);
    const cy = +(pts.reduce((s, p) => s + p[1], 0) / pts.length).toFixed(1);
    return {
      key: g.key, label: g.label, city_id: g.city_id, ids: g.ids, d,
      cx, cy, lx: +(cx + g.dx).toFixed(1), ly: +(cy + g.dy).toFixed(1),
      leader: Math.hypot(g.dx, g.dy) >= 24,
    };
  });
  return { viewBox: `0 0 ${W} ${H}`, seaPath, bg, groups };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const raw = readFileSync(SOURCE, 'utf8');
  const catalog = JSON.parse(raw);
  const simplified = buildRegionMapCatalog(catalog);
  const out = JSON.stringify(simplified);
  const atlasSource = '/* Deterministic Tel Aviv municipal SVG projection for looking.html Studio Atlas. */\nwindow.MAVO_STUDIO_ATLAS=' + JSON.stringify(buildStudioAtlas(simplified)) + ';\n';
  if (process.argv.includes('--check')) {
    if (readFileSync(TARGET, 'utf8') !== out) throw new Error('neighborhood-map-2026-10-08.json is stale. Run npm run build.');
    if (readFileSync(ATLAS_TARGET, 'utf8') !== atlasSource) throw new Error('studio-atlas-data.js is stale. Run npm run build.');
  } else {
    writeFileSync(TARGET, out, 'utf8');
    writeFileSync(ATLAS_TARGET, atlasSource, 'utf8');
    console.log(`neighborhood-catalog (${(raw.length / 1024).toFixed(1)} KB) -> neighborhood-map (${(out.length / 1024).toFixed(1)} KB), studio-atlas (${(atlasSource.length / 1024).toFixed(1)} KB)`);
  }
}
