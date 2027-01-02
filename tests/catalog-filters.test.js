'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const code=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
test('map and grid require every requested amenity and never infer a private safe room',()=>{
 const api=require('../catalog');
 const boxes={mapParking:{checked:true},mapElevator:{checked:true},mapShelter:{checked:true}};
 const doc={getElementById:key=>boxes[key]};
 const fields=api.selectedAmenities(doc);
 const all={hasParking:true,hasElevator:true,hasShelter:true};
 assert.deepEqual(fields,Object.keys(all));
 assert.equal(api.amenityText(all),'חניה · מעלית · מרחב מוגן');
 assert.equal(api.amenityText({hasParking:1,hasElevator:'true',hasShelter:null}),'');
 assert.ok(api.matchesAmenities(all,fields));
 for(const field of fields)for(const value of [false,null,undefined,'true',1]){
  assert.equal(api.matchesAmenities({...all,[field]:value},fields),false);
 }
 boxes.mapParking.checked=false;
 assert.ok(api.matchesAmenities({...all,hasParking:null},api.selectedAmenities(doc)));
});
function classes(){const s=new Set();return {add:x=>s.add(x),remove:x=>s.delete(x),contains:x=>s.has(x),toggle(x,v){v??=!s.has(x);v?s.add(x):s.delete(x);return v}}}
function catalog(){const cards=[['rent','תל אביב, פלורנטין'],['sale','תל אביב, פלורנטין'],['rent','בת ים, מרכז']].map(([type,location])=>({dataset:{type,location},classList:classes()})); const btn={classList:classes(),parentElement:{querySelectorAll:()=>[]}};
 const c=vm.createContext({window:{},MavoCatalog:require('../catalog.js'),document:{querySelectorAll:s=>s.includes('prop-card')?cards:[],querySelector:()=>null,getElementById:()=>null},syncPagination(){}});
 vm.runInContext(code.slice(code.indexOf('function filterByCity'),code.indexOf('// ============================\n// MODAL')),c);
 vm.runInContext("let activeType='all';function applyMapFilters(){}"+code.slice(code.indexOf('function setDealType'),code.indexOf('function filterMap(')),c);
 vm.runInContext(code.slice(code.indexOf('function filterProps'),code.indexOf('function scrollToContact')),c);c.btn=btn;
 return {c,cards,ids:()=>cards.map((x,i)=>!x.classList.contains('hidden')?i:null).filter(x=>x!==null)};
}
test('selecting a neighborhood retains the selected transaction type',()=>{const s=catalog();vm.runInContext("filterProps(btn,'rent');filterByNeighborhood(btn,'פלורנטין');",s.c);assert.deepEqual(s.ids(),[0]);});
test('selecting a city retains the selected transaction type',()=>{const s=catalog();vm.runInContext("filterProps(btn,'sale');filterByCity(btn,'תל אביב');",s.c);assert.deepEqual(s.ids(),[1]);});
test('map room limits exclude missing room values and include commercial subtypes',()=>{
 const rows=[{id:1,type:'commercial-rent',rooms:3,lat:32,lng:34},{id:2,type:'rent',rooms:null,lat:32.1,lng:34},{id:3,type:'rent',rooms:3,lat:32.2,lng:34}];let shown=[];
 const api={...require('../catalog.js'),renderMapGroups(map,groups){shown=groups.flatMap(g=>g.rows.map(p=>p.id));return groups.map(g=>({_mavoRows:g.rows}));}};
 const c=vm.createContext({MavoCatalog:api,catalogFilters:{priceMax:Infinity},properties:rows,mapRegions:null,areaMarkers:[],openPropertyModal(){},markers:[],map:{removeLayer(){},latLngToContainerPoint:([lat,lng])=>({x:lng*1e4,y:lat*1e4})},document:{getElementById:id=>id==='mapRoomsMin'?{value:'2'}:id==='mapRoomsMax'?{value:'4'}:null},activeType:'all'});
 vm.runInContext(code.slice(code.indexOf('function applyMapFilters'),code.indexOf('// CITY + NEIGHBORHOOD FILTERS')),c);vm.runInContext('applyMapFilters()',c);assert.deepEqual(shown,[1,3]);
 c.activeType='commercial';vm.runInContext('applyMapFilters()',c);assert.deepEqual(shown,[1]);
});

test('home limits share the search budget parser and handle half rooms, unknown data and 5+',()=>{
 const {homeLimits,matchesLimits}=require('../catalog');
 const min={value:'2.5'},max={value:'2.5'};
 const doc={getElementById:id=>({mapRoomsMin:min,mapRoomsMax:max})[id]};
 const matches=(rooms,price)=>matchesLimits({rooms,price},homeLimits(doc,10000));
 assert.ok(matches(2.5,'10,000 ₪'));
 assert.ok(!matches(2.5,'10,001'));
 assert.ok(!matches(2.5,'לפי פנייה'));
 assert.ok(!matches(3,'9,000'));
 min.value='5';max.value='';
 assert.ok(matches(5.5,8500));
 assert.ok(!matches(4.5,8500));
 min.value='';max.value='4';
 assert.ok(!matches(null,9000));
 assert.ok(!matches('',9000));
 max.value='';
 assert.ok(!matchesLimits({price:1},homeLimits(doc,0)));
 assert.ok(matchesLimits({},homeLimits(doc,Infinity)));
});

test('map summaries show confirmed features and distinguish partial furnishing and shared protection',()=>{
 const {amenityText}=require('../catalog');
 const base={hasParking:true,hasElevator:true,hasShelter:true};
 assert.equal(amenityText({...base,desc:'דירה עם מרפסת, ממ״ד, ריהוט חלקי'}),'חניה · מעלית · ממ״ד · מרפסת · ריהוט חלקי');
 assert.equal(amenityText({desc:'מרוהט קומפלט עם מרפסות שמש'}),'מרפסת · ריהוט מלא');
 assert.equal(amenityText({hasShelter:true,desc:'מקלט בבניין, ללא ממ״ד'}),'מרחב מוגן');
 assert.equal(amenityText({desc:'עם מרפסת לכיוון דרום, אופציה לחניה, ללא ריהוט'}),'מרפסת');
 assert.equal(amenityText({desc:'אין מרפסת, אפשרות לריהוט מלא, ממ״ד וחניה'}),'');
 assert.equal(amenityText({desc:'דירה לא מרוהטת, ללא מרפסת'}),'');
 assert.equal(amenityText({desc:'ללא מרפסת בשטח של 6 מ״ר',balconySqm:6}),'');
});
