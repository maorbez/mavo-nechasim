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
 function mapMarkerSize(group){return group.compact?[38,32]:group.rows.length>1?[52,52]:[110,44];}
 function mapRenderKey(map,groups,unlocated){
  return JSON.stringify([map.getZoom?.(),groups.map(g=>[g.kind,g.label,g.coordinates,g.general,g.compact,g.offset,g.positions,g.rows]),unlocated]);
 }
 function clusterMapGroups(groups,project){
  // Recompute actual control collisions after each merge: a count badge is much
  // smaller than a price. Transitive price-box unions would swallow whole cities.
  const sorted=items=>[...items].sort((a,b)=>a.rows[0].id-b.rows[0].id);
  const combine=items=>{
   const members=sorted(items),points=members.map(g=>project(g.coordinates));
   const center={x:points.reduce((n,p)=>n+p.x,0)/points.length,y:points.reduce((n,p)=>n+p.y,0)/points.length};
   let best=0,distance=Infinity;points.forEach((p,i)=>{const d=(p.x-center.x)**2+(p.y-center.y)**2;if(d<distance){distance=d;best=i;}});
   return {...members[best],members,positions:members.map(g=>g.coordinates),general:members.some(g=>g.kind!=='precise'),rows:members.flatMap(g=>g.rows).sort((a,b)=>a.id-b.id)};
  };
  const clusters=sorted(groups).map(g=>combine([g]));
  while(clusters.length>1){
   const points=clusters.map(g=>project(g.coordinates));let pair=null,closest=Infinity;
   for(let i=0;i<clusters.length;i++)for(let j=i+1;j<clusters.length;j++){
    const [aw,ah]=mapMarkerSize(clusters[i]),[bw,bh]=mapMarkerSize(clusters[j]);
    const dx=Math.abs(points[i].x-points[j].x),dy=Math.abs(points[i].y-points[j].y),distance=dx*dx+dy*dy;
    if(dx<(aw+bw)/2+8&&dy<(ah+bh)/2+8&&distance<closest){closest=distance;pair=[i,j];}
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
  const zoom=container?.querySelector?.('.leaflet-control-zoom')?.getBoundingClientRect();
  const controls=[];
  if(zoom?.width && zoom.height){
   const origin=container.getBoundingClientRect();
   controls.push({x:zoom.left-origin.left+zoom.width/2,y:zoom.top-origin.top+zoom.height/2,size:[zoom.width,zoom.height]});
  }
  return layoutMapGroups(groups,regions,point=>map.latLngToContainerPoint(point),map.getSize?.(),controls);
 }
 function layoutMapGroups(groups,regions,project,viewport,controls=[]){
  const result=clusterMapGroups(groups.precise,project);
  const occupied=result.map(g=>({...project(g.coordinates),size:mapMarkerSize(g)}));
  occupied.push(...controls);
  const radii=new Map((regions?.areas||[]).map(a=>['area:'+a.id,a.radiusM]));
  const pins=groups.area.flatMap(g=>g.rows.map(row=>({
   ...g,rows:[row],general:true,coordinates:areaPoint(g,row.id,radii.get(g.key))
  }))).sort((a,b)=>a.rows[0].id-b.rows[0].id);
  // Compact both neighbors. At low zoom only the icon moves, in screen pixels.
  const points=pins.map(g=>project(g.coordinates));
  // Anchor the initial frame to inventory bounds, independent of drag position.
  const all=points.concat(groups.precise.map(g=>project(g.coordinates)));
  const middle=k=>(Math.min(...all.map(p=>p[k]))+Math.max(...all.map(p=>p[k])))/2;
  const cx=middle('x'),cy=middle('y');
  const fits=p=>!viewport||(Math.abs(p.x-cx)+p.size[0]/2<=viewport.x/2-4&&Math.abs(p.y-cy)+p.size[1]/2<=viewport.y/2-4);
  function overlaps(a,b){
   return Math.abs(a.x-b.x)<(a.size[0]+b.size[0])/2+4&&Math.abs(a.y-b.y)<(a.size[1]+b.size[1])/2+4;
  }
  // The closest free rectangle touches a blocked edge on each axis where
  // it has moved. A fixed-step grid can skip narrow gaps and clip the last pin.
  function nearestFree(point,size){
   const start={...point,size};
   if(!occupied.some(other=>overlaps(start,other)))return start;
   function stops(axis,index){
    const coordinates=new Set([point[axis]]);
    for(const other of occupied){
     const gap=Math.ceil((size[index]+other.size[index])/2)+4;
     coordinates.add(Math.floor(other[axis]-gap));
     coordinates.add(Math.ceil(other[axis]+gap));
    }
    return [...coordinates].sort((a,b)=>Math.abs(a-point[axis])-Math.abs(b-point[axis]));
   }
   const xs=stops('x',0),ys=stops('y',1);
   function closest(keepVisible){
    let best,distance=Infinity;
    for(const x of xs){
     const dx2=(x-point.x)**2;
     if(dx2>=distance)break;
     for(const y of ys){
      const d=dx2+(y-point.y)**2;
      if(d>=distance)break;
      const candidate={x,y,size};
      if(keepVisible&&!fits(candidate))continue;
      if(occupied.some(other=>overlaps(candidate,other)))continue;
      best=candidate;distance=d;break;
     }
    }
    return best;
   }
   return (fits(start)&&closest(true))||closest(false);
  }
  pins.forEach((g,i)=>{
   const point=points[i],wide={...point,size:[110,44]};
   g.compact=!fits(wide)||points.some((p,j)=>j!==i&&overlaps(wide,{...p,size:wide.size}))||occupied.some(p=>overlaps(wide,p));
   const candidate=nearestFree(point,mapMarkerSize(g));
   g.offset=[candidate.x-point.x,candidate.y-point.y];
   occupied.push(candidate);
   result.push(g);
  });
  return result;
 }
 let regionPromise;
 function loadMapRegions(){
  if(!regionPromise)regionPromise=(async()=>{
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
   try{
    const r=await root.fetch('assets/regions/map-labels-v1.json?v=20261220',{credentials:'omit',redirect:'error',signal:controller.signal});
    if(!r.ok)throw Error('regions unavailable');
    const data=await r.json();
    if(!Array.isArray(data?.areas)||!Array.isArray(data.cities))throw Error('invalid map regions');
    return data;
   }finally{clearTimeout(timer);}
  })().catch(()=>{regionPromise=null;return null;});
  return regionPromise;
 }
 // IntersectionObserver on the page alone cannot see through a scrolling list's clip.
 // Warm one extra row only after the visible covers have started, within the photo queue.
 // Spend the initial photo budget on visible groups rather than the far-away list.
 // Never warm a second batch on zoom or a background refresh.
 function prepareMapCovers(map,markers){
  const connection=root.navigator?.connection;
  if(!root.IntersectionObserver||!root.MavoPhoto?.prepareCover||!root.MavoMedia||connection?.saveData||/2g/.test(connection?.effectiveType))return;
  map._mavoCoverObserver?.disconnect();
  root.clearTimeout(map._mavoCoverTimer);
  if(map._mavoCoversStarted||!markers.length)return;
  const observer=new root.IntersectionObserver(entries=>{
   if(!entries.some(e=>e.isIntersecting))return;
   observer.disconnect();
   map._mavoCoverTimer=root.setTimeout(()=>{
    if(root.document.hidden||map._mavoCoversStarted)return;
    const visible=markers.filter(marker=>{
     const el=marker.getElement();
     if(!el?.isConnected||!map.getBounds().contains(marker.getLatLng()))return false;
     const box=el.getBoundingClientRect();
     return box.bottom>0&&box.top<root.innerHeight&&box.right>0&&box.left<root.innerWidth;
    });
    if(!visible.length)return;
    map._mavoCoversStarted=true;
    visible.sort((a,b)=>b._mavoRows.length-a._mavoRows.length);
    const limit=root.innerWidth<=768?2:3;
    for(const marker of visible.slice(0,limit)){
     const selection=root.MavoMedia.resolve(marker._mavoRows[0]);
     root.MavoPhoto.prepareCover(root.MavoMedia.imageCandidates(selection)[0],marker.getElement());
    }
   },120);
  });
  map._mavoCoverObserver=observer;
  observer.observe(map.getContainer());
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
  function close(){
   marker.off('remove',close);
   observer?.disconnect();
   if(sheet.open)sheet.close();
   sheet.remove();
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
   link.setAttribute('aria-label','פתיחת נכס '+p.id+' · '+(p.title||p.location||'')+' · '+(p.priceLabel||p.price||'מחיר בתיאום')+(approximate.has(p.id)?' · מיקום משוער':''));
   link.innerHTML='<span class="mavo-area-photo"></span><span class="mavo-area-property-body"><strong></strong><span></span><small></small></span>';
   link.querySelector('strong').textContent=(p.priceLabel||String(p.price||'מחיר בתיאום')).replace(/\s*\/\s*חודש$/,' לחודש');
   link.querySelector('.mavo-area-property-body span').textContent=p.location||p.title||'נכס '+p.id;
   link.querySelector('small').textContent=(approximate.has(p.id)?'מיקום משוער · ':'')+'לפרטי הנכס ←';
   link.onclick=e=>{
    if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    close();map._mavoExitView?.();
    if(onOpen){e.preventDefault();onOpen(p);}
   };
   card.append(link);
   const save=root.MavoCatalogUI?.mapSave?.(p.id);
   if(save)card.append(save);
   list.append(card);
   mountMapPhotos(card,link.querySelector('.mavo-area-photo'),p,group.rows.length===1);
  }
  doc.body.append(sheet);
  sheet.showModal();
  const first=[...list.querySelectorAll('img')].slice(0,2);
  first.forEach(img=>root.MavoPhoto?.warm?.(img,true));
  observer=watchMapPhotos(list);
 }
 function renderMapGroups(map,groups,onOpen){
  const markers=groups.map(g=>{
   const members=g.members||[g],general=g.general??g.kind!=='precise';
   const placementLabel=members.length>1
    ?g.rows.length+' נכסים סמוכים'+(general?' · כולל מיקומים משוערים, ללא כתובת מדויקת':'')+' · בחרו נכס מהרשימה'
    :general?(g.kind==='city'?'אזור כללי בעיר':'אזור שכונה משוער')+' · '+g.label+' (ללא כתובת מדויקת)'
    :g.rows.length>1?g.rows.length+' נכסים באותו מיקום · בחרו נכס מהרשימה':(g.rows[0].title||'פרטי הנכס');
   const commercial=g.rows.every(p=>String(p.type).startsWith('commercial'));
   const mixed=mixedSummary(g.rows);
   const areaLabel=mixed?mixed+' · '+placementLabel:placementLabel;
   const bubble=root.document.createElement('span');
   bubble.className='mavo-map-dot '+(general?'map-approximate ':'')+(g.rows.length>1?'map-cluster ':'')+(mixed?'map-mixed':commercial?'map-commercial':'map-residential');
   if(g.rows.length>1){
    const count=root.document.createElement('span');count.className='map-cluster-count';count.textContent=(general?'≈ ':'')+g.rows.length+' ';
    const label=root.document.createElement('span');label.className='map-cluster-label';label.textContent='נכסים';
    bubble.append(count,label);
   }else bubble.textContent=(general?'≈ ':'')+mapPriceLabel(g.rows[0]);
   const accessiblePrice=bubble.textContent;
   if(g.compact){
    bubble.className+=' map-compact';
    bubble.textContent='≈'+g.rows[0].id;
   }
   const size=mapMarkerSize(g),[dx,dy]=g.offset||[0,0];
   const marker=root.L.marker(g.coordinates,{title:areaLabel,keyboard:true,riseOnHover:true,
    icon:root.L.divIcon({className:'mavo-map-target'+(general?' mavo-map-area-target':''),html:bubble,iconSize:size,iconAnchor:[size[0]/2-dx,size[1]/2-dy],popupAnchor:[dx,dy],tooltipAnchor:[dx,dy]})}).addTo(map);
   // Draw underneath the labels, in the map's overlay pane. The price can move
   // for readability, but the dot stays at the public neighborhood point.
   if(general&&Math.hypot(dx,dy)>16&&map.containerPointToLatLng){
    const point=map.latLngToContainerPoint(g.coordinates);
    const end=map.containerPointToLatLng([point.x+dx,point.y+dy]);
    const line=root.L.polyline([g.coordinates,end],{interactive:false,color:'#5a4732',weight:1.5,opacity:.7}).addTo(map);
    const dot=root.L.circleMarker(g.coordinates,{interactive:false,radius:3,color:'#fff',weight:1,fillColor:'#5a4732',fillOpacity:1}).addTo(map);
    marker.on('remove',()=>{line.remove();dot.remove();});
   }
   marker._mavoRows=g.rows;marker._mavoPositions=g.positions||[g.coordinates];marker._mavoGeneral=general;marker._propData=g.rows[0];
   marker.getElement?.()?.setAttribute('aria-label',(g.rows.length>1?g.rows.length+' נכסים':(g.compact?'נכס '+g.rows[0].id+' · ':'')+accessiblePrice)+' · '+areaLabel);
   const touch=root.matchMedia?.('(hover: none), (pointer: coarse)').matches;
   const single=g.rows.length===1;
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
     const photo=root.document.createElement('span');photo.className='mavo-area-photo';
     const body=root.document.createElement('span');body.className='mavo-area-property-body';
     const price=root.document.createElement('strong');price.textContent=p.priceLabel||p.price||'מחיר בתיאום';
     const title=root.document.createElement('span');title.textContent=p.title||'נכס';
     const action=root.document.createElement('small');action.textContent=(members.some(m=>m.kind!=='precise'&&m.rows.some(row=>row.id===p.id))?'מיקום משוער · ':'')+'לפרטי הנכס ←';body.append(price,title,action);a.append(photo,body);
     if(onOpen)a.onclick=e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();map.closePopup?.();map._mavoExitView?.();onOpen(p);};list.appendChild(a);
     mountMapPhotos(list,photo,p,single);
    });popup.appendChild(list);return popup;
   };
   if(!direct){
    marker.bindPopup(popupContent,{className:'mavo-area-popup-shell'+(single?' mavo-single-popup':''),maxWidth:340});
    let observer;
    marker.on('popupopen',event=>{
     marker.closeTooltip?.();
     const list=event.popup.getElement().querySelector('.mavo-area-list');
     [...list.querySelectorAll('img')].slice(0,2).forEach(img=>root.MavoPhoto?.warm?.(img,true));
     observer=watchMapPhotos(list);
    });
    marker.on('popupclose',()=>observer?.disconnect());
   }
   if(touch)return marker;
   marker.bindTooltip(()=>{
    const preview=root.createMavoMapPreview?root.createMavoMapPreview(g.rows[0],members.length>1?1:g.rows.length):root.document.createElement('div');
    const note=root.document.createElement('p');note.className='mavo-area-note';note.textContent=areaLabel;preview.appendChild(note);return preview;
   },{permanent:false,direction:'top',offset:[0,-18],className:'mavo-map-preview-tooltip',opacity:1});
   marker.on('tooltipopen',()=>{if(marker.isPopupOpen?.()){marker.closeTooltip();return;}const tip=marker.getTooltip();const lower=map.latLngToContainerPoint(marker.getLatLng()).y+dy<290;tip.options.direction=lower?'bottom':'top';tip.options.offset=[0,lower?12:-18];tip.update();});
   return marker;
  });
  prepareMapCovers(map,markers);
  return markers;
 }
 function renderGeneralAreas(map,groups,onOpen){return renderMapGroups(map,groups,onOpen);}
 function renderUnlocated(host,rows,onOpen){
  if(!host)return;host.replaceChildren();host.hidden=rows.length===0;
  if(rows.length){const note=root.document.createElement('p');note.textContent=rows.length+' נכסים ללא מיקום מוכר במפה';host.appendChild(note);rows.forEach(p=>{const a=root.document.createElement('a');a.href='index.html?prop='+encodeURIComponent(p.id);a.textContent=p.title||'נכס';a.style.display='block';if(onOpen)a.onclick=e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();onOpen(p);};host.appendChild(a);});}
 }
 return {normalize,cityName,hoodName,location,matchesArea,inScope,matchesType,hasCoordinates,locationLabel,navigationUrl,matchesQuery,mapPriceLabel,mapPosition,mapGroups,clusterMapGroups,layoutForMap,layoutMapGroups,mapRenderKey,loadMapRegions,renderMapGroups,renderGeneralAreas,renderUnlocated};
});
