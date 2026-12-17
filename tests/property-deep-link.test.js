'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');
const {createCatalogSession} = require('../db');

const source = fs.readFileSync(require.resolve('../app'), 'utf8');
const init = source.slice(source.lastIndexOf("document.addEventListener('DOMContentLoaded'"));
const target = {id: 79, type: 'commercial-rent'};
const other = {id: 111, type: 'commercial-rent'};
const verified = properties => ({properties, degraded: false});

function fixture(search = '?prop=79', {visible = false, result = verified([other, target])} = {}) {
  const state = {visible, result, opened: [], calls: 0};
  const session = createCatalogSession({
    canLoad: () => state.visible,
    load: async () => { state.calls++; return state.result; },
    setTimeout() {}, clearTimeout() {},
  });
  let ready;
  const ctx = {
    window: {getMavoCatalogSession: () => session, location: {search}},
    document: {addEventListener: (_, handler) => { ready = handler; }, getElementById: () => null, querySelector: () => null},
    URLSearchParams, properties: [], currentPropertyId: null, map: null,
    MavoCatalog: {loadMapRegions: async () => null},
    updatePublicCatalog(result) { ctx.properties = result.properties; },
    openPropertyModal(row) { assert.ok(ctx.properties.includes(row)); state.opened.push(row.id); },
    setupHeroSearch() {}, applyCatalogFilters() {}, initPagination() {}, initLazySections() {},
    setTimeout: fn => fn(),
  };
  vm.runInNewContext(init, ctx);
  return {state, session, ready, ctx};
}

test('a property link opened in a background tab waits for live data after the tab is shown', async () => {
  const {state, session, ready} = fixture();
  await ready();
  assert.equal(state.calls, 0);
  assert.deepEqual(state.opened, []);
  state.visible = true;
  await session.refresh();
  assert.deepEqual(state.opened, [79]);
  // A later pause and refresh must not reopen a dismissed dialog.
  session.pause(true);
  await session.refresh();
  assert.deepEqual(state.opened, [79]);
});

test('after an initial catalog failure, only a verified response may open the linked property', async () => {
  const {state, session, ready} = fixture('?prop=79&lang=en', {visible: true, result: {properties: [target], degraded: true}});
  await ready();
  assert.deepEqual(state.opened, []);
  state.result = verified([other, target]);
  await session.refresh();
  assert.deepEqual(state.opened, [79]);
});

test('normal visits stay on the catalog; a verified missing listing does not open another property', async () => {
  const home = fixture('', {visible: true});
  await home.ready();
  assert.deepEqual(home.state.opened, []);
  const missing = fixture('?prop=79', {visible: true, result: verified([other])});
  await missing.ready();
  assert.deepEqual(missing.state.opened, []);
  missing.state.result = verified([other, target]);
  await missing.session.refresh();
  assert.deepEqual(missing.state.opened, []);
});

test('a foreground link still opens its exact listing on the first load', async () => {
  const {state, ready} = fixture('?prop=111', {visible: true});
  await ready();
  assert.deepEqual(state.opened, [111]);
});

test('a neighborhood map fragment follows the first live grid only until user input', async () => {
  for (const event of [null, 'touchstart', 'wheel', 'pointerdown', 'keydown']) {
    const {state, session, ready, ctx} = fixture('');
    const events = new EventTarget();
    let visits = 0;
    ctx.AbortController = AbortController;
    ctx.document.readyState = 'complete';
    ctx.window.location.hash = '#hoodMap';
    ctx.window.addEventListener = events.addEventListener.bind(events);
    ctx.document.getElementById = id => id === 'hoodMap' ? {
      scrollIntoView(options) { assert.equal(options.block, 'center'); visits++; }
    } : null;
    await ready();
    assert.equal(visits, 0);
    if (event) events.dispatchEvent(new Event(event));
    state.visible = true;
    await session.refresh();
    await session.refresh();
    assert.equal(visits, event ? 0 : 1);
  }
});

test('a fast catalog waits for the non-blocking card styles before restoring a map fragment', async () => {
  for (const moved of [false, true]) {
    const {ready, ctx} = fixture('', {visible: true});
    const events = new EventTarget();
    let visits = 0;
    ctx.AbortController = AbortController;
    ctx.document.readyState = 'interactive';
    ctx.window.location.hash = '#hoodMap';
    ctx.window.addEventListener = events.addEventListener.bind(events);
    ctx.document.getElementById = id => id === 'hoodMap' ? {scrollIntoView() { visits++; }} : null;
    await ready();
    assert.equal(visits, 0);
    if (moved) events.dispatchEvent(new Event('touchstart'));
    ctx.document.readyState = 'complete';
    events.dispatchEvent(new Event('load'));
    assert.equal(visits, moved ? 0 : 1);
  }
});

test('an early guide map tap follows the incoming cards once, unless the visitor moves on', async () => {
  for (const moved of [false, true]) {
    const {state, session, ready, ctx} = fixture('');
    const link = new EventTarget();
    const events = new EventTarget();
    let visits = 0;
    ctx.AbortController = AbortController;
    ctx.document.readyState = 'complete';
    ctx.window.addEventListener = events.addEventListener.bind(events);
    ctx.document.getElementById = id => id === 'hoodMap' ? {scrollIntoView() { visits++; }} : null;
    ctx.document.querySelector = selector => selector === '.guide-map-link' ? link : null;
    await ready();
    link.dispatchEvent(new Event('click'));
    assert.equal(visits, 1);
    if (moved) events.dispatchEvent(new Event('touchstart'));
    state.visible = true;
    await session.refresh();
    await session.refresh();
    assert.equal(visits, moved ? 1 : 2);
  }
});
