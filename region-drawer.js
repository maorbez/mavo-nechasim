/* Shared public geography picker. Native GPU MapLibre rendering; municipal IDs only. */
(function(root){
  'use strict';
  const CATALOG_URL='assets/regions/neighborhood-catalog-map-2026-10-08.json?v=3';
  const MAP_LABEL_OVERRIDES={
    'tlv:5':'תכנית ל׳',
    'tlv:7':'רמת אביב ג׳',
    'tlv:9':'נווה אביבים',
    'tlv:10':'רמת אביב',
    'tlv:17':'נאות אפקה ב׳',
    'tlv:18':'נאות אפקה א׳',
    'tlv:19':'הדר יוסף',
    'tlv:22':'צהלה',
    'tlv:29':'נמל ת״א',
    'tlv:30':'הצפון הישן · צפון',
    'tlv:31':'הצפון הישן · דרום',
    'tlv:33':'הצפון החדש · צפון',
    'tlv:34':'כיכר המדינה',
    'tlv:35':'הצפון החדש · דרום',
    'tlv:37':'לב תל אביב',
    'tlv:39':'נווה צדק',
    'tlv:43':'גבעת הרצל',
    'tlv:44':'יפו העתיקה',
    'tlv:45':'עג׳מי',
    'tlv:46':'צהלון',
    'tlv:47':'יפו ג׳',
    'tlv:48':'דקר · יפו',
    'tlv:49':'יפו ד׳',
    'tlv:50':'נווה עופר',
    'tlv:51':'צומת חולון',
    'tlv:53':'נווה שאנן',
    'tlv:58':'ביצרון',
    'tlv:59':'תל חיים',
    'tlv:65':'לבנה · ידידיה',
    'tlv:68':'כפר שלם',
    'tlv:69':'נווה אליעזר',
    'tlv:70':'נווה חן'
  };
  const PRIORITY_AREA_RANKS={
    'tlv:37':320,'tlv:52':315,'tlv:39':310,'tlv:31':305,'tlv:30':300,
    'tlv:35':295,'tlv:34':290,'tlv:38':285,'tlv:42':280,'tlv:44':275,
    'tlv:41':270,'tlv:40':265,'tlv:32':255,'tlv:10':250,'tlv:6':245,
    'tlv:33':240,'tlv:62':235,'tlv:57':230,'tlv:58':225,'tlv:45':220,
    'tlv:54':215,'tlv:15':210,'tlv:27':205,'tlv:29':200,'tlv:7':195,
    'tlv:9':190,'tlv:5':185,'tlv:8':180,'tlv:19':175,'tlv:23':170,
    'tlv:53':165,'tlv:4':160,'tlv:14':155,'tlv:24':150,'tlv:56':145,
    'tlv:63':140,'tlv:16':135,'tlv:25':130,
    'tlv:51':-120,'tlv:12':-110,'tlv:13':-105,'tlv:55':-100,'tlv:66':-100,
    'tlv:11':-95,'tlv:28':-90,'tlv:1':-85,'tlv:3':-80,'tlv:61':-75,
    'tlv:20':-70,'tlv:43':-60
  };
  // Default focus over central/urban Tel Aviv so popular neighborhoods read clearly on open.
  const CITY_INITIAL_BOUNDS={'5000':[[34.746,32.044],[34.812,32.114]]};
  function isNightTime(date=new Date()){const h=date.getHours();return h<6||h>=19;}
  function mapAreaLabel(area){
    if(area?.id&&Object.hasOwn(MAP_LABEL_OVERRIDES,area.id))return MAP_LABEL_OVERRIDES[area.id];
    const raw=String(area?.display_name||area?.name||'').trim();
    return raw.replace(/,(?=\S)/g,', ');
  }
  function geometryExtent(geometry){
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    const visit=node=>{
      if(!Array.isArray(node))return;
      if(typeof node[0]==='number'&&typeof node[1]==='number'){
        if(node[0]<minX)minX=node[0];if(node[0]>maxX)maxX=node[0];
        if(node[1]<minY)minY=node[1];if(node[1]>maxY)maxY=node[1];
        return;
      }
      for(const child of node)visit(child);
    };
    visit(geometry?.coordinates);
    return Number.isFinite(minX)?(maxX-minX)*(maxY-minY):0;
  }
  function areaPriority(area,selected){
    if(selected)return 10000;
    if(area?.id&&Object.hasOwn(PRIORITY_AREA_RANKS,area.id))return PRIORITY_AREA_RANKS[area.id];
    return Math.min(80,geometryExtent(area?.geometry)*1e6);
  }
  function areaStyle(selected,{hovered=false,night=false}={}){
    if(selected)return night
      ?{color:'#F7DF9F',weight:2.4,opacity:1,fillColor:'#C8A052',fillOpacity:.46}
      :{color:'#6F511A',weight:2.3,opacity:1,fillColor:'#C8A052',fillOpacity:.42};
    if(hovered)return night
      ?{color:'#F5DA98',weight:2,opacity:.95,fillColor:'#C8A052',fillOpacity:.28}
      :{color:'#7C5C1C',weight:2,opacity:.9,fillColor:'#C8A052',fillOpacity:.22};
    return night
      ?{color:'#E2C27A',weight:1.1,opacity:.45,fillColor:'#C8A052',fillOpacity:.06}
      :{color:'#8C6B2F',weight:1.1,opacity:.44,fillColor:'#C8A052',fillOpacity:.04};
  }
  function computeBounds(items){
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    const add=(x,y)=>{if(x<minX)minX=x;if(x>maxX)maxX=x;if(y<minY)minY=y;if(y>maxY)maxY=y;};
    const visit=node=>{
      if(!Array.isArray(node))return;
      if(typeof node[0]==='number'&&typeof node[1]==='number'){add(node[0],node[1]);return;}
      for(const child of node)visit(child);
    };
    items.forEach(a=>{
      if(a.geometry)visit(a.geometry.coordinates);
      else if(Array.isArray(a.labelPoint))add(a.labelPoint[0],a.labelPoint[1]);
    });
    return Number.isFinite(minX)?[[minX,minY],[maxX,maxY]]:null;
  }
  function restoreSelection(selection,value){
    if(!value||value.catalog_version!==selection.serialize().catalog_version||!Array.isArray(value.locations))throw new Error('invalid_region_selection');
    const seen=new Set();
    const locations=value.locations.map(location=>{
      if(!location||typeof location.city_id!=='string'||typeof location.whole_city!=='boolean'||!Array.isArray(location.area_ids)||seen.has(location.city_id))throw new Error('invalid_region_selection');
      selection.city(location.city_id);seen.add(location.city_id);
      if(location.whole_city&&location.area_ids.length)throw new Error('invalid_region_selection');
      const ids=new Set();
      location.area_ids.forEach(id=>{
        if(typeof id!=='string'||ids.has(id)||selection.area(id).city_id!==location.city_id)throw new Error('invalid_region_selection');
        ids.add(id);
      });
      return {city_id:location.city_id,whole_city:location.whole_city,area_ids:[...ids]};
    });
    // Validate the entire value before touching an existing search.
    selection.clear();
    locations.forEach(location=>{
      if(location.whole_city)selection.toggleWholeCity(location.city_id);
      else location.area_ids.forEach(id=>selection.toggleArea(id));
    });
    return selection.serialize();
  }
  if(typeof module==='object'&&module.exports)module.exports={restoreSelection,mapAreaLabel,areaPriority,areaStyle,computeBounds};
  if(!root?.document)return;
  const doc=root.document;let libraryPromise=null,catalogPromise=null,styleCache=new Map(),rtlSet=false,serial=0;
  function loadScript(src){return new Promise((resolve,reject)=>{
    const script=doc.createElement('script');script.src=src;
    const timeout=setTimeout(()=>{script.remove();reject(new Error('map_timeout'));},18000);
    script.onload=()=>{clearTimeout(timeout);resolve();};script.onerror=()=>{clearTimeout(timeout);script.remove();reject(new Error('map_unavailable'));};doc.head.append(script);
  });}
  function loadStyle(href){
    if([...doc.querySelectorAll('link[rel="stylesheet"]')].some(link=>link.getAttribute('href')===href))return;
    const link=doc.createElement('link');link.rel='stylesheet';link.href=href;doc.head.append(link);
  }
  function loadMapLibre(){
    if(!libraryPromise)libraryPromise=(async()=>{
      loadStyle('assets/maps/maplibre-gl.css');
      if(!root.maplibregl)await loadScript('assets/maps/maplibre-gl.js');
      if(!rtlSet&&root.maplibregl?.setRTLTextPlugin){
        rtlSet=true;
        try{root.maplibregl.setRTLTextPlugin(new URL('assets/maps/rtl-text.js',doc.baseURI).href,true)?.catch?.(()=>{});}catch{}
      }
    })().catch(error=>{libraryPromise=null;throw error;});
    return libraryPromise;
  }
  async function loadBasemapStyle(night){
    const key=night?'night':'day';
    if(styleCache.has(key))return structuredClone?structuredClone(styleCache.get(key)):JSON.parse(JSON.stringify(styleCache.get(key)));
    const url='assets/maps/mavo-listings-'+key+'.json';
    const response=await root.fetch(url,{credentials:'omit'});
    if(!response.ok)throw new Error('style_unavailable');
    const style=await response.json();
    const palette=night
      ?{background:'#141925',landuse_residential:'#1B2233',park:'#1A2E2B',landcover_green:'#1A2E2B',water:'#0C1320',building:'#242E42'}
      :{background:'#F4EDE0',landuse_residential:'#EFE6D6',park:'#D4DEC9',landcover_green:'#D4DEC9',water:'#CEDBE2',building:'#E4D8C4'};
    // Remove generic OSM neighbourhood labels and harmonize base layers to the studio palette.
    style.layers=(style.layers||[]).filter(layer=>layer.id!=='place_neighbourhood').map(layer=>{
      if(layer.id==='place_city'){
        return {...layer,paint:{...(layer.paint||{}),'text-opacity':0.48}};
      }
      if(Object.hasOwn(palette,layer.id)){
        const prop=layer.type==='background'?'background-color':'fill-color';
        return {...layer,paint:{...(layer.paint||{}),[prop]:palette[layer.id]}};
      }
      return layer;
    });
    styleCache.set(key,style);
    return structuredClone?structuredClone(style):JSON.parse(JSON.stringify(style));
  }
  function fetchCatalog(){
    if(!catalogPromise){
      catalogPromise=(async()=>{
        const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000);
        try{
          const response=await root.fetch(CATALOG_URL,{credentials:'omit',signal:controller.signal});
          if(!response.ok)throw new Error('catalog_unavailable');
          return await response.json();
        }finally{clearTimeout(timeout);}
      })().catch(err=>{catalogPromise=null;throw err;});
    }
    return catalogPromise;
  }
  async function create({onChange=()=>{},onClose=()=>{},getTheme=null,onThemeChange=null}={}){
    const catalog=await fetchCatalog();
    const selection=root.MavoRegions.createSelection(catalog),id='mavo-region-'+(++serial);
    const dialog=doc.createElement('dialog');dialog.className='mavo-region-drawer';dialog.dir='rtl';dialog.setAttribute('aria-labelledby',id+'-title');
    // Static structure only. All catalog labels are inserted with textContent.
    dialog.innerHTML=`<div class="mavo-region-shell">
      <header class="mavo-region-header"><div><h2 id="${id}-title">בחירת אזורים ושכונות</h2><p>לחצו על שכונות במפה או בחרו מהרשימה · אפשר לשלב כמה ערים</p></div><button type="button" class="mavo-region-close" aria-label="סגירת בחירת האזורים"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button></header>
      <div class="mavo-region-toolbar">
        <div class="mavo-region-controls">
          <div class="mavo-region-city-row"><label class="mavo-region-city-label" for="${id}-city"><span class="sr-only">עיר</span><select id="${id}-city" aria-label="בחירת עיר"></select></label><button type="button" class="mavo-region-whole" aria-pressed="false"></button></div>
          <div class="mavo-region-tabs" role="tablist" aria-label="אופן בחירת האזורים"><button type="button" role="tab" id="${id}-map-tab" aria-controls="${id}-map-panel" aria-selected="true" data-view="map">מפה</button><button type="button" role="tab" id="${id}-list-tab" aria-controls="${id}-list-panel" aria-selected="false" tabindex="-1" data-view="list">רשימה</button></div>
        </div>
        <label class="mavo-region-query" for="${id}-query"><span class="sr-only">חיפוש שכונה בעיר שנבחרה</span><svg class="mavo-region-query-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="${id}-query" type="search" autocomplete="off" placeholder="חיפוש שכונה בעיר שנבחרה…"></label>
      </div>
      <div class="mavo-region-content">
        <section class="mavo-region-map-panel" id="${id}-map-panel" role="tabpanel" aria-labelledby="${id}-map-tab">
          <div class="mavo-region-map-wrap">
            <div class="mavo-region-map" aria-label="מפת שכונות לבחירה"></div>
            <div class="mavo-region-map-controls" aria-label="פקדי מפה">
              <button type="button" class="mavo-region-theme-btn" aria-label="מעבר בין מפת בוקר למפת לילה" title="בוקר / לילה"></button>
              <button type="button" class="mavo-region-zoom-in" aria-label="התקרבות" title="התקרבות"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>
              <button type="button" class="mavo-region-zoom-out" aria-label="התרחקות" title="התרחקות"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg></button>
              <button type="button" class="mavo-region-fit-btn" aria-label="הצגת כל העיר" title="הצגת כל העיר"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button>
            </div>
            <div class="mavo-region-hover-tip" aria-live="polite" hidden></div>
          </div>
          <div class="mavo-region-map-meta"><p class="mavo-region-map-status" role="status"></p><p class="mavo-region-map-source"></p></div>
          <div class="mavo-region-map-recovery" hidden><button type="button" class="mavo-region-fallback">בחירה ברשימה</button><button type="button" class="mavo-region-retry">ניסיון נוסף לטעינת המפה</button></div>
          <div class="mavo-map-attribution"><a href="https://openfreemap.org/" target="_blank" rel="noopener noreferrer">OpenFreeMap</a> © <a href="https://openmaptiles.org/" target="_blank" rel="noopener noreferrer">OpenMapTiles</a> © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a></div>
        </section>
        <section class="mavo-region-list-panel" id="${id}-list-panel" role="tabpanel" aria-labelledby="${id}-list-tab" hidden><p class="mavo-region-list-count" aria-live="polite"></p><div class="mavo-region-options"></div></section>
      </div>
      <section class="mavo-region-selected" aria-label="האזורים שבחרתם" data-empty="true"><div class="mavo-region-selection-heading"><strong class="mavo-region-selection-count" tabindex="-1" aria-live="polite">ללא הגבלת אזור</strong><button type="button" class="mavo-region-clear" hidden>ניקוי הכול</button></div><ul class="mavo-region-chips"></ul></section>
      <footer class="mavo-region-footer"><button type="button" class="mavo-region-done">אישור הבחירה</button></footer>
    </div>`;
    doc.body.append(dialog);
    const find=selector=>dialog.querySelector(selector),cityInput=find('select'),queryInput=find('input'),whole=find('.mavo-region-whole'),list=find('.mavo-region-options'),tabs=[...dialog.querySelectorAll('[role="tab"]')],mapPanel=find('.mavo-region-map-panel'),listPanel=find('.mavo-region-list-panel'),mapNode=find('.mavo-region-map'),themeBtn=find('.mavo-region-theme-btn'),hoverTip=find('.mavo-region-hover-tip'),mapStatus=find('.mavo-region-map-status'),retry=find('.mavo-region-retry'),recovery=find('.mavo-region-map-recovery'),mapSource=find('.mavo-region-map-source'),selectedBar=find('.mavo-region-selected'),doneBtn=find('.mavo-region-done');
    const SUN_SVG='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
    const MOON_SVG='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z"/></svg>';
    let view='map',glMap=null,mapReady=false,mapLoading=false,mapError=false,opener=null,savedOverflow=null,hoveredFid=null,searchTimer=0,nightMode=typeof getTheme==='function'?getTheme()==='night':isNightTime();
    function updateThemeBtn(){
      if(!themeBtn)return;
      themeBtn.innerHTML=nightMode?SUN_SVG:MOON_SVG;
      const nextLabel=nightMode?'מעבר למפת בוקר בהירה':'מעבר למפת לילה כהה';
      themeBtn.setAttribute('aria-label',nextLabel);themeBtn.title=nextLabel;
      mapNode.classList.toggle('mavo-map-night',nightMode);
    }
    updateThemeBtn();
    const CANONICAL_DISPLAY={'tlv:37':'לב תל אביב','tlv:39':'נווה צדק','tlv:10':'רמת אביב'};
    const areaName=area=>CANONICAL_DISPLAY[area?.id]||area.display_name||area.name;
    // Stable numeric IDs for GPU feature-state across all 150 areas.
    const fidByAreaId=new Map(),areaByFid=new Map();
    const polyFeatures=[],pointFeatures=[];
    catalog.areas.forEach((area,index)=>{
      const fid=index+1;
      fidByAreaId.set(area.id,fid);areaByFid.set(fid,area);
      const label=mapAreaLabel(area);
      if(area.geometry){
        polyFeatures.push({type:'Feature',id:fid,properties:{area_id:area.id,city_id:area.city_id,name:areaName(area),label},geometry:area.geometry});
      }
      if(Array.isArray(area.labelPoint)){
        pointFeatures.push({type:'Feature',id:fid,properties:{area_id:area.id,city_id:area.city_id,name:areaName(area),label,approx:!area.geometry,sort_key:-areaPriority(area,false)},geometry:{type:'Point',coordinates:area.labelPoint}});
      }
    });
    selection.cities.forEach(city=>{const option=doc.createElement('option');option.value=city.id;option.textContent=city.name;cityInput.append(option);});
    function emit(){onChange(selection.serialize());}
    function toggleArea(areaId){selection.toggleArea(areaId);refresh();emit();}
    function renderList(){
      const items=selection.listAreas(queryInput.value);list.replaceChildren();
      find('.mavo-region-list-count').textContent=items.length?items.length+' שכונות ואזורים ב'+selection.city(selection.activeCity).name:'לא נמצאו שכונות בשם הזה בעיר שנבחרה.';
      const frag=doc.createDocumentFragment();
      items.forEach(area=>{
        const button=doc.createElement('button'),label=doc.createElement('span');button.type='button';button.className='mavo-region-option';button.dataset.area=area.id;button.setAttribute('aria-pressed',String(selection.isSelected(area.id)));label.textContent=areaName(area);
        if(area.selection_note){const note=doc.createElement('small');note.textContent=area.selection_note;label.append(note);}
        button.append(label);button.onclick=()=>toggleArea(area.id);frag.append(button);
      });
      list.append(frag);
    }
    function syncMapSelection(){
      if(!glMap||!mapReady)return;
      const items=selection.listAreas(queryInput.value);
      const visibleIds=items.map(a=>a.id);
      const selectedVisibleIds=[];
      for(const [areaId,fid] of fidByAreaId.entries()){
        const chosen=selection.isSelected(areaId);
        glMap.setFeatureState({source:'mavo-areas-poly',id:fid},{selected:chosen});
        glMap.setFeatureState({source:'mavo-areas-pts',id:fid},{selected:chosen});
        if(chosen&&visibleIds.includes(areaId))selectedVisibleIds.push(areaId);
      }
      const idFilter=visibleIds.length?['in',['get','area_id'],['literal',visibleIds]]:['==',['get','area_id'],''];
      const selFilter=selectedVisibleIds.length?['in',['get','area_id'],['literal',selectedVisibleIds]]:['==',['get','area_id'],''];
      const unselFilter=selectedVisibleIds.length?['all',idFilter,['!',['in',['get','area_id'],['literal',selectedVisibleIds]]]]:idFilter;
      glMap.setFilter('mavo-areas-fill',idFilter);
      glMap.setFilter('mavo-areas-line',idFilter);
      glMap.setFilter('mavo-areas-dots',['all',idFilter,['==',['get','approx'],true]]);
      glMap.setFilter('mavo-areas-labels',unselFilter);
      glMap.setFilter('mavo-areas-labels-selected',selFilter);
    }
    function updateMapMeta(){
      const items=selection.listAreas(queryInput.value),all=selection.listAreas(),city=selection.city(selection.activeCity);
      const pointsOnly=items.length>0&&items.every(area=>!area.geometry),approximate=items.some(area=>!area.geometry);
      mapSource.replaceChildren();const source=city.source_url||all.find(a=>a.source_url)?.source_url;
      if(source&&/^https:\/\//.test(source)){const link=doc.createElement('a');link.href=source;link.target='_blank';link.rel='noopener noreferrer';link.textContent='מקור: עיריית '+city.name;mapSource.append(link);}
      if(!mapError)mapStatus.textContent=!items.length?'לא נמצאו שכונות בשם הזה בעיר שנבחרה.':(pointsOnly?'נקודות ציון לאזורים כלליים — לחצו לבחירה.':approximate?'לחצו על שכונה לבחירה · הזיזו והתקרבו בחופשיות.':'לחצו על שכונה לבחירה · הזיזו והתקרבו בחופשיות.');
    }
    function fitCityView(fullCity=false,animate=false){
      if(!glMap||!mapReady)return;
      const query=queryInput.value.trim();
      const items=selection.listAreas(query);
      const preset=!fullCity&&!query&&CITY_INITIAL_BOUNDS[selection.activeCity];
      const bounds=preset||computeBounds(items);
      if(!bounds)return;
      const pointsOnly=items.every(area=>!area.geometry);
      glMap.fitBounds(bounds,{padding:pointsOnly?56:20,maxZoom:query?14.5:13.8,duration:animate?280:0});
    }
    function refresh(){
      whole.textContent='כל '+selection.city(selection.activeCity).name;whole.setAttribute('aria-pressed',String(selection.isWholeCity()));
      list.querySelectorAll('[data-area]').forEach(button=>button.setAttribute('aria-pressed',String(selection.isSelected(button.dataset.area))));
      const value=selection.serialize(),chips=find('.mavo-region-chips');chips.replaceChildren();
      const frag=doc.createDocumentFragment();
      function chip(text,remove){
        const li=doc.createElement('li'),button=doc.createElement('button'),lbl=doc.createElement('span');
        const NS='http://www.w3.org/2000/svg',icon=doc.createElementNS(NS,'svg'),path=doc.createElementNS(NS,'path');
        icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('width','12');icon.setAttribute('height','12');
        icon.setAttribute('fill','none');icon.setAttribute('stroke','currentColor');icon.setAttribute('stroke-width','2.4');
        icon.setAttribute('stroke-linecap','round');icon.setAttribute('aria-hidden','true');
        path.setAttribute('d','M18 6 6 18M6 6l12 12');icon.append(path);
        button.type='button';lbl.textContent=text;button.append(lbl,icon);
        button.setAttribute('aria-label','הסרת '+text);
        button.onclick=()=>{remove();refresh();emit();find('.mavo-region-selection-count').focus({preventScroll:true});};
        li.append(button);frag.append(li);
      }
      value.locations.forEach(location=>{const city=selection.city(location.city_id);if(location.whole_city)chip('כל '+city.name,()=>selection.removeCity(city.id));else location.area_ids.forEach(id=>chip(areaName(selection.area(id))+' · '+city.name,()=>selection.removeArea(id)));});
      chips.append(frag);
      const count=value.locations.reduce((n,l)=>n+(l.whole_city?1:l.area_ids.length),0);
      selectedBar.dataset.empty=String(!count);
      find('.mavo-region-selection-count').textContent=count?count+' אזורים בחיפוש שלכם':'ללא הגבלת אזור';
      find('.mavo-region-clear').hidden=!count;
      doneBtn.textContent=count?'אישור הבחירה · '+count+(count===1?' אזור':' אזורים'):'אישור הבחירה';
      syncMapSelection();
    }
    function addAreaLayers(shouldFit=true){
      if(!glMap)return;
      if(glMap.getSource('mavo-areas-poly'))return;
      const night=nightMode;
      glMap.addSource('mavo-areas-poly',{type:'geojson',data:{type:'FeatureCollection',features:polyFeatures}});
      glMap.addSource('mavo-areas-pts',{type:'geojson',data:{type:'FeatureCollection',features:pointFeatures}});
      glMap.addLayer({
        id:'mavo-areas-fill',type:'fill',source:'mavo-areas-poly',
        paint:{
          'fill-color':night?'#D4A84B':'#C8A052',
          'fill-opacity':['case',['boolean',['feature-state','selected'],false],night?0.44:0.38,['boolean',['feature-state','hover'],false],night?0.24:0.20,night?0.05:0.035]
        }
      });
      glMap.addLayer({
        id:'mavo-areas-line',type:'line',source:'mavo-areas-poly',
        paint:{
          'line-color':['case',['boolean',['feature-state','selected'],false],night?'#F7DF9F':'#6F511A',['boolean',['feature-state','hover'],false],night?'#F5DA98':'#7C5C1C',night?'#E2C27A':'#8C6B2F'],
          'line-width':['case',['boolean',['feature-state','selected'],false],2.5,['boolean',['feature-state','hover'],false],1.9,1.0],
          'line-opacity':['case',['boolean',['feature-state','selected'],false],1,['boolean',['feature-state','hover'],false],0.9,0.38]
        }
      });
      glMap.addLayer({
        id:'mavo-areas-dots',type:'circle',source:'mavo-areas-pts',
        filter:['==',['get','approx'],true],
        paint:{
          'circle-radius':['case',['boolean',['feature-state','selected'],false],9,7],
          'circle-color':['case',['boolean',['feature-state','selected'],false],night?'#C8A052':'#7C5C1C',night?'#1E3254':'#FFFDF8'],
          'circle-stroke-color':night?'#F7DF9F':'#7C5C1C',
          'circle-stroke-width':2
        }
      });
      glMap.addLayer({
        id:'mavo-areas-labels',type:'symbol',source:'mavo-areas-pts',
        layout:{
          'text-field':['get','label'],
          'text-font':['Noto Sans Bold'],
          'text-size':['interpolate',['linear'],['zoom'],10.5,11,12.5,12.5,15,14],
          'text-max-width':8.5,
          'text-padding':5,
          'symbol-sort-key':['get','sort_key'],
          'text-variable-anchor':['center','top','bottom'],
          'text-radial-offset':0.2
        },
        paint:{
          'text-color':night?'#F8F3E9':'#242424',
          'text-halo-color':night?'rgba(18,30,52,0.96)':'rgba(255,253,248,0.96)',
          'text-halo-width':2.4,
          'text-halo-blur':0.4
        }
      });
      glMap.addLayer({
        id:'mavo-areas-labels-selected',type:'symbol',source:'mavo-areas-pts',
        layout:{
          'text-field':['concat','✓ ',['get','label']],
          'text-font':['Noto Sans Bold'],
          'text-size':['interpolate',['linear'],['zoom'],10.5,12,12.5,13.5,15,15],
          'text-max-width':9,
          'text-padding':2
        },
        paint:{
          'text-color':night?'#FCE29B':'#5C3F0E',
          'text-halo-color':night?'rgba(18,30,52,0.98)':'#FFFDF8',
          'text-halo-width':3,
          'text-halo-blur':0.3
        }
      });
      mapReady=true;
      syncMapSelection();
      updateMapMeta();
      if(shouldFit)fitCityView(false,false);
    }
    async function setTheme(nextNight){
      const next=Boolean(nextNight);
      if(next===nightMode&&glMap&&mapReady)return;
      nightMode=next;
      updateThemeBtn();
      if(typeof onThemeChange==='function')onThemeChange(nightMode?'night':'day');
      if(!glMap)return;
      try{
        const style=await loadBasemapStyle(nightMode);
        mapReady=false;setHover(null);
        glMap.once('style.load',()=>addAreaLayers(false));
        glMap.setStyle(style,{diff:false});
      }catch{}
    }
    function setHover(fid){
      if(hoveredFid===fid)return;
      if(hoveredFid!==null&&glMap&&mapReady){
        glMap.setFeatureState({source:'mavo-areas-poly',id:hoveredFid},{hover:false});
        glMap.setFeatureState({source:'mavo-areas-pts',id:hoveredFid},{hover:false});
      }
      hoveredFid=fid;
      if(fid!==null&&glMap&&mapReady){
        glMap.setFeatureState({source:'mavo-areas-poly',id:fid},{hover:true});
        glMap.setFeatureState({source:'mavo-areas-pts',id:fid},{hover:true});
        const area=areaByFid.get(fid);
        if(area){
          hoverTip.textContent=areaName(area)+(selection.isSelected(area.id)?' · נבחר':'');
          hoverTip.hidden=false;
        }
      }else{hoverTip.hidden=true;}
    }
    async function ensureMap(){
      if(!dialog.open||view!=='map')return;
      if(glMap){glMap.resize();syncMapSelection();updateMapMeta();return;}
      if(mapLoading)return;
      mapLoading=true;mapError=false;recovery.hidden=true;mapStatus.textContent='טוענים את מפת האזורים…';
      try{
        if(typeof getTheme==='function')nightMode=getTheme()==='night';
        updateThemeBtn();
        const [,style]=await Promise.all([loadMapLibre(),loadBasemapStyle(nightMode)]);
        if(!dialog.open||view!=='map')return;
        const map=new root.maplibregl.Map({
          container:mapNode,style,center:[34.778,32.072],zoom:12,minZoom:9.5,maxZoom:16.5,
          dragRotate:false,pitchWithRotate:false,touchPitch:false,attributionControl:false
        });
        map.touchZoomRotate?.disableRotation?.();
        glMap=map;
        const hitLayers=['mavo-areas-labels-selected','mavo-areas-labels','mavo-areas-dots','mavo-areas-fill'];
        const featureAt=point=>{
          if(!mapReady)return null;
          const hits=map.queryRenderedFeatures(point,{layers:hitLayers});
          return hits.length?hits[0]:null;
        };
        map.on('load',()=>{
          map.resize();
          addAreaLayers(true);
          root.requestAnimationFrame(()=>{if(glMap===map&&dialog.open){map.resize();fitCityView(false,false);}});
        });
        map.on('click',e=>{
          const hit=featureAt(e.point);
          if(!hit)return;
          const areaId=hit.properties?.area_id;
          if(areaId)toggleArea(areaId);
          if(hoveredFid!==null){
            const a=areaByFid.get(hoveredFid);
            if(a)hoverTip.textContent=areaName(a)+(selection.isSelected(a.id)?' · נבחר':'');
          }
        });
        map.on('mousemove',e=>{
          if(e.originalEvent?.pointerType==='touch')return;
          const hit=featureAt(e.point);
          map.getCanvas().style.cursor=hit?'pointer':'';
          setHover(hit&&typeof hit.id==='number'?hit.id:null);
        });
        map.getCanvas().addEventListener('mouseleave',()=>{map.getCanvas().style.cursor='';setHover(null);});
        map.on('error',()=>{if(!mapReady){mapError=true;mapStatus.textContent='חלק משכבות המפה לא נטענו. אפשר לבחור אזורים גם ברשימה.';recovery.hidden=false;}});
      }catch{
        if(glMap){try{glMap.remove();}catch{} glMap=null;mapReady=false;}
        mapError=true;mapStatus.textContent='המפה לא נטענה. אפשר לבחור את אותם אזורים ברשימה או לנסות שוב.';recovery.hidden=false;
      }finally{mapLoading=false;}
    }
    const preventPageZoom=e=>{if(e.cancelable)e.preventDefault();};
    mapNode.addEventListener('gesturestart',preventPageZoom,{passive:false});
    mapNode.addEventListener('gesturechange',preventPageZoom,{passive:false});
    find('.mavo-region-zoom-in').onclick=()=>glMap?.zoomIn({duration:180});
    find('.mavo-region-zoom-out').onclick=()=>glMap?.zoomOut({duration:180});
    find('.mavo-region-fit-btn').onclick=()=>fitCityView(true,true);
    if(themeBtn)themeBtn.onclick=()=>setTheme(!nightMode);
    function setView(next){
      view=next;mapPanel.hidden=view!=='map';listPanel.hidden=view!=='list';
      tabs.forEach(tab=>{const active=tab.dataset.view===view;tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;});
      if(view==='map')root.requestAnimationFrame(ensureMap);else renderList();
    }
    function unlock(){
      setHover(null);
      if(savedOverflow!==null){doc.documentElement.style.overflow=savedOverflow.html;doc.body.style.overflow=savedOverflow.body;savedOverflow=null;}
      if(opener?.isConnected)opener.focus({preventScroll:true});opener=null;onClose(selection.serialize());
    }
    function close(){if(dialog.open)dialog.close();}
    function open(){
      if(dialog.open)return;queryInput.value='';opener=doc.activeElement;
      if(typeof getTheme==='function'){const wanted=getTheme()==='night';if(wanted!==nightMode)setTheme(wanted);}
      savedOverflow={html:doc.documentElement.style.overflow,body:doc.body.style.overflow};
      doc.documentElement.style.overflow='hidden';doc.body.style.overflow='hidden';
      cityInput.value=selection.activeCity;renderList();refresh();dialog.showModal();setView('map');
      if(glMap&&mapReady)root.requestAnimationFrame(()=>{glMap.resize();fitCityView(false,false);});
      find('.mavo-region-close').focus({preventScroll:true});
    }
    dialog.addEventListener('close',unlock);
    dialog.addEventListener('click',event=>{if(event.target!==dialog)return;const rect=dialog.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)close();});
    find('.mavo-region-close').onclick=close;doneBtn.onclick=close;
    cityInput.onchange=()=>{selection.setCity(cityInput.value);queryInput.value='';mapError=false;setHover(null);renderList();refresh();updateMapMeta();if(view==='map'){if(glMap&&mapReady)fitCityView(false,true);else ensureMap();}};
    queryInput.oninput=()=>{
      renderList();
      if(view==='map'){
        clearTimeout(searchTimer);
        searchTimer=setTimeout(()=>{syncMapSelection();updateMapMeta();fitCityView(false,true);},90);
      }
    };
    queryInput.onkeydown=event=>{if(event.key==='Enter')event.preventDefault();};
    whole.onclick=()=>{selection.toggleWholeCity();refresh();emit();};
    tabs.forEach(tab=>{tab.onclick=()=>setView(tab.dataset.view);tab.onkeydown=event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const next=event.key==='Home'?'map':event.key==='End'?'list':view==='map'?'list':'map';setView(next);tabs.find(t=>t.dataset.view===next).focus();};});
    retry.onclick=()=>{mapError=false;ensureMap();};find('.mavo-region-fallback').onclick=()=>{setView('list');tabs[1].focus();};
    const clear=()=>{selection.clear();queryInput.value='';setHover(null);renderList();refresh();updateMapMeta();emit();};
    find('.mavo-region-clear').onclick=()=>{clear();find('.mavo-region-selection-count').focus({preventScroll:true});};
    if(root.ResizeObserver)new root.ResizeObserver(()=>{if(glMap&&dialog.open&&view==='map')glMap.resize();}).observe(mapNode);
    renderList();refresh();updateMapMeta();
    return {open,close,clear,setTheme,selection,catalog,getValue:()=>selection.serialize(),setValue(value){restoreSelection(selection,value);renderList();refresh();emit();}};
  }
  root.MavoRegionDrawer={create,preloadMap:loadMapLibre};
})(typeof window==='undefined'?null:window);
