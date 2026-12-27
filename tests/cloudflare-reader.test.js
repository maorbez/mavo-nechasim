'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const db = require('../db');
const media = require('../public-media');
const hash = 'a'.repeat(64);
const asset = (index, ext = 'webp') => `https://media.mavorealestate.com/property-64/revision-1/${index}-${hash}.${ext}`;
function row(overrides = {}) {
  return {id:64,type:'rent',price:'5000',price_label:'5000 לחודש',title:'נכס ציבורי',location:'תל אביב | פלורנטין',rooms:2,baths:1,sqm:60,extra:'מיקום משוער',description:'מרפסת בשטח 8 מ״ר',emoji:'',bg:'',lat:null,lng:null,photos:[asset('00')],has_elevator:false,has_shelter:true,has_parking:false,active:true,media_manifest:null,...overrides};
}
const response = data => ({ok:true,json:async()=>data});
test('production catalog uses keyless same-origin Cloudflare API with active Office identities', async () => {
  let request;
  const result = await db.loadMavoProperties({renderStatus:false,fetchImpl:async(url,init)=>{request={url,init};return response([row()]);}});
  assert.equal(request.url,'/api/properties');
  assert.equal(request.init.cache,'no-store');
  assert.equal(request.init.credentials,'omit');
  assert.equal(request.init.redirect,'error');
  assert.equal(request.init.headers.Authorization,undefined);
  assert.equal(request.init.headers.apikey,undefined);
  assert.equal(result.source,'cloudflare');
  assert.equal(result.degraded,false);
  assert.equal(result.properties[0].id,64);
});
test('API origin is configurable HTTPS origin only; unsafe config fails before network access', async () => {
  let calls=0;
  await db.fetchPropertiesFromDB({apiOrigin:'https://catalog.example.test/',fetchImpl:async(url)=>{calls++;assert.equal(url,'https://catalog.example.test/api/properties');return response([]);}});
  for(const apiOrigin of ['http://catalog.example.test','//evil.test','https://u:p@evil.test','https://evil.test/office','https://evil.test?key=x','https://evil.test#x','https://evil.test/../',' https://evil.test']) {
    await assert.rejects(db.fetchPropertiesFromDB({apiOrigin,fetchImpl:async()=>{calls++;return response([]);}}));
  }
  assert.equal(calls,1);
});
test('browser reads provider and origin config without overwriting them or creating Supabase globals', async () => {
  const window={MavoMedia:media,MAVO_CATALOG_API_ORIGIN:'https://catalog.example.test',fetch:async(url)=>{assert.equal(url,'https://catalog.example.test/api/properties');return response([]);}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../db'),'utf8'),{window,URL,AbortController,setTimeout,clearTimeout});
  const result=await window.loadMavoProperties({renderStatus:false});
  assert.equal(result.source,'cloudflare');assert.equal(window.SUPABASE_KEY,undefined);assert.equal(window.SUPABASE_URL,undefined);
});
test('legitimate nullable public metadata preserves exact source nulls and established display defaults', async () => {
  const source=row({price_label:null,emoji:null,bg:null,has_elevator:null,has_shelter:null,has_parking:null});
  const result=await db.loadMavoProperties({renderStatus:false,fetchImpl:async()=>response([source])});
  assert.equal(result.source,'cloudflare');assert.equal(result.degraded,false);
  const property=result.properties[0];
  assert.equal(property.priceLabel,'₪ 5,000 / חודש');assert.equal(property.emoji,'🏠');
  assert.equal(property.bg,'linear-gradient(135deg,#1a3a5c,#2d6a9f)');
  assert.equal(property.hasElevator,false);assert.equal(property.hasShelter,false);assert.equal(property.hasParking,false);
  assert.deepEqual(db.validatePublicProjection(source),source);
  const known=db.mapDbRow(row());assert.equal(known.hasElevator,false);assert.equal(known.hasShelter,true);assert.equal(known.hasParking,false);
  for(const overrides of [{active:null},{price:null},{title:null},{location:null},{extra:null},{description:null},{price_label:0},{emoji:0},{bg:0},{has_elevator:'unknown'}]) {
    const invalid=await db.loadMavoProperties({renderStatus:false,fetchImpl:async()=>response([row(overrides)])});
    assert.equal(invalid.source,'unavailable');assert.deepEqual(invalid.properties,[]);
  }
});

test('malformed, private, inactive, duplicate, excessive and invalid media responses fail closed with no stale fallback', async () => {
  const cases=[{},[row({customer_phone:'private'})],[row({id:'64'})],[row({id:0})],[row({active:false})],[row({lat:32})],[row({photos:['https://forms.mavorealestate.com/office/private.jpg']})],[row({has_parking:'yes'})],[row({type:'private'})],[row({sqm:-1})],[row({title:null})],[row({media_manifest:{version:1,cover_media_id:'x',items:[{id:'x',type:'image',url:asset('00'),private_path:'/office/private'}]}})],[row({media_manifest:{version:1,cover_media_id:'v',items:[{id:'v',type:'video',url:asset('00','mp4')}]}})],[row(),row()],Array.from({length:1001},(_,i)=>row({id:i+1,photos:[]}))];
  for(const data of cases) {
    let calls=0;
    const result=await db.loadMavoProperties({renderStatus:false,fetchImpl:async()=>{calls++;return response(data);},fetchSnapshot:()=>{throw Error('must not load stale data');}});
    assert.equal(result.source,'unavailable',JSON.stringify(data).slice(0,120));assert.deepEqual(result.properties,[]);assert.equal(result.degraded,true);assert.equal(calls,1);
  }
});
test('new-provider manifest assets remain bound to the exact public number and immutable revision paths', async () => {
  for (const url of [asset('00').replace('/property-64/','/property-65/'),'https://tnkiwgewdancvmkhzlwz.supabase.co/storage/v1/object/public/property-photos/arbitrary.jpg']) {
    const result=await db.loadMavoProperties({renderStatus:false,fetchImpl:async()=>response([row({media_manifest:{version:1,cover_media_id:'image',items:[{id:'image',type:'image',url}]}})])});
    assert.equal(result.source,'unavailable');assert.deepEqual(result.properties,[]);
  }
});

test('transport, status and JSON errors never retry another provider; empty live result remains authoritative', async () => {
  for(const fetchImpl of [async()=>{throw Error('offline');},async()=>({ok:false,status:503}),async()=>({ok:true,json:async()=>{throw SyntaxError('invalid');}})]) {
    const result=await db.loadMavoProperties({fetchImpl,renderStatus:false});assert.equal(result.source,'unavailable');assert.deepEqual(result.properties,[]);
  }
  const result=await db.loadMavoProperties({fetchImpl:async()=>response([]),renderStatus:false});assert.equal(result.source,'cloudflare');assert.deepEqual(result.properties,[]);assert.equal(result.degraded,false);
});
test('explicit Supabase rollback is active-only and never selected by failure or URL alone', async () => {
  let request;
  const result=await db.loadMavoProperties({provider:'supabase',renderStatus:false,fetchImpl:async(url,init)=>{request={url,init};return response([row()]);}});
  assert.equal(result.source,'supabase');assert.match(request.url,/active=eq\.true&order=id\.asc$/);assert.ok(request.init.headers.apikey);
  await assert.rejects(db.fetchPropertiesFromDB({provider:'unknown',fetchImpl:async()=>{throw Error('should not fetch');}}));
  await db.fetchPropertiesFromDB({supabaseUrl:'https://ignored.example.test',fetchImpl:async(url)=>{assert.equal(url,'/api/properties');return response([]);}});
});
test('Cloudflare mapping preserves gallery order, independent image/video cover, fallback, safe card facts and public share URLs', async () => {
  const manifest={version:1,cover_media_id:'v',items:[{id:'b',type:'image',url:asset('00')},{id:'v',type:'video',url:asset('01','mp4'),poster_url:asset('02'),fallback_url:asset('00')},{id:'a',type:'image',url:asset('03')}]};
  const [property]=await db.fetchPropertiesFromDB({fetchImpl:async()=>response([row({media_manifest:manifest})])});
  const resolved=media.resolve(property);
  assert.equal(resolved.cover.id,'v');assert.deepEqual(resolved.items.map(i=>i.id),['b','v','a']);
  assert.deepEqual(media.imageCandidates(resolved),[asset('02'),asset('00'),asset('03')]);
  assert.equal(property.priceLabel,'₪ 5,000 לחודש');assert.equal(property.balconySqm,8);
  assert.equal(property.publicLocationMode,'approximate');assert.equal(property.lat,null);assert.equal(property.lng,null);
  assert.equal(media.shareUrl(property),'https://forms.mavorealestate.com/public/property-preview/64');
  assert.equal(media.shareUrl({...property,media_manifest:null}),'https://forms.mavorealestate.com/public/property-preview/64');
  assert.equal(media.shareUrl({...property,media_manifest:{}}),'https://mavorealestate.com/?prop=64');
});
test('public site retires no-op lead backup and local admin authority while keeping write-only Office intake', () => {
  const app=fs.readFileSync(require.resolve('../app.js'),'utf8');
  assert.doesNotMatch(app,/saveLeadToDB|\/rest\/v1\/leads/);
  const admin=fs.readFileSync(require.resolve('../admin.html'),'utf8');
  assert.match(admin,/https:\/\/mavo-office-production\.up\.railway\.app\/office\/crm/);
  assert.doesNotMatch(admin,/localStorage|sessionStorage|signInWithPassword|PASSWORD|function save/);
  const looking=fs.readFileSync(require.resolve('../looking.js'),'utf8');
  assert.match(looking,/https:\/\/forms\.mavorealestate\.com\/public\/search-requests/);
  assert.match(looking,/data\.saved!==true/);
});

// The page asks for the catalog while it is still downloading; the reader may use that answer once.
function earlyBrowser(early, onFetch) {
  const window={MavoMedia:media,MAVO_CATALOG_API_ORIGIN:'https://catalog.example.test',MAVO_EARLY_CATALOG:early,
    fetch:async url=>{onFetch(url);return response([row({title:'מענה חדש'})]);}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../db'),'utf8'),{window,URL,AbortController,setTimeout,clearTimeout});
  return window;
}
const earlyUrl='https://catalog.example.test/api/properties';
test('an early page-load answer is validated, used once and reported with its own request time', async () => {
  let fetches=0;const started=Date.now()-800;
  const window=earlyBrowser({url:earlyUrl,started,response:Promise.resolve(response([row()]))},()=>fetches++);
  const first=await window.loadMavoProperties({renderStatus:false});
  assert.equal(fetches,0);assert.equal(first.properties[0].title,'נכס ציבורי');assert.equal(first.requestedAt,started);assert.equal(window.MAVO_EARLY_CATALOG,null);
  const second=await window.loadMavoProperties({renderStatus:false});
  assert.equal(fetches,1);assert.equal(second.properties[0].title,'מענה חדש');assert.equal(second.requestedAt,undefined);
  const invalid=earlyBrowser({url:earlyUrl,started:Date.now(),response:Promise.resolve(response([row({customer_phone:'private'})]))},()=>fetches++);
  const refused=await invalid.loadMavoProperties({renderStatus:false});
  assert.equal(refused.source,'unavailable');assert.equal(refused.properties.length,0);
});
test('a stale, mismatched or failed early answer is ignored and a fresh request is made', async () => {
  const cases=[
    {url:earlyUrl,started:Date.now()-6000,response:Promise.resolve(response([row()]))},
    {url:'https://other.example.test/api/properties',started:Date.now(),response:Promise.resolve(response([row()]))},
    {url:earlyUrl,started:Date.now(),response:Promise.reject(new Error('offline'))},
    {url:earlyUrl,started:Date.now(),response:Promise.resolve({ok:false,status:503})},
    {url:earlyUrl,started:Date.now()+60000,response:Promise.resolve(response([row()]))},
  ];
  for(const early of cases){
    early.response.catch(()=>{});let fetches=0;
    const window=earlyBrowser(early,url=>{fetches++;assert.equal(url,earlyUrl);});
    const result=await window.loadMavoProperties({renderStatus:false});
    assert.equal(fetches,1);assert.equal(result.properties[0].title,'מענה חדש');assert.equal(result.requestedAt,undefined);
  }
});
test('the session ages an early answer from its request, never from the later refresh', async () => {
  let time=100000;const timers=[];
  const session=db.createCatalogSession({now:()=>time,setTimeout:(fn,ms)=>{timers.push(ms);return timers.length;},clearTimeout(){},
    load:async()=>({properties:[],degraded:false,requestedAt:time-4000})});
  await session.refresh();
  assert.equal(session.current.degraded,false);assert.equal(timers[1],41000);assert.equal(timers[0],56000,'expires 60 seconds after the early request');
  const old=db.createCatalogSession({now:()=>time,setTimeout(){},clearTimeout(){},load:async()=>({properties:[],degraded:false,requestedAt:time-61000})});
  await old.refresh();assert.equal(old.current.degraded,true);
});
test('the early request is public, keyless and silent on a hidden or offline page', () => {
  const code=fs.readFileSync(require.resolve('../public-catalog-config.js'),'utf8');
  const run=(hidden,onLine)=>{const calls=[];const window={document:{hidden},navigator:{onLine},fetch:(url,init)=>{calls.push({url,init});return Promise.resolve(response([]));}};vm.runInNewContext(code,{window,Date});return {window,calls};};
  const shown=run(false,true);
  assert.equal(shown.calls.length,1);assert.equal(shown.calls[0].url,'https://mavo-catalog-pilot-20261011.maor-bezalel.workers.dev/api/properties');
  assert.deepEqual(JSON.parse(JSON.stringify(shown.calls[0].init)),{cache:'no-store',credentials:'omit',redirect:'error',headers:{Accept:'application/json'}});
  assert.equal(shown.window.MAVO_EARLY_CATALOG.url,shown.calls[0].url);
  for(const [hidden,onLine] of [[true,true],[false,false]]){const quiet=run(hidden,onLine);assert.equal(quiet.calls.length,0);assert.equal(quiet.window.MAVO_EARLY_CATALOG,undefined);}
});

test('discard an early response that ages out during JSON parsing', async () => {
  const early={url:earlyUrl,started:Date.now(),response:Promise.resolve({ok:true,json:async()=>{
    early.started-=7000;
    return [row()];
  }})};
  let calls=0;
  const result=await earlyBrowser(early,()=>calls++).loadMavoProperties({renderStatus:false});
  assert.equal(calls,1);
  assert.equal(result.properties[0].title,'מענה חדש');
});

test('early requests are revoked before session startup on hide, offline or pagehide', () => {
  for (const event of ['visibilitychange','offline','pagehide']) {
    const listeners={};
    const addEventListener=(name,fn)=>listeners[name]=fn;
    const window={AbortController,addEventListener,document:{hidden:false,addEventListener},
      navigator:{onLine:true},fetch:async()=>response([])};
    vm.runInNewContext(fs.readFileSync(require.resolve('../public-catalog-config.js'),'utf8'),{window});
    const early=window.MAVO_EARLY_CATALOG;
    window.document.hidden=event==='visibilitychange';
    listeners[event]();
    assert.equal(early.cancelled,true);
    assert.equal(window.MAVO_EARLY_CATALOG,null);
  }
});

test('catalog timeout covers stalled JSON bodies', {timeout:1000}, async () => {
  const result=await db.loadMavoProperties({renderStatus:false,timeoutMs:10,
    fetchImpl:async()=>({ok:true,json:()=>new Promise(()=>{})})});
  assert.equal(result.source,'unavailable');
});

test('compact pin data preserves every city and neighborhood placement', () => {
  const catalog=require('../catalog');
  const full=require('../assets/regions/neighborhood-catalog-2026-10-08.json');
  const compact=require('../assets/regions/map-labels-v1.json');
  assert.equal(compact.version,full.version);
  for (const city of full.cities) {
    for (const area of [null,...full.areas.filter(a=>a.city_id===city.id)]) {
      const property={city:city.name,hood:area?.name};
      assert.deepEqual(catalog.mapPosition(property,compact),catalog.mapPosition(property,full));
    }
  }
});

test('a stalled first connection hands off once, while an arrived response keeps its body deadline', async()=>{
 const source=fs.readFileSync(require.resolve('../public-catalog-config.js'),'utf8');
 for(const connected of [true,false]){
  const timers=new Map();let requests=0;
  const window={MavoMedia:media,AbortController,document:{hidden:false},navigator:{onLine:true},
   setTimeout(fn,ms){timers.set(ms,fn);return ms;},clearTimeout(ms){timers.delete(ms);},
   fetch(url,options){
    requests++;
    if(connected||requests>1)return Promise.resolve(response([row()]));
    return new Promise((_,reject)=>options.signal.addEventListener('abort',()=>reject(new Error('cancelled'))));
   }
  };
  vm.runInNewContext(source,{window,Date});
  vm.runInNewContext(fs.readFileSync(require.resolve('../db'),'utf8'),{window,URL,AbortController,setTimeout,clearTimeout});
  const result=window.loadMavoProperties({renderStatus:false});
  await Promise.resolve();
  assert.equal(timers.has(2200),!connected);
  assert.equal(timers.has(5000),true);
  timers.get(2200)?.();
  const value=await result;
  assert.equal(value.properties.length,1);
  assert.equal(requests,connected?1:2);
  assert.equal(timers.size,0);
 }
});

test('an early access denial or rate limit does not trigger a duplicate catalog read',async()=>{
 for(const status of [403,429]){
  let calls=0;
  const browser=earlyBrowser({url:earlyUrl,started:Date.now(),response:Promise.resolve({ok:false,status})},()=>calls++);
  const result=await browser.loadMavoProperties({renderStatus:false});
  assert.equal(calls,0);
  assert.equal(result.source,'unavailable');
  assert.equal(result.properties.length,0);
 }
});
