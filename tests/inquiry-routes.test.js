'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {parse,load,mount}=require('../inquiry-routes.js'),wa=require('../wa.js');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const answer=(body,ok=true)=>async()=>({ok,json:async()=>body});
const BOT='/972535542002',OFFICE='/972548026123';

test('only a well-formed answer is used',async()=>{
 assert.equal(parse({office:[79],bot:[101]}).get(79),'office');
 for(const bad of [null,{},{office:[1]},{office:['1'],bot:[]},{office:[0],bot:[]},[]])assert.equal(parse(bad),null);
 assert.equal(await load(answer({office:[],bot:[]},false)),null);
 assert.equal(await load(async()=>{throw Error('offline')}),null);
 assert.equal(await load((url,{signal})=>new Promise((_,no)=>signal.addEventListener('abort',()=>no(signal.reason))),20),null);
});
function page(fetch){
 const document=new EventTarget();document.hidden=false;
 const win={document,fetch,Event,setInterval(){}};win.MavoInquiryRoutes=mount(win);return win;
}
const settle=()=>new Promise(done=>setTimeout(done,5));
test('a failed refresh keeps the last known choice',async()=>{
 let body={office:[101],bot:[79]};
 const win=page(async()=>{if(!body)throw Error('offline');return {ok:true,json:async()=>body};});
 assert.equal(win.MavoInquiryRoutes.of(101),undefined);
 await settle();assert.equal(win.MavoInquiryRoutes.of('101'),'office');assert.equal(win.MavoInquiryRoutes.of(5),undefined);
});
test('the listing button follows the Office, and its type only when the Office does not say',async()=>{
 const code=read('app.js'),win=page(answer({office:[101],bot:[111]}));await settle();
 const context={window:win,OFFICE_WA_NUMBER:'972548026123',WA_NUMBER:'972535542002',MavoMedia:{shareUrl:()=>'x'}};
 vm.createContext(context);vm.runInContext(code.slice(code.indexOf('function waLink'),code.indexOf('// ---- Load properties')),context);
 const to=p=>new URL(context.waLink(p)).pathname;
 assert.equal(to({id:101,type:'rent',title:'דירה'}),OFFICE);
 assert.equal(to({id:111,type:'commercial-rent',title:'משרד'}),BOT);
 assert.equal(to({id:59,type:'rent',title:'דירה'}),BOT);
 assert.equal(to({id:79,type:'commercial-rent',title:'בניין'}),OFFICE);
});
test('the short link follows the Office, even when the catalog cannot be read',async()=>{
 const rows=[{id:50,type:'rent',title:'דירה'},{id:79,type:'commercial-rent',title:'משרד'}];
 const open=async(id,routes,catalog=rows)=>{const opened=[];await wa.start({location:{search:'?prop='+id,replace:url=>opened.push(url)},document:{getElementById:()=>({})},
  fetch:async url=>{const body=url.endsWith('/inquiry-routes')?routes:catalog;if(!body)throw Error('offline');return {ok:true,json:async()=>body};}});return new URL(opened[0]).pathname;};
 assert.equal(await open(50,{office:[50],bot:[79]}),OFFICE);assert.equal(await open(79,{office:[50],bot:[79]}),BOT);
 assert.equal(await open(50,{office:[],bot:[50]},null),BOT);
 assert.equal(await open(50,null),BOT);assert.equal(await open(79,null),OFFICE);assert.equal(await open(50,null,null),OFFICE);
});
test('the short link does not wait for a slow catalog once the Office answered',async()=>{
 const opened=[],never=new Promise(()=>{});
 await wa.start({location:{search:'?prop=79',replace:url=>opened.push(url)},document:{getElementById:()=>({})},
  fetch:async url=>url.endsWith('/inquiry-routes')?{ok:true,json:async()=>({office:[],bot:[79]})}:never});
 assert.equal(new URL(opened[0]).pathname,BOT);
});
test('the short link page may reach the Office and every bundle carries the setting',()=>{
 assert.match(read('wa.html'),/connect-src [^;"]*https:\/\/mavo-office-production\.up\.railway\.app[;"]/);
 assert.ok(read('catalog-core.min.js').includes('/* inquiry-routes.js */'));
});
