// Shared public catalog matching. No writes and no inferred property identities.
(function(root,factory){const api=factory(root);if(root)root.MavoCatalog=api;if(typeof module==='object')module.exports=api;})(typeof window!=='undefined'?window:null,function(root){
 'use strict';
 function normalize(value){return String(value||'').normalize('NFKC').replace(/[־–—]/g,'-').replace(/[׳״'".]/g,'').replace(/\s+/g,' ').trim().toLowerCase();}
 function cityName(value){const s=normalize(value).replace(/-/g,' ').replace(/\s+/g,' ').trim();if(/^(תל אביב)(\s+יפו)?$/.test(s)||s==='תא'||s==='יפו')return 'תל אביב';if(s==='רג')return 'רמת גן';if(s==='holon')return 'חולון';return s;}
 function hoodName(value){const s=normalize(value);return s==='נוה צדק'?'נווה צדק':s;}
 function location(p){
  // Approved public copy exists in both "city, area" and "address/area, city" order.
  // Identify only the supported cities, never geocode an address or invent a location.
  const parts=String(p.location||'').split(/[,|]/).map(s=>s.trim());
  const known=new Set(['תל אביב','בת ים','גבעתיים','רמת גן','חולון']);
  const index=parts.findIndex(part=>known.has(cityName(part)));
  const city=p.city||parts[index<0?0:index];
  const hood=p.hood||(index>0?parts[index-1]:parts[1]);
  return {city:cityName(city),hood:hoodName(hood)};
 }
 function matchesArea(city,actual,requested){
  const name=areaName(cityName(city),actual),query=areaName(cityName(city),requested);
  return name===query||(cityName(city)==='תל אביב'&&query==='הצפון הישן'&&
   ['הצפון הישן החלק הצפוני','הצפון הישן החלק הדרומי'].includes(name));
 }
 function inScope(p,s){
  const l=location(p);
  return (!s.city||l.city===cityName(s.city))&&(!s.hood||matchesArea(l.city,l.hood,s.hood));
 }
 function matchesType(p,type){return !type||type==='all'||(type==='commercial'?String(p.type).startsWith('commercial'):String(p.type).split(' ')[0]===type);}
 function numPrice(p) {
   const clean=String(p.price||'').replace(/[,₪\s]/g,'');
   return /^\d+(?:\.\d+)?$/.test(clean)&&Number(clean)>0?Number(clean):null;
 }
 function matchesLimits(p,{priceMin=0,priceMax=Infinity,roomsMin=null,roomsMax=null}){
  if(priceMin>0||priceMax!==Infinity){
   const price=numPrice(p);
   if(price===null||price<priceMin||price>priceMax)return false;
  }
  if(roomsMin===null&&roomsMax===null)return true;
  const rooms=String(p.rooms??'').trim() ? Number(p.rooms) : NaN;
  return Number.isFinite(rooms)&&(roomsMin===null||rooms>=roomsMin)&&(roomsMax===null||rooms<=roomsMax);
 }
 function homeLimits(doc,priceMax){
  const value=id=>doc.getElementById(id)?.value;
  return {priceMax,roomsMin:Number(value('mapRoomsMin'))||null,roomsMax:Number(value('mapRoomsMax'))||null};
 }
 function hasCoordinates(p){if(p.publicLocationMode==='approximate')return false;const lat=Number(p.lat),lng=Number(p.lng);return p.lat!==null&&p.lng!==null&&String(p.lat).trim()!==''&&String(p.lng).trim()!==''&&Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180&&(lat!==0||lng!==0);}
 function locationLabel(p,{mapHint=false}={}){
  const label=p.location||'';
  if(p.publicLocationMode==='approximate')return label+' · מיקום משוער';
  // Old public rows can lack coordinates without carrying a privacy marker.
  // Describe the map in the detail view only. Keep the Office label unchanged.
  return mapHint && label && !hasCoordinates(p)?label+' · מיקום משוער במפה':label;
 }
 function navigationUrl(p){return hasCoordinates(p)?'https://waze.com/ul?ll='+Number(p.lat)+','+Number(p.lng)+'&navigate=yes&zoom=17':null;}
 function matchesQuery(p,q){
  const clean=value=>normalize(value).replace(/-/g,' ').replace(/[\u0591-\u05bd\u05bf-\u05c7]/g,'');
  const query=clean(q).trim();
  if(/^#?\s*\d+$/.test(query))return String(p.id)===query.replace(/\D/g,'');
  const l=location(p);
  if(query && matchesArea(l.city,l.hood,query))return true;
  const hay=clean([p.title,p.location,l.city,l.hood,p.id].join(' '));
  return query.split(' ').filter(Boolean).every(word=>hay.includes(word));
 }
 function mapPriceLabel(p){return String(p.priceLabel||(p.price?'₪ '+p.price:'נכס')).replace(/\s*(?:\/\s*חודש|לחודש|בחודש)\s*$/,'').trim();}
 // A plain amount reads left to right. A unit in Hebrew, such as per meter, does not.
 const priceDirection=text=>/[א-ת]/.test(text)?'rtl':'ltr';
 function areaName(city,name){
  const value=hoodName(name).replace(/ *- */g,' ');
  if(city==='תל אביב'){
   if(value==='לב העיר')return 'לב תל אביב';
   if(value==='שוק הפשפשים וצפון יפו')return 'צפון יפו';
   if(value==='נווה שאנן')return 'נוה שאנן';
   if(/^הצפון הישן החלק הדרום (מזרחי|מערבי)$/.test(value))return 'הצפון הישן החלק הדרומי';
  }
  if(city==='בת ים'&&value==='מרכז העיר')return 'לב העיר';
  return value;
 }
 function mapPosition(p,regions){
  if(hasCoordinates(p))return {kind:'precise',key:'point:'+Number(p.lat)+','+Number(p.lng),coordinates:[Number(p.lat),Number(p.lng)]};
  const missing={kind:'unlocated'},l=location(p);
  if(!regions||regions.crs!=='EPSG:4326'||regions.coordinate_order!=='longitude,latitude'||!Array.isArray(regions.cities)||!Array.isArray(regions.areas))return missing;
  const cities=regions.cities.filter(c=>[c.name,...(c.aliases||[])].some(n=>cityName(n)===l.city));if(cities.length!==1)return missing;
  const c=cities[0],areas=l.hood?regions.areas.filter(a=>a.city_id===c.id&&[a.name,...(a.aliases||[])].some(n=>areaName(l.city,n)===areaName(l.city,l.hood))):[];
  const point=areas.length===1&&areas[0].labelPoint;
  if(Array.isArray(point)&&point.length===2&&point.every(Number.isFinite)&&hasCoordinates({lat:point[1],lng:point[0]}))return {kind:'neighborhood',key:'area:'+areas[0].id,label:c.name+' · '+areas[0].name,coordinates:[point[1],point[0]]};
  const b=c.bbox;
  if(Array.isArray(b)&&b.length===4&&b.every(Number.isFinite)&&b[0]<b[2]&&b[1]<b[3]&&Math.abs(b[0])<=180&&Math.abs(b[2])<=180&&Math.abs(b[1])<=90&&Math.abs(b[3])<=90)return {kind:'city',key:'city:'+c.id,label:c.name,coordinates:[(b[1]+b[3])/2,(b[0]+b[2])/2]};
  return missing;
 }
 function mapGroups(rows,regions){
  const groups=new Map(),unlocated=[];
  rows.forEach(p=>{const pos=mapPosition(p,regions);if(pos.kind==='unlocated'){unlocated.push(p);return;}if(!groups.has(pos.key))groups.set(pos.key,{...pos,rows:[]});groups.get(pos.key).rows.push(p);});
  return {precise:[...groups.values()].filter(g=>g.kind==='precise'),area:[...groups.values()].filter(g=>g.kind!=='precise'),unlocated};
 }
 // Match the visible label, so neighboring prices separate as early as they fit.
 function mapMarkerSize(group){
  if(group.rows.length>1)return [74,36];
  return [Math.max(58,Math.min(112,Math.ceil(mapPriceLabel(group.rows[0]).length*7.4)+20)),36];
 }
 function mapRenderKey(map,groups,unlocated){
  const members=groups.flatMap(g=>g.members||[g]).sort((a,b)=>a.rows[0].id-b.rows[0].id);
  const data=JSON.stringify([map.getZoom?.(),members.map(g=>[g.kind,g.label,g.coordinates,g.rows]),unlocated]);
  // Leaflet pans to fit a popup. On renewal, new screen offsets alone must
  // not close the gallery. A withdrawal, price/media change or zoom still wins.
  if(map._mavoOpenMarker?.isPopupOpen()&&map._mavoCatalogRenderKey?.startsWith(data))return map._mavoCatalogRenderKey;
  return data+'\n'+JSON.stringify([map.getSize?.(),groups.map(g=>[g.coordinates,g.rows.map(p=>p.id),g.offset,g.size,g.cover?.id,g.offscreen])]);
 }
 function clusterMapGroups(groups,project,place){
  // Recompute actual control collisions after each merge: a count badge is much
  // smaller than a price. Transitive price-box unions would swallow whole cities.
  const sorted=items=>[...items].sort((a,b)=>a.rows[0].id-b.rows[0].id);
  const combine=items=>{
   const members=sorted(items),points=members.map(g=>project(g.coordinates));
   const center={x:points.reduce((n,p)=>n+p.x,0)/points.length,y:points.reduce((n,p)=>n+p.y,0)/points.length};
   let best=0,distance=Infinity;points.forEach((p,i)=>{const d=(p.x-center.x)**2+(p.y-center.y)**2;if(d<distance){distance=d;best=i;}});
   const group={...members[best],members,positions:members.map(g=>g.coordinates),general:members.some(g=>g.kind!=='precise'),rows:members.flatMap(g=>g.rows).sort((a,b)=>a.id-b.id)};
   if(place)group.offset=place(points[best],mapMarkerSize(group));
   return group;
  };
  const clusters=sorted(groups).map(g=>combine([g]));
  while(clusters.length>1){
   const points=clusters.map(g=>{
    const {x,y}=project(g.coordinates),[dx,dy]=g.offset||[0,0];
    return {x:x+dx,y:y+dy};
   });
   let pair=null,closest=Infinity;
   for(let i=0;i<clusters.length;i++)for(let j=i+1;j<clusters.length;j++){
    const [aw,ah]=mapMarkerSize(clusters[i]),[bw,bh]=mapMarkerSize(clusters[j]);
    const dx=Math.abs(points[i].x-points[j].x),dy=Math.abs(points[i].y-points[j].y),distance=dx*dx+dy*dy;
    if(dx<(aw+bw)/2+2&&dy<(ah+bh)/2&&distance<closest){closest=distance;pair=[i,j];}
   }
   if(!pair)break;
   const [i,j]=pair;clusters[i]=combine([...clusters[i].members,...clusters[j].members]);clusters.splice(j,1);
  }
  return sorted(clusters);
 }
 // Only public area labels are available. Keep the display point stable across
 // filtering and zoom, and never copy it back to a listing or navigation URL.
 function areaPoint(group,id,radius){
  if(!radius)return group.coordinates;
  const [lat,lng]=group.coordinates,angle=id*2.399963229728653;
  const meters=radius*Math.sqrt(.15+.85*((id*.754877666)%1));
  return [lat+meters*Math.sin(angle)/111320,lng+meters*Math.cos(angle)/(111320*Math.cos(lat*Math.PI/180))];
 }
 function layoutForMap(map,groups,regions){
  // Zoom buttons move between inline, full-screen and neighborhood layouts.
  // Measure their actual hit area in the same pixel space Leaflet uses for pins.
  const container=map.getContainer?.();
  const controls=[];
  for(const selector of ['.leaflet-control-zoom','.mavo-map-back']){
   const rect=container?.querySelector?.(selector)?.getBoundingClientRect();
   if(rect?.width&&rect.height){
    const origin=container.getBoundingClientRect();
    controls.push({x:rect.left-origin.left+rect.width/2,y:rect.top-origin.top+rect.height/2,size:[rect.width,rect.height]});
   }
  }
  const project=point=>map.latLngToContainerPoint(point),view=map.getSize?.();
  return layoutMapGroups(groups,regions,project,view,controls,map.getZoom?.());
 }
 // Place hit boxes in screen pixels. Member coordinates always remain the
 // existing public display points, including stable approximate area points.
 function placeCards(pins,project,view,controls,zoom){
  const points=new Map(),outside=[];
  const compact=g=>[Math.max(78,mapMarkerSize(g)[0]),40];
  const distance=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2;
  for(const pin of pins){
   const key=pin.coordinates.join(),point=project(pin.coordinates);
   if(!points.has(key))points.set(key,{...point,members:[]});
   points.get(key).members.push(pin);
  }
  function group(members){
   const first=members[0],rows=members.flatMap(p=>p.rows).sort((a,b)=>a.id-b.id);
   return {...first,rows,members,positions:members.map(p=>p.coordinates),general:members.some(p=>p.kind!=='precise')};
  }
  const visible=[];
  for(const point of points.values()){
   if(point.x<0||point.y<0||point.x>view.x||point.y>view.y)outside.push({...group(point.members),offscreen:true});
   else visible.push(point);
  }
  // Keep separate regions at overview scale. At street scale try individual
  // prices first. Only the leftovers join their nearest selectable neighbor.
  const density=zoom<11.75?34:0;
  const placed=[],taken=[...controls];
  const connection=root?.navigator?.connection;
  const photos=!connection?.saveData&&!/2g/.test(connection?.effectiveType);
  const coverOf=g=>photos&&g.rows.find(p=>{
   if(!root?.MavoMedia)return p.photos?.length;
   const url=root.MavoMedia.imageCandidates(root.MavoMedia.resolve(p))[0];
   return url&&root.MavoPhoto?.canShowThumbnail?.(url);
  });
  const cardSize=g=>[Math.max(90,compact(g)[0]),g.rows.length>1?82:78];
  const reach=Math.min(view.x*.55,zoom<11.75?121:zoom<13?158:194);
  function slot(point,size,ignore){
   const [w,h]=size;
   const minX=w/2+5,maxX=view.x-minX,minY=h/2+5,maxY=view.y-minY;
   let best,score=Infinity;
   function tryAt(x,y){
    x=Math.max(minX,Math.min(maxX,x));y=Math.max(minY,Math.min(maxY,y));
    const cost=(x-point.x)**2+(y-point.y)**2;
    if(cost>=score||(placed.length&&cost>reach*reach))return;
    for(const b of taken)if(b!==ignore&&Math.abs(x-b.x)<(w+b.size[0])/2+5&&Math.abs(y-b.y)<(h+b.size[1])/2+5)return;
    best={x,y,size};score=cost;
   }
   tryAt(point.x,point.y);
   if(score)for(const b of taken){
    if(b===ignore)continue;
    const dx=(w+b.size[0])/2+6,dy=(h+b.size[1])/2+6;
    for(const s of [-1,1]){
     tryAt(b.x+s*dx,point.y);tryAt(point.x,b.y+s*dy);
     tryAt(b.x+s*dx,b.y);tryAt(b.x,b.y+s*dy);
     tryAt(b.x+s*dx,b.y+dy);tryAt(b.x+s*dx,b.y-dy);
    }
   }
   return best;
  }
  visible.sort((a,b)=>a.y-b.y||a.x-b.x);
  for(const point of visible){
   let nearest,dist=Infinity;
   for(const b of placed){
    const d=distance(point,b.point);
    if(d<dist){nearest=b;dist=d;}
   }
   const g=group(point.members);
   // Reserve some early covers even on narrow, dense maps.
   const preferCover=view.x<600&&placed.length%4===0&&coverOf(g);
   // Avoid a fan of long, crossing lines around a single dense block.
   // Retain a small count for the overflow until the block fills more pixels.
   const crowded=zoom<16&&placed.filter(b=>distance(b.point,point)<24**2).length>=8;
   const merge=nearest&&nearest.g.rows.length<4&&(dist<density*density||crowded);
   const spot=merge?null:(preferCover&&slot(point,cardSize(g)))||slot(point,compact(g));
   if(!spot&&nearest){
    nearest.g=group([...nearest.g.members,...point.members]);
    // A count caption is taller than an individual price.
    if(nearest.size[1]===78)nearest.size=compact(nearest.g);
    continue;
   }
   const box={...spot||{x:point.x,y:point.y,size:compact(g)},point,g};
   taken.push(box);placed.push(box);
  }
  // With space for every cover, start from a regular set of candidate
  // slots instead of trapping the last price between two growing cards.
  // Try it on a copy. Never sacrifice a separate hit target to add a photo.
  if(photos&&placed.length>1&&placed.length<=32){
   const width=Math.max(...placed.map(b=>cardSize(b.g)[0]))+6;
   const height=Math.max(...placed.map(b=>cardSize(b.g)[1]))+6;
   const nx=Math.floor((view.x-4)/width),ny=Math.floor((view.y-4)/height);
   if(nx*ny>=placed.length){
    const candidates=[];
    for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
     const x=view.x/2+(i-(nx-1)/2)*width,y=view.y/2+(j-(ny-1)/2)*height;
     if(!controls.some(c=>Math.abs(x-c.x)<(width+c.size[0])/2+3&&Math.abs(y-c.y)<(height+c.size[1])/2+3))candidates.push({x,y});
    }
    const assignments=[];
    for(const box of [...placed].sort((a,b)=>distance(b.point,{x:view.x/2,y:view.y/2})-distance(a.point,{x:view.x/2,y:view.y/2}))){
     const nearest=candidates.reduce((best,c)=>!best||distance(c,box.point)<distance(best,box.point)?c:best,null);
     if(!nearest||distance(nearest,box.point)>reach*reach)break;
     assignments.push([box,nearest]);candidates.splice(candidates.indexOf(nearest),1);
    }
    if(assignments.length===placed.length)for(const [box,spot] of assignments){
     Object.assign(box,spot);
     if(coverOf(box.g))box.size=cardSize(box.g);
    }
   }
  }
  // Grow in a second pass so a large photo never costs another listing its price.
  for(const box of placed){
   const {g,point}=box;
   if(photos){
    const cover=coverOf(g);
    if(cover){
     const size=cardSize(g);
     const larger=slot(point,size,box);
     if(larger)Object.assign(box,larger);
     if(box.size[1]===size[1])g.cover=cover;
    }
   }
  }
  // Spend spare vertical space on the photo only after fitting every price and cover.
  for(const box of placed){
   const {g,point}=box;
   if(g.cover&&g.rows.length===1){
    g.features=mapFeatures(g.cover);
    const height=94;
    if(g.features.length&&box.y>=height/2+5&&box.y<=view.y-height/2-5&&
       !taken.some(b=>b!==box&&Math.abs(box.x-b.x)<(box.size[0]+b.size[0])/2+5&&
          Math.abs(box.y-b.y)<(height+b.size[1])/2+5))box.size=[box.size[0],height];
   }
   g.offset=[box.x-point.x,box.y-point.y];g.size=box.size;
  }
  return [...placed.map(b=>b.g),...outside].sort((a,b)=>a.rows[0].id-b.rows[0].id);
 }
 function layoutMapGroups(groups,regions,project,view,controls=[],zoom){
  const radii=new Map((regions?.areas||[]).map(a=>['area:'+a.id,a.radiusM]));
  const pins=groups.area.flatMap(g=>g.rows.map(row=>({
   ...g,rows:[row],coordinates:areaPoint(g,row.id,radii.get(g.key))
  })));
  if(view?.x&&view.y&&Number.isFinite(zoom))return placeCards([...groups.precise,...pins],project,view,controls,zoom);
  // Reserve space for the controls before testing collisions. Never push a
  // label away from its neighbors to make room for another property.
  function place({x,y},[w,h]){
   if(!view||x<0||x>view.x||y<0||y>view.y)return [0,0];
   const clamp=(value,span,limit)=>Math.max(span/2+4,Math.min(value,limit-span/2-4));
   let cx=clamp(x,w,view.x),cy=clamp(y,h,view.y);
   for(const c of controls){
    const dx=(w+c.size[0])/2+6,dy=(h+c.size[1])/2+6;
    if(Math.abs(cx-c.x)>=dx||Math.abs(cy-c.y)>=dy)continue;
    const candidates=[[c.x+dx,cy],[c.x-dx,cy],[cx,c.y+dy],[cx,c.y-dy]]
     .filter(([u,v])=>u>=w/2&&u<=view.x-w/2&&v>=h/2&&v<=view.y-h/2)
     .sort(([u,v],[a,b])=>Math.hypot(u-x,v-y)-Math.hypot(a-x,b-y));
    if(candidates.length)[cx,cy]=candidates[0];
   }
   return [cx-x,cy-y];
  }
  const clusters=clusterMapGroups([...groups.precise,...pins],project,view?place:null);
  return view?spreadSmallGroups(clusters,project,view,controls):clusters;
 }
 // Show each price of a small group when all of them fit beside their own
 // points. Only labels move, and a stem marks the point. Larger groups and
 // listings that share one point stay a count until the visitor zooms in.
 function spreadSmallGroups(clusters,project,view,controls){
  const box=(group,offset)=>{
   const {x,y}=project(group.coordinates),[dx,dy]=offset||group.offset||[0,0];
   return {x:x+dx,y:y+dy,size:mapMarkerSize(group)};
  };
  const clash=(a,b)=>Math.abs(a.x-b.x)<(a.size[0]+b.size[0])/2+2&&Math.abs(a.y-b.y)<(a.size[1]+b.size[1])/2;
  const reach=[];
  for(let dx=-84;dx<=84;dx+=6)for(let dy=-78;dy<=78;dy+=6)reach.push([dx,dy]);
  reach.sort((a,b)=>Math.hypot(...a)-Math.hypot(...b));
  const inside=b=>b.x-b.size[0]/2>=4&&b.x+b.size[0]/2<=view.x-4&&b.y-b.size[1]/2>=4&&b.y+b.size[1]/2<=view.y-4;
  let result=clusters;
  for(const cluster of [...clusters].sort((a,b)=>a.rows.length-b.rows.length||a.rows[0].id-b.rows[0].id)){
   const {members,rows}=cluster;
   if(rows.length<2||rows.length>12||members.length!==rows.length||
    new Set(members.map(m=>m.coordinates.join())).size!==rows.length)continue;
   const others=result.filter(g=>g!==cluster),taken=[...others.map(g=>box(g)),...controls],spread=[];
   for(const member of members){
    const offset=reach.find(o=>{const b=box(member,o);return inside(b)&&!taken.some(t=>clash(b,t));});
    if(!offset)break;
    taken.push(box(member,offset));
    spread.push({...member,members:[member],positions:[member.coordinates],general:member.kind!=='precise',offset});
   }
   if(spread.length===members.length)result=[...others,...spread];
  }
  return result.sort((a,b)=>a.rows[0].id-b.rows[0].id);
 }
 let regionPromise;
 function loadMapRegions(){
  if(!regionPromise)regionPromise=(async()=>{
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
   try{
    const r=await root.fetch('assets/regions/map-labels-v1.json?v=20261220-coast',{credentials:'omit',redirect:'error',signal:controller.signal});
    if(!r.ok)throw Error('regions unavailable');
    const data=await r.json();
    if(!Array.isArray(data?.areas)||!Array.isArray(data.cities))throw Error('invalid map regions');
    return data;
   }finally{clearTimeout(timer);}
  })().catch(()=>{regionPromise=null;return null;});
  return regionPromise;
 }
 // Mount just the first still once both the page and Leaflet viewport show it.
 function attachCover(marker,bubble,property,features,unavailable){
  const url=root.MavoMedia.imageCandidates(root.MavoMedia.resolve(property))[0];
  if(!url||!root.MavoPhoto||!root.IntersectionObserver)return;
  const observer=new root.IntersectionObserver(entries=>{
   if(!entries.some(e=>e.isIntersecting)||!bubble.isConnected||root.document.hidden)return;
   observer.disconnect();
   const img=root.document.createElement('img');
   img.alt='';img.decoding='async';img.loading='lazy';img.draggable=false;
   img.onerror=()=>{
    img.remove();bubble.classList.remove('mavo-pin-photo');
    if(bubble.isConnected)unavailable();
   };
   img.onload=()=>{
    img.onload=null;
    if(!bubble.isConnected)return;
    const perks=amenityRow(property,true,features);
    if(perks){
     perks.className='mavo-pin-perks';
     perks.setAttribute('aria-hidden','true');
     bubble.prepend(perks);
    }
    bubble.classList.add('mavo-pin-photo');img.hidden=false;
   };
   img.hidden=true;bubble.prepend(img);
   root.MavoPhoto.setSource(img,url,{fit:true,thumbnailOnly:true});
   root.MavoPhoto.warm(img);
  });
  observer.observe(marker.getElement());
  marker.on('remove',()=>observer.disconnect());
 }

 function mixedSummary(rows){
  const commercial=rows.filter(p=>String(p.type).startsWith('commercial')).length;
  return commercial&&commercial<rows.length?(rows.length-commercial)+' למגורים · '+commercial+' למסחר':'';
 }

 function watchMapPhotos(list){
  if(!list||!root.IntersectionObserver||root.navigator?.connection?.saveData||/2g/.test(root.navigator?.connection?.effectiveType))return;
  const observer=new root.IntersectionObserver(entries=>{
   for(const entry of entries){
    if(!entry.isIntersecting||!entry.target.isConnected)continue;
    observer.unobserve(entry.target);
    root.MavoPhoto?.warm?.(entry.target);
   }
  },{root:list,rootMargin:'0px 0px 135px'});
  // Do not compete with the first paint by fetching the next row while the
  // visitor is still waiting for the first visible image.
  const images=list.querySelectorAll('.mavo-area-photo img');
  const start=()=>{if(list.isConnected)images.forEach(image=>observer.observe(image));};
  if([...images].some(img=>img.dataset.mavoPhoto==='ready'))start();
  else list.addEventListener('load',start,{capture:true,once:true});
  return observer;
 }

 // Keep the preview controls outside the property link. Only the current still
 // is mounted, so opening a marker never starts a video or fetches a gallery.
 function mountMapPhotos(frame,photo,p,single){
  const media=root.MavoMedia,selection=media?.resolve(p);
  const unavailable=()=>{photo.textContent='אין תמונה זמינה';};
  if(!selection){unavailable();return;}
  const options={alt:p.title||'תמונת הנכס',onUnavailable:unavailable};
  const slides=[],seen=new Set();
  if(single)for(const item of [selection.cover,...selection.items]){
   const url=item?.type==='image'?item.url:item===selection.cover&&item?.poster_url;
   if(!url||seen.has(url))continue;
   seen.add(url);slides.push(item);
  }
  if(slides.length<2){media.mountStill(photo,selection,options);return;}
  const controls=root.document.createElement('div');controls.className='map-photo-controls';
  const count=root.document.createElement('span');count.dir='ltr';count.setAttribute('aria-live','polite');
  let index=0;
  function show(dir=1){
   photo.replaceChildren();
   count.textContent=(index+1)+' / '+slides.length;
   // Try only this slide and its approved fallback. The general card fallback
   // starts at the cover, which can trap Next in a loop on a missing photo.
   const item=slides[index];
   media.mountStill(photo,{...selection,cover:item,items:[item]},{
    alt:options.alt,loading:photo.isConnected?'eager':'lazy',
    onUnavailable(){
     if(frame.isConnected===false)return;
     slides.splice(index,1);
     if(slides.length<2)controls.remove();
     if(!slides.length){unavailable();return;}
     // After removal the next slide is already at index. Back moves one left.
     index=(index+(dir<0?-1:0)+slides.length)%slides.length;
     show(dir);
    }
   });
  }
  function step(dir){
   if(frame.isConnected===false||slides.length<2)return;
   index=(index+dir+slides.length)%slides.length;
   show(dir);
  }
  const move=root.MavoPhoto?.swipe?.(photo,step)||step;
  for(const dir of [-1,1]){
   const button=root.document.createElement('button');button.type='button';
   button.dataset.mapPhotoStep=String(dir);
   button.setAttribute('aria-label',dir===1?'התמונה הבאה':'התמונה הקודמת');
   button.onclick=e=>{e.stopPropagation();move(dir);};
   controls.append(button);
  }
  controls.append(count);frame.append(controls);show();
 }

 function showMapResults(map,marker,group,areaLabel,onOpen){
  const doc=root.document;
  if(doc.querySelector('dialog.map-results[open]'))return;
  const sheet=doc.createElement('dialog');
  sheet.dir='rtl';sheet.className='map-results';
  sheet.setAttribute('aria-labelledby','map-results-title');
  sheet.setAttribute('aria-describedby','map-results-location');
  sheet.innerHTML='<div class="sheet-heading"><h2 id="map-results-title" tabindex="-1" autofocus></h2><button type="button" class="sheet-close" aria-label="חזרה למפה">×</button></div><p id="map-results-location" class="mavo-area-note"></p><div class="mavo-area-list"></div>';
  const list=sheet.querySelector('.mavo-area-list'),members=group.members||[group];
  const approximate=new Set(members.filter(m=>m.kind!=='precise').flatMap(m=>m.rows.map(p=>p.id)));
  sheet.querySelector('h2').textContent=group.rows.length===1?'נכס באזור':group.rows.length+' נכסים באזור';
  sheet.querySelector('p').textContent=members.length===1?areaLabel:
   approximate.size===group.rows.length?'כל המיקומים במפה משוערים':approximate.size?'חלק מהמיקומים במפה משוערים':'בחרו נכס לפרטים';
  const summary=mixedSummary(group.rows);
  if(summary)sheet.querySelector('p').textContent=summary+' · '+sheet.querySelector('p').textContent;
  let observer;
  // The tap that opens a listing can complete a double tap. Without this the
  // map zooms behind the sheet, replaces the marker and closes the listing.
  const doubleZoom=map.doubleClickZoom?.enabled();
  if(doubleZoom)map.doubleClickZoom.disable();
  const opened={isPopupOpen:()=>sheet.open};
  map._mavoOpenMarker=opened;
  function close(){
   marker.off('remove',close);
   observer?.disconnect();
   if(sheet.open)sheet.close();
   sheet.remove();
   if(map._mavoOpenMarker===opened)delete map._mavoOpenMarker;
   if(doubleZoom)map.doubleClickZoom.enable();
  }
  // Replacing markers on a catalog change/withdrawal also clears the dialog and its media.
  marker.on('remove',close);
  sheet.querySelector('.sheet-close').onclick=close;
  sheet.oncancel=e=>{e.preventDefault();close();};
  sheet.onclick=e=>{
   if(e.target!==sheet)return;
   const r=sheet.getBoundingClientRect();
   if(e.clientY<r.top||e.clientX<r.left||e.clientX>r.right)close();
  };
  for(const p of group.rows){
   const card=doc.createElement('div');card.className='sheet-tile';
   const link=doc.createElement('a');link.className='mavo-area-property';
   link.href='index.html?prop='+encodeURIComponent(p.id);
   link.setAttribute('aria-label','פתיחת פרטי הנכס · '+(p.title||p.location||'')+' · '+(p.priceLabel||p.price||'מחיר בתיאום')+(approximate.has(p.id)?' · מיקום משוער':''));
   const photo=previewTile(link,p,approximate.has(p.id));
   const perks=amenityText(p);
   if(perks)link.setAttribute('aria-label',link.getAttribute('aria-label')+' · '+perks);
   link.onclick=e=>{
    if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    close();map._mavoExitView?.();
    if(onOpen){e.preventDefault();onOpen(p);}
   };
   card.append(link);
   const save=root.MavoCatalogUI?.mapSave?.(p.id);
   if(save)card.append(save);
   list.append(card);
   mountMapPhotos(card,photo,p,group.rows.length===1);
  }
  doc.body.append(sheet);
  sheet.showModal();
  const first=[...list.querySelectorAll('img')].slice(0,2);
  first.forEach(img=>root.MavoPhoto?.warm?.(img,true));
  observer=watchMapPhotos(list);
 }
 // The catalog confirms access to protection, not the type of protected space.
 const amenities=[
  {id:'Parking',label:'חניה',path:'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM10 17V7h3a3 3 0 0 1 0 6h-3'},
  {id:'Elevator',label:'מעלית',path:'M6 2h12a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3ZM9 10l3-3 3 3m-6 4 3 3 3-3'},
  {id:'Shelter',label:'מרחב מוגן',detail:'ממ״ד, ממ״ק או מקלט',path:'M12 2 3.5 5.5V11c0 5 3.5 8.5 8.5 11 5-2.5 8.5-6 8.5-11V5.5L12 2ZM8.5 12l2.5 2.5 4.5-5'}
 ];
 const amenityIcon=a=>'<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+a.path+'"/></svg>';
 const confirmed=p=>amenities.filter(a=>p['has'+a.id]===true);
 // Only map summaries use approved copy. Keep filters on the explicit flags.
 function mapFeatures(p){
  const text=normalize(p.desc),features=confirmed(p);
  const shelter=features.findIndex(a=>a.id==='Shelter');
  if(shelter>=0&&/(?:^|[,;:] ?|(?:כולל|עם|יש) )ממד(?:$|[,;]| בדירה| פרטי)/.test(text)&&
    !/(?:ללא|בלי|אין|לא כולל|במקום) [^,;]*ממד/.test(text)){
   features[shelter]={...features[shelter],label:'ממ״ד',detail:''};
  }
  if(/(?:^|[,;:] ?|(?:כולל|עם|יש) )ו?מרפס(?:ת|ות)(?:$|[ ,;])/.test(text)&&
    !/(?:ללא|בלי|אין|אפשרות|אופציה|לא כולל) [^,;]*מרפס/.test(text)){
   features.push({label:'מרפסת',path:'M3 21h18M5 12V3h14v9M2 12h20M4 12v9m4-9v9m4-9v9m4-9v9m4-9v9M12 3v6'});
  }
  if(!/(?:ללא|בלי|אין|אפשרות|אופציה|לא) [^,;]*(?:ריהוט|מרוהט)/.test(text)){
   const match=text.match(/(?:^|[,;:] ?|(?:עם|כולל|דירה|דירה זו|ומואר|ומוארת) )ו?(?:ריהוט (חלקי|מלא)|מרוהטת? (חלקית|קומפלט|לחלוטין|מלא))(?:$|[ ,;])/);
   if(match)features.push({label:(match[1]||match[2]).startsWith('חלק')?'ריהוט חלקי':'ריהוט מלא',
    path:'M5 10V7a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3M3 17v-5a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM5 19v2m14-2v2'});
  }
  return features;
 }
 const amenityText=p=>mapFeatures(p).map(a=>a.label).join(' · ');
 const selectedAmenities=doc=>amenities.filter(a=>doc.getElementById('map'+a.id)?.checked).map(a=>'has'+a.id);
 const matchesAmenities=(p,fields)=>fields.every(field=>p[field]===true);
 function setupAmenityFilters(legend,grid,onChange){
  const controls=[];
  for(const [host,prefix] of [[legend,'map'],[grid,'catalog']]){
   if(!host)continue;
   const bar=root.document.createElement('fieldset');
   bar.className='map-amenities';
   bar.innerHTML='<legend>מאפייני הנכס</legend>'+amenities.map(a=>
    '<label title="'+(a.detail||a.label)+'"><input type="checkbox" id="'+prefix+a.id+'" value="'+a.id+'" aria-label="'+(a.detail||a.label)+'">'+
    amenityIcon(a)+(a.detail?'ממ״ד / מקלט':a.label)+'</label>'
   ).join('')+'<small hidden>הסינון כולל ממ״ד, ממ״ק או מקלט</small>';
   host.before(bar);
   controls.push(bar);
   bar.addEventListener('change',event=>{
    // Neighborhood grids sit above the map. Keep the tapped controls in
    // place in browsers without scroll anchoring, even on zero results.
    const anchor=host===legend&&legend.parentElement;
    const top=anchor&&anchor.getBoundingClientRect().top;
    for(const other of controls){
     const inputs=other.querySelectorAll('input');
     for(const input of inputs)if(input.value===event.target.value)input.checked=event.target.checked;
     other.querySelector('small').hidden=!other.querySelector('input[value="Shelter"]').checked;
    }
    onChange();
    if(anchor){
     const shift=anchor.getBoundingClientRect().top-top;
     if(Math.abs(shift)>1)root.scrollBy({top:shift,behavior:'instant'});
    }
   });
  }
 }
 function amenityRow(p,iconsOnly=false,known=confirmed(p)){
  if(!known.length)return null;
  const row=root.document.createElement('span');
  row.className='mavo-amenities';
  row.innerHTML=known.map(a=>'<span title="'+(a.detail||a.label)+'">'+amenityIcon(a)+(iconsOnly?'':a.label)+'</span>').join('');
  return row;
 }
 // One preview for the phone sheet and the desktop popup: price over the cover,
 // then size, area and the confirmed features.
 function previewTile(link,p,approximate){
  const el=(tag,name,text)=>{const n=root.document.createElement(tag);if(name)n.className=name;if(text)n.textContent=text;return n;};
  const cover=el('span','mavo-area-cover'),photo=el('span','mavo-area-photo'),body=el('span','mavo-area-property-body');
  const price=el('strong','',p.priceLabel||p.price?mapPriceLabel(p):'מחיר בתיאום');
  price.dir=priceDirection(price.textContent);
  cover.append(photo,price);
  body.append(el('span','mavo-area-facts',mapFacts(p)),el('span','',p.location||p.title||'פרטי הנכס'));
  const perks=amenityRow(p,false,mapFeatures(p));
  if(perks)body.append(perks);
  body.append(el('small','',(approximate?'מיקום משוער · ':'')+'לפרטי הנכס ←'));
  link.append(cover,body);
  return photo;
 }
 function mapFacts(p){
  const facts=[];
  if(String(p.type).startsWith('commercial'))facts.push('מסחרי');
  else if(Number(p.rooms)>0)facts.push(p.rooms+' חד׳');
  if(Number(p.sqm)>0)facts.push(p.sqm+' מ״ר');
  return facts.join(' · ')||(/rent$/.test(p.type)?'להשכרה':'למכירה');
 }
 function focusPositions(positions){
  if(positions.length<4||positions.some(p=>!Array.isArray(p)))return positions;
  const median=values=>values.sort((a,b)=>a-b)[Math.floor((values.length-1)/2)];
  const lat=median(positions.map(p=>p[0])),lng=median(positions.map(p=>p[1]));
  const radii=positions.map(([y,x])=>Math.hypot(y-lat,(x-lng)*Math.cos(lat*Math.PI/180)));
  const limit=Math.max(.012,median([...radii])*2.1);
  const core=positions.filter((p,i)=>radii[i]<=limit);
  return core.length>=positions.length*.7?core:positions;
 }
 function fitMapListings(map,positions,animate=false,all=false){
  map._mavoBack?.remove();
  delete map._mavoBack;
  const core=all||map._mavoOutline?positions:focusPositions(positions);
  if(core.length<positions.length&&root?.L?.control)showMapBack(map,'כל הנכסים',true);
  if(core.length)map.fitBounds(core,{padding:[44,30],maxZoom:17,animate});
 }
 function groupView(map,positions){
  const current=map.getZoom?.();
  if(!positions||positions.length<2||!(current<map.getMaxZoom?.()))return null;
  const bounds=root.L.latLngBounds(positions);
  if(bounds.getNorthEast().equals(bounds.getSouthWest()))return null;
  // A full zoom step may push the outermost home off a narrow phone.
  // Fit with comfortable padding first, and never crop a member to zoom in.
  const fit=map.getBoundsZoom(bounds,false,[120,144]);
  const limit=map.getBoundsZoom(bounds,false,[32,72]);
  const zoom=Math.min(limit,Math.max(current+1,fit));
  return zoom>current+.05?{center:bounds.getCenter(),zoom}:null;
 }
 function showMapBack(map,label,all=false){
  if(map._mavoBack?.showsAll) {map._mavoBack.remove();delete map._mavoBack;}
  if(!map._mavoBack){
   const back=root.L.control({position:'topright'});
   back.onAdd=()=>{
    const button=root.document.createElement('button');
    button.type='button';button.className='mavo-map-back';button.dir='rtl';
    button.innerHTML='<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>'+label;
    root.L.DomEvent.disableClickPropagation(button);
    button.onclick=()=>{
     // Read current layers, since availability and filters may have changed.
     const positions=[];
     map.eachLayer(layer=>{if(layer._mavoPositions)positions.push(...layer._mavoPositions);});
     fitMapListings(map,positions,false,all);
     map.getContainer().focus({preventScroll:true});
    };
    return button;
   };
   back.showsAll=all;
   map._mavoBack=back.addTo(map);
  }
 }
 function zoomToGroup(map,view){
  showMapBack(map,'לכל האזור');
  map.setView(view.center,view.zoom,{animate:!root.matchMedia?.('(prefers-reduced-motion: reduce)').matches});
 }
 function renderMapGroups(map,groups,onOpen){
  const markers=groups.map(g=>{
   const members=g.members||[g],general=g.general??g.kind!=='precise';
   const single=g.rows.length===1;
   const view=single?null:groupView(map,g.positions);
   const placementLabel=!single
    ?g.rows.length+' נכסים '+(members.length>1?'סמוכים':'באותו מיקום')+(general?' · כולל מיקומים משוערים, ללא כתובת מדויקת':'')+(view?' · לחצו להתקרבות':' · בחרו נכס מהרשימה')
    :general?'מיקום משוער · '+(g.kind==='city'?'אזור כללי בעיר':'אזור שכונה משוער')+' · '+g.label+' (ללא כתובת מדויקת)'
    :(g.rows[0].title||'פרטי הנכס');
   const rent=g.rows.every(p=>/rent$/.test(p.type));
   const commercial=g.rows.every(p=>String(p.type).startsWith('commercial'));
   const mixed=mixedSummary(g.rows);
   const areaLabel=(general&&!single?'מיקום משוער · ':'')+(mixed?mixed+' · '+placementLabel:placementLabel);
   const accessiblePrice=single?mapPriceLabel(g.rows[0]):'';
   const bubble=root.document.createElement('span');
   bubble.className='mavo-map-dot '+(general?'map-approximate ':'')+(g.rows.length>1?'map-cluster ':'')+(mixed?'map-mixed':commercial?'map-commercial':'map-residential');
   if(g.rows.length>1){
    const count=root.document.createElement('span');count.className='map-cluster-count';count.textContent=String(g.rows.length);
    const label=root.document.createElement('span');label.className='map-cluster-label';label.textContent='נכסים';
    bubble.append(count,label);
   }else{
    // Keep currency in the accessible name and property details.
    bubble.textContent=accessiblePrice.replace(/₪|ש["״]ח/g,'').replace(/\s+/g,' ').trim()||'נכס';
    bubble.style.direction=priceDirection(bubble.textContent);
   }
   const features=single?(g.features||mapFeatures(g.rows[0])):[];
   const size=g.size||mapMarkerSize(g),[left,top]=g.offset||[0,0];
   const marker=root.L.marker(g.coordinates,{title:areaLabel,keyboard:true,riseOnHover:true,
    icon:root.L.divIcon({className:'mavo-map-target'+(g.offscreen?' map-outside':'')+(general?' mavo-map-area-target':''),html:bubble,iconSize:size,iconAnchor:[size[0]/2-left,size[1]/2-top],popupAnchor:[left,top],tooltipAnchor:[left,top]})}).addTo(map);

   const touch=root.matchMedia?.('(hover: none), (pointer: coarse)').matches;
   const shrink=()=>{
    const el=marker.getElement(),[width,height]=mapMarkerSize(g);
    Object.assign(el.style,{width:width+'px',height:height+'px',marginLeft:(left-width/2)+'px',marginTop:(top-height/2)+'px'});
   };
   if(g.cover)attachCover(marker,bubble,g.cover,features,()=>{
    shrink();
    if(single&&!touch)bindPreview();
   });
   // A small stem identifies the point behind a control offset.
   if(Math.hypot(left,top)>0&&map.containerPointToLatLng){
    const point=map.latLngToContainerPoint(g.coordinates);
    const end=map.containerPointToLatLng([point.x+left,point.y+top]);
    const line=root.L.polyline([g.coordinates,end],{interactive:false,className:'mavo-pin-line',weight:1.5,opacity:.75}).addTo(map);
    const dot=root.L.circleMarker(g.coordinates,{interactive:false,className:'mavo-pin-anchor',radius:3,weight:1.5,fillOpacity:1}).addTo(map);
    marker.on('remove',()=>{line.remove();dot.remove();});
   }
   marker._mavoRows=g.rows;marker._mavoPositions=g.positions||[g.coordinates];marker._mavoGeneral=general;marker._propData=g.rows[0];
   marker.getElement?.()?.setAttribute('aria-label',single?
    [rent?'להשכרה':'למכירה',accessiblePrice,mapFacts(g.rows[0]),features.map(a=>a.label).join(' · '),areaLabel].filter(Boolean).join(' · '):areaLabel);
   if(view){
    marker.on('click',()=>{
     if(marker.getElement()===root.document.activeElement){
      // The old marker is removed on zoom. Keep keyboard users in the group.
      const ids=new Set(g.rows.map(p=>p.id));
      map.once('moveend',()=>{
       let child;
       map.eachLayer(layer=>{
        if(!child&&layer._mavoRows?.some(p=>ids.has(p.id)))child=layer.getElement();
       });
       child?.focus({preventScroll:true});
      });
     }
     zoomToGroup(map,view);
    });
    marker.on('keypress',event=>{if(event.originalEvent.key==='Enter')marker.fire('click');});
    return marker;
   }
   const direct=single&&!general&&onOpen&&!root.MavoMedia?.imageCandidates(root.MavoMedia.resolve(g.rows[0])).length;
   if(direct)marker.on('click',()=>{map._mavoExitView?.();onOpen(g.rows[0]);});
   if((touch||map.getSize?.().y<350)&&root.HTMLDialogElement?.prototype.showModal){
    if(!direct)marker.on('click',()=>showMapResults(map,marker,g,placementLabel,onOpen));
    return marker;
   }
   // Build media only when the visitor opens this group, not for every map update.
   const popupContent=()=>{
    const popup=root.document.createElement('div');popup.className='mavo-area-popup';popup.dir='rtl';
    const note=root.document.createElement('p');note.className='mavo-area-note';note.textContent=areaLabel;popup.appendChild(note);
    const list=root.document.createElement('div');list.className='mavo-area-list';
    g.rows.forEach(p=>{
     const a=root.document.createElement('a');a.className='mavo-area-property';a.href='index.html?prop='+encodeURIComponent(p.id);
     const photo=previewTile(a,p,members.some(m=>m.kind!=='precise'&&m.rows.some(row=>row.id===p.id)));
     if(onOpen)a.onclick=e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();map.closePopup?.();map._mavoExitView?.();onOpen(p);};list.appendChild(a);
     mountMapPhotos(list,photo,p,single);
    });popup.appendChild(list);return popup;
   };
   if(!direct){
    marker.bindPopup(popupContent,{className:'mavo-area-popup-shell'+(single?' mavo-single-popup':''),maxWidth:340});
    let observer;
    marker.on('popupopen',event=>{
     map._mavoOpenMarker=marker;
     marker.closeTooltip?.();
     const list=event.popup.getElement().querySelector('.mavo-area-list');
     [...list.querySelectorAll('img')].slice(0,2).forEach(img=>root.MavoPhoto?.warm?.(img,true));
     observer=watchMapPhotos(list);
    });
    marker.on('popupclose',()=>{
     if(map._mavoOpenMarker===marker)delete map._mavoOpenMarker;
     observer?.disconnect();
    });
   }
   if(!touch&&single&&!g.cover)bindPreview();
   function bindPreview(){
    marker.bindTooltip(()=>{
    const preview=root.createMavoMapPreview?root.createMavoMapPreview(g.rows[0]):root.document.createElement('div');
    const note=root.document.createElement('p');note.className='mavo-area-note';note.textContent=areaLabel;preview.appendChild(note);return preview;
   },{permanent:false,direction:'top',offset:[0,-18],className:'mavo-map-preview-tooltip',opacity:1});
   marker.on('tooltipopen',()=>{if(marker.isPopupOpen?.()){marker.closeTooltip();return;}const tip=marker.getTooltip();const lower=map.latLngToContainerPoint(marker.getLatLng()).y+top<290;tip.options.direction=lower?'bottom':'top';tip.options.offset=[0,lower?12:-18];tip.update();});
   }
   return marker;
  });

  return markers;
 }
 function renderGeneralAreas(map,groups,onOpen){return renderMapGroups(map,groups,onOpen);}
 function renderUnlocated(host,rows,onOpen){
  if(!host)return;host.replaceChildren();host.hidden=rows.length===0;
  if(rows.length){const note=root.document.createElement('p');note.textContent=rows.length+' נכסים ללא מיקום מוכר במפה';host.appendChild(note);rows.forEach(p=>{const a=root.document.createElement('a');a.href='index.html?prop='+encodeURIComponent(p.id);a.textContent=p.title||'נכס';a.style.display='block';if(onOpen)a.onclick=e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();onOpen(p);};host.appendChild(a);});}
 }
 return {normalize,cityName,hoodName,location,matchesArea,inScope,matchesType,hasCoordinates,locationLabel,navigationUrl,matchesQuery,mapPriceLabel,priceDirection,mapPosition,mapGroups,clusterMapGroups,layoutForMap,layoutMapGroups,mapRenderKey,fitMapListings,loadMapRegions,renderMapGroups,renderGeneralAreas,renderUnlocated,
  numPrice,matchesLimits,homeLimits,selectedAmenities,matchesAmenities,setupAmenityFilters,amenityRow,amenityText};
});
