'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {propertyNumber,chatUrl,propertyType,start}=require('../wa.js');

test('a property number opens a prefilled chat about that exact property',()=>{
  const url=new URL(chatUrl('?prop=50','rent'));
  assert.equal(url.origin+url.pathname,'https://wa.me/972535542002');
  const text=url.searchParams.get('text');
  assert.match(text,/נכס #50 /);
  assert.doesNotMatch(text,/[\u{1F000}-\u{1FFFF}]/u,'WhatsApp breaks emoji in prefilled text');
  assert.ok(text.endsWith('https://forms.mavorealestate.com/public/property-preview/50'));
});

test('anything but a positive office number falls back to a plain chat',()=>{
  for(const bad of ['','?prop=0','?prop=-3','?prop=5.5','?prop=12abc','?prop=%3Cscript%3E','?prop=05','?x=50','?prop=12345678901'])
    assert.equal(chatUrl(bad),'https://wa.me/972535542002',bad);
  assert.equal(propertyNumber('?prop=97&utm=fb'),'97');
});

test('the page works without inline script and never asks to be indexed',()=>{
  const html=fs.readFileSync(path.join(__dirname,'..','wa.html'),'utf8');
  assert.match(html,/script-src 'self'/);
  assert.doesNotMatch(html,/<script>(?!<\/script>)/);
  assert.match(html,/noindex/);
  assert.match(html,/id="go" href="https:\/\/wa\.me\/972535542002"/);
});

const rows=[
  {id:50,type:'rent',title:'דירת 2 חדרים בבניין חדש'},
  {id:51,type:'sale',title:'דירה בבניין לשימור'},
  {id:79,type:'commercial-rent',title:'בניין משרדים שלם בקרבת רוטשילד'},
  {id:80,type:'sale',title:'בניין שלם למכירה בפלורנטין'},
  {id:81,type:'rent',title:'סאבלט בלב העיר'},
  {id:82,type:'rent',title:'פלורנטין · 3 חדרים · בניין לשימור'},
];
const reply=body=>async()=>({ok:true,json:async()=>body});
test('homes open the bot; commercial, building, unknown and unverified listings open the office line',async()=>{
  const open=async(search,fetch)=>{const link={},opened=[];await start({location:{search,replace:url=>opened.push(url)},document:{getElementById:()=>link},fetch});assert.equal(link.href,opened[0]);return new URL(opened[0]).pathname;};
  assert.equal(await open('?prop=50',reply(rows)),'/972535542002');
  assert.equal(await open('?prop=51',reply(rows)),'/972535542002');
  assert.equal(await open('?prop=79',reply(rows)),'/972548026123');
  assert.equal(await open('?prop=80',reply(rows)),'/972548026123');
  assert.equal(await open('?prop=81',reply(rows)),'/972548026123');
  assert.equal(await open('?prop=82',reply(rows)),'/972535542002');
  assert.equal(await open('?prop=999',reply(rows)),'/972548026123');
  assert.equal(await open('?prop=50',async()=>{throw new Error('offline')}),'/972548026123');
  assert.equal(await open('',async()=>assert.fail('no lookup without a property')),'/972535542002');
});
test('a catalog that never answers cannot hold the visitor',async()=>{
  const hang=(url,{signal})=>new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason)));
  assert.equal(await propertyType('50',hang,20),'');
});
test('every public WhatsApp entry point uses the bot number',()=>{
  const root=path.join(__dirname,'..');
  for(const page of ['index','florentin','bat-yam','neve-tzedek','lev-hair','kerem-hateimanim','north-tel-aviv','en/index','fr/index','de/index','es/index','ar/index']){
    const html=fs.readFileSync(path.join(root,page+'.html'),'utf8');
    assert.match(html,/wa\.me\/972535542002/,page);assert.doesNotMatch(html,/wa\.me\/972548026123/,page);
  }
});

test('every place that routes a listing use the same title rule',()=>{
  const rule=file=>require('node:fs').readFileSync(require.resolve('../'+file),'utf8').match(/\/\(\?:\^\|\[\^\\u0590.*?\/i(?=[;.])/)[0];
  assert.equal(rule('app.js'),rule('wa.js'));assert.equal(rule('catalog-ui.js'),rule('wa.js'));assert.equal(rule('looking.js'),rule('wa.js'));
  const direct=new RegExp(rule('wa.js').slice(1,-2),'i');
  for(const title of ['דירה לסאבלט','דירה לצד ג׳','דירה לשכירות משנה','בנין שלם','בניין מגורים בפלורנטין'])assert.match(title,direct);
  for(const title of ['Apartment in residential building','דירה בבניין חדש','דירה בצד גבוה'])assert.doesNotMatch(title,direct);
});
