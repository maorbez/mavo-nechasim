// Shared public catalog matching. No writes and no inferred property identities.
(function(root,factory){const api=factory(root);if(root)root.MavoCatalog=api;if(typeof module==='object')module.exports=api;})(typeof window!=='undefined'?window:null,function(root){
 'use strict';
 function normalize(value){return String(value||'').normalize('NFKC').replace(/[־–—]/g,'-').replace(/[׳״'".]/g,'').replace(/\s+/g,' ').trim().toLowerCase();}
 function cityName(value){const s=normalize(value).replace(/-/g,' ').replace(/\s+/g,' ').trim();if(/^(תל אביב)(\s+יפו)?$/.test(s)||s==='תא'||s==='יפו')return 'תל אביב';if(s==='רג')return 'רמת גן';if(s==='holon')return 'חולון';return s;}
 function hoodName(value){const s=normalize(value);return s==='נוה צדק'?'נווה צדק':s;}
 function location(p){
  // Approved public copy exists in both "city, area" and "address/area, city" order.
  // Identify only the supported cities, never geocode an address or invent a location.
  const parts=String(p.location||'').split(',').map(s=>s.trim());
  const known=new Set(['תל אביב','בת ים','גבעתיים','רמת גן','חולון']);
  const index=parts.findIndex(part=>known.has(cityName(part)));
  const city=p.city||parts[index<0?0:index];
  const hood=p.hood||(index>0?parts[index-1]:parts[1]);
  return {city:cityName(city),hood:hoodName(hood)};
 }
 function inScope(p,s){const l=location(p);return (!s.city||l.city===cityName(s.city))&&(!s.hood||l.hood===hoodName(s.hood));}
 function matchesType(p,type){return !type||type==='all'||(type==='commercial'?String(p.type).startsWith('commercial'):String(p.type).split(' ')[0]===type);}
 function hasCoordinates(p){if(p.publicLocationMode==='approximate')return false;const lat=Number(p.lat),lng=Number(p.lng);return p.lat!==null&&p.lng!==null&&String(p.lat).trim()!==''&&String(p.lng).trim()!==''&&Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180&&(lat!==0||lng!==0);}
 function locationLabel(p){return (p.location||'')+(p.publicLocationMode==='approximate'?' · מיקום משוער':'');}
 function navigationUrl(p){return hasCoordinates(p)?'https://waze.com/ul?ll='+Number(p.lat)+','+Number(p.lng)+'&navigate=yes&zoom=17':null;}
 function matchesQuery(p,q){const hay=normalize([p.title,p.location,p.id].join(' '));return normalize(q).split(' ').filter(Boolean).every(word=>hay.includes(word));}
 function mapPriceLabel(p){return String(p.priceLabel||(p.price?'₪ '+p.price:'נכס')).replace(/\s*\/.*$|\s+(?:לחודש|בחודש)\s*$/,'').trim();}
 function mapPosition(p,regions){
  if(hasCoordinates(p))return {kind:'precise',key:'point:'+Number(p.lat)+','+Number(p.lng),coordinates:[Number(p.lat),Number(p.lng)]};
  const missing={kind:'unlocated'},l=location(p);
  if(!regions||regions.crs!=='EPSG:4326'||regions.coordinate_order!=='longitude,latitude'||!Array.isArray(regions.cities)||!Array.isArray(regions.areas))return missing;
  const cities=regions.cities.filter(c=>[c.name,...(c.aliases||[])].some(n=>cityName(n)===l.city));if(cities.length!==1)return missing;
  const c=cities[0],areas=l.hood?regions.areas.filter(a=>a.city_id===c.id&&[a.name,...(a.aliases||[])].some(n=>hoodName(n)===l.hood)):[];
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
 function mapMarkerSize(group){return group.rows.length>1?[52,52]:[110,44];}
 function mapRenderKey(map,groups,unlocated){
  return JSON.stringify([map.getZoom?.(),groups.map(g=>[g.kind,g.label,g.coordinates,g.general,g.positions,g.rows]),unlocated]);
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
 let regionPromise;
 function loadMapRegions(){
  if(!regionPromise)regionPromise=(async()=>{const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);try{const r=await root.fetch('assets/regions/map-labels-v1.json',{credentials:'omit',redirect:'error',signal:controller.signal});if(!r.ok)throw Error('regions unavailable');return await r.json();}catch{return null;}finally{clearTimeout(timer);}})();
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
   link.querySelector('small').textContent=approximate.has(p.id)?'מיקום משוער':'לפרטי הנכס ←';
   link.onclick=e=>{
    if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    close();map._mavoExitView?.();
    if(onOpen){e.preventDefault();onOpen(p);}
   };
   card.append(link);
   const save=root.MavoCatalogUI?.mapSave?.(p.id);
   if(save)card.append(save);
   list.append(card);
   const photo=link.querySelector('.mavo-area-photo');
   const unavailable=()=>{photo.textContent='אין תמונה זמינה';};
   if(!root.MavoMedia?.mountStill(photo,root.MavoMedia.resolve(p),{alt:p.title||'תמונת הנכס',onUnavailable:unavailable}))unavailable();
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
   const size=mapMarkerSize(g);
   const marker=root.L.marker(g.coordinates,{title:areaLabel,keyboard:true,riseOnHover:true,
    icon:root.L.divIcon({className:'mavo-map-target'+(general?' mavo-map-area-target':''),html:bubble,iconSize:size,iconAnchor:[size[0]/2,size[1]/2]})}).addTo(map);
   marker._mavoRows=g.rows;marker._mavoPositions=g.positions||[g.coordinates];marker._mavoGeneral=general;marker._propData=g.rows[0];
   marker.getElement?.()?.setAttribute('aria-label',(g.rows.length>1?g.rows.length+' נכסים':bubble.textContent)+' · '+areaLabel);
   const touch=root.matchMedia?.('(hover: none), (pointer: coarse)').matches;
   const direct=g.rows.length===1&&!general&&onOpen;
   if(direct)marker.on('click',()=>{map._mavoExitView?.();onOpen(g.rows[0]);});
   if(touch&&root.HTMLDialogElement?.prototype.showModal){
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
     const photo=root.document.createElement('span');photo.className='mavo-area-photo';photo.textContent='מבוא';
     if(root.MavoMedia)root.MavoMedia.mountStill(photo,root.MavoMedia.resolve(p),{alt:p.title||'תמונת הנכס'});
     const body=root.document.createElement('span');body.className='mavo-area-property-body';
     const price=root.document.createElement('strong');price.textContent=p.priceLabel||p.price||'מחיר בתיאום';
     const title=root.document.createElement('span');title.textContent=p.title||'נכס';
     const action=root.document.createElement('small');action.textContent=(members.some(m=>m.kind!=='precise'&&m.rows.some(row=>row.id===p.id))?'מיקום משוער · ':'')+'לפרטי הנכס ←';body.append(price,title,action);a.append(photo,body);
     if(onOpen)a.onclick=e=>{e.preventDefault();map.closePopup?.();map._mavoExitView?.();onOpen(p);};list.appendChild(a);
    });popup.appendChild(list);return popup;
   };
   if(!direct){
    marker.bindPopup(popupContent,{className:'mavo-area-popup-shell',maxWidth:340});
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
   marker.on('tooltipopen',()=>{if(marker.isPopupOpen?.()){marker.closeTooltip();return;}const tip=marker.getTooltip();const lower=map.latLngToContainerPoint(marker.getLatLng()).y<290;tip.options.direction=lower?'bottom':'top';tip.options.offset=[0,lower?12:-18];tip.update();});
   return marker;
  });
  prepareMapCovers(map,markers);
  return markers;
 }
 function renderGeneralAreas(map,groups,onOpen){return renderMapGroups(map,groups,onOpen);}
 function renderUnlocated(host,rows,onOpen){
  if(!host)return;host.replaceChildren();host.hidden=rows.length===0;
  if(rows.length){const note=root.document.createElement('p');note.textContent=rows.length+' נכסים ללא מיקום מוכר במפה';host.appendChild(note);rows.forEach(p=>{const a=root.document.createElement('a');a.href='index.html?prop='+encodeURIComponent(p.id);a.textContent=p.title||'נכס';a.style.display='block';if(onOpen)a.onclick=e=>{e.preventDefault();onOpen(p);};host.appendChild(a);});}
 }
 return {normalize,cityName,hoodName,location,inScope,matchesType,hasCoordinates,locationLabel,navigationUrl,matchesQuery,mapPriceLabel,mapPosition,mapGroups,clusterMapGroups,mapRenderKey,loadMapRegions,renderMapGroups,renderGeneralAreas,renderUnlocated};
});
