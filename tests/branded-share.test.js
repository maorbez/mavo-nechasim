const test=require('node:test');const assert=require('node:assert/strict');
const {tokenFromHash,safeImages,leaseMs}=require('../branded-share');
test('capabilities are exact nonenumerable tokens; query URLs are never accepted',()=>{
 assert.equal(tokenFromHash('#'+'a'.repeat(32)),'a'.repeat(32));
 for(const x of ['#123','#https://evil.test','#'+'a'.repeat(33),'#'+'a'.repeat(31)+'%','#a?share=1'])assert.equal(tokenFromHash(x),'');
});
test('remote media has a strict origin and no credentials or path traversal',()=>{
 const media='https://forms.mavorealestate.com/public/branded-shares/'+'a'.repeat(32)+'/media/'+'b'.repeat(64);
 assert.deepEqual(safeImages([media,'https://img.yad2.co.il/fixture.jpg','javascript:alert(1)','https://forms.mavorealestate.com/office/crm',media+'?url=x',media.replace('forms.','evil.'),media.replace('/media/','/media/../'),media.replace('https://','http://')]),[media]);
});
test('client display lease cannot exceed source expiry or one minute, including transport delay',()=>{
 const data={verified_at:'2026-10-07T12:00:00Z',expires_at:'2026-10-07T12:02:00Z'};
 assert.equal(leaseMs(data,5000),55000);
 assert.equal(leaseMs({...data,expires_at:'2026-10-07T12:00:10Z'},3000),7000);
 assert.equal(leaseMs({...data,expires_at:'invalid'},0),0);
 assert.equal(leaseMs(data,61000),0);
});

test('property facts preserve zero floor, false amenities and unknown fields',()=>{
 const {propertyFacts,propertyStats,propertyFeatures,propertyKind,propertyLine}=require('../branded-share');
 const row={property_type:'דירה',neighborhood:'לב העיר',city:'תל אביב',rooms:2,size:72,floor:0,total_floors:3,condition:'משופץ',parking:false,shelter:true};
 assert.ok(propertyFacts(row).some(([name,value])=>name==='קומה'&&value==='קרקע מתוך 3'));
 assert.ok(propertyFacts(row).some(([name,value])=>name==='חניה'&&value==='אין'));
 assert.ok(!propertyFacts(row).some(([name])=>name==='מעלית'));
 assert.deepEqual(propertyStats(row),[['2','חדרים'],['72','מ״ר'],['קרקע','קומה מתוך 3']]);
 assert.deepEqual(propertyFeatures(row),[['shelter','מקלט']]);
 assert.equal(propertyKind({...row,deal_type:'rent'}),'דירה להשכרה · משופץ');
 assert.equal(propertyLine({...row,price:8900}),'לב העיר, תל אביב · 2 חדרים · 72 מ״ר · ₪8,900');
 for(const value of [propertyStats({}),propertyFeatures({}),propertyKind({}),propertyLine({})])assert.equal(value.length,0);
});

test('media notices distinguish connection limits from photos not supplied',()=>{
 const {mediaNotice}=require('../branded-share');
 assert.match(mediaNotice({media_status:'unavailable',unavailable_image_count:6}),/לא ניתן להציג כרגע.*מהמשרד/);
 assert.match(mediaNotice({media_status:'partial',unavailable_image_count:3}),/3 תמונות נוספות/);
 assert.match(mediaNotice({media_status:'partial',unavailable_image_count:1}),/תמונה נוספת אחת/);
 for(const row of [{},{media_status:'available'},{media_status:'none'},{media_status:'<script>bad</script>'}])assert.equal(mediaNotice(row),'');
 for(const count of [0,-1,999,NaN,'<script>bad</script>']){
  const message=mediaNotice({media_status:'partial',unavailable_image_count:count});
  assert.match(message,/חלק מהתמונות/);assert.ok(!message.includes(String(count)));
 }
});

function shareRenderFixture(){
 const fs=require('node:fs'),vm=require('node:vm'),code=fs.readFileSync(require.resolve('../branded-share'),'utf8');
 const exported=require('../branded-share');
 class Element{
  constructor(tag){this.tagName=tag;this.children=[];this.attributes={};this.textContent=''}
  append(...children){this.children.push(...children)}
  replaceChildren(...children){this.children=children}
  setAttribute(name,value){this.attributes[name]=value}
 }
 const nodes={};const context=vm.createContext({...exported,
  $:selector=>nodes[selector]??=(new Element('div')),
  node:(tag,text,cls)=>Object.assign(new Element(tag),{textContent:text??'',className:cls??''}),
  photo:(url,alt)=>Object.assign(new Element('img'),{src:url,alt}),prefetch(){},
  location:{href:'https://mavorealestate.com/share.html#'+'a'.repeat(32)},
  openGallery(){},openDetail(){},status(){},encodeURIComponent,
 });
 const noticeStart=code.indexOf('function appendMediaNotice(');
 assert.ok(noticeStart>=0,'shared accessible notice renderer exists');
 vm.runInContext(code.slice(noticeStart,code.indexOf('function renderDetail(')),context);
 vm.runInContext(code.slice(code.indexOf('function renderDetail('),code.indexOf('async function openDetail(')),context);
 vm.runInContext(code.slice(code.indexOf('function render(data)'),code.indexOf('async function load(')),context);
 return {context,nodes,walk:node=>[node,...node.children.flatMap(child=>{const walk=n=>[n,...n.children.flatMap(walk)];return walk(child)})]};
}

test('cards and property detail show accessible partial/unavailable notices with the existing safe image',()=>{
 const media='https://forms.mavorealestate.com/public/branded-shares/'+'a'.repeat(32)+'/media/'+'b'.repeat(64);
 for(const status of ['partial','unavailable']){
  const {context,nodes,walk}=shareRenderFixture(),row={city:'תל אביב',price:7000,media_status:status,unavailable_image_count:2,images:status==='partial'?[media]:[]};
  context.render({listings:[row]});context.renderDetail(row,false);
  for(const root of [nodes['#properties'],nodes['#detail-body']]){
   const all=walk(root),notice=all.find(n=>n.className==='media-notice');
   assert.ok(notice,status);assert.equal(notice.attributes.role,'status');assert.equal(notice.attributes['aria-live'],'polite');
   assert.match(notice.textContent,/לא ניתן להציג כרגע.*מהמשרד/);
   assert.equal(all.filter(n=>n.tagName==='img').length,status==='partial'?1:0);
   assert.ok(!all.some(n=>n.textContent==='לא נמסרו תמונות'));
  }
 }
});

test('legacy/no-media cards keep their existing message without a false connection warning',()=>{
 for(const status of [undefined,'none','available']){
  const {context,nodes,walk}=shareRenderFixture(),row={media_status:status,images:[]};
  context.render({listings:[row]});context.renderDetail(row,false);
  assert.ok(walk(nodes['#properties']).some(n=>n.textContent==='לא נמסרו תמונות'));
  assert.ok(!walk(nodes['#properties']).some(n=>n.className==='media-notice'));
  assert.ok(!walk(nodes['#detail-body']).some(n=>n.className==='media-notice'));
 }
});

test('a refreshed empty gallery clears the stale counter and returns to the current detail notice',()=>{
 const fs=require('node:fs'),vm=require('node:vm'),code=fs.readFileSync(require.resolve('../branded-share'),'utf8');
 const nodes={'#gallery-image':{replaceChildren(){this.cleared=true}},'#image-position':{textContent:'1 / 3'},'#gallery':{open:true,close(){this.open=false}}};
 const context=vm.createContext({$:selector=>nodes[selector],galleryPhotos:[],galleryIndex:0});
 vm.runInContext(code.slice(code.indexOf('function showPhoto('),code.indexOf('function openGallery(')),context);
 context.showPhoto();assert.equal(nodes['#gallery-image'].cleared,true);assert.equal(nodes['#image-position'].textContent,'');assert.equal(nodes['#gallery'].open,false);
});

test('a one-apartment share says so instead of "1 דירות"',()=>{
 const {context,nodes}=shareRenderFixture(),row={city:'תל אביב',price:7500,images:[]};
 context.render({listings:[row]});assert.equal(nodes['#count'].textContent,'דירה אחת');
 context.render({listings:[row,{...row,price:8000}]});assert.equal(nodes['#count'].textContent,'2 דירות באוסף');
});
test('a fresh collection lease does not confirm apartment availability',()=>{
 const read=name=>require('node:fs').readFileSync(require('node:path').join(__dirname,'..',name),'utf8');
 const js=read('branded-share.js');
 assert.doesNotMatch(js,/הזמינות נבדקה|מאמתים .*זמינות הדירות/);
 assert.match(js,/לבירור זמינות הדירות פנו למשרד/);
 assert.match(read('share.html'),/branded-share\.js\?v=9/);
});

test('marked homes go out in one message that names each home and the collection',()=>{
 const {context,nodes,walk}=shareRenderFixture();context.showPicks=()=>{};
 const rows=[{key:'1',neighborhood:'נווה צדק',price:12500},{key:'2',neighborhood:'פלורנטין',rooms:2.5,price:8900},{key:'3',neighborhood:'לב העיר'}];
 context.render({listings:rows});
 const marks=walk(nodes['#properties']).filter(n=>n.className==='pick');assert.equal(marks.length,3);
 marks[1].onclick();marks[2].onclick();marks[0].onclick();marks[0].onclick();
 const message=context.picksMessage(rows);
 assert.match(message,/דירה 2: פלורנטין · 2\.5 חדרים · ₪8,900\nדירה 3: לב העיר\n/);assert.doesNotMatch(message,/נווה צדק|undefined/);
 assert.ok(message.endsWith('https://mavorealestate.com/share.html#'+'a'.repeat(32)));
});
test('a background renewal keeps unchanged homes, redraws changed ones and hides everything when the share closed',async()=>{
 const fs=require('node:fs'),vm=require('node:vm'),code=fs.readFileSync(require.resolve('../branded-share'),'utf8'),{leaseMs,tokenFromHash}=require('../branded-share');
 const listed=[{key:'1',price:7000}],stamps={verified_at:'2026-10-07T12:00:00Z',expires_at:'2026-10-07T12:02:00Z'};
 const run=async(ok,body)=>{
  const calls=[];
  const context=vm.createContext({leaseMs,tokenFromHash,ENDPOINT:'https://forms.mavorealestate.com/x/',location:{hash:'#'+'a'.repeat(32)},document:{hidden:false},performance,AbortController,
   generation:1,controller:null,currentDetailRow:null,listed,fetch:async()=>({ok,json:async()=>body}),
   clear:()=>calls.push('clear'),render:()=>calls.push('render'),settle:()=>calls.push('settle'),load:()=>calls.push('load'),hold:lease=>calls.push(lease>0?'hold':'bad')});
  vm.runInContext(code.slice(code.indexOf('async function renew('),code.indexOf('async function load(')),context);await context.renew();return calls;
 };
 assert.deepEqual(await run(true,{...stamps,listings:[{key:'1',price:7000}]}),['hold']);
 assert.deepEqual(await run(true,{...stamps,listings:[{key:'1',price:6500}]}),['clear','render','settle','hold']);
 assert.deepEqual(await run(false,{error:'share_not_found'}),['load']);
 assert.deepEqual(await run(true,{verified_at:stamps.expires_at,expires_at:stamps.verified_at,listings:listed}),['load']);
});
