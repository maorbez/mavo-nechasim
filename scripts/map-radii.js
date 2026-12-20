// Precompute a conservative interior disk so the map needs no polygon download.
const fs=require('node:fs');
const full=require('../assets/regions/neighborhood-catalog-2026-10-08.json');
const path=require.resolve('../assets/regions/map-labels-v1.json');
const compact=require(path);
function radius({geometry,labelPoint}){
 if(!geometry||!labelPoint)return 0;
 const [lng,lat]=labelPoint;
 let distance=100,inside=false;
 for(const ring of geometry.coordinates){
  const points=ring.map(([x,y])=>[(x-lng)*111320*Math.cos(lat*Math.PI/180),(y-lat)*111320]);
  for(let i=0;i<points.length;i++){
   const [x,y]=points[i],[u,v]=points[(i+1)%points.length];
   const dx=u-x,dy=v-y;
   if((y>0)!==(v>0)&&x-y*dx/dy>0)inside=!inside;
   const t=Math.max(0,Math.min(1,-(x*dx+y*dy)/(dx*dx+dy*dy||1)));
   distance=Math.min(distance,Math.hypot(x+t*dx,y+t*dy));
  }
 }
 return inside?Math.floor(distance*.99):0;
}
for(const area of compact.areas)area.radiusM=radius(full.areas.find(a=>a.id===area.id));
// Sample the western edge of the two coastal cities. This small envelope
// helps the label layout avoid water without loading polygons or map tiles.
const coast=full.areas.filter(a=>['5000','6200'].includes(a.city_id)&&a.geometry);
const south=Math.min(...coast.map(a=>a.bbox[1])),north=Math.max(...coast.map(a=>a.bbox[3]));
compact.westEdge=[];
for(let step=Math.ceil(south*500);step<=north*500;step++){
 const lat=step/500;
 let west=Infinity;
 for(const area of coast){
  if(lat<area.bbox[1]||lat>area.bbox[3])continue;
  for(const ring of area.geometry.coordinates)for(let i=1;i<ring.length;i++){
   const [x,y]=ring[i-1],[u,v]=ring[i];
   if((y>lat)!==(v>lat))west=Math.min(west,x+(u-x)*(lat-y)/(v-y));
  }
 }
 if(Number.isFinite(west))compact.westEdge.push([+west.toFixed(4),lat]);
}
fs.writeFileSync(path,JSON.stringify(compact)+'\n');
