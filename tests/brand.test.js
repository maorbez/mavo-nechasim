'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const source = read('assets/brand/mavo-inline.svg');
const [symbol, lettering] = Array.from(source.matchAll(/<g>(.*?)<\/g>/gs), m => m[1]);

test('every entry page paints the official mark directly from the initial HTML', async () => {
  const {sitePages} = await import('../scripts/brand.mjs');
  assert.ok(symbol && lettering);
  assert.doesNotMatch(source, /<mask|<image|<script/i);
  const pages = [...sitePages(root)];
  assert.ok(pages.includes(path.join(root, 'index.html')));
  for (const file of pages) {
    const html = fs.readFileSync(file, 'utf8');
    const first = html.match(/<svg data-mavo="(mark|full)"[^>]*>.*?<\/svg>/s);
    assert.ok(first && first[0].includes(symbol), file);
    if (first[1] === 'full') assert.ok(first[0].includes(lettering), file);
    assert.equal(html.match(/id="mavo-symbol"/g)?.length, 1, file);
    assert.doesNotMatch(html, /brand-symbol-|logo-on-white|<img[^>]*\b(?:symbol-transparent|symbol-header|logo\.png)/, file);
  }
});

test('every page declares the current icon plus PNG and Apple fallbacks', async () => {
  const {sitePages} = await import('../scripts/brand.mjs');
  const icons = ['favicon-v39.svg', 'favicon-v37.png', 'apple-touch-icon-v37.png'];
  for (const icon of icons) assert.ok(read('assets/brand/' + icon).length);
  assert.ok(read('assets/brand/favicon-v39.svg').includes(symbol));
  for (const file of sitePages(root)) {
    const head = fs.readFileSync(file, 'utf8').split('</head>')[0];
    const links = head.match(/<link rel="(?:icon|apple-touch-icon)"[^>]*>/g) || [];
    assert.equal(links.length, icons.length, file);
    for (const icon of icons) assert.ok(links.some(l => l.includes('href="/assets/brand/' + icon + '"')), file);
  }
});

test('scroll and mobile navigation recolor one mark without the old blue tile', () => {
  assert.doesNotMatch(read('app.js') + read('style.css') + read('brand.css'), /logo-on-white|brand-symbol-/);
  const css = read('brand.css');
  assert.match(css, /\.navbar \.logo>svg\{fill:#F8F3E9/);
  for (const state of ['.navbar.scrolled', '.navbar:has(.mobile-menu.open)', 'body[data-city] .navbar']) {
    assert.ok(css.split('}').some(rule => rule.includes(state + ' .logo>svg') && rule.includes('fill:#242424')), state);
  }
  const footer = read('index.html').split('<footer')[1];
  assert.ok(footer.includes('<use href="#mavo-symbol">') && footer.includes(lettering));
});
