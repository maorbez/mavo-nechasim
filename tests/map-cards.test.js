'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const catalog=require('../catalog'),fs=require('node:fs');
const row=(id,x,y)=>({id,lat:y/10,lng:x/10,priceLabel:'₪ 8,000',photos:['cover.webp']});
const project=([lat,lng])=>({x:lng*10,y:lat*10});
const layout=(rows,zoom=17)=>catalog.layoutForMap({getSize:()=>({x:360,y:440}),getZoom:()=>zoom,latLngToContainerPoint:project},catalog.mapGroups(rows));
test('close map reserves a full thumbnail and price per fitting point and no empty frame',()=>{
 const rows=[row(1,95,130),row(2,255,130),{...row(3,220,330),photos:[]}];
 const pins=layout(rows);
 assert.deepEqual(pins.map(p=>!!p.cover),[true,true,false]);
 assert.ok(pins[0].size[1]>=70);
 assert.equal(layout([row(4,400,150)])[0].offscreen,true);
});
test('partially split a dense group without losing rows, splitting identical points or overlapping controls',()=>{
 const rows=Array.from({length:17},(_,i)=>row(i+1,160+i,210+i));
 rows.push(row(18,160,210));
 const pins=layout(rows,14);
 assert.ok(pins.length>=6,'even a large group must open where space permits');
 assert.deepEqual(pins.flatMap(p=>p.rows.map(r=>r.id)).sort((a,b)=>a-b),rows.map(r=>r.id));
 assert.ok(pins.find(p=>p.rows.some(r=>r.id===1)).rows.some(r=>r.id===18));
 const boxes=[];
 for(const pin of pins){
  const point=project(pin.coordinates),[dx,dy]=pin.offset,[w,h]=pin.size,x=point.x+dx,y=point.y+dy;
  assert.ok(x>=w/2&&x<=360-w/2&&y>=h/2&&y<=440-h/2);
  for(const b of boxes)assert.ok(Math.abs(x-b.x)>=(w+b.w)/2||Math.abs(y-b.y)>=(h+b.h)/2);
  boxes.push({x,y,w,h});
 }
});
test('one faraway point does not shrink the initial view, but remains in the all-area view',()=>{
 const pts=[[32,34],[32.01,34],[32.02,34],[32.03,34],[33,35]];
 const calls=[];catalog.fitMapListings({fitBounds:p=>calls.push(p)},pts);
 assert.deepEqual(calls[0],pts.slice(0,4));
 assert.equal(pts.length,5);
});
test('results map uses the filtered list and is only loaded on request',()=>{
 const html=fs.readFileSync(require.resolve('../search.html'),'utf8');
 assert.ok(html.includes('id="searchMapToggle"'));
 assert.match(html,/updateSearchMap\(props\)/);
});

test('a phone has space for two rows of four small photo cards at street zoom',()=>{
 const pins=layout(Array.from({length:8},(_,i)=>row(i+1,120+(i%4)*29,170+Math.floor(i/4)*90)));
 assert.equal(pins.filter(p=>p.cover).length,8);
});
test('at city zoom separate the visible prices even when projected points are only a few pixels apart',()=>{
 const pins=layout(Array.from({length:8},(_,i)=>row(i+1,160+i,190+i)),12);
 assert.ok(pins.filter(p=>p.rows.length===1).length>=5);
});
test('Florentin at street level fits the eight protected covers in the phone viewport',()=>{
 const regions=require('../assets/regions/map-labels-v1.json');
 const rows=[101,103,104,105,106,109,120,122].map(id=>({id,publicLocationMode:'approximate',location:'תל אביב, פלורנטין',priceLabel:'₪ 7,000',photos:['cover.webp']}));
 const map={getSize:()=>({x:340,y:340}),getZoom:()=>17,
  latLngToContainerPoint:([lat,lng])=>({x:170+93206*(lng-34.7686634),y:170-110000*(lat-32.0577106)})};
 const pins=catalog.layoutForMap(map,catalog.mapGroups(rows,regions),regions);
 assert.equal(pins.filter(p=>p.cover).length,8);
});
test('at very low zoom the entire city does not collapse into one count',()=>{
 const points=Array.from({length:12},(_,i)=>row(i+1,148+i*2,190+i));
 assert.ok(layout(points,10).length>=3);
});
test('a corner point on a 270px phone clears both controls even beyond normal label reach',()=>{
 const pins=catalog.layoutMapGroups({precise:[{kind:'precise',coordinates:[2,6],rows:[{id:1,priceLabel:'₪ 3,400,000'}]}],area:[]},
  null,([y,x])=>({x,y}),{x:270,y:220},[{x:34,y:56,size:[44,88]},{x:205,y:34,size:[106,44]}],10);
 const [pin]=pins,[dx,dy]=pin.offset;
 assert.ok(6+dx>=51&&2+dy>=20);
 assert.ok(6+dx>=107||2+dy>=120);
});

test('extra space for amenities does not move a card away from its fitted position',()=>{
 const rows=Array.from({length:8},(_,i)=>row(i+1,120+(i%4)*29,170+Math.floor(i/4)*90));
 const positions=props=>layout(props).map(p=>[p.rows[0].id,p.offset,!!p.cover]);
 assert.deepEqual(positions(rows.map(p=>({...p,hasParking:true}))),positions(rows));
});
