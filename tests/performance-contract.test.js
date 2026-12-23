'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const CATALOG_PAGES = [
  'index.html',
  'search.html',
  'bat-yam.html',
  'florentin.html',
  'kerem-hateimanim.html',
  'lev-hair.html',
  'neve-tzedek.html',
  'north-tel-aviv.html',
];

test('Leaflet and map assets are self-hosted with zero unpkg.com dependencies', () => {
  assert.ok(fs.existsSync(path.join(ROOT, 'assets/maps/leaflet.js')));
  assert.ok(fs.existsSync(path.join(ROOT, 'assets/maps/leaflet.css')));
  assert.ok(fs.existsSync(path.join(ROOT, 'assets/maps/LICENSE-leaflet.txt')));
  const files = [...CATALOG_PAGES, 'looking.html', 'map-loader.js', 'region-drawer.js'];
  for (const file of files) {
    const content = fs.readFileSync(path.join(ROOT, file), 'utf8');
    assert.doesNotMatch(content, /unpkg\.com/, `${file} must not depend on unpkg.com`);
  }
  assert.match(fs.readFileSync(path.join(ROOT, 'map-loader.js'), 'utf8'), /assets\/maps\/leaflet\.js/);
  assert.match(fs.readFileSync(path.join(ROOT, 'region-drawer.js'), 'utf8'), /assets\/maps\/maplibre-gl\.css/);
  assert.match(fs.readFileSync(path.join(ROOT, 'region-drawer.js'), 'utf8'), /assets\/maps\/maplibre-gl\.js/);
});

test('style.min.css stays deterministic and in sync with style.css', async () => {
  const { minifyCss } = await import('../scripts/minify-css.mjs');
  const source = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  const built = fs.readFileSync(path.join(ROOT, 'style.min.css'), 'utf8');
  assert.equal(built, minifyCss(source), 'Run node scripts/minify-css.mjs after editing style.css');
  assert.ok(built.length < source.length, 'style.min.css must be smaller than style.css');
});

test('catalog pages preconnect to Worker, preload responsive hero skylines, and avoid CLS on search', () => {
  for (const file of CATALOG_PAGES) {
    const html = fs.readFileSync(path.join(ROOT, file), 'utf8');
    assert.match(html, /rel="preconnect"\s+href="https:\/\/mavo-catalog-pilot-20261011\.maor-bezalel\.workers\.dev"/, `${file} missing preconnect`);
    assert.match(html, /rel="preload"\s+href="assets\/brand\/Heebo-core\.woff2"/, `${file} missing Heebo preload`);
  }
  const home = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(home, /mavo-skyline-night-sm\.webp.*fetchpriority="high"/);
  assert.match(home, /mavo-skyline-night\.webp.*fetchpriority="high"/);
  const florentin = fs.readFileSync(path.join(ROOT, 'florentin.html'), 'utf8');
  assert.match(florentin, /mavo-skyline-cream-sm\.webp.*fetchpriority="high"/);
  const search = fs.readFileSync(path.join(ROOT, 'search.html'), 'utf8');
  assert.match(search, /class="mavo-skeleton-card"/, 'search.html must render stable loading skeletons');
});

test('a failed map script exposes a working retry without replacing the loaded Leaflet instance',async()=>{
  const vm=require('node:vm'), loaded=[];
  const window={setTimeout,clearTimeout};
  let fail=true;
  const document=window.document={
    querySelectorAll:()=>[],
    createElement:()=>({remove(){},querySelector(){return this;}}),
    head:{appendChild(node){
      loaded.push(node.src);
      if(node.src.endsWith('/leaflet.js'))window.L={};
      if(node.src.endsWith('/maplibre-gl.js')){
        if(fail){node.onerror();return;}
        window.maplibregl={};
      }
      if(node.src.endsWith('/leaflet-maplibre-gl.js')&&window.maplibregl)window.L.maplibreGL=()=>{};
      if(node.src.startsWith('map-base.js'))window.addMavoBasemap=()=>{};
      node.onload();
    }}
  };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT,'map-loader.js'),'utf8'),{window});
  let retry;
  const ready=window.MavoMapLoader.prepare({replaceChildren(node){retry=node;}});
  await new Promise(r=>setImmediate(r));
  assert.match(retry.innerHTML,/טעינה חוזרת/);
  fail=false;
  retry.onclick();
  await ready;
  assert.equal(loaded.filter(x=>x.endsWith('/leaflet.js')).length,1);
  assert.equal(loaded.filter(x=>x.endsWith('/maplibre-gl.js')).length,2);
  assert.equal(typeof window.L.maplibreGL,'function');
});

test('the home search stays clear of map downloads until the visitor approaches the map', async () => {
  const vm = require('node:vm');
  const margins = [];
  const window = {
    document: {readyState: 'complete'}, innerHeight: 844, clearTimeout,
    IntersectionObserver: class {
      constructor(callback, options) {
        this.callback = callback;
        margins.push(options.rootMargin);
      }
      observe() { this.callback([{isIntersecting: true}]); }
      disconnect() {}
    }
  };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'map-loader.js'), 'utf8'), {window});
  for (const id of ['mainMap', 'hoodMap']) {
    await window.MavoMapLoader.near({id, getBoundingClientRect: () => ({top: 900})});
  }
  assert.ok(parseInt(margins[0]) > 0 && parseInt(margins[0]) < 210);
  assert.equal(margins[1], '250px');
});

test('home opens on the brand skyline without loading a neighborhood cover', () => {
  const home = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const hero = home.match(/<section class="hero">([\s\S]*?)<\/section>/)?.[1];
  assert.ok(hero);
  assert.match(hero, /class="hero-bg"/);
  assert.doesNotMatch(hero, /assets\/neighborhoods\//);
  assert.doesNotMatch(home, /<link[^>]+rel="preload"[^>]+assets\/neighborhoods\//);
  const headline = hero.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)[1].replace(/<[^>]+>/g, '').trim().replace(/\s+/g, ' ');
  assert.equal(headline, 'הנכסים הכי שווים, לפני כולם!');
  assert.ok(home.includes(`<title>מבוא נכסים | ${headline}</title>`));
  assert.ok(home.includes(`property="og:title" content="מבוא נכסים | ${headline}"`));
});

test('each neighborhood card defers its own lightweight local guide illustration', () => {
  const home = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const images = new Set();
  for (const page of CATALOG_PAGES.filter(file => !['index.html','search.html'].includes(file))) {
    const guide = fs.readFileSync(path.join(ROOT, page), 'utf8');
    const src = 'assets/neighborhoods/' + page.replace('.html', '.webp').replace('north-tel-aviv', 'north-tlv');
    const card = home.split(`<a href="${page}" class="hood-card area-card"`)[1]?.split('</a>')[0];
    assert.ok(card?.includes(`data-guide-src="${src}"`), page);
    assert.doesNotMatch(card, /<img [^>]*\ssrc(set)?=/);
    assert.match(card, /<img [^>]*loading="lazy"[^>]+fetchpriority="low"/);
    assert.ok(guide.includes(`class="area-print" src="${src}"`), page);
    const bytes = fs.readFileSync(path.join(ROOT, src));
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    assert.ok(bytes.length < 100 * 1024, src);
    images.add(require('node:crypto').createHash('sha256').update(bytes).digest('hex'));
  }
  assert.equal(images.size, 6);
});

test('the guide loads its illustrations when approached, including without an observer', () => {
  const vm = require('node:vm');
  const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  const source = app.slice(app.indexOf('function initLazySections()'), app.indexOf('// === END PAGINATION ==='));
  const img = {dataset: {guideSrc: 'guide.webp'}};
  const section = {id: 'neighborhoods', classList: {add() {}}, querySelectorAll: () => [img]};
  const document = {querySelectorAll: () => [section]};
  let notify;
  class Observer {
    constructor(callback) { notify = callback; }
    observe(target) { assert.equal(target, section); }
    unobserve(target) { assert.equal(target, section); }
  }
  const window = {IntersectionObserver: Observer};
  vm.runInNewContext(source + 'initLazySections()', {document, window, IntersectionObserver: Observer});
  notify([{target: section, isIntersecting: false}]);
  assert.equal(img.src, undefined);
  notify([{target: section, isIntersecting: true}]);
  assert.equal(img.src, 'guide.webp');
  delete img.src;
  vm.runInNewContext(source + 'initLazySections()', {document, window: {}});
  assert.equal(img.src, 'guide.webp');
});
