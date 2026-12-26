'use strict';
// A catalog refresh (every 45 seconds) must not fold "טען עוד נכסים" back to the first page.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const code=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
function classes(){const s=new Set();return {add:x=>s.add(x),remove:x=>s.delete(x),contains:x=>s.has(x),toggle(x,v){v??=!s.has(x);v?s.add(x):s.delete(x);return v}}}
function page(n){
 const cards=Array.from({length:n},(_,i)=>({_propData:{id:i+1,type:i%5===0?'sale':'rent',location:'תל אביב, פלורנטין'},dataset:{},classList:classes()}));
 let btn=null;const grid={parentNode:{insertBefore(b){btn=b;}},nextSibling:null};
 const document={querySelectorAll:s=>s.includes('prop-card')?cards:[],querySelector:s=>s.includes('properties-grid')?grid:null,
  getElementById:id=>id==='loadMoreBtn'?btn:null,createElement:()=>({remove(){btn=null;}})};
 const c=vm.createContext({window:{},MavoCatalog:require('../catalog.js'),document,CustomEvent:class{}});
 vm.runInContext(code.slice(code.indexOf('function filterByCity'),code.indexOf('// ============================\n// MODAL')),c);
 vm.runInContext(code.slice(code.indexOf('// === PAGINATION ==='),code.indexOf('function initLazySections')),c);
 vm.runInContext("let activeType='all';function applyMapFilters(){}"+code.slice(code.indexOf('function setDealType'),code.indexOf('function filterMap(')),c);
 vm.runInContext(code.slice(code.indexOf('function filterProps'),code.indexOf('function scrollToContact')),c);
 c.cards=cards;c.btn0={classList:classes(),parentElement:{querySelectorAll:()=>[]}};
 return {c,cards,shown:()=>cards.filter(x=>!x.classList.contains('hidden')&&!x.classList.contains('pg-hidden')).length,button:()=>btn};
}
test('a catalog refresh keeps the cards already loaded with "load more"',()=>{
 const s=page(30);vm.runInContext('applyCatalogFilters();initPagination();',s.c);assert.equal(s.shown(),12);
 vm.runInContext('loadMoreCards();',s.c);assert.equal(s.shown(),24);
 for(let i=0;i<3;i++)vm.runInContext('applyCatalogFilters({keepPages:true});',s.c);
 assert.equal(s.shown(),24);assert.ok(s.button(),'more cards remain, so the button stays');
 vm.runInContext('loadMoreCards();',s.c);assert.equal(s.shown(),30);
 vm.runInContext('applyCatalogFilters({keepPages:true});',s.c);assert.equal(s.shown(),30);assert.equal(s.button(),null);
});
test('a refresh with a longer list keeps the loaded pages and offers the rest',()=>{
 const s=page(30);vm.runInContext('applyCatalogFilters();initPagination();loadMoreCards();',s.c);
 s.cards.push(...Array.from({length:5},(_,i)=>({_propData:{id:100+i,type:'rent',location:'תל אביב, פלורנטין'},dataset:{},classList:classes()})));
 vm.runInContext('applyCatalogFilters({keepPages:true});',s.c);assert.equal(s.shown(),24);assert.ok(s.button());
});
test('a filter chosen by the visitor still starts again from the first page',()=>{
 const s=page(30);vm.runInContext('applyCatalogFilters();initPagination();loadMoreCards();',s.c);assert.equal(s.shown(),24);
 vm.runInContext("filterProps(btn0,'rent');",s.c);assert.equal(s.shown(),12);
 vm.runInContext("loadMoreCards();filterProps(btn0,'all');",s.c);assert.equal(s.shown(),12);
});
test('an event object passed to the filter callback does not keep pages',()=>{
 const s=page(30);vm.runInContext('applyCatalogFilters();initPagination();loadMoreCards();applyCatalogFilters({type:"click"});',s.c);assert.equal(s.shown(),12);
});
