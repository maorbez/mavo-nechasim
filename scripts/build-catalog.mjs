// Static Pages has no build step. Commit the deterministic output with its sources.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {transformSync} from 'esbuild';
import {buildPropertyLinks} from './property-links.mjs';
import {buildBrand} from './brand.mjs';
import {bundles} from './catalog-bundles.mjs';
import {minifyCss} from './minify-css.mjs';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('..',import.meta.url)));
const read=file=>readFileSync(file,'utf8');
const check=process.argv.includes('--check');
function emit(file,content){
 if(check){
  if(read(file)!==content)throw new Error(file+' is stale. Run npm run build.');
 }else writeFileSync(file,content);
}
buildBrand(emit);
buildPropertyLinks(emit,check);
const js=source=>transformSync(source,{minify:true,charset:'utf8',target:'es2020',legalComments:'inline'}).code;
const urls={};
for(const [name,files] of Object.entries(bundles)){
 const css=name.endsWith('.css');
 // Compile as classic scripts, preserving global names used by HTML event handlers.
 const content=files.map(file=>'/* '+file+' */\n'+(css?minifyCss:js)(read(file))).join(css?'':'\n;');
 emit(name,content);
 urls[name]=name+'?v='+createHash('sha256').update(content).digest('hex').slice(0,12);
}
const bootstrap=js(read('public-catalog-config.js')).trim();
const version=JSON.parse(read('assets/regions/neighborhood-catalog-2026-10-08.json')).version;
for(const page of ['looking','index','search','florentin','bat-yam','neve-tzedek','lev-hair','kerem-hateimanim','north-tel-aviv']){
 const file=page+'.html';
 let html=read(file).replace(/<script data-catalog-start>[\s\S]*?<\/script>/,()=>'<script data-catalog-start>'+bootstrap+'</script>');
 for(const [name,url] of Object.entries(urls)){
  if((page==='looking')!==name.startsWith('intake.'))continue;
  const needed=name==='catalog-site.min.js'?page!=='search':name==='catalog-regions.min.js'?['index','search'].includes(page):true;
  if(needed!==html.includes('"'+name))throw new Error(file+' check '+name);
  html=html.replace(new RegExp('"'+name.replaceAll('.','\\.')+'(?:\\?v=[\\w-]+)?"','g'),'"'+url+'"');
 }
 if(page==='looking'){
  if(!html.includes('data-region-version="'))throw new Error('Missing region version');
  html=html.replace(/data-region-version="[^"]*"/,'data-region-version="'+version+'"');
 }else if(!html.includes(bootstrap))throw new Error(file+' missing catalog bootstrap');
 emit(file,html);
}
