// Offline browser audit. Requires Playwright, Chromium and sharp, not part of the site build.
// Pass a second static site directory to alternate two builds under the same network model.
'use strict';
const {chromium}=require('playwright');
const {readFileSync,statSync}=require('node:fs');
const path=require('node:path');
const {gzipSync}=require('node:zlib');
const sharp=require('sharp');
const origin='https://mavorealestate.com';
const routes=['index.html','search.html','florentin.html','index.html?prop=61','looking.html'];
const current=path.resolve(__dirname,'..');
const rows=Array.from({length:23},(_,i)=>({
  id:i+60,type:i%3?'rent':'sale',price:String(i*100+5500),price_label:'',title:'דירה לדוגמה '+(60+i),
  location:'תל אביב-יפו, '+(i<7?'פלורנטין':i<12?'לב תל אביב':'הצפון הישן - החלק הצפוני'),
  rooms:i%5+1,baths:1,sqm:60,extra:'מיקום משוער',description:'דירה לדוגמה',emoji:'',bg:'',lat:null,lng:null,
  photos:Array.from({length:12},(_,j)=>'https://media.mavorealestate.com/property-'+(60+i)+'/revision-1/'+String(j).padStart(2,'0')+'-'+'a'.repeat(64)+'.webp'),
  has_elevator:false,has_shelter:true,has_parking:false,active:true,media_manifest:null
}));
const types={html:'text/html; charset=utf-8',js:'application/javascript; charset=utf-8',css:'text/css; charset=utf-8',
  svg:'image/svg+xml',json:'application/json',woff2:'font/woff2'};
async function openFixture(browser,route,{width=390,slow=false,dir=current,inventory=rows,touch=false}={}){
  const page=await browser.newPage({viewport:{width,height:844},locale:'he-IL',deviceScaleFactor:width<600?2:1,
    isMobile:touch,hasTouch:touch,serviceWorkers:'block',reducedMotion:'reduce'});
  const requests=[],errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
    // Inspect the real Leaflet layers without exposing listing numbers in site labels.
    let attach;
    Object.defineProperty(window,'addMavoBasemap',{configurable:true,
      set(fn){attach=function(map,...rest){window.probeMap=map;return fn.call(this,map,...rest);};},
      get(){return attach;}
    });
    if(PerformanceObserver.supportedEntryTypes.includes('largest-contentful-paint')){
      new PerformanceObserver(list=>{window.auditLCP=list.getEntries().at(-1).startTime;})
        .observe({type:'largest-contentful-paint',buffered:true});
    }
  });
  const photo=readFileSync(path.join(current,'assets/neighborhoods/lev-hair-wide.webp'));
  const preview=await sharp(photo).resize(384).webp().toBuffer();
  let free=0;
  await page.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.protocol==='blob:')return route.continue();
    const file=decodeURI(url.pathname.slice(1))||'index.html';
    const asset=path.resolve(dir,file);
    let body,type;
    if(request.method()!=='GET'){
      errors.push('unexpected write');return route.abort();
    }
    if(url.origin===origin && asset.startsWith(dir+path.sep) && statSync(asset,{throwIfNoEntry:false})?.isFile()){
      const ext=path.extname(file).slice(1);
      body=readFileSync(asset);type=types[ext]||'image/'+ext;
    }else if(file==='api/properties'){
      body=Buffer.from(JSON.stringify(inventory));type='application/json';
    }else if(/^(map-cover\/)?property-/.test(file)){
      body=file.startsWith('map-cover/')?preview:photo;type='image/webp';
    }else{
      if(url.origin===origin||slow)errors.push('unmocked '+file.slice(0,80));
      return route.abort();
    }
    const bytes=/text|json|javascript|svg/.test(type)?gzipSync(body).length:body.length;
    requests.push({file,bytes});
    if(slow){
      const now=Date.now();
      // Shared 5 Mbit/s queue and 70 ms latency. Compressed body sizes exclude headers.
      free=Math.max(now+70,free)+bytes/625;
      await new Promise(resolve=>setTimeout(resolve,free-now));
    }
    await route.fulfill({contentType:type,body,headers:{'access-control-allow-origin':'*',
      'access-control-expose-headers':'X-Mavo-Map-Cover','x-mavo-map-cover':'384'}});
  });
  await page.goto(origin+'/'+route);
  return {page,requests,errors};
}
async function measure(){
  const builds=process.argv[2]?[['before',path.resolve(process.argv[2])],['after',current]]:[['current',current]];
  const browser=await chromium.launch();
  try{
    for(let run=1;run<=3;run++)for(const [build,dir] of builds)for(const route of routes){
      const {page,requests,errors}=await openFixture(browser,route,{slow:true,dir});
      await page.waitForTimeout(2300);
      const metrics=await page.evaluate(()=>({fcp:performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
        lcp:window.auditLCP,overflow:document.documentElement.scrollWidth-innerWidth}));
      if(errors.length||metrics.overflow||!metrics.lcp)throw Error(JSON.stringify({route,errors,metrics}));
      console.log(JSON.stringify({run,build,route,requests:requests.length,bytes:requests.reduce((n,r)=>n+r.bytes,0),...metrics}));
      await page.close();
    }
  }finally{await browser.close();}
}
module.exports={openFixture,rows};
if(require.main===module)measure().catch(error=>{console.error(error);process.exitCode=1;});
