// Neighborhood maps display the same scoped inventory as the page, using exact city/hood matching.
(function(){
 'use strict';
 async function initHoodMap(opts){
  const el=document.getElementById(opts.elementId||'hoodMap');if(!el)return;
  // The map libraries load only when the map is close to the screen.
  if(window.MavoMapLoader||typeof L==='undefined'){
   if(!window.MavoMapLoader){el.textContent='לא ניתן לטעון את המפה. נסו לרענן את הדף.';return;}
   await window.MavoMapLoader.near(el);
   await window.MavoMapLoader.prepare(el);
  }
  const map=L.map(el,{scrollWheelZoom:true}).setView(opts.center,opts.zoom||14);
  addMavoBasemap(map);
  const session=window.getMavoCatalogSession();
  let regions=await MavoCatalog.loadMapRegions();
  const count=document.getElementById('hoodMapCount'),unknown=document.createElement('div');unknown.className='map-unlocated';el.after(unknown);let layers=[],initialView=true,type=window.mavoCatalogType||'all';
  function render(){
   const amenities=MavoCatalog.selectedAmenities(document);
   const filtered=session.current.properties.filter(p=>MavoCatalog.inScope(p,{city:opts.city,hood:opts.neighborhood})&&
    MavoCatalog.matchesType(p,type)&&MavoCatalog.matchesAmenities(p,amenities));
   const points=filtered.filter(MavoCatalog.hasCoordinates),placement=MavoCatalog.mapGroups(filtered,regions);
   const clusters=MavoCatalog.layoutForMap(map,placement,regions);
   const renderKey=MavoCatalog.mapRenderKey(map,clusters,placement.unlocated);
   const status=session.current.loading?'טוענים נכסים…':session.current.degraded?'לא ניתן לטעון את הנכסים כרגע':'';
   if(!filtered.length)el.dataset.catalogNote=status||'אין נכסים שמתאימים לסינון';
   else delete el.dataset.catalogNote;
   if(count)count.textContent=status||(filtered.length===0?'אין כרגע נכסים באזור שמתאימים לסינון':
    filtered.length+' נכסים · '+points.length+' במיקום מדויק · '+placement.area.reduce((n,g)=>n+g.rows.length,0)+' באזור כללי · '+placement.unlocated.length+' ללא מיקום במפה');
   if(map._mavoCatalogRenderKey===renderKey)return;
   layers.forEach(m=>map.removeLayer(m));layers=[];
   layers=MavoCatalog.renderMapGroups(map,clusters,window.openPropertyModal);
   MavoCatalog.renderUnlocated(unknown,placement.unlocated,window.openPropertyModal);
   map._mavoCatalogRenderKey=renderKey;
   if(initialView&&layers.length){initialView=false;MavoCatalog.fitMapListings(map,layers.flatMap(m=>m._mavoPositions));}
  }
  map.on('zoomend',render);map.on('resize',render);
  map.on('moveend',()=>{if(!layers.some(marker=>marker.isPopupOpen?.()))render();});
  if(!regions)window.addEventListener('online',async()=>{
   regions=await MavoCatalog.loadMapRegions();render();
  },{once:true});
  // A catalog renewal repeats the active filters. Preserve a visitor's zoom
  // and open photo unless the filters themselves actually changed.
  let amenities=MavoCatalog.selectedAmenities(document).join();
  session.subscribe(render);window.addEventListener('mavo:catalog-filter',e=>{
   const selected=MavoCatalog.selectedAmenities(document).join();
   if(type===e.detail.type&&amenities===selected)return;
   type=e.detail.type;amenities=selected;render();
   MavoCatalog.fitMapListings(map,layers.flatMap(m=>m._mavoPositions));
  });
  setTimeout(()=>map.invalidateSize(),200);
 }
 window.initHoodMap=initHoodMap;
})();
