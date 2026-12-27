'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const media=require('../public-media');
const app=fs.readFileSync(require.resolve('../app'),'utf8');
const layout=fs.readFileSync('_layouts/property.html','utf8');
test('copying an open listing uses a stable link and closing restores the search URL',()=>{
 const location=new URL('https://mavorealestate.com/?prop=65&lang=en&view=list#cards');
 let base=null;
 const document={querySelector:()=>base,createElement:()=>({remove(){base=null}}),head:{prepend(node){base=node}}};
 const history={state:{test:1},replaceState(state,_,href){assert.equal(state,this.state);location.href=href}};
 const ctx={window:{location,history},document,history,location,URL,MavoMedia:media};
 vm.runInNewContext(app.slice(app.indexOf('function propertyAddress'),app.indexOf('function openPropertyModal')),ctx);
 const overlay={};
 ctx.propertyAddress(overlay,65);
 assert.equal(location.pathname,'/property/65/');
 assert.equal(location.search,'?lang=en');
 assert.equal(new URL('search.html',base.href).pathname,'/search.html');
 ctx.propertyAddress(overlay,120);
 assert.equal(location.pathname,'/property/120/');
 ctx.propertyAddress(overlay,null);
 assert.equal(location.href,'https://mavorealestate.com/?lang=en&view=list#cards');
 assert.equal(base,null);
});
test('Pages link has a unique initial image and cannot be redirected to a foreign property',()=>{
 for(const number of [1,59,65,120,256]){
  const path=media.propertyPath(number);
  const stub=fs.readFileSync('property/'+number+'.md','utf8');
  assert.ok(stub.includes('layout: property\nnumber: '+number+'\npermalink: '+path+'\n'));
  const html=layout.replaceAll('{{ page.number }}',String(number));
  assert.ok(html.includes('property="og:url" content="https://mavorealestate.com'+path+'"'));
  assert.ok(html.includes('property="og:image" content="https://mavo-catalog-pilot-20261011.maor-bezalel.workers.dev/share-cover/'+number+'.jpg"'));
  let target;
  vm.runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],{URL,URLSearchParams,location:{origin:'https://mavorealestate.com',search:'?prop=900&lang=fr',replace:u=>target=u}});
  assert.equal(target,'https://mavorealestate.com/?prop='+number+'&lang=fr');
 }
 for(const id of ['../1','01',0,257])assert.equal(media.propertyPath(id),'');
 assert.equal(media.shareUrl({id:257,photos:[]}), 'https://forms.mavorealestate.com/public/property-preview/257');
});
