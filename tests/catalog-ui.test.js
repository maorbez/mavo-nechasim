'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createState,comparisonFields,priceMarkup}=require('../catalog-ui');
const {mapDbRow}=require('../db');
const row=(id,extra={})=>({id,active:true,title:'נכס '+id,rooms:2,...extra});
test('commercial price labels keep the rate and show the monthly qualifier once',()=>{
 for(const suffix of ['לחודש','בחודש','/ חודש']){
  const building=mapDbRow({id:79,type:'commercial-rent',price:'',price_label:'80 ₪ למ״ר '+suffix});
  const markup=priceMarkup(building);
  assert.match(markup,/<strong>₪ 80 למ״ר/);
  assert.equal((markup.match(/לחודש|בחודש|\/ חודש/g)||[]).length,1);
 }
});
test('regular rents still get a monthly qualifier; sale and unpriced cards do not',()=>{
 assert.match(priceMarkup(mapDbRow({id:111,type:'commercial-rent',price:'20000'})),/20,000 ₪.*<small>לחודש<\/small>/);
 assert.doesNotMatch(priceMarkup(mapDbRow({id:2,type:'sale',price:'20000'})),/לחודש/);
 assert.doesNotMatch(priceMarkup(mapDbRow({id:3,type:'rent',price:''})),/לחודש/);
});
test('comparison uses current canonical rows and clears withdrawn inventory',()=>{
 const state=createState();state.update([row(97),row(98),row(91),row(90)]);
 assert.equal(state.toggleCompare(97),true);state.toggleCompare(98);state.toggleCompare(91);
 assert.equal(state.toggleCompare(90),true);assert.equal(state.toggleCompare(999),false);
 state.update([row(97,{price:8000}),row(91)]);
 assert.deepEqual(state.selectedRows().map(p=>p.id),[97,91]);assert.equal(state.selectedRows()[0].price,8000);
 state.update([]);assert.deepEqual(state.selectedRows(),[]);assert.equal(state.toggleCompare(97),false);
});
test('favorites persist identifiers only and never restore withdrawn properties',()=>{
 let saved;const storage={getItem:()=>JSON.stringify([97,'98',-1,{},null]),setItem:(key,value)=>{saved=JSON.parse(value);}};
 const state=createState(storage);state.update([row(97),row(98)]);assert.equal(state.isSaved(97),true);assert.equal(state.isSaved(98),false);
 state.toggleSaved(98);assert.deepEqual(saved,[97,98]);state.update([]);assert.equal(state.savedRows().length,0);
 state.update([row(98)]);assert.deepEqual(state.savedRows().map(p=>p.id),[98]);
});
test('blocked storage is harmless and inactive or malformed IDs cannot be selected',()=>{
 const state=createState({getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}});
 state.update([row(1),row(2,{active:false}),row(-3),row('4')]);state.toggleSaved(1);
 assert.equal(state.isSaved(1),true);assert.equal(state.toggleCompare(2),false);assert.equal(state.toggleCompare(-3),false);assert.equal(state.toggleCompare('4'),false);
});
test('unknown values remain unknown; balcony area is separate from apartment area',()=>{
 const fields=comparisonFields([row(1,{sqm:70,balconySqm:12,baths:1}),row(2,{sqm:null,balconySqm:null,baths:null})]);
 assert.deepEqual(fields.map(f=>f.key),['rooms','sqm','baths','balconySqm']);
 assert.equal(fields.find(f=>f.key==='sqm').value(row(2)),'לא צוין');
 assert.equal(fields.find(f=>f.key==='balconySqm').value(row(1,{balconySqm:12})),'12 מ״ר');
 assert.deepEqual(comparisonFields([row(1,{rooms:null})]),[]);
});

test('comparison can include every current property without an arbitrary three-item cap',()=>{
 const state=createState(),rows=Array.from({length:24},(_,i)=>row(i+1));state.update(rows);
 for(const p of rows)assert.equal(state.toggleCompare(p.id),true);
 assert.equal(state.selectedRows().length,24);state.toggleCompare(12);
 assert.equal(state.selectedRows().length,23);assert.equal(state.isSelected(12),false);
 state.update(rows.filter(p=>p.id<=4));assert.deepEqual(state.selectedRows().map(p=>p.id),[1,2,3,4]);
 state.clear();assert.deepEqual(state.selectedRows(),[]);
});

test('commercial per-meter and short-stay rates survive an accompanying numeric price',()=>{
 const priced=label=>priceMarkup(mapDbRow({id:71,type:'commercial-rent',price:'80',price_label:label}));
 assert.match(priced('80 למ״ר לחודש'),/80 למ״ר לחודש/);
 for(const unit of ['ליום','ללילה','לשבוע','לשנה']){
  const markup=priced('80 '+unit);
  assert.ok(markup.includes(unit));assert.doesNotMatch(markup,/לחודש/);
 }
});

test('picked homes survive leaving the page, and a missing home is dropped only by a loaded catalog',()=>{
 const memory=new Map(),session={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)};
 const first=createState(null,session);first.update([row(97),row(98)]);first.toggleCompare(97);first.toggleCompare(98);
 const next=createState(null,session);next.update([]);assert.deepEqual(next.selectedRows(),[]);
 next.update([row(97),row(98)]);assert.deepEqual(next.selectedRows().map(p=>p.id),[97,98]);
 next.toggleCompare(97);first.restore();assert.deepEqual(first.selectedRows().map(p=>p.id),[98]);
 next.clear();assert.deepEqual(createState(null,session).selectedRows(),[]);
 const later=createState(null,{getItem:()=>'[97]',setItem(){}});later.update([row(98)]);assert.equal(later.isSelected(97),false);
});
