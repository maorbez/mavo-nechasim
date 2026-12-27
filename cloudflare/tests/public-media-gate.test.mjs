import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import worker,{signatureFor} from '../worker.mjs';

const bytes=new TextEncoder().encode('synthetic-image-bytes');
const hash=createHash('sha256').update(bytes).digest('hex');
const key=`property-123/revision-1/00-${hash}.webp`,url='https://media.mavorealestate.com/'+key;
function setup(){
 const sql=new DatabaseSync(':memory:');sql.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
 const db={prepare(q){return {bind(...v){return {async first(){return sql.prepare(q).get(...v)||null;},async all(){return {results:sql.prepare(q).all(...v)};},async run(){const r=sql.prepare(q).run(...v);return {meta:{changes:Number(r.changes)}};}};}};}};
 const metadata={key,size:bytes.length,httpEtag:'"synthetic-etag"',httpMetadata:{contentType:'image/webp',cacheControl:'public, max-age=31536000, immutable'},customMetadata:{sha256:hash}};
 let calls=0;
 const bucket={async head(k){calls++;return k===key?{...metadata}:null;},async get(k,options){calls++;if(k!==key)return null;const part=options?.range;return {...metadata,body:new Blob([part?bytes.slice(part.offset,part.offset+part.length):bytes]).stream()};}};
 const env={CATALOG:db,PUBLIC_MEDIA_BUCKET:bucket,PUBLISHER_HMAC:'synthetic-key-only-12345678901234567890'};
 return {env,sql,metadata,bucket,get calls(){return calls;}};
}
function row(){return {id:123,type:'rent',price:'6500',price_label:'6,500 ₪',title:'Synthetic only',location:'Test area',rooms:2.5,baths:null,sqm:65,extra:'מיקום משוער',description:'Synthetic test',emoji:null,bg:null,lat:null,lng:null,photos:[url],has_elevator:null,has_shelter:null,has_parking:null,active:true,media_manifest:null};}
async function publish(env,p=row(),revision=1,prior=null){
 const body=JSON.stringify({schema_version:1,office_property_id:'synthetic-123',revision,expected_revision:prior,dispatch_id:'synthetic-'+revision,property:p});
 const path='/internal/publications/123',time=String(Math.floor(Date.now()/1000)),signature=await signatureFor(env.PUBLISHER_HMAC,'PUT',path,time,body);
 const r=await worker.fetch(new Request('https://synthetic.invalid'+path,{method:'PUT',body,headers:{'x-mavo-time':time,'x-mavo-signature':signature}}),env);assert.equal(r.status,200);
}
const read=(env,options={},path=url)=>worker.fetch(new Request(path,options),env);

test('serves exact approved active immutable bytes, overriding long-lived bucket cache metadata',async()=>{
 const {env}=setup();await publish(env);const response=await read(env);
 assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),'image/webp');assert.equal(response.headers.get('cache-control'),'no-store');
 assert.equal(response.headers.get('content-length'),String(bytes.length));assert.equal(response.headers.get('accept-ranges'),'bytes');assert.deepEqual(new Uint8Array(await response.arrayBuffer()),bytes);
});
test('inactive, unselected and foreign-property paths deny before fetching private storage',async()=>{
 for(const projection of [{...row(),active:false},{...row(),photos:[]}]){const s=setup();await publish(s.env,projection);assert.equal((await read(s.env)).status,404);assert.equal(s.calls,0);}
 const s=setup();await publish(s.env);assert.equal((await read(s.env,{},url.replace('property-123','property-124'))).status,404);assert.equal(s.calls,0);
});
test('withdrawal and newer media selection deny a formerly served known URL',async()=>{
 for(const changed of [{...row(),active:false},{...row(),photos:[]}]){const {env}=setup();await publish(env);assert.equal((await read(env)).status,200);await publish(env,changed,2,1);const r=await read(env);assert.equal(r.status,404);assert.equal(r.headers.get('cache-control'),'no-store');}
});
test('HEAD serves metadata without a body; byte range and suffix return only requested bytes',async()=>{
 const {env}=setup();await publish(env);const head=await read(env,{method:'HEAD'});assert.equal(head.status,200);assert.equal(await head.text(),'');assert.equal(head.headers.get('content-length'),String(bytes.length));
 const range=await read(env,{headers:{Range:'bytes=2-5'}});assert.equal(range.status,206);assert.equal(range.headers.get('content-range'),`bytes 2-5/${bytes.length}`);assert.deepEqual(new Uint8Array(await range.arrayBuffer()),bytes.slice(2,6));
 const suffix=await read(env,{headers:{Range:'bytes=-3'}});assert.equal(suffix.status,206);assert.deepEqual(new Uint8Array(await suffix.arrayBuffer()),bytes.slice(-3));
});
test('malformed, multipart and unsatisfiable ranges do not return full media',async()=>{
 const {env}=setup();await publish(env);for(const Range of ['bytes=1-2,4-5','bytes=900-','bytes=4-2','bytes=-0','items=1-2','bytes=9007199254740992-']){const r=await read(env,{headers:{Range}});assert.equal(r.status,416);assert.equal(r.headers.get('content-range'),`bytes */${bytes.length}`);assert.doesNotMatch(await r.text(),/synthetic-image-bytes/);}
});
test('media never exposes catalog/internal routes, writes, private prefixes or arbitrary query',async()=>{
 const s=setup();await publish(s.env);
 for(const method of ['PUT','POST','DELETE'])assert.equal((await read(s.env,{method})).status,405);
 for(const path of ['/api/properties','/internal/publications','/office/crm','/private/original.jpg'])assert.equal((await read(s.env,{},'https://media.mavorealestate.com'+path)).status,404);
 assert.equal((await read(s.env,{},url+'?download=1')).status,404);assert.equal(s.calls,0);
});
test('missing dependencies, corrupt catalog and mismatched object hash/MIME fail closed',async()=>{
 for(const missing of ['CATALOG','PUBLIC_MEDIA_BUCKET']){const {env}=setup();await publish(env);delete env[missing];assert.equal((await read(env)).status,503);}
 const corrupt=setup();await publish(corrupt.env);corrupt.sql.prepare('UPDATE catalog SET payload=? WHERE id=123').run(JSON.stringify({...row(),title:'corrupt'}));assert.equal((await read(corrupt.env)).status,503);assert.equal(corrupt.calls,0);
 for(const change of [{customMetadata:{sha256:'0'.repeat(64)}},{httpMetadata:{contentType:'text/html'}}]){const s=setup();await publish(s.env);Object.assign(s.metadata,change);assert.equal((await read(s.env)).status,503);}
});
test('withdrawal while storage is loading is rechecked before any body is returned',async()=>{
 const s=setup();await publish(s.env);const get=s.bucket.get;s.bucket.get=async(...args)=>{const object=await get(...args);await publish(s.env,{...row(),active:false},2,1);return object;};
 const response=await read(s.env);assert.equal(response.status,404);assert.doesNotMatch(await response.text(),/synthetic-image-bytes/);
});
test('video poster and fallback are eligible only while referenced by the active manifest',async()=>{
 const {env}=setup(),video=url.replace('00-','01-').replace('.webp','.mp4');
 const p={...row(),photos:[],media_manifest:{version:1,cover_media_id:'v',items:[{id:'v',type:'video',url:video,poster_url:url,fallback_url:url}]}};
 await publish(env,p);assert.equal((await read(env)).status,200);await publish(env,{...p,active:false},2,1);assert.equal((await read(env)).status,404);
});

test('existing Worker delivery alias resolves canonical reference with identical withdrawal gates',async()=>{
 const {env}=setup();await publish(env);const alias='https://mavo-catalog-pilot-20261011.maor-bezalel.workers.dev/'+key;
 assert.equal((await read(env,{},alias)).status,200);assert.equal((await read(env,{headers:{Origin:'https://mavorealestate.com',Range:'bytes=0-3'}},alias)).status,206);
 await publish(env,{...row(),active:false},2,1);
 for(const options of [{},{method:'HEAD'},{headers:{Range:'bytes=0-3'}}])assert.equal((await read(env,options,alias)).status,404);
});

test('non-Range GET skips redundant R2 head while preserving no-store, integrity and post-I/O withdrawal gates',async()=>{
 const s=setup();
 let heads=0,gets=0;
 const origHead=s.bucket.head,origGet=s.bucket.get;
 s.bucket.head=async(...args)=>{heads++;return origHead(...args);};
 s.bucket.get=async(...args)=>{gets++;return origGet(...args);};
 await publish(s.env);
 const r=await read(s.env);
 assert.equal(r.status,200);
 assert.equal(r.headers.get('cache-control'),'no-store');
 assert.equal(r.headers.get('etag'),'"synthetic-etag"');
 assert.equal(heads,0,'non-Range GET must not perform a redundant head() call');
 assert.equal(gets,1,'non-Range GET performs exactly one R2 get() call');
 assert.deepEqual(new Uint8Array(await r.arrayBuffer()),bytes);
 // HEAD still uses head() only and Range still uses head()+get()
 const h=await read(s.env,{method:'HEAD'});
 assert.equal(h.status,200);assert.equal(heads,1);assert.equal(gets,1);
 const rg=await read(s.env,{headers:{Range:'bytes=0-3'}});
 assert.equal(rg.status,206);assert.equal(heads,2);assert.equal(gets,2);
 // Missing body on non-Range GET still fails closed with 503
 s.bucket.get=async()=>({...s.metadata,body:null});
 assert.equal((await read(s.env)).status,503);
});

const coverUrl=url.replace('/property-','/map-cover/property-');
function addPreview(env,beforeReturn=async()=>{}){
 env.MAP_COVERS='384';
 env.IMAGES={input(body){
  assert.ok(body instanceof ReadableStream);
  return {transform(opts){
   assert.deepEqual(opts,{width:384,height:384,fit:'scale-down'});
   return {async output(params){
    assert.deepEqual(params,{format:'image/webp',quality:82});
    await beforeReturn();
    return {response:()=>new Response('small',{headers:{'content-type':'image/webp'}})};
   }};
  }};
 }};
}
test('map preview is opt-in, size-limited and keeps original hashes and cache metadata private',async()=>{
 const {env}=setup();await publish(env);
 const catalog=()=>read(env,{},'https://synthetic.invalid/api/properties');
 assert.equal((await catalog()).headers.get('X-Mavo-Map-Cover'),null);
 assert.equal((await read(env,{},coverUrl)).status,404);
 addPreview(env);
 const response=await catalog();
 assert.equal(response.headers.get('X-Mavo-Map-Cover'),'384');
 assert.equal(response.headers.get('Access-Control-Expose-Headers'),'X-Mavo-Map-Cover');
 const small=await read(env,{headers:{Origin:'https://mavorealestate.com'}},coverUrl);
 assert.equal(small.status,200);assert.equal(small.headers.get('content-type'),'image/webp');
 assert.equal(small.headers.get('cache-control'),'no-store');
 assert.equal(small.headers.get('access-control-allow-origin'),'https://mavorealestate.com');
 for(const header of ['etag','accept-ranges','content-length'])assert.equal(small.headers.has(header),false);
 assert.equal(await small.text(),'small');
 assert.equal(await (await read(env)).text(),'synthetic-image-bytes');
});
test('map previews reject unreferenced URLs, writes, video, ranges, queries and revoked media',async()=>{
 const s=setup();addPreview(s.env);await publish(s.env);
 for(const target of [coverUrl+'?w=512',coverUrl.replace('123','124'),coverUrl.replace('.webp','.mp4'),coverUrl.replace('revision-1','revision-2')]){
  assert.equal((await read(s.env,{},target)).status,404);
 }
 for(const args of [{method:'HEAD'},{method:'POST'},{headers:{Range:'bytes=0-10'}}])assert.equal((await read(s.env,args,coverUrl)).status,404);
 await publish(s.env,{...row(),active:false},2,1);
 assert.equal((await read(s.env,{},coverUrl)).status,404);
 assert.equal(s.calls,0);
});
test('a withdrawal during thumbnail generation denies the resized response',async()=>{
 const {env}=setup();await publish(env);
 addPreview(env,()=>publish(env,{...row(),photos:[]},2,1));
 const r=await read(env,{},coverUrl);
 assert.equal(r.status,404);assert.doesNotMatch(await r.text(),/small|synthetic-image-bytes/);
});

const share='https://mavo-catalog-pilot-20261011.maor-bezalel.workers.dev/share-cover/123.jpg';
function enableShare(env,during=async()=>{}){
 env.OFFICE_PREVIEW={fetch:async()=>new Response('<link rel="canonical" href="https://mavorealestate.com/?prop=123"><meta property="og:url" content="https://forms.mavorealestate.com/public/property-preview/123"></head>',{headers:{'content-type':'text/html'}})};
 env.ASSETS={fetch:async r=>{
  assert.equal(r.url,'https://mavorealestate.com/assets/brand/photo-badge-v5.png');
  return new Response('v5',{headers:{'content-type':'image/png'}});
 }};
 env.IMAGES={input(body){return {
  transform(){return this},draw(mark){assert.ok(mark);return this},
  async output(options){
   assert.equal(options.format,'image/jpeg');
   assert.equal(await new Response(body).text(),'synthetic-image-bytes');
   await during();
   return {response:()=>new Response('rendered-jpeg',{headers:{'content-type':'image/jpeg'}})};
  }
 }}};
}
test('the Pages photo is gated by both Office and the selected active R2 cover',async()=>{
 const s=setup();enableShare(s.env);await publish(s.env);
 const response=await read(s.env,{},share);
 assert.equal(response.status,200);
 assert.equal(response.headers.get('content-type'),'image/jpeg');
 assert.equal(response.headers.get('cache-control'),'no-store');
 assert.equal(await response.text(),'rendered-jpeg');
 assert.equal((await read(s.env,{method:'HEAD'},share)).status,200);
 assert.equal((await read(s.env,{method:'POST'},share)).status,405);
 for(const path of [share+'?id=124',share.replace('123','0123'),share.replace('123','124')])
   assert.equal((await read(s.env,{},path)).status,404);
 s.env.OFFICE_PREVIEW.fetch=async()=>new Response('withdrawn',{status:404});
 assert.equal((await read(s.env,{},share)).status,404);
});
test('withdrawal or cover replacement while rendering blocks the previous photo even if still in gallery',async()=>{
 for(const next of [{...row(),active:false},{...row(),photos:[url.replace('/00-','/01-'),url]}]){
  const {env}=setup();await publish(env);
  enableShare(env,()=>publish(env,next,2,1));
  const result=await read(env,{},share);
  assert.equal(result.status,404);assert.equal(await result.text(),'');
 }
});
test('a transient renderer failure during a range probe gets one fresh gated JPEG attempt',async()=>{
 const {env}=setup();await publish(env);let count=0;
 enableShare(env,async()=>{if(++count===1)throw Error('transient');});
 const res=await read(env,{headers:{Range:'bytes=0-65535'}},share);
 assert.equal(res.status,200);assert.equal(await res.text(),'rendered-jpeg');assert.equal(count,2);
});
