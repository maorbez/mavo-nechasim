import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker, {signatureFor} from '../worker.mjs';

const INDEX_HTML = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const GENERIC_LOGO = 'https://mavorealestate.com/assets/brand/mavo-share-v38.png';
const HASH_A = 'f768bd521135648e12baf4814512b52a89731a15f2f5b2191bec80c6973d5d03';
const HASH_B = '35ff2fea8789332c681059d06fb8173667b8e1740997c9540a818ef74f3a016d';

function setup(extraEnv = {}) {
  const sql = new DatabaseSync(':memory:');
  sql.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const db = {
    prepare(q) {
      return {
        bind(...v) {
          return {
            async first() { return sql.prepare(q).get(...v) || null; },
            async all() { return {results: sql.prepare(q).all(...v)}; },
            async run() { const r = sql.prepare(q).run(...v); return {meta: {changes: Number(r.changes)}}; },
          };
        },
      };
    },
  };
  const assets = {
    async fetch(req) {
      const u = new URL(req.url);
      if (u.pathname === '/' || u.pathname === '/index.html') {
        return new Response(INDEX_HTML, {
          status: 200,
          headers: {'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=600', 'etag': '"static-index"'},
        });
      }
      if (u.pathname === '/assets/brand/photo-badge-v5.png')
        return new Response(readFileSync(new URL('../../assets/brand/photo-badge-v5.png',import.meta.url)),{headers:{'content-type':'image/png'}});
      return new Response('Not found', {status: 404});
    },
  };
  const env = {
    CATALOG: db,
    ASSETS: assets,
    PUBLISHER_HMAC: 'synthetic-test-key-only-12345678901234567890',
    OFFICE_PREVIEW:{async fetch(req) {
      const id = new URL(req.url).pathname.split('/').pop();
      return office(id);
    }},
    PUBLIC_MEDIA_BUCKET:{
      async head(key) {
        return {key, size:42, httpEtag:'"static"', customMetadata:{sha256:key.split('-').pop().split('.')[0]},httpMetadata:{contentType:'image/webp'}};
      },
      async get(key) {return {...await this.head(key),body:new Blob([key]).stream()};}
    },
    IMAGES:{input(stream) {
      return {stream, transform(size) {this.size=size;return this;},
        draw(image,position) {this.badge=image;this.position=position;return this;},
        async output(options) {
          assert.deepEqual(this.size,{width:1200,height:900,fit:'cover'});
          assert.deepEqual(this.badge.size,{width:288,height:288});
          assert.deepEqual(this.position,{top:23,left:23});
          assert.deepEqual(options,{format:'image/jpeg',quality:85});
          const logo = await new Response(this.badge.stream).arrayBuffer();
          assert.deepEqual(Buffer.from(logo),readFileSync(new URL('../../assets/brand/photo-badge-v5.png',import.meta.url)));
          const key = await new Response(this.stream).text();
          return {response:()=>new Response('branded:'+key,{headers:{'content-type':'image/jpeg'}})};
        }};
    }},
    ...extraEnv,
  };
  return {env, sql};
}

async function publish(env, property, revision = 1, expected_revision = null) {
  const body = JSON.stringify({
    schema_version: 1,
    office_property_id: 'office-prop-' + property.id,
    revision,
    expected_revision,
    dispatch_id: `dispatch-${property.id}-${revision}`,
    property,
  });
  const path = '/internal/publications/' + property.id;
  const time = String(Math.floor(Date.now() / 1000));
  const sig = await signatureFor(env.PUBLISHER_HMAC, 'PUT', path, time, body);
  const res = await worker.fetch(new Request('https://synthetic.invalid' + path, {
    method: 'PUT',
    headers: {'content-type': 'application/json', 'x-mavo-time': time, 'x-mavo-signature': sig},
    body,
  }), env);
  assert.equal(res.status, 200);
}

const SITE='https://mavorealestate.com/';
const FORMS='https://forms.mavorealestate.com/public/property-preview/';
const office = id => new Response('<head><link rel="canonical" href="'+SITE+'?prop='+id+'">' +
  '<meta property="og:url" content="'+FORMS+id+'"></head>DO_NOT_FORWARD_OFFICE_BODY',
  {headers:{'content-type':'text/html; charset=utf-8'}});
const read = (env,url,method='GET',ua='WhatsApp/2.24') => worker.fetch(new Request(url,{
  method,headers:{'user-agent':ua,'cookie':'secret','authorization':'Bearer private'}
}),env);
function tag(html,name) {
  const tags=[...html.matchAll(new RegExp('<meta (?:name|property)="'+name+'" content="([^"]*)"','g'))];
  assert.equal(tags.length,1,'one '+name);
  return tags[0][1];
}
function row(id=120,legacy=false) {
  const urls=[HASH_A,HASH_B].map((hash,i)=>'https://media.mavorealestate.com/property-'+id+'/revision-1/0'+i+'-'+hash+'.webp');
  return {id,type:'rent',price:'6800',price_label:'6,800 ₪',title:'דירה '+id,location:'תל אביב',rooms:2.5,baths:1,sqm:75,
    extra:'EXCLUDED_EXTRA',description:'EXCLUDED_TEXT',emoji:null,bg:null,lat:32.111123,lng:34.999912,photos:urls,
    has_elevator:true,has_shelter:false,has_parking:null,active:true,media_manifest:legacy ? null :
      {version:1,cover_media_id:'p1',items:urls.map((url,i)=>({id:'p'+i,type:'image',url}))}};
}
function generic(html) {
  assert.equal(tag(html,'og:image'),GENERIC_LOGO);
  assert.equal(tag(html,'og:url'),SITE);
  assert.equal(tag(html,'twitter:image'),GENERIC_LOGO);
  assert.doesNotMatch(html,/דירה 120|6,800 ₪|DO_NOT_FORWARD_OFFICE_BODY|property-120\/|EXCLUDED_|\/cover\/v5-/);
}
test('direct and existing Office links return initial HTML for two public listings and their selected cover',async()=>{
  const {env}=setup();
  const rent=row(),sale={...row(105,true),type:'sale',price:'3100000',price_label:null};
  await publish(env,rent);await publish(env,sale);
  for(const [p,hash] of [[rent,HASH_B],[sale,HASH_A]]) {
    for(const url of [SITE+'?prop='+p.id,SITE+'index.html?prop='+p.id+'&utm_source=chat',FORMS+p.id]) {
      const r=await read(env,url);
      assert.equal(r.status,200);
      assert.equal(r.headers.get('cache-control'),'no-store');
      assert.equal(r.headers.get('etag'),null);
      const html=await r.text(),head=html.split('</head>')[0];
      assert.ok(head.indexOf('property="og:image"')<4096);
      assert.ok(html.includes('rel="canonical" href="'+SITE+'?prop='+p.id+'"'));
      assert.equal(tag(head,'og:url'),url.startsWith(FORMS)?FORMS+p.id:SITE+'?prop='+p.id);
      assert.equal(tag(head,'og:title'),p.title);
      const description=tag(head,'og:description');
      assert.match(description,/תל אביב · 2.5 חדרים · 75 מ״ר/);
      assert.match(description,p.type==='rent'?/6,800 ₪ לחודש · להשכרה/:/₪ 3,100,000 · למכירה/);
      assert.doesNotMatch(html,/EXCLUDED_|DO_NOT_FORWARD_OFFICE_BODY|32\.111123|34\.999912|office-prop-|dispatch-|media\.mavorealestate\.com\/property-/);
      const image=tag(head,'og:image');
      assert.equal(image,SITE+'public/property-preview/'+p.id+'/cover/v5-'+hash+'.jpg');
      assert.equal(tag(head,'twitter:image'),image);
      assert.equal(tag(head,'og:image:type'),'image/jpeg');
      assert.equal(tag(head,'og:image:height'),'900');
      const cover=await read(env,image);
      assert.equal(cover.status,200);assert.equal(cover.headers.get('content-type'),'image/jpeg');
      assert.equal(cover.headers.get('cache-control'),'no-store');
      assert.equal(await cover.text(),'branded:'+new URL(p.photos[hash===HASH_B?1:0]).pathname.slice(1));
      for (const target of [url,image]) {
        const response=await read(env,target,'HEAD');
        assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');assert.equal(await response.text(),'');
      }
    }
  }
  const person=await read(env,FORMS+120,'GET','Mozilla/5.0 Safari');
  assert.equal(person.status,302);assert.equal(person.headers.get('location'),SITE+'?prop=120');
  const browser=await read(env,SITE+'?prop=120','GET','Mozilla/5.0 Safari');
  assert.equal((await browser.text()).split('</head>')[1],INDEX_HTML.split('</head>')[1]);
});
test('homepage, absent, ambiguous, malformed, unknown and inactive property numbers stay generic',async()=>{
  const {env}=setup();
  await publish(env,{...row(),active:false});await publish(env,row(105,true));
  for (const url of [SITE,SITE+'?utm=x',SITE+'?prop=120',FORMS+120,FORMS+'105?prop=120',FORMS+'0105',FORMS+'abc',FORMS,
    ...['','0','0105','-105','105.0','1e2','105%20','105&prop=120','105&prop=105','11111111111','999','%3Cscript%3E'].map(v=>SITE+'?prop='+v)]) {
    const response=await read(env,url);
    assert.equal(response.status,200,url);const html=await response.text();generic(html);
    if(url.startsWith(SITE))assert.equal(html===INDEX_HTML,true,url);
  }
});
test('Office can hide a still-active catalog row, including image requests. No headers reach Office',async()=>{
  const {env}=setup();await publish(env,row());
  const image=tag(await (await read(env,SITE+'?prop=120')).text(),'og:image');
  for (const reject of [()=>new Response('hidden',{status:404}),()=>new Response(null,{status:302}),
    ()=>office(105),()=>new Response('<html>login</html>',{headers:{'content-type':'text/html'}}),()=>{throw Error('unavailable');}]) {
    let checked;
    env.OFFICE_PREVIEW.fetch=async req=>{checked=req;return reject();};
    for(const target of [SITE+'?prop=120',FORMS+'120'])generic(await (await read(env,target)).text());
    assert.equal((await read(env,image)).status,404);
    assert.equal(checked.url,'https://mavo-office-production.up.railway.app/public/property-preview/120');
    assert.equal(checked.headers.get('cookie'),null);assert.equal(checked.headers.get('authorization'),null);
    assert.equal(checked.redirect,'manual');assert.equal(checked.cache,'no-store');
  }
});
test('a cover change invalidates the old URL even while the original stays in the gallery, then withdrawal revokes both',async()=>{
  const {env}=setup(),p=row();await publish(env,p);
  const page=async()=> (await read(env,SITE+'?prop=120')).text();
  const first=tag(await page(),'og:image');
  p.media_manifest.cover_media_id='p0';await publish(env,p,2,1);
  const next=tag(await page(),'og:image');
  assert.notEqual(first,next);assert.ok(next.includes(HASH_A));
  assert.equal((await read(env,first)).status,404);assert.equal((await read(env,next)).status,200);
  assert.equal((await read(env,next+'?raw')).status,404);
  assert.equal((await read(env,next.replace('120/','105/'))).status,404);
  await publish(env,{...p,active:false},3,2);
  generic(await page());assert.equal((await read(env,next)).status,404);
});
test('no cover, absent R2, bad metadata, missing renderer or recovery-only storage use the brand, not another photo',async()=>{
  for(const scenario of ['no-photos','missing','integrity','no-images','retired']) {
    const {env}=setup(),p=row();
    if(scenario==='no-photos'){p.media_manifest=null;p.photos=[];}
    if(scenario==='missing')env.PUBLIC_MEDIA_BUCKET.head=async()=>null;
    if(scenario==='integrity')env.PUBLIC_MEDIA_BUCKET.head=async()=>({key:'invalid'});
    if(scenario==='no-images')delete env.IMAGES;
    if(scenario==='retired'){p.media_manifest=null;p.photos=['https://tnkiwgewdancvmkhzlwz.supabase.co/storage/v1/object/public/property-photos/legacy.jpg'];}
    await publish(env,p);
    const html=await (await read(env,SITE+'?prop=120')).text();
    assert.equal(tag(html,'og:title'),p.title);assert.equal(tag(html,'og:image'),GENERIC_LOGO);
    assert.equal(tag(html,'og:image:type'),'image/png');assert.equal(tag(html,'og:image:height'),'630');
  }
});
test('a failed render after HTML generation redirects only to the generic brand',async()=>{
  const {env}=setup();await publish(env,row());
  const image=tag(await (await read(env,FORMS+120)).text(),'og:image');
  env.IMAGES.input=()=>{throw Error('invalid image bytes');};
  const r=await read(env,image);assert.equal(r.status,302);assert.equal(r.headers.get('location'),GENERIC_LOGO);
  assert.equal(await r.text(),'');
});
test('the video cover uses its poster, and escaping preserves text without HTML or replacement injection',async()=>{
  const {env}=setup(),p=row();
  p.title='דירה "יפה" <script> & $&';p.location='A < B';
  p.media_manifest.items[1]={id:'p1',type:'video',url:p.photos[1].replace('.webp','.mp4'),poster_url:p.photos[1],fallback_url:p.photos[0]};
  await publish(env,p);
  const html=await (await read(env,SITE+'?prop=120')).text();
  assert.ok(tag(html,'og:image').includes(HASH_B));assert.ok(!html.includes('.mp4" />'));
  assert.equal(tag(html,'og:title'),'דירה &quot;יפה&quot; &lt;script&gt; &amp; $&amp;');
  assert.ok(tag(html,'og:description').includes('A &lt; B'));
});
test('corruption, disabled catalog and withdrawal while reading media fail closed',async()=>{
  for(const scenario of ['tampered','catalog','before-html','before-image','during-render']) {
    const {env,sql}=setup();const p=row();await publish(env,p);
    const image=tag(await (await read(env,SITE+'?prop=120')).text(),'og:image');
    if(scenario==='tampered')sql.prepare('UPDATE catalog SET payload=? WHERE id=120').run(JSON.stringify({...p,title:'tampered'}));
    if(scenario==='catalog')delete env.CATALOG;
    if(scenario==='before-html')env.PUBLIC_MEDIA_BUCKET.head=async()=>{await publish(env,{...p,active:false},2,1);return null;};
    if(scenario==='before-image')await publish(env,{...p,active:false},2,1);
    if(scenario==='during-render'){
      const fetch=env.ASSETS.fetch;
      env.ASSETS.fetch=async req=>{
        if(req.url.endsWith('photo-badge-v5.png'))await publish(env,{...p,active:false},2,1);
        return fetch(req);
      };
    }else generic(await (await read(env,SITE+'?prop=120')).text());
    const response=await read(env,image);
    assert.equal(response.status,404,scenario);assert.equal(await response.text(),'');
  }
});
test('a pending Office withdrawal blocks metadata and image delivery even if D1 remains active',async()=>{
  const {env}=setup();await publish(env,row());
  const page=SITE+'?prop=120',image=tag(await (await read(env,page)).text(),'og:image');
  const head=env.PUBLIC_MEDIA_BUCKET.head;
  const hide=()=>{env.OFFICE_PREVIEW.fetch=async()=>new Response(null,{status:404});};
  env.PUBLIC_MEDIA_BUCKET.head=async key=>{hide();return head(key);};
  generic(await (await read(env,page)).text());
  env.OFFICE_PREVIEW.fetch=async()=>office(120);
  const asset=env.ASSETS.fetch;
  env.ASSETS.fetch=async req=>{hide();return asset(req);};
  assert.equal((await read(env,image)).status,404);
});
test('only the designated hosts serve previews. Pages assets pass through and publisher APIs remain separate',async()=>{
  const {env}=setup();await publish(env,row());
  const unrelated=await read(env,'https://other.invalid/?prop=120');
  generic(await unrelated.text());
  assert.equal((await read(env,SITE+'assets/brand/photo-badge-v5.png')).headers.get('content-type'),'image/png');
  for(const path of ['api/properties','internal/publications/120','property-120/revision-1/00-'+HASH_A+'.webp'])
    assert.equal((await read(env,SITE+path)).status,404);
  for(const path of [SITE+'?prop=120',FORMS+'120'])assert.equal((await read(env,path,'POST')).status,405);
  generic(await (await read(env,FORMS.slice(0,-1))).text());
});

test('direct property paths before and after a trailing slash resolve the same public selection',async()=>{
 const {env}=setup(); const p=row();await publish(env,p);
 const query=await (await read(env,SITE+'?prop=120')).text();
 for(const path of ['property/120','property/120/','property/120/?prop=115']){
  const page=await (await read(env,SITE+path)).text();
  assert.equal(tag(page,'og:url'),SITE+'property/120/');
  for(const tagName of ['og:title','og:description','og:image'])assert.equal(tag(page,tagName),tag(query,tagName));
 }
 const hidden=await (await read(env,SITE+'property/999/')).text();
 assert.equal(tag(hidden,'og:image'),GENERIC_LOGO);
});
