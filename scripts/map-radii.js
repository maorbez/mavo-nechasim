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
fs.writeFileSync(path,JSON.stringify(compact)+'\n');
