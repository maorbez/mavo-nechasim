'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const catalog=require('../catalog');
const group=(id,x,y,kind='precise',more=[])=>({kind,key:'test:'+id,coordinates:[y,x],label:'אזור בדיקה',rows:[{id,type:'rent',priceLabel:'₪ 3,400,000'},...more]});
// Marker sizes: a long sale price, and a group count.
const priceBox=[102,36],countBox=[74,36];
const project=([y,x])=>({x,y});

test('overlapping price hitboxes collapse across precise and general locations without losing any property',()=>{
 assert.equal(typeof catalog.clusterMapGroups,'function');
 const rows=[group(1,0,0),group(2,70,15,'neighborhood',[{id:3,type:'rent'}]),group(4,320,0)];
 const original=JSON.stringify(rows),clusters=catalog.clusterMapGroups(rows,project);
 assert.equal(clusters.length,2);
 assert.deepEqual(clusters[0].rows.map(p=>p.id),[1,2,3]);
 assert.equal(clusters[0].general,true);
 assert.deepEqual(clusters[0].coordinates,[0,0],'use an already-approved anchor, never an invented property point');
 assert.deepEqual(clusters[0].positions,[[0,0],[15,70]],'framing must include every underlying public location');
 assert.equal(JSON.stringify(rows),original,'clustering cannot mutate public data');
 assert.deepEqual(clusters[1].rows.map(p=>p.id),[4]);
});

test('zoom separates nearby pins while same-location properties remain individually accessible in one group',()=>{
 assert.equal(typeof catalog.clusterMapGroups,'function');
 const groups=[group(1,0,0,'precise',[{id:2,type:'rent'}]),group(3,60,0)];
 assert.equal(catalog.clusterMapGroups(groups,project).length,1);
 const zoomed=catalog.clusterMapGroups(groups,([y,x])=>({x:x*3,y:y*3}));
 assert.equal(zoomed.length,2);assert.deepEqual(zoomed[0].rows.map(p=>p.id),[1,2]);
 assert.equal(zoomed[0].general,false);
});

test('shrinking count badges break overlap chains and filtering removes the exact property',()=>{
 assert.equal(typeof catalog.clusterMapGroups,'function');
 const groups=[group(1,0,0),group(2,100,0),group(3,200,0),group(4,200,100)];
 const clusters=catalog.clusterMapGroups(groups,project);
 assert.deepEqual(clusters.map(g=>g.rows.map(p=>p.id)),[[1,2],[3],[4]]);
 assert.deepEqual(catalog.clusterMapGroups(groups.filter(g=>g.rows[0].id!==2),project).map(g=>g.rows.map(p=>p.id)),[[1],[3],[4]]);
 assert.deepEqual(catalog.clusterMapGroups([],project),[]);
});

test('a long chain stays spatially distributed instead of swallowing the entire city into one group',()=>{
 const groups=Array.from({length:9},(_,i)=>group(i+1,i*70,0));
 const clusters=catalog.clusterMapGroups(groups,project);
 assert.equal(clusters.length,5);
 assert(clusters.every(c=>Math.max(...c.positions.map(p=>p[1]))-Math.min(...c.positions.map(p=>p[1]))<=70));
 assert.deepEqual(clusters.flatMap(c=>c.rows.map(p=>p.id)),[1,2,3,4,5,6,7,8,9]);
});

test('final compact badges and individual price controls never overlap, including mixed general areas',()=>{
 const groups=Array.from({length:25},(_,i)=>group(i+1,(i%5)*50,Math.floor(i/5)*55,i%3===0?'city':'precise'));
 const clusters=catalog.clusterMapGroups(groups,project);
 assert(clusters.length>1);
 assert.deepEqual(clusters.flatMap(c=>c.rows.map(p=>p.id)).sort((a,b)=>a-b),Array.from({length:25},(_,i)=>i+1));
 for(let i=0;i<clusters.length;i++)for(let j=i+1;j<clusters.length;j++){
  const a=clusters[i],b=clusters[j],[aw,ah]=a.rows.length>1?countBox:priceBox,[bw,bh]=b.rows.length>1?countBox:priceBox;
  const dx=Math.abs(a.coordinates[1]-b.coordinates[1]),dy=Math.abs(a.coordinates[0]-b.coordinates[0]);
  assert(dx>=(aw+bw)/2+2||dy>=(ah+bh)/2,'every visible target must have its own hit area');
 }
});

test('seven private listings keep distinct stable points inside Florentin and share a zoomable group at minimum zoom',()=>{
 const regions=require('../assets/regions/map-labels-v1.json');
 const area=require('../assets/regions/neighborhood-catalog-2026-10-08.json').areas.find(a=>a.name==='פלורנטין');
 const rows=Array.from({length:7},(_,i)=>({id:100+i,location:'תל אביב-יפו, פלורנטין',publicLocationMode:'approximate',lat:1,lng:2}));
 const layout=items=>catalog.layoutMapGroups(catalog.mapGroups(items,regions),regions,()=>({x:160,y:160}));
 const overview=layout(rows);
 assert.equal(overview.length,1);
 assert.equal(overview[0].rows.length,7);
 const pins=catalog.layoutMapGroups(catalog.mapGroups(rows,regions),regions,([lat,lng])=>({x:lng*1e6,y:lat*1e6}));
 assert.deepEqual(overview[0].positions,pins.map(p=>p.coordinates));
 assert.equal(pins.length,7);
 assert.equal(new Set(pins.map(p=>p.coordinates.join())).size,7);
 for(const [i,pin] of pins.entries()){
  const [lat,lng]=pin.coordinates,[x,y]=area.labelPoint;
  assert(Math.hypot((lat-y)*111320,(lng-x)*111320*Math.cos(y*Math.PI/180))<=100);
  let inside=false;
  for(const ring of area.geometry.coordinates)ring.slice(1).forEach(([u,v],j)=>{
   const [a,b]=ring[j];
   if((b>lat)!==(v>lat)&&lng<a+(lat-b)*(u-a)/(v-b))inside=!inside;
  });
  assert(inside);
  assert.deepEqual(pin.coordinates,layout([rows[i]])[0].coordinates);
  assert.equal(catalog.navigationUrl(rows[i]),null);

 }
});
test('map aliases resolve within the correct city',()=>{
 const regions=require('../assets/regions/map-labels-v1.json');
 for(const [city,hood,name] of [['תל אביב','לב העיר','לב תל-אביב'],['בת ים','מרכז העיר','לב העיר'],['בת ים','הגבול – רוטשילד','הגבול רוטשילד'],['תל אביב','הצפון הישן – החלק הדרום מערבי','הצפון הישן-החלק הדרומי']]){
  assert.equal(catalog.mapPosition({city,hood},regions).label.split(' · ')[1],name);
 }
});

test('coincident public locations use one count without fake positions or offsets',()=>{
 const area=[group(1,150,160,'neighborhood'),group(2,150,160,'neighborhood'),group(3,150,160,'neighborhood'),group(4,150,160,'neighborhood')];
 const map={getSize:()=>({x:300,y:320}),latLngToContainerPoint:project};
 const pins=catalog.layoutForMap(map,{precise:[],area},{westEdge:[[130,320],[130,0]]});
 assert.equal(pins.length,1);
 assert.deepEqual(pins[0].coordinates,[160,150]);
 assert.deepEqual(pins[0].offset,[0,0]);
 assert.deepEqual(pins[0].rows.map(p=>p.id),[1,2,3,4]);
});

test('the mobile zoom control cannot cover a selectable neighborhood marker',()=>{
 const regions=require('../assets/regions/map-labels-v1.json');
 const rows=[{id:117,location:'תל אביב, פלורנטין',publicLocationMode:'approximate'}];
 const placement=catalog.mapGroups(rows,regions);
 const point={x:132,y:374};
 const zoom={getBoundingClientRect:()=>({left:115,top:464,width:90,height:46})};
 const map={
  getSize:()=>({x:270,y:420}),
  getContainer:()=>({getBoundingClientRect:()=>({left:25,top:100}),querySelector:()=>zoom}),
  latLngToContainerPoint:()=>point
 };
 const [pin]=catalog.layoutForMap(map,placement,regions);
 const [dx,dy]=pin.offset;
 assert.ok(Math.abs(point.x+dx-135)>=45+55 || Math.abs(point.y+dy-387)>=23+22);
 assert.equal(pin.rows[0],rows[0]);
 assert.deepEqual(pin.coordinates,catalog.layoutMapGroups(placement,regions,()=>point)[0].coordinates);
});

test('a crowded 270px mobile map keeps every listing in a visible group clear of zoom controls',()=>{
 // Projected pixel positions only. No property identities or addresses.
 const points=[[161,210],[157,100],[166,147],[162,147],[168,52],[169,260],[45,329],[166,150],
  [154,95],[103,214],[175,197],[135,199],[135,195],[136,201],[139,196],[135,198],[135,200],
  [158,98],[161,148],[135,198],[63,368],[132,230],[225,229]];
 const precise=[group(1,...points[0])],area=points.slice(1).map(([x,y],i)=>group(i+2,x,y,'neighborhood'));
 const blocked=[{x:135,y:387,size:[90,46]}];
 const pins=catalog.layoutMapGroups({precise,area},null,project,{x:270,y:420},blocked);
 assert.ok(pins.length>1&&pins.length<points.length);
 assert.deepEqual(pins.flatMap(g=>g.rows.map(p=>p.id)).sort((a,b)=>a-b),points.map((_,i)=>i+1));
 const boxes=[...blocked];
 for(const pin of pins){
  const [dx,dy]=pin.offset||[0,0],[y,x]=pin.coordinates;
  const box={x:x+dx,y:y+dy,size:pin.rows.length>1?countBox:priceBox};
  assert.ok(Math.abs(box.x-135)+box.size[0]/2<=135&&Math.abs(box.y-210)+box.size[1]/2<=210,'entire marker stays visible');
  for(const other of boxes){
   assert.ok(Math.abs(box.x-other.x)>=(box.size[0]+other.size[0])/2||
    Math.abs(box.y-other.y)>=(box.size[1]+other.size[1])/2,'no overlap with a marker or zoom control');
  }
  boxes.push(box);
 }
});

test('a short rent price takes less room than a sale price, so neighboring rents separate earlier',()=>{
 const pair=label=>[group(1,0,0),group(2,80,0)].map(g=>({...g,rows:[{...g.rows[0],priceLabel:label}]}));
 assert.equal(catalog.clusterMapGroups(pair('₪ 3,400,000'),project).length,1);
 assert.equal(catalog.clusterMapGroups(pair('8,200 ₪ לחודש'),project).length,2);
});

test('a small group opens into separate prices beside their own points, while a large one stays a count',()=>{
 const near=(n,x)=>Array.from({length:n},(_,i)=>group(x+i,x+i*4,170+i*3,'neighborhood'));
 const view={x:340,y:340},controls=[{x:32,y:50,size:[42,84]}];
 const pins=catalog.layoutMapGroups({precise:[],area:near(4,170)},null,project,view,controls);
 assert.equal(pins.length,4);
 const boxes=[...controls];
 for(const pin of pins){
  assert.equal(pin.rows.length,1);
  assert.deepEqual(pin.positions,[pin.coordinates],'the public point is unchanged');
  const box={x:pin.coordinates[1]+pin.offset[0],y:pin.coordinates[0]+pin.offset[1],size:priceBox};
  for(const other of boxes)assert.ok(Math.abs(box.x-other.x)>=(box.size[0]+other.size[0])/2||Math.abs(box.y-other.y)>=(box.size[1]+other.size[1])/2);
  boxes.push(box);
 }
 assert.deepEqual(catalog.layoutMapGroups({precise:[],area:near(9,150)},null,project,view,controls).map(g=>g.rows.length),[9]);
});
