'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

function fixture(pathname = '/', extras = {}) {
  const pending = [], draws = [], revoked = [], blobs = [];
  const document = {
    documentElement: {},
    createElement() {
      return {
        width: 0, height: 0,
        getContext: () => ({ drawImage: (...args) => draws.push(args) }),
        toBlob(callback) { const blob = { branded: true }; blobs.push(blob); callback(blob); }
      };
    }
  };
  class Image {
    set src(url) { this.url = url; pending.push(this); }
  }
  const window = { document, location: { pathname }, Image, Event: class { constructor(type) { this.type = type; } },
    URL: { createObjectURL: blob => 'blob:' + blobs.indexOf(blob), revokeObjectURL: url => revoked.push(url) }, ...extras
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('../public-photo.js'), 'utf8'), { window, URL });
  const element = () => ({ dataset: {}, style: {}, events: {}, attributes: {},
    addEventListener(name, fn) { this.events[name] = fn; },
    dispatchEvent(event) { this.events[event.type]?.(event); },
    removeAttribute(key) { delete this[key]; }
  });
  const resolve = url => {
    const source = pending.find(item => item.url === url);
    assert.ok(source, 'source was requested');
    source.naturalWidth = 1280; source.naturalHeight = 960; source.onload();
  };
  const flush = () => new Promise(resolve => setImmediate(resolve));
  return { api: window.MavoPhoto, pending, draws, revoked, element, resolve, flush };
}

test('public images display branded blob bytes, preserve source geometry and block ordinary copying', async () => {
  const f = fixture(), img = f.element();
  f.api.setSource(img, 'https://public.example/room.jpg');
  assert.equal(img.src, undefined, 'no unbranded flash');
  assert.equal(img.draggable, false);
  assert.equal(f.pending[0].crossOrigin, 'anonymous');
  f.resolve('https://public.example/room.jpg'); f.resolve('/assets/brand/photo-badge-v5.png'); await f.flush();
  assert.match(img.src, /^blob:/); assert.equal(img.dataset.mavoPhoto, 'ready');
  assert.deepEqual(f.draws[0].slice(1), [0, 0, 1280, 960]);
  assert.deepEqual(f.draws[1].slice(1), [24, 24, 307, 307]);
  let prevented = 0;
  for (const type of ['contextmenu', 'dragstart', 'copy']) img.events[type]({ preventDefault() { prevented++; } });
  assert.equal(prevented, 3);
});

test('late photo completion cannot replace a newly selected photo', async () => {
  const f = fixture(), img = f.element();
  f.api.setSource(img, 'old.jpg'); f.api.setSource(img, 'new.jpg');
  f.resolve('new.jpg'); f.resolve('/assets/brand/photo-badge-v5.png'); await f.flush();
  const displayed = img.src;
  f.resolve('old.jpg'); await f.flush();
  assert.equal(img.src, displayed);
  f.api.dispose(img); assert.deepEqual(f.revoked, [displayed]);
});

test('failed cross-origin rendering signals fallback without exposing the raw photo', async () => {
  const f = fixture(), img = f.element(); let errors = 0;
  img.addEventListener('error', () => errors++);
  f.api.setSource(img, 'broken.jpg'); f.pending[0].onerror(); await f.flush();
  assert.equal(errors, 1); assert.equal(img.src, undefined); assert.equal(img.dataset.mavoPhoto, 'unavailable');
});

test('the Office route stays open and never requests the badge or transforms a source', () => {
  const f = fixture('/office/crm'), img = f.element(), thumb = f.element();
  f.api.setSource(img, '/office/media/original.jpg'); f.api.setBackground(thumb, '/office/media/original.jpg');
  assert.equal(img.src, '/office/media/original.jpg'); assert.equal(img.dataset.mavoPhoto, undefined);
  assert.equal(img.events.contextmenu, undefined); assert.equal(f.pending.length, 0);
  assert.ok(thumb.style.backgroundImage.includes('/office/media/original.jpg'));
});

test('CSS thumbnails and video posters use branded bytes too, and replacement revokes old blobs', async () => {
  const f = fixture(), thumbnail = f.element(), video = f.element();
  f.api.setBackground(thumbnail, 'one.jpg'); f.resolve('one.jpg'); f.resolve('/assets/brand/photo-badge-v5.png'); await f.flush();
  assert.match(thumbnail.style.backgroundImage, /^url\("blob:/);
  f.api.setBackground(thumbnail, 'two.jpg'); assert.equal(thumbnail.style.backgroundImage, 'none');
  assert.deepEqual(f.revoked, ['blob:0']);
  f.api.setPoster(video, 'poster.jpg'); f.resolve('poster.jpg'); await f.flush();
  assert.match(video.poster, /^blob:/); assert.equal(video.src, undefined, 'video playback URL was not touched');
});

test('a CORS-blocked public source can use only its exact verified local derivative mapping', async () => {
  const crypto = require('node:crypto'), source = 'https://media.postify.co.il/public-room.jpg';
  const key = crypto.createHash('sha256').update(source).digest('hex');
  const local = '/assets/property-photos/v5/' + 'a'.repeat(64) + '.webp';
  let reads = 0;
  const f = fixture('/', { crypto: crypto.webcrypto, TextEncoder,
    fetch: async url => { assert.equal(url, '/public-photo-fallbacks.json'); reads++; return { ok: true, json: async () => ({ [key]: local }) }; }
  });
  const img = f.element(); f.api.setSource(img, source); f.pending[0].onerror();
  for (let i=0; i<10 && !f.pending.some(item => item.url === local); i++) await f.flush();
  f.resolve(local); f.resolve('/assets/brand/photo-badge-v5.png'); await f.flush();
  assert.match(img.src, /^blob:/); assert.equal(reads, 1);
});

test('the deployed fallback map cannot route around a catalog withdrawal', () => {
  const path = require('node:path');
  const map = JSON.parse(fs.readFileSync(path.join(__dirname, '../public-photo-fallbacks.json'), 'utf8'));
  assert.deepEqual(map, {}, 'legacy recovery code must not have a public static-photo route');
});

test('the Pages release contains no static catalog-photo copies outside the active-media gate', () => {
  const path = require('node:path');
  const directory = path.join(__dirname, '../assets/property-photos');
  function files(root) {
    if (!fs.existsSync(root)) return [];
    return fs.readdirSync(root, { withFileTypes: true }).flatMap(entry => {
      const filename = path.join(root, entry.name);
      return entry.isDirectory() ? files(filename) : [filename];
    });
  }
  assert.equal(files(directory).length, 0, 'Pages can serve these known files even after a D1 withdrawal');
});

test('public photo requests use configured delivery without altering source identity',async()=>{
 const canonical='https://media.mavorealestate.com/property-42/revision-3/00-'+('a'.repeat(64))+'.webp';
 const delivery='https://mavo-catalog-pilot-20261011.maor-bezalel.workers.dev'+new URL(canonical).pathname;
 const f=fixture('/',{MavoMedia:{deliveryUrl:url=>url===canonical?delivery:url}}),img=f.element();
 f.api.setSource(img,canonical);assert.ok(f.pending.some(item=>item.url===delivery));assert.ok(!f.pending.some(item=>item.url===canonical));
 f.resolve(delivery);f.resolve('/assets/brand/photo-badge-v5.png');await f.flush();assert.match(img.src,/^blob:/);
});

test('a denied gated asset never requests a local legacy fallback',async()=>{
 let requests=0;const canonical='https://media.mavorealestate.com/property-42/revision-3/00-'+('a'.repeat(64))+'.webp';
 const crypto=require('node:crypto');const f=fixture('/',{crypto:crypto.webcrypto,TextEncoder,fetch:async()=>{requests++;throw Error('must not revive');}}),img=f.element();
 f.api.setSource(img,canonical);f.pending[0].onerror();await f.flush();assert.equal(requests,0);assert.equal(img.dataset.mavoPhoto,'unavailable');assert.equal(img.dataset.mavoSourceUrl,canonical);
});

test('a photo shown twice is drawn once, and prefetch warms the same branded bytes', async () => {
  const f = fixture(), first = f.element(), second = f.element(), later = f.element();
  f.api.setSource(first, 'room.jpg'); f.resolve('room.jpg'); f.resolve('/assets/brand/photo-badge-v5.png'); await f.flush();
  f.api.setSource(second, 'room.jpg'); await f.flush();
  assert.equal(second.dataset.mavoPhoto, 'ready');
  f.api.prefetch('next.jpg'); f.resolve('next.jpg'); await f.flush();
  f.api.setSource(later, 'next.jpg'); await f.flush();
  assert.equal(later.dataset.mavoPhoto, 'ready');
  assert.deepEqual(f.pending.map(p => p.url).filter(u => !u.includes('badge')), ['room.jpg', 'next.jpg']);
});

test('a swiped photo follows the finger, slides out, and the next photo slides in', () => {
  const timers = [];
  const f = fixture('/', { getComputedStyle: () => ({ direction: 'rtl' }), setTimeout: fn => timers.push(fn) });
  let photo = { style: {} };
  const host = { ...f.element(), clientWidth: 300 }, steps = [];
  const go = f.api.swipe(host, dir => { steps.push(dir); photo = { style: {} }; }, () => photo);
  const touch = (x, y = 100) => ({ clientX: x, clientY: y });
  const first = photo;
  host.events.touchstart({ touches: [touch(100)] });
  host.events.touchmove({ touches: [touch(160)] });
  assert.equal(first.style.transform, 'translateX(60px)');
  host.events.touchend({ changedTouches: [touch(180)] });
  assert.deepEqual(steps, []);
  assert.equal(first.style.transform, 'translateX(300px)');   // RTL forward leaves to the right
  timers.pop()();   // the slide-out timer; the first one only re-enables taps
  assert.deepEqual(steps, [1]);
  assert.equal(photo.style.transform, '');
  assert.equal(photo.style.opacity, '');
  timers.length = 0;
  // A vertical scroll and a short drag snap back without changing the photo.
  host.events.touchstart({ touches: [touch(100)] });
  host.events.touchend({ changedTouches: [touch(120, 300)] });
  host.events.touchstart({ touches: [touch(100)] });
  host.events.touchend({ changedTouches: [touch(125)] });
  assert.deepEqual(steps, [1]);
  go(-1); timers.shift()();
  assert.deepEqual(steps, [1, -1]);
});

test('a list photo is drawn at the size shown, and the gallery reuses that one download at full size', async () => {
  const f = fixture(), card = { ...f.element(), clientWidth: 380, clientHeight: 285 }, gallery = f.element();
  f.api.setSource(card, 'room.jpg', { fit: true });
  f.resolve('room.jpg'); f.resolve('/assets/brand/photo-badge-v5.png'); await f.flush();
  assert.equal(card.dataset.mavoPhoto, 'ready');
  assert.deepEqual(f.draws[0].slice(1), [0, 0, 480, 360], 'the next 160px step above a 380px card');
  f.api.setSource(gallery, 'room.jpg'); await f.flush();
  assert.equal(gallery.dataset.mavoPhoto, 'ready');
  assert.deepEqual(f.draws[2].slice(1), [0, 0, 1280, 960], 'the gallery is never downscaled');
  assert.equal(f.pending.filter(p => p.url === 'room.jpg').length, 1, 'media is not stored by the browser, so the page keeps the one download');
  // A larger copy that already exists serves a smaller request without drawing again.
  const thumb = { ...f.element(), clientWidth: 80, clientHeight: 60 };
  f.api.setBackground(thumb, 'room.jpg'); await f.flush();
  assert.equal(thumb.dataset.mavoPhoto, 'ready'); assert.equal(f.draws.length, 4);
});

test('a hidden or unmeasured element keeps the full size, and a dense screen is capped at twice the shown size', async () => {
  const f = fixture('/', { devicePixelRatio: 3 }), unknown = f.element(), card = { ...f.element(), clientWidth: 360, clientHeight: 270 };
  f.api.setSource(unknown, 'one.jpg', { fit: true }); f.api.setSource(card, 'two.jpg', { fit: true });
  f.resolve('one.jpg'); f.resolve('two.jpg'); f.resolve('/assets/brand/photo-badge-v5.png'); await f.flush();
  assert.deepEqual(f.draws[0].slice(1), [0, 0, 1280, 960]);
  assert.deepEqual(f.draws[2].slice(1), [0, 0, 800, 600]);
});

test('waiting photos take turns six at a time, and a photo the visitor opened skips the line', async () => {
  const f = fixture(), lazy = Array.from({ length: 8 }, () => ({ ...f.element(), loading: 'lazy' }));
  lazy.forEach((image, index) => f.api.setSource(image, 'card-' + index + '.jpg', { fit: true }));
  const requested = () => f.pending.map(p => p.url).filter(url => !url.includes('badge'));
  assert.deepEqual(requested(), [0, 1, 2, 3, 4, 5].map(index => 'card-' + index + '.jpg'));
  const opened = f.element();
  f.api.setSource(opened, 'gallery.jpg');
  assert.equal(requested().at(-1), 'gallery.jpg');
  f.resolve('card-0.jpg'); f.resolve('/assets/brand/photo-badge-v5.png'); await f.flush();
  assert.equal(lazy[0].dataset.mavoPhoto, 'ready');
  assert.ok(!requested().includes('card-6.jpg'), 'the opened photo still counts toward the six');
  f.resolve('gallery.jpg'); await f.flush();
  assert.equal(opened.dataset.mavoPhoto, 'ready');
  assert.ok(requested().includes('card-6.jpg'), 'a finished photo lets the next one start');
  assert.ok(!requested().includes('card-7.jpg'));
});

test('a waiting photo starts only near the screen, or earlier when it is warmed, and only once', async () => {
  const observed = [];
  class IntersectionObserver { constructor(callback, options) { this.callback = callback; this.options = options; } observe(element) { observed.push(this); } disconnect() { this.disconnected = true; } }
  const f = fixture('/', { IntersectionObserver }), far = { ...f.element(), loading: 'lazy' }, near = { ...f.element(), loading: 'lazy' };
  f.api.setSource(far, 'far.jpg', { fit: true }); f.api.setSource(near, 'near.jpg', { fit: true });
  assert.equal(f.pending.length, 0, 'nothing is downloaded for a card that is far from the screen');
  assert.equal(observed[0].options.rootMargin, '1200px 200px');
  f.api.warm(far); f.api.warm(far); observed[0].callback([{ isIntersecting: true }]);
  observed[1].callback([{ isIntersecting: true }]);
  assert.deepEqual(f.pending.map(p => p.url).filter(url => !url.includes('badge')), ['far.jpg', 'near.jpg']);
  f.api.warm(f.element());
});

test('queued downloads skip removed cards and prioritize the new viewport', async () => {
  const f=fixture('/',{innerWidth:390,innerHeight:844});
  const cards=Array.from({length:9},(_,i)=>({...f.element(),loading:'lazy',isConnected:true,
    getBoundingClientRect:()=>({top:i===8?20:1000,bottom:1300,left:10,right:370})}));
  cards.forEach((card,i)=>f.api.setSource(card,i+'.jpg'));
  cards[6].isConnected=false;
  f.resolve('0.jpg');f.resolve('/assets/brand/photo-badge-v5.png');await f.flush();
  assert.equal(f.pending.at(-1).url,'8.jpg');
  f.resolve('1.jpg');await f.flush();
  assert.equal(f.pending.at(-1).url,'7.jpg');
  assert.ok(!f.pending.some(p=>p.url==='6.jpg'));
  assert.equal(cards[0].loading,'eager');
});

test('urgent above-the-fold photos request fetchPriority=high while background lazy photos do not', async () => {
  const f = fixture();
  const heroCard = f.element();
  const lazyCard = { ...f.element(), loading: 'lazy' };
  f.api.setSource(heroCard, 'hero.jpg', { fit: true });
  f.api.setSource(lazyCard, 'lazy.jpg', { fit: true });
  const heroReq = f.pending.find(p => p.url === 'hero.jpg');
  const lazyReq = f.pending.find(p => p.url === 'lazy.jpg');
  assert.equal(heroReq.fetchPriority, 'high');
  assert.equal(lazyReq.fetchPriority, undefined);
});

test('a map cover uses the advertised gated variant and cannot stand in for the full gallery',async()=>{
 const f=fixture('/',{MavoMedia:{deliveryUrl:url=>url.replace('media.mavorealestate.com','example.test')}});
 const original='https://media.mavorealestate.com/property-123/revision-2/00-'+ 'a'.repeat(64)+'.webp';
 const full='https://example.test/'+original.split('/').slice(3).join('/');
 const small=full.replace('/property-','/map-cover/property-');
 const target={...f.element(),closest:()=>true,clientWidth:400,clientHeight:240};
 f.api.enableMapCovers(true);f.api.setSource(target,original,{fit:true});
 f.resolve(small);f.resolve('/assets/brand/photo-badge-v5.png');await f.flush();
 assert.equal(target.dataset.mavoPhoto,'ready');
 assert.equal(f.draws[0][3],384);
 const gallery=f.element();f.api.setSource(gallery,original);
 f.resolve(full);await f.flush();
 assert.equal(gallery.dataset.mavoPhoto,'ready');assert.equal(f.draws[2][3],1280);
});

test('no preview probe before activation and a failed enabled preview recovers through the active source',async()=>{
 for(const enabled of [false,true]){
  const f=fixture('/',{MavoMedia:{deliveryUrl:url=>url}});
  const url='https://media.mavorealestate.com/property-1/revision-1/00-'+ 'a'.repeat(64)+'.webp';
  const img={...f.element(),closest:()=>true,clientWidth:145,clientHeight:100};
  if(enabled)f.api.enableMapCovers(true);
  f.api.setSource(img,url,{fit:true});
  if(enabled){assert.match(f.pending[0].url,/map-cover/);f.pending[0].onerror();await f.flush();}
  else assert.equal(f.pending[0].url,url);
  f.resolve(url);f.resolve('/assets/brand/photo-badge-v5.png');await f.flush();
  assert.equal(img.dataset.mavoPhoto,'ready');
 }
});

test('a failed map preview does not turn off small images for the rest of the catalog',async()=>{
 const f=fixture(),image=()=>({...f.element(),closest:()=>true,clientWidth:240});
 const src=i=>'https://media.mavorealestate.com/property-1/revision-1/0'+i+'-'+'a'.repeat(64)+'.webp';
 f.api.enableMapCovers(true);
 f.api.setSource(image(),src(1),{fit:true});
 f.pending[0].onerror();await f.flush();
 f.resolve(src(1));f.resolve('/assets/brand/photo-badge-v5.png');await f.flush();
 f.api.setSource(image(),src(2),{fit:true});
 assert.equal(f.pending.at(-1).url,src(2).replace('/property-','/map-cover/property-'));
 f.api.enableMapCovers(false);
 f.api.setSource(image(),src(3),{fit:true});
 assert.equal(f.pending.at(-1).url,src(3));
});

test('a warmed map marker reuses its branded cover and ignores detached markers',async()=>{
 const f=fixture('/',{devicePixelRatio:2});
 f.api.prepareCover('missing.jpg',{isConnected:false});
 assert.equal(f.pending.length,0);
 f.api.prepareCover('map.jpg',{isConnected:true});
 f.resolve('map.jpg');f.resolve('/assets/brand/photo-badge-v5.png');await f.flush();
 assert.equal(f.draws.length,2);
 const target={...f.element(),loading:'lazy',clientWidth:248,clientHeight:126};
 f.api.setSource(target,'map.jpg',{fit:true});await f.flush();
 assert.equal(f.pending.filter(p=>p.url==='map.jpg').length,1);
 assert.equal(f.draws.length,2);
 assert.equal(target.dataset.mavoPhoto,'ready');
});

test('a visitor opening a group can start a lazy cover ahead of six waiting cards',()=>{
 const observed=[];
 class IntersectionObserver {
  constructor(callback){this.callback=callback;}
  observe(){observed.push(this);}
  disconnect(){}
 }
 const f=fixture('/',{IntersectionObserver});
 for(let i=0;i<7;i++){
  f.api.setSource({...f.element(),loading:'lazy'},i+'.jpg');
  observed.at(-1).callback([{isIntersecting:true}]);
 }
 const photo={...f.element(),loading:'lazy',clientWidth:160};
 f.api.setSource(photo,'opened.jpg',{fit:true});
 f.api.warm(photo,true);
 assert.equal(f.pending.at(-1).url,'opened.jpg');
 assert.equal(f.pending.at(-1).fetchPriority,'high');
 assert.ok(!f.pending.some(p=>p.url==='6.jpg'));
});

test('gallery thumbnails and small card share one preview without downscaling the full view',async()=>{
 const f=fixture(), url='https://media.mavorealestate.com/property-42/revision-1/00-'+'a'.repeat(64)+'.webp';
 const preview=url.replace('/property-','/map-cover/property-');
 f.api.enableMapCovers(true);
 const thumb={...f.element(),clientWidth:60},card={...f.element(),clientWidth:300};
 f.api.setBackground(thumb,url);f.api.setSource(card,url,{fit:true});
 assert.deepEqual(f.pending.map(r=>r.url),[preview,'/assets/brand/photo-badge-v5.png']);
 f.resolve(preview);f.resolve('/assets/brand/photo-badge-v5.png');await f.flush();
 assert.equal(card.dataset.mavoPhoto,'ready');assert.match(thumb.style.backgroundImage,/blob:/);
 f.api.dispose(thumb);assert.equal(thumb.dataset.mavoSourceUrl,undefined);
 const full=f.element();f.api.setSource(full,url);f.resolve(url);await f.flush();
 assert.equal(f.draws.at(-2)[3],1280);
});
test('retina cards keep originals even when thumbnail delivery is enabled',()=>{
 const f=fixture('/',{devicePixelRatio:2});
 f.api.enableMapCovers(true);
 const url='https://media.mavorealestate.com/property-42/revision-1/00-'+'a'.repeat(64)+'.webp';
 f.api.setSource({...f.element(),clientWidth:280},url,{fit:true});
 assert.equal(f.pending[0].url,url);
});

test('automatic map cards never request an original when thumbnails are disabled or fail',async()=>{
 for(const enabled of [true,false]){
  const f=fixture('/'),url='https://media.mavorealestate.com/property-123/revision-2/00-'+ 'a'.repeat(64)+'.webp';
  f.api.enableMapCovers(enabled);
  f.api.setSource(f.element(),url,{fit:true,thumbnailOnly:true});
  if(enabled){assert.match(f.pending[0].url,/map-cover/);f.pending[0].onerror();await f.flush();}
  assert.ok(!f.pending.some(r=>r.url===url),'original must not be requested');
 }
});
