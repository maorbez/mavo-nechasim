// ============================
// Mavo Nechasim — App Logic
// ============================

// Residential enquiries open the office bot; commercial and building enquiries go straight to the office line.
const WA_NUMBER = '972535542002';
const OFFICE_WA_NUMBER = '972548026123';
const SITE_URL = window.MAVO_PUBLIC_SITE_URL || 'https://mavorealestate.com/';

// ← החלף בכתובת המייל האמיתית של המשרד
const CONTACT_EMAIL = 'mavorealestate@gmail.com';

// ---- Security: HTML escaping to prevent XSS ----
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// The extra line often repeats the number, rooms and size that are already on screen.
function extraDetails(p) {
  const plain = text => String(text).replace(/["״#]/g, '').replace(/\s+/g, ' ').trim();
  const shown = [`נכס ${p.id}`, `${p.rooms} חדרים`, `${p.sqm} מר`];
  return String(p.extra || '').split('·').map(part => part.trim())
    .filter(part => part && !shown.includes(plain(part))).join(' · ');
}
function hasDisplayValue(value) {
  return value !== null && value !== undefined && String(value).trim() !== '';
}

// ---- City → neighborhoods map for dynamic filter grouping ----
const CITY_HOODS = {
  'תל אביב': ['הצפון הישן','הצפון החדש','פלורנטין','נווה צדק','כרם התימנים',
               'לב העיר','מרכז העיר','מונטיפיורי','רמת אביב','רמת אביב ג׳',
               'אפקה','הדר יוסף','רמת החייל','נווה שאנן','שפירא','תל כביר',
               'נמל תל אביב','יפו','עג׳מי','נווה אביבים','בבלי'],
  'בת ים':   ['קוממיות','גן רווה','רמת יוסף','נווה עוז','הדרים',
               'מרכז','כרמי','שכונת ט\'','שכונת ז\'','שכונת ה\'']
};

// ---- WhatsApp enquiry ----
function waLink(p) {
  const type = String(p && p.type || '');
  const title = String(p && p.title || '');
  // The property card in the Office decides; the listing itself only until that is known.
  const route = typeof window === 'undefined' ? undefined : window.MavoInquiryRoutes?.of(p?.id);
  const officeDirect = route ? route === 'office' : type.startsWith('commercial') || type.startsWith('building') ||
    /(?:^|[^\u0590-\u05ff])(?:בניינים|בניי?ן\s+(?:שלם|משרדים|מסחרי|למכירה|להשכרה|להשקעה)|מבנה\s+(?:שלם|מסחרי|משרדים|להשקעה|למכירה|להשכרה)|[בלה]?(?:צד\s+ג['׳]?|סאבלט|סבלט|(?:שכירות|השכרת|שכירויות|השכרות)\s+משנה))(?:$|[^\u0590-\u05ff])|^(?!.*(?:דירה|דירת|חדר|סטודיו|פנטהאוז|דופלקס|apartment|flat|studio|room)).*(?:בניי?ן\s+(?:מגורים|לשימור)|כל\s+הבניי?ן|residential\s+building)|\b(?:(?:whole|entire|office)\s+building|building\s+for\s+(?:sale|rent)|sub-?let)\b/i.test(title);
  const number = officeDirect ? OFFICE_WA_NUMBER : WA_NUMBER;
  // The bot recognises the property by "נכס #N"; the preview URL alone is not enough.
  // No emoji: WhatsApp's own redirect turns it into a broken character.
  const msg = `היי, ראיתי את נכס #${p.id} באתר ואשמח לפרטים:\n${MavoMedia.shareUrl(p)}`;
  return `https://wa.me/${number}?text=${encodeURIComponent(msg)}`;
}

// ---- Load properties through the shared read-only inventory client ----
let properties = []; // single source of truth, filled on init
let currentPropertyId = null, publicDetailSignature = '';
// The first catalog load is not an empty catalog; keep the empty notice hidden.
let catalogLoading = true;
let catalogUnavailable = false;
function updatePublicCatalog(result) {
  properties = result.properties;
  catalogLoading = !!result.loading;
  catalogUnavailable = !!result.degraded && !catalogLoading;
  if(currentPropertyId!==null){
    const fresh=properties.find(p=>p.id===currentPropertyId);
    if(!fresh||JSON.stringify(fresh)!==publicDetailSignature){closeLightbox();closeModalBtn();}
  }
  const scope={city:document.body.dataset.city||'',hood:document.body.dataset.hood||''};
  const scoped=properties.filter(p=>MavoCatalog.inScope(p,scope));
  if(typeof window!=='undefined')window.MavoCatalogUI?.update(scoped);
  // A background refresh keeps the pages the visitor already loaded; only a filter starts over.
  renderPropertiesGrid(scoped);buildNeighborhoodFilters(scoped);applyCatalogFilters({keepPages:true});
  renderMapCatalog(properties);
}

// ============================

async function loadProperties() {
  if (!window.loadMavoProperties) {
    throw new Error('db.js must load before app.js');
  }
  const result = await window.loadMavoProperties();
  return result.properties;
}

// ============================
// MAP
// ============================
let map, markers = [], areaMarkers = [], mapRegions = null, activeFilter = 'all';

function initMap(props) {
  map = L.map('mainMap', {
    center: [32.06, 34.77],
    zoom: 12,
    zoomControl: false,
    scrollWheelZoom: true,
    attributionControl: true
  });
  L.control.zoom({ position: 'topleft', zoomInTitle: 'התקרבות', zoomOutTitle: 'התרחקות' }).addTo(map);
  addMavoBasemap(map);

  map.on('zoomend',applyMapFilters);
  map.on('resize',applyMapFilters);
  map.on('moveend', () => {
    if (![...markers,...areaMarkers].some(marker=>marker.isPopupOpen?.())) applyMapFilters();
  });
  map._mavoFirstFit = true;
  map.on('dragstart zoomstart',()=>{delete map._mavoFitOnReturn;});
  map.on('dragstart', () => { map._mavoFirstFit = false; });
  renderMapCatalog(props);

  // Fix rendering after container paint
  setTimeout(() => map.invalidateSize(), 300);
}

function renderMapCatalog(props) {
  const area=document.getElementById('mapArea');if(area)fillMapAreas(area,props);
  applyMapFilters();
  // On cold loads the map may be ready before there is anything to fit.
  if (typeof map !== 'undefined' && map?._mavoFirstFit && (markers.length || areaMarkers.length)) {
    fitSelectedMapRegions();
    map._mavoFirstFit = false;
  }
}

function fillMapAreas(select,props){
 const value=select.value||'',old=[...select.options].find(o=>o.value===value)?.text;
 select.replaceChildren(new Option('כל האזורים',''));
 const seen=new Set(['']);props.forEach(p=>{const l=MavoCatalog.location(p);for(const [v,text] of [[l.city+'|',l.city],[l.city+'|'+l.hood,l.city+' · '+l.hood]]){if(!l.city||(!l.hood&&v!==l.city+'|')||seen.has(v))continue;seen.add(v);select.add(new Option(text,v));}});
 if(value&&!seen.has(value))select.add(new Option(old||value,value));select.value=value;
}

function setupMapAreas(props) {
 if(window.MavoRegionDrawer&&document.getElementById('heroRegions')){
  const root=document.querySelector('.map-controls');if(!root||document.getElementById('mapRegions'))return;
  const group=document.createElement('div');group.className='map-region-control';
  const button=document.createElement('button');button.type='button';button.id='mapRegions';button.className='region-picker-trigger';button.setAttribute('aria-haspopup','dialog');button.onclick=()=>openMainRegions();
  const summary=document.createElement('span');summary.id='mapRegionSummary';button.append(summary);group.append(button);root.prepend(group);updateMainRegionSummaries();return;
 }
 const root=document.querySelector('.map-controls')||document.getElementById('mainMap')?.parentElement;if(!root||document.getElementById('mapArea'))return;
 const label=document.createElement('label');label.htmlFor='mapArea';label.textContent='אזור במפה';
 const select=document.createElement('select');select.id='mapArea';select.style.cssText='min-height:44px;padding:8px 12px;margin:8px;border:1px solid #8C8475;background:#F8F3E9;color:#242424;border-radius:6px';select.add(new Option('כל האזורים',''));
 fillMapAreas(select,props);
 select.onchange=()=>{applyMapFilters();fitSelectedMapRegions();};label.appendChild(select);root.prepend(label);
}

let activeType = 'all';
let activeRooms = 'all';

// One choice of deal type for the map and the list below it.
function setDealType(type) {
  activeType = type;
  catalogFilters.type = type;
  const mark = (b, selected) => {
    b.classList.toggle('active', selected);
    b.setAttribute('aria-pressed', String(selected));
  };
  document.querySelectorAll('.map-filter-btn').forEach(b =>
    mark(b, b.dataset.filter === type || (type === 'commercial' && b.dataset.filter.startsWith('commercial-'))));
  document.querySelectorAll('#properties .filter-btn[data-type]').forEach(b =>
    mark(b, b.dataset.type === type || (b.dataset.type === 'commercial' && type.startsWith('commercial-'))));
}

function filterMap(el, type) {
  if (el) {
    setDealType(type);
    applyCatalogFilters();
  }
  applyMapFilters();
  if(el)fitSelectedMapRegions();
}

function filterMapByState() {
  renderHomeSelections();
  applyCatalogFilters();
  applyMapFilters();
  fitSelectedMapRegions();
}

function applyMapFilters() {
  const cEl = document.getElementById('mapCount');
  if (!cEl && !map) return;
  const limits = MavoCatalog.homeLimits(document,catalogFilters.priceMax);
  const {roomsMin,roomsMax,priceMax} = limits;
  const requiredAmenities = MavoCatalog.selectedAmenities(document);
  const [city,hood]=(document.getElementById('mapArea')?.value||'').split('|');
  const badge = document.getElementById('mapFilterCount');
  if (badge) {
    const region = city || window.mavoMainRegions?.locations?.length;
    const filters = requiredAmenities.length + Number(activeType !== 'all') + Number(Number.isFinite(priceMax))
      + Number(roomsMin !== null || roomsMax !== null) + Number(Boolean(region));
    badge.textContent = filters ? String(filters) : '';
  }
  const fits=p=>MavoCatalog.matchesLimits(p,limits) && MavoCatalog.matchesAmenities(p,requiredAmenities)
    && MavoCatalog.matchesType(p,activeType) && MavoCatalog.inScope(p,{city,hood});
  const candidates=properties.filter(fits);
  const filtered=candidates.filter(p=>typeof window==='undefined'||!window.MavoRegionSearch||window.MavoRegionSearch.matches(p,window.mavoMainRegions,window.mavoMainRegionCatalog));
  updateMapHoods(candidates);
  // All matches count, including properties without a map position. Only the layers wait for Leaflet.
  updateMapCount(cEl,filtered.length);
  if(!map)return;
  outlineMapRegions();
  const groups=MavoCatalog.mapGroups(filtered,mapRegions);
  const clusters=MavoCatalog.layoutForMap(map,groups,mapRegions);
  const renderKey=MavoCatalog.mapRenderKey(map,clusters,groups.unlocated);
  // Successful identical refreshes must not destroy an open property picker.
  // An empty snapshot, changed media/details/filter or zoom still redraws below.
  if(map._mavoCatalogRenderKey===renderKey)return;
  [...markers,...areaMarkers].forEach(m=>map.removeLayer(m));
  const layers=MavoCatalog.renderMapGroups(map,clusters,openPropertyModal);
  markers=layers.filter(m=>!m._mavoGeneral);areaMarkers=layers.filter(m=>m._mavoGeneral);
  if(cEl){
    const count=groups.precise.reduce((n,g)=>n+g.rows.length,0);
    const areaCount=groups.area.reduce((n,g)=>n+g.rows.length,0);
    let note=document.getElementById('mapPlacementCount');
    if(!note){note=document.createElement('span');note.id='mapPlacementCount';cEl.parentElement.appendChild(note);}
    note.hidden=catalogLoading||catalogUnavailable;
    note.textContent=' · '+count+' במיקום מדויק · '+areaCount+' באזור כללי · '+groups.unlocated.length+' ללא מיקום במפה';
    let unknown=document.getElementById('mapUnlocated');if(!unknown){unknown=document.createElement('div');unknown.id='mapUnlocated';cEl.parentElement.appendChild(unknown);}
    MavoCatalog.renderUnlocated(unknown,groups.unlocated,openPropertyModal);
  }
  map._mavoCatalogRenderKey=renderKey;
}

function updateMapCount(element, total) {
  if(!element)return;
  const label=catalogLoading?'טוענים נכסים…':catalogUnavailable?'לא ניתן לטעון את הנכסים כרגע':
    total===1?'נכס אחד מוצג':total+' נכסים מוצגים';
  if(element.dataset.mavoLabel!==label){
    element.textContent=label;
    element.dataset.mavoLabel=label;
    const container=document.getElementById('mainMap');
    if(container) {
      const message=catalogLoading||catalogUnavailable ? label : total ? '' : 'אין נכסים שמתאימים לסינון';
      if(message)container.dataset.catalogNote=message;
      else delete container.dataset.catalogNote;
    }
  }
  const note=document.getElementById('mapPlacementCount');
  if(note)note.hidden=catalogLoading||catalogUnavailable;
}

// Neighborhoods with listings, as buttons above the map. They share one
// selection with the full area picker, so the list below follows them too.
function mapHoodOf(p){
  const area=MavoCatalog.mapPosition({...p,lat:null,lng:null},mapRegions);
  return area.kind==='neighborhood'?area.key.slice(5):'';
}
function selectedMapHoods(){
  return new Set((window.mavoMainRegions?.locations||[]).flatMap(l=>l.area_ids));
}
function setupMapHoods(){
  const bar=document.getElementById('mapParking')?.closest('.map-amenities');
  if(!bar||!mapRegions||document.getElementById('mapHoods'))return;
  const host=document.createElement('div');
  host.id='mapHoods';host.className='map-hoods';
  host.setAttribute('role','group');host.setAttribute('aria-label','סינון לפי שכונה');
  bar.append(host);
}
function updateMapHoods(rows){
  const host=document.getElementById('mapHoods');
  if(!host)return;
  const count=new Map(),all=new Map(),chosen=selectedMapHoods();
  for(const [list,total] of [[properties,all],[rows,count]])for(const p of list){
    const id=mapHoodOf(p);
    if(id)total.set(id,(total.get(id)||0)+1);
  }
  // A choice from the full picker may have no listings today. Keep it removable.
  for(const id of chosen)if(!all.has(id))all.set(id,0);
  const chips=[...all].sort(([a,x],[b,y])=>y-x||a.localeCompare(b)).map(([id])=>id)
    .filter(id=>count.get(id)||chosen.has(id));
  const signature=JSON.stringify([chips.map(id=>[id,count.get(id)||0]),[...chosen],Boolean(window.mavoMainRegions?.locations?.length)]);
  if(host.dataset.signature===signature)return;
  host.dataset.signature=signature;
  const focused=host.contains(document.activeElement)?document.activeElement.dataset.hood:null;
  const scroll=host.scrollLeft;
  const add=(id,text,pressed)=>{
    const button=document.createElement('button');
    button.type='button';button.dataset.hood=id;button.textContent=text;
    button.setAttribute('aria-pressed',String(pressed));
    button.onclick=()=>chooseMapHood(id);
    host.append(button);
  };
  host.replaceChildren();
  add('','כל השכונות',!window.mavoMainRegions?.locations?.length);
  for(const id of chips){
    const area=mapRegions.areas.find(a=>a.id===id);
    if(!area)continue;
    const city=mapRegions.cities.find(c=>c.id===area.city_id);
    const name=area.name+(MavoCatalog.cityName(city?.name)==='תל אביב'?'':', '+city?.name);
    add(id,name+' '+(count.get(id)||0),chosen.has(id));
  }
  host.scrollLeft=scroll;
  if(focused!==null)[...host.children].find(b=>b.dataset.hood===focused)?.focus({preventScroll:true});
}
async function chooseMapHood(id){
  try{
    const drawer=await ensureMainRegionDrawer();
    const area=mapRegions.areas.find(a=>a.id===id);
    let locations=[];
    if(area){
      const chosen=selectedMapHoods();
      chosen.has(id)?chosen.delete(id):chosen.add(id);
      const value=drawer.getValue().locations.filter(l=>l.city_id!==area.city_id);
      const ids=[...chosen].filter(x=>mapRegions.areas.find(a=>a.id===x)?.city_id===area.city_id);
      locations=ids.length?[...value,{city_id:area.city_id,whole_city:false,area_ids:ids}]:value;
    }
    drawer.setValue({...drawer.getValue(),locations});
    mainRegionOpenValue=JSON.stringify(drawer.getValue().locations);
    fitSelectedMapRegions();
  }catch{showToast('לא ניתן לטעון את השכונות כרגע. נסו שוב.');}
}
// Mark the official border of every chosen neighborhood.
function outlineMapRegions(){
  const chosen=typeof window==='undefined'?new Set():selectedMapHoods();
  const key=[...chosen].sort().join();
  if((map._mavoOutlineKey||'')===key)return;
  map._mavoOutline?.remove();
  delete map._mavoOutline;
  map._mavoOutlineKey=key;
  const areas=(window.mavoMainRegionCatalog?.areas||[]).filter(a=>chosen.has(a.id));
  if(areas.length)map._mavoOutline=L.geoJSON(areas.map(a=>a.geometry),{
    interactive:false,style:{className:'mavo-hood-outline',weight:3,opacity:1,fillOpacity:.16}
  }).addTo(map);
}

// ============================
// CITY + NEIGHBORHOOD FILTERS (dynamic, grouped by city)
// ============================
function filterByCity(el, city) {
  catalogFilters.city = city; catalogFilters.hood = '';
  document.querySelectorAll('.city-btn, .hood-btn').forEach(b => b.classList.remove('active'));
  el.classList.add('active'); applyCatalogFilters();
}
const catalogFilters = { type: 'all', city: '', hood: '', priceMax: Infinity };
function applyCatalogFilters(options) {
  const keepPages = !!(options && options.keepPages === true);
  const amenities = MavoCatalog.selectedAmenities(document);
  const limits = MavoCatalog.homeLimits(document,catalogFilters.priceMax);
  let count = 0;
  document.querySelectorAll('.prop-card').forEach(card => {
    const p = card._propData || {type:card.dataset.type, location:card.dataset.location, hood:card.dataset.hood};
    const match = MavoCatalog.matchesLimits(p,limits) && MavoCatalog.matchesAmenities(p,amenities)
      && MavoCatalog.matchesType(p,catalogFilters.type) && MavoCatalog.inScope(p,catalogFilters)
      && (!window.MavoRegionSearch || window.MavoRegionSearch.matches(p,window.mavoMainRegions,window.mavoMainRegionCatalog))
      && (!window.MavoCatalogUI || window.MavoCatalogUI.matches(p));
    card.classList.toggle('hidden', !match); if(match) count++;
  });
  const empty = document.getElementById('catalogEmpty');
  if(empty) empty.hidden = count > 0 || catalogLoading || catalogUnavailable;
  document.getElementById("searchRequestCta")?.classList.toggle("no-results", count === 0 && !catalogLoading && !catalogUnavailable);
  syncPagination(keepPages);
  window.mavoCatalogType=catalogFilters.type;
  if(window.dispatchEvent)window.dispatchEvent(new CustomEvent('mavo:catalog-filter',{detail:{...catalogFilters}}));
}
function buildNeighborhoodFilters(props) {
  if(document.getElementById('catalogRegions'))return;
  const container=document.getElementById('dynamicHoods'); if(!container)return;
  container.innerHTML='';
  const seen=new Set();
  props.forEach(p=>{
    const l=MavoCatalog.location(p);const key=l.city+'|'+l.hood;
    if(!l.hood||seen.has(key))return;seen.add(key);
    const btn=document.createElement('button');btn.className='filter-btn hood-btn';
    btn.textContent=l.hood;btn.classList.toggle('active',catalogFilters.hood===l.hood&&(!catalogFilters.city||catalogFilters.city===l.city));btn.onclick=()=>filterByNeighborhood(btn,l.hood,l.city);container.appendChild(btn);
  });
}
function filterByNeighborhood(el, hood, city) {
  catalogFilters.hood=hood;if(city)catalogFilters.city=city;
  document.querySelectorAll('.hood-btn').forEach(b=>b.classList.remove('active'));
  el.classList.add('active');applyCatalogFilters();
}

// ============================
// MODAL
// ============================
// A copied address must identify the photo even when the viewer came via ?prop=.
function propertyAddress(overlay,id){
  if(!window.history?.replaceState || window.location.hostname!=='mavorealestate.com')return;
  if(!id){
    if(overlay.returnURL){
      history.replaceState(history.state,'',overlay.returnURL);
      overlay.returnURL=null;
      overlay.propertyBase?.remove();
      overlay.propertyBase=null;
    }
    return;
  }
  const path=MavoMedia.propertyPath(id);
  if(!path)return;
  if(!overlay.returnURL){
    const previous=new URL(location.href);
    previous.searchParams.delete('prop');
    overlay.returnURL=previous.href;
    // Keep relative scripts, links, map assets and fonts rooted at the original page.
    if(!document.querySelector('base')){
      const base=document.createElement('base');
      base.href=previous.href;
      document.head.prepend(base);
      overlay.propertyBase=base;
    }
  }
  const next=new URL(path,location.origin);
  const lang=new URL(location.href).searchParams.get('lang');
  if(lang)next.searchParams.set('lang',lang);
  history.replaceState(history.state,'',next.href);
}

function openPropertyModal(p,trigger,fromLink=false) {
  // Event closures may predate a catalog refresh. Always resolve current identity.
  p=properties.find(row=>row.id===p.id);if(!p)return;
  currentPropertyId=p.id;publicDetailSignature=JSON.stringify(p);
  const overlay = document.getElementById('propModalOverlay');
  if (!overlay) { window.location.href='index.html?prop='+encodeURIComponent(p.id); return; }

  selectInquiryForm(p.id);
  // Gallery (photos + optional videos; image main click opens a fullscreen lightbox)
  const main = document.getElementById('galleryMain');
  const thumbsEl = document.getElementById('galleryThumbs');
  main.style.background = p.bg;
  main.style.opacity = '1';
  main.style.removeProperty('--media-ratio');
  thumbsEl.textContent = '';

  const selection = MavoMedia.resolve(p);
  const media = orderPropertyMedia(p.photos);
  _galleryImages = selection.items.filter(item => item.type === 'image').map(item => item.url);
  _lightboxImages = [];

  if (selection.mode !== 'legacy') {
    main.classList.remove('is-video');
    main.dataset.lightbox = '';
    main.style.fontSize = '';
    main.style.backgroundImage = '';
    MavoMedia.mountGallery(main, thumbsEl, selection, {
      className: 'gallery-media-image',
      onSelect(item) {
        main.classList.toggle('is-video', item.type === 'video');
        main.style.removeProperty('--media-ratio');
        main.style.cursor = item.type === 'image' ? 'zoom-in' : 'default';
        main.dataset.lightbox = '';
      },
      onSource(src) { main.dataset.lightbox = src; main.style.cursor = 'zoom-in'; main.classList.remove('is-video'); },
      onLoad(node) { fitGalleryMedia(main, node); },
      onUnavailable() { main.dataset.lightbox = ''; main.style.cursor = 'default'; }
    });
  } else if (media.length > 0) {
    const firstShown = media[0];
    showGalleryItem(main, firstShown);
    media.forEach((src, index) => {
      const vid = isVideoUrl(src);
      const d = document.createElement('button');
      d.type = 'button';
      d.setAttribute('aria-label', `${vid ? 'סרטון' : 'תמונה'} ${index + 1} מתוך ${media.length}`);
      d.setAttribute('aria-pressed',String(src===firstShown));
      d.className = 'gallery-thumb' + (src === firstShown ? ' active' : '') + (vid ? ' is-video' : '');
      d.style.fontSize = '0';
      if (vid) {
        d.style.background = '#000';
      } else {
        MavoPhoto.setBackground(d, src);
        d.style.backgroundSize = 'cover';
        d.style.backgroundPosition = 'center';
      }
      d.addEventListener('click', function () {
        if (vid) { openLightbox(src); return; }   // video → fullscreen player at original size
        thumbsEl.querySelectorAll('.gallery-thumb').forEach(x => {x.classList.remove('active');x.setAttribute('aria-pressed',String(x===this));});
        this.classList.add('active');
        showGalleryItem(main, src);
        this.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      });
      thumbsEl.appendChild(d);
    });
  } else {
    main.classList.remove('is-video');
    main.dataset.lightbox = '';
    main.textContent = (p.thumbs && p.thumbs[0]) || p.emoji || '🏠';
    main.style.fontSize = '7rem';
    main.style.backgroundImage = '';
    (p.thumbs || []).filter(Boolean).forEach((t, i) => {
      const d = document.createElement('button');
      d.type='button';
      d.setAttribute('aria-pressed',String(i===0));
      d.className = 'gallery-thumb' + (i === 0 ? ' active' : '');
      d.textContent = t;
      d.addEventListener('click', (function(val){ return function(){ switchImg(this, val); }; })(t));
      thumbsEl.appendChild(d);
    });
  }

  const badgeEl = document.getElementById('galleryBadge');
  const badgeText = {sale:'למכירה',rent:'להשכרה','commercial-sale':'מסחרי למכירה','commercial-rent':'מסחרי להשכרה'};
  badgeEl.textContent = badgeText[p.type] || '';
  badgeEl.className = `gallery-badge ${p.type}`;

  // Info
  document.getElementById('modalPrice').textContent = (p.priceLabel || ('₪ ' + p.price)).replace(/\s*(?:\/\s*חודש|[לב]חודש)\s*$/, '');
  document.getElementById('modalTitle').textContent = p.title;
  document.getElementById('modalLocation').innerHTML =
    `<svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg> ${esc(MavoCatalog.locationLabel(p,{mapHint:true}))}`;

  // The numbers in one strip, the confirmed features as icons, then only what the extra line adds.
  const features = document.getElementById('modalFeatures');
  const stats = [[p.rooms,'חדרים'],[p.sqm,'מ״ר'],[p.baths,Number(p.baths)===1?'אמבטיה':'אמבטיות'],[p.balconySqm,'מ״ר מרפסות']]
    .filter(([value]) => hasDisplayValue(value));
  features.innerHTML = stats.length
    ? '<dl class="modal-stats">'+stats.map(([value,label]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')+'</dl>'
    : '';
  const perks = MavoCatalog.amenityRow(p);
  if (perks) features.append(perks);
  const extra = extraDetails(p);
  if (extra) {
    const line = document.createElement('p');
    line.className = 'modal-extra';
    line.textContent = extra;
    features.append(line);
  }

  document.getElementById('modalDesc').textContent = p.desc || '';

  const ag = p.agent || {};
  const agEl = document.getElementById('modalAgent');
  agEl.textContent = '';
  const avatar = document.createElement('div');
  avatar.className = 'modal-agent-avatar';
  // only allow safe CSS color values (hex / rgb / named)
  const safeColor = /^(#[0-9a-fA-F]{3,8}|rgb\([\d, ]+\)|[a-zA-Z]+)$/.test(ag.color || '') ? ag.color : '#28574D';
  avatar.style.background = safeColor;
  avatar.textContent = ag.init || 'מ';
  agEl.appendChild(avatar);
  const agInfo = document.createElement('div');
  const agName = document.createElement('div');
  agName.className = 'modal-agent-name';
  agName.textContent = ag.name || '';
  const agTitle = document.createElement('div');
  agTitle.className = 'modal-agent-title';
  agTitle.textContent = ag.title || '';
  agInfo.appendChild(agName);
  agInfo.appendChild(agTitle);
  agEl.appendChild(agInfo);
  const phone = ag.phone || '054-802-6123';
  const agPhone = document.createElement('a');
  agPhone.className = 'modal-agent-phone';
  agPhone.href = 'tel:' + phone.replace(/[^+0-9]/g, '');
  agPhone.setAttribute('aria-label', 'שיחה אל ' + (ag.name || 'מבוא נכסים'));
  agPhone.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 3h3L11 8 9 9.5a12 12 0 0 0 5.5 5.5l1.5-2 5 1.5v3a2 2 0 0 1-2 2A16 16 0 0 1 4.5 5a2 2 0 0 1 2-2Z"/></svg>';
  const agNumber = document.createElement('bdi');
  agNumber.dir = 'ltr';
  agNumber.textContent = phone;
  agPhone.append(agNumber);
  agEl.appendChild(agPhone);

  // WhatsApp (rich message + property link)
  document.getElementById('modalWA').href = waLink(p);

  // Waze
  const waze = document.getElementById('modalWaze');
  const navigation = MavoCatalog.navigationUrl(p);
  waze.hidden = !navigation;
  waze.style.display = navigation ? '' : 'none';
  if (navigation) waze.href = navigation; else waze.removeAttribute('href');

  // Form subtitle
  document.getElementById('modalFormSub').textContent = `שאלות על: ${p.title} — ${MavoCatalog.locationLabel(p)}`;

  // Phone
  document.getElementById('modalPhone').textContent = phone;
  document.getElementById('modalPhone').href = agPhone.href;

  if (!overlay.classList.contains('open')) {
    overlay.returnFocus = trigger || document.activeElement;
    overlay.previousOverflow = document.body.style.overflow;
  }
  // Only the original deep link opened from this site's search can go back.
  const source = fromLink && document.referrer && new URL(document.referrer);
  overlay.returnToSearch = source && source.origin === location.origin &&
    source.pathname === new URL('search.html',location.href).pathname && history.length > 1;
  propertyAddress(overlay,p.id);
  overlay.inert=false;
  overlay.removeAttribute('aria-hidden');
  overlay.classList.add('open');
  const panel=document.getElementById('propModal');
  panel.scrollTop=overlay.scrollTop=0;
  // The window itself takes focus: a link opened from a message should not start with a ringed close button.
  panel.tabIndex=-1;
  panel.focus({preventScroll:true});
  document.body.style.overflow = 'hidden';
}

function switchImg(el, emoji) {
  document.querySelectorAll('#galleryThumbs .gallery-thumb').forEach(t => {
    t.classList.toggle('active',t===el);
    t.setAttribute('aria-pressed',String(t===el));
  });
  document.getElementById('galleryMain').textContent = emoji;
}

// ---- Photos + video gallery / fullscreen lightbox ----
let _galleryImages = [];   // image URLs of the open property (for lightbox navigation)
let _lightboxImages = [];
let _lbIndex = 0;

function isVideoUrl(u) {
  return /youtube\.com|youtu\.be|vimeo\.com|\.mp4(\?|$)|\.webm(\?|$)|\.mov(\?|$)/i.test(u || '');
}

function orderPropertyMedia(items) {
  const media = Array.isArray(items) ? items.slice() : [];
  return media.filter(isVideoUrl).concat(media.filter(src => !isVideoUrl(src)));
}

// Build a safe DOM player node (no innerHTML — avoids injection)
function buildVideoNode(src, autoplay) {
  let m;
  if ((m = src.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([\w-]{11})/))) {
    const f = document.createElement('iframe');
    f.src = 'https://www.youtube.com/embed/' + m[1] + (autoplay ? '?autoplay=1' : '');
    f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
    f.allowFullscreen = true;
    f.style.cssText = 'width:100%;height:100%;border:0;display:block';
    return f;
  }
  if ((m = src.match(/vimeo\.com\/(\d+)/))) {
    const f = document.createElement('iframe');
    f.src = 'https://player.vimeo.com/video/' + m[1] + (autoplay ? '?autoplay=1' : '');
    f.allow = 'autoplay; fullscreen; picture-in-picture';
    f.allowFullscreen = true;
    f.style.cssText = 'width:100%;height:100%;border:0;display:block';
    return f;
  }
  const v = document.createElement('video');
  v.src = MavoMedia.deliveryUrl(src); v.controls = true; v.playsInline = true;
  if (autoplay) v.autoplay = true;
  v.style.cssText = 'width:100%;height:100%;object-fit:contain;background:#242424;display:block';
  return v;
}

function fitGalleryMedia(main, media) {
  if (!main.contains(media)) return;
  const width = media.naturalWidth || media.videoWidth;
  const height = media.naturalHeight || media.videoHeight;
  if (Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0) {
    main.style.setProperty('--media-ratio', width + ' / ' + height);
  }
}

// Show one media item in the gallery main area
function showGalleryItem(main, src) {
  main.innerHTML = '';
  main.style.removeProperty('--media-ratio');
  main.style.opacity = '1';
  if (isVideoUrl(src)) {
    main.classList.add('is-video');
    main.style.backgroundImage = '';
    main.style.cursor = 'default';
    main.dataset.lightbox = '';
    const player = buildVideoNode(src);
    player.addEventListener('loadedmetadata', () => fitGalleryMedia(main, player));
    player.addEventListener('error', () => {
      if (!main.contains(player)) return;
      if (_galleryImages.length) showGalleryItem(main, _galleryImages[0]);
      else main.replaceChildren();
      const notice = document.createElement('div');
      notice.className = 'gallery-media-notice';
      notice.textContent = 'הסרטון אינו זמין כרגע';
      main.appendChild(notice);
    }, {once:true});
    main.appendChild(player);
  } else {
    main.classList.remove('is-video');
    main.style.backgroundImage = '';
    const image = document.createElement('img');
    image.className = 'gallery-media-image';
    image.alt = 'תמונת הנכס';
    image.addEventListener('load', () => fitGalleryMedia(main, image));
    image.addEventListener('error', () => {
      if (!main.contains(image)) return;
      main.replaceChildren();
      main.dataset.lightbox = '';
      main.style.cursor = 'default';
      const notice = document.createElement('span');
      notice.className = 'gallery-media-notice';
      notice.setAttribute('role', 'status');
      notice.textContent = 'התמונה אינה זמינה כרגע';
      main.appendChild(notice);
    }, {once:true});
    main.appendChild(image);
    MavoPhoto.setSource(image, src);
    main.style.cursor = 'zoom-in';
    main.dataset.lightbox = src;
  }
}

function setLightboxPhoto(src) {
  const lb = document.getElementById('lightbox');
  const image = document.getElementById('lightboxImg');
  const clearNotice = () => { const notice = lb.querySelector('.lb-photo-notice'); if (notice) notice.remove(); };
  clearNotice();
  image.style.display = '';
  image.onload = () => { clearNotice(); image.style.display = ''; };
  image.onerror = () => {
    clearNotice();
    image.style.display = 'none';
    const notice = document.createElement('span');
    notice.className = 'gallery-media-notice lb-photo-notice';
    notice.setAttribute('role', 'status');
    notice.textContent = 'התמונה אינה זמינה כרגע';
    lb.appendChild(notice);
  };
  MavoPhoto.setSource(image, src);
}

function openLightbox(src) {
  const lb = document.getElementById('lightbox');
  if (!lb) return;
  lb.returnFocus=document.activeElement;
  lb.inert=false;
  lb.removeAttribute('aria-hidden');
  lb.classList.add('open');
  lb.querySelector('.lb-close')?.focus({preventScroll:true});
  document.querySelectorAll('#galleryMain video').forEach(video=>video.pause());
  const rtl = getComputedStyle(lb).direction === 'rtl';
  lb.dataset.rtl = String(rtl);
  lb.querySelector('.lb-prev').textContent = rtl ? '›' : '‹';
  lb.querySelector('.lb-next').textContent = rtl ? '‹' : '›';
  const imgEl = document.getElementById('lightboxImg');
  const counter = document.getElementById('lbCounter');
  const prev = lb.querySelector('.lb-video'); if (prev) prev.remove();
  if (isVideoUrl(src)) {
    // video → play large, original aspect ratio, no image nav
    imgEl.onload = imgEl.onerror = null;
    MavoPhoto.dispose?.(imgEl);
    const notice = lb.querySelector('.lb-photo-notice'); if (notice) notice.remove();
    imgEl.style.display = 'none';
    lb.querySelectorAll('.lb-nav').forEach(n => n.style.display = 'none');
    counter.textContent = '';
    const node = buildVideoNode(src, true);
    node.classList.add('lb-video');
    if (node.tagName === 'VIDEO') {
      node.style.cssText = 'max-width:94vw;max-height:88vh;width:auto;height:auto;border-radius:8px;background:#000;display:block';
    } else {
      node.style.cssText = 'width:min(94vw,1100px);aspect-ratio:16/9;max-height:88vh;border:0;border-radius:8px;background:#000;display:block';
    }
    lb.insertBefore(node, counter);
    if (node.tagName === 'VIDEO') node.play()?.catch(()=>{});
    return;
  }
  imgEl.style.display = '';
  lb.querySelectorAll('.lb-nav').forEach(n => n.style.display = '');
  const imgs = _galleryImages.includes(src) ? _galleryImages : [src, ..._galleryImages];
  _lightboxImages = imgs;
  _lbIndex = Math.max(0, imgs.indexOf(src));
  setLightboxPhoto(imgs[_lbIndex]);
  counter.textContent = (_lbIndex + 1) + ' / ' + imgs.length;
  lb.querySelectorAll('.lb-nav').forEach(n=>n.style.display=imgs.length>1?'':'none');
}
function lightboxNav(dir, ev) {
  if (ev) ev.stopPropagation();
  if (document.querySelector('#lightbox .lb-video')) return;   // no image-nav while a video is open
  const imgs = _lightboxImages.length ? _lightboxImages : _galleryImages;
  if (imgs.length < 2) return;
  _lbIndex = (_lbIndex + dir + imgs.length) % imgs.length;
  setLightboxPhoto(imgs[_lbIndex]);
  document.getElementById('lbCounter').textContent = (_lbIndex + 1) + ' / ' + imgs.length;
}
function closeLightbox() {
  const lb = document.getElementById('lightbox');
  if (!lb) return;
  const vid = lb.querySelector('.lb-video');
  if (vid) { try { if (vid.pause) vid.pause(); } catch (e) {} vid.remove(); }
  const imgEl = document.getElementById('lightboxImg');
  if (imgEl) { imgEl.onload = imgEl.onerror = null; MavoPhoto.dispose?.(imgEl); imgEl.removeAttribute?.('src'); imgEl.style.display = ''; }
  const notice = lb.querySelector('.lb-photo-notice'); if (notice) notice.remove();
  lb.classList.remove('open');
  if(lb.returnFocus?.isConnected)lb.returnFocus.focus({preventScroll:true});
  lb.returnFocus=null;
  lb.inert=true;
  lb.setAttribute('aria-hidden','true');
  document.getElementById('lbCounter').textContent='';
  _lightboxImages=[];
}

// Wire the gallery main image → fullscreen lightbox, plus keyboard nav (attach once)
(function wireLightbox() {
  // Suppress double-tap zoom on controls, without suppressing either click
  // or disabling pinch zoom for the page/image.
  const lbControls = document.querySelectorAll('.lb-nav, .lb-close');
  lbControls.forEach(control => control.addEventListener('dblclick', e => e.preventDefault()));
  const thumbs = document.getElementById('galleryThumbs');
  if (thumbs) thumbs.addEventListener('wheel', e => {
    if (e.ctrlKey || e.deltaX || !e.deltaY || thumbs.scrollWidth <= thumbs.clientWidth) return;
    const before = thumbs.scrollLeft;
    const direction = getComputedStyle(thumbs).direction === 'rtl' ? -1 : 1;
    thumbs.scrollLeft += e.deltaY * direction;
    if (thumbs.scrollLeft !== before) e.preventDefault();
  }, { passive: false });
  const gm = document.getElementById('galleryMain');
  if (gm) {
    // Leave video controls in their own tab order.
    const updateAction=()=>{
      const image=Boolean(gm.dataset.lightbox);
      gm.tabIndex=image?0:-1;
      if(image){gm.setAttribute('role','button');gm.setAttribute('aria-label','פתיחת התמונה במסך מלא');}
      else {gm.removeAttribute('role');gm.removeAttribute('aria-label');}
    };
    new MutationObserver(updateAction).observe(gm,{attributes:true,attributeFilter:['data-lightbox']});
    gm.addEventListener('keydown',event=>{
      if(event.target===gm&&gm.dataset.lightbox&&['Enter',' '].includes(event.key)){event.preventDefault();gm.click();}
    });
  }
  if (gm) gm.addEventListener('click', function () {
    if (this.dataset.lightbox) openLightbox(this.dataset.lightbox);
  });
  // Swipe between photos: the photo slides with the finger. Forward follows reading direction.
  if (gm) MavoPhoto.swipe(gm, step => {
    const thumbs = [...document.querySelectorAll('#galleryThumbs .gallery-thumb')]
      .filter(t => !t.classList.contains('is-video') || t.dataset.mediaId);   // legacy video thumbs open a player
    if (thumbs.length < 2) return;
    const current = Math.max(0, thumbs.findIndex(t => t.classList.contains('active')));
    const next = (current + step + thumbs.length) % thumbs.length;
    thumbs[next].click();
    const upcoming=thumbs[(next+step+thumbs.length)%thumbs.length];
    if(!upcoming.classList.contains('is-video'))MavoPhoto.prefetch(upcoming.dataset.mavoSourceUrl);
  }, () => gm.querySelector('img, video'));
  const lbBox = document.getElementById('lightbox');
  let slide = step => lightboxNav(step);
  if (lbBox) {
    slide = MavoPhoto.swipe(lbBox, step => lightboxNav(step), () => document.getElementById('lightboxImg'));
    // The arrows slide too; caught here before their inline handlers run.
    lbBox.addEventListener('click', e => {
      const nav = e.target.closest?.('.lb-nav');
      if (!nav) return;
      e.stopPropagation();
      slide(nav.classList.contains('lb-prev') ? -1 : 1);
    }, true);
  }
  document.addEventListener('keydown', function (e) {
    const lb = document.getElementById('lightbox');
    if (!lb || !lb.classList.contains('open')) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation?.(); closeLightbox(); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const forwardKey = getComputedStyle(lb).direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
      lightboxNav(e.key === forwardKey ? 1 : -1);
    }
  });
})();

function closeModal(e) {
  if (e.target === document.getElementById('propModalOverlay')) dismissProperty();
}

// Automatic closure on expiry, withdrawal or a submitted inquiry must stay on this page.
function dismissProperty() {
  const overlay = document.getElementById('propModalOverlay');
  if (overlay?.returnToSearch && overlay.classList.contains('open')) {
    overlay.returnToSearch=false;
    history.back();
    return;
  }
  closeModalBtn();
}

function closeModalBtn() {
  document.querySelectorAll('#galleryMain video').forEach(video => video.pause());
  const overlay=document.getElementById('propModalOverlay');
  if (overlay?.classList.contains?.('open')===false) return;
  if(overlay){
    if(overlay.returnURL)propertyAddress(overlay,null);
    overlay.classList.remove('open');
    if(overlay.returnFocus?.isConnected)overlay.returnFocus.focus({preventScroll:true});
    overlay.returnFocus=null;
    overlay.inert=true;
    overlay.setAttribute?.('aria-hidden','true');
  }
  currentPropertyId=null;publicDetailSignature='';
  document.getElementById('galleryMain')?.replaceChildren();document.getElementById('galleryThumbs')?.replaceChildren();
  const main=document.getElementById('galleryMain');if(main?.dataset)main.dataset.lightbox='';_galleryImages=[];_lightboxImages=[];
  for(const id of ['modalPrice','modalTitle','modalLocation','modalFeatures','modalDesc','modalAgent','modalFormSub','galleryBadge','modalPhone']){const el=document.getElementById(id);if(el)el.textContent='';}
  for(const id of ['modalWA','modalWaze','modalPhone'])document.getElementById(id)?.removeAttribute('href');
  document.body.style.overflow = overlay?.previousOverflow || '';
}

function contactPhoneError(value) {
  const text = String(value ?? '').trim();
  if (!text) return 'חובה להזין מספר טלפון כדי שנוכל לחזור אליכם.';
  const number = text.replace(/[\s()\-]/g, '');
  const local = /^(?:0[23489]\d{7}|0[57]\d{8})$/;
  const israeli = /^(?:\+?972)(?:[23489]\d{7}|[57]\d{8})$/;
  const valid = /^(?:\+?972)/.test(number) ? israeli.test(number)
    : number.startsWith('+') ? /^\+[1-9]\d{7,14}$/.test(number) : local.test(number);
  return valid ? '' : 'יש להזין מספר טלפון תקין, לדוגמה 050-123-4567.';
}

function validateContactPhone(form) {
  const phone = form.querySelector('[name="phone"]');
  if (!phone) return false;
  const error = contactPhoneError(phone.value);
  phone.setCustomValidity(error);
  if (error) { phone.focus(); phone.reportValidity(); return false; }
  return true;
}

function setupContactPhoneValidation(doc) {
  // Neighborhood contact forms are inserted after app.js loads.
  doc.addEventListener('input', e => {
    if (e.target.matches?.('input[name="phone"]')) e.target.setCustomValidity('');
  });
  doc.addEventListener('invalid', e => {
    if (e.target.matches?.('input[name="phone"]')) e.target.setCustomValidity(contactPhoneError(e.target.value));
  }, true);
}

// Website inquiries are saved straight into Office (lead + follow-up). The email
// stays as Maor's notification and as the fallback if Office cannot be reached.
const OFFICE_CONTACT_ENDPOINT = 'https://forms.mavorealestate.com/public/contact-requests';
// A detached form retains its own draft, consent, validation and pending button.
const propertyForms = new Map();
let blankInquiryForm, inquiryView = 0;
function selectInquiryForm(number) {
  const current = document.getElementById('modalFormSub').nextElementSibling;
  if (!blankInquiryForm) {
    blankInquiryForm = current.cloneNode(true);
    blankInquiryForm.reset();
  }
  const form = propertyForms.get(number) || blankInquiryForm.cloneNode(true);
  if (current !== form) current.replaceWith(form);
  propertyForms.set(number, form);
  inquiryView++;
}

function draftValues(form) {
  return JSON.stringify(Array.from(form.elements || [], field => [field.value, field.checked]));
}

// Only a fingerprint, UUID and email-attempt marker survive a tab reload.
const pendingInquiries = new Map();
async function inquiryRetry(body) {
  const data = JSON.stringify(body);
  let slot;
  try {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data));
    slot = 'mavo-contact-retry:' + Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2,'0')).join('');
  } catch { /* In-memory retries still work without Web Crypto digest. */ }
  const fingerprint = slot || data;
  let record = pendingInquiries.get(fingerprint);
  if (!record && slot) {
    try { record = sessionStorage.getItem(slot); } catch {}
  }
  const key = record ? record.replace(/^mail:/, '') : crypto.randomUUID();
  const save = value => {
    pendingInquiries.set(fingerprint, value);
    if (slot) {
      try { sessionStorage.setItem(slot, value); } catch {}
    }
  };
  // FormSubmit has no Office idempotency key. Reserve the attempt before
  // dispatch so that an ambiguous response cannot trigger a second email.
  const sendEmail = record !== 'mail:' + key;
  save('mail:' + key);
  return { key, sendEmail,
    refused() {
      if (pendingInquiries.get(fingerprint) === 'mail:' + key) save(key);
    },
    clear() {
      const current = pendingInquiries.get(fingerprint);
      if (current !== key && current !== 'mail:' + key) return;
      pendingInquiries.delete(fingerprint);
      if (slot) {
        try { sessionStorage.removeItem(slot); } catch {}
      }
    }
  };
}

async function deliverInquiry(form, emailPayload, inquiry) {
  const val = sel => (form.querySelector(sel)?.value || '').trim();
  const timeout = () => typeof AbortSignal!=='undefined' && AbortSignal.timeout ? AbortSignal.timeout(15000) : undefined;
  const body = {
      schema_version: 1, source: 'mavo_public_contact', website: '',
      contact: { name: val('[name="name"]'), phone: val('[name="phone"]'), email: val('[name="email"]') },
      inquiry: { subject: inquiry.subject.slice(0, 60), message: val('[name="message"]').slice(0, 2000),
                 property_number: inquiry.propertyNumber, property_title: inquiry.title.slice(0, 200) },
      consent: { privacy_version: '2026-10-02', privacy_accepted: true, contact: true },
  };
  const retry = await inquiryRetry(body);
  const office = fetch(OFFICE_CONTACT_ENDPOINT, {
    signal:timeout(),
    method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...body, idempotency_key: retry.key }),
  }).then(async res => {
    if (!res.ok) return false;
    const confirmation = await res.json();
    return confirmation?.ok === true && confirmation.saved === true &&
      /^[a-f0-9]{32}$/.test(confirmation.receipt);
  }).catch(() => false);
  const email = retry.sendEmail && fetch(`https://formsubmit.co/ajax/${CONTACT_EMAIL}`, {
    signal:timeout(),
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(emailPayload),
  // FormSubmit answers 200 with success "false" until the inbox activates the form.
  }).then(async res => {
    if (!res.ok) return false;
    const reply = await res.json();
    if (String(reply?.success) === 'false') retry.refused();
    return String(reply?.success) === 'true';
  }).catch(() => false);
  const [saved, emailed] = await Promise.all([office, email]);
  // A fallback email does not confirm the Office write. Keep its retry key.
  if (saved) retry.clear();
  return saved || emailed;
}

async function submitModalForm(e) {
  e.preventDefault();
  const form = e.target;
  if (!validateContactPhone(form)) return;
  const name=form.querySelector('[name="name"]');
  if(name && !name.value.trim()){
    name.setCustomValidity('יש להזין שם מלא');
    name.addEventListener('input',()=>name.setCustomValidity(''),{once:true});
    name.focus();name.reportValidity();return;
  }
  if (form.querySelector('[name="_honey"]')?.value) {   // honeypot: bots fill it → drop silently
    closeModalBtn(); showToast('הפנייה נשלחה! ניצור קשר בקרוב.'); form.reset(); return;
  }
  const btn = form.querySelector('button[type="submit"]');
  if(btn.disabled)return;
  const contents=btn.childNodes?[...btn.childNodes]:null;
  const origText = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'שולח...';
  const number = Number(currentPropertyId);
  const view = inquiryView;
  const draft = draftValues(form);
  const isCurrent = () => view === inquiryView && currentPropertyId === number;
  try {
    const val = sel => (form.querySelector(sel)?.value || '').trim();
    const payload = {
      _subject: 'פנייה על נכס — מבוא נכסים',
      name:    val('[name="name"]'),
      phone:   val('[name="phone"]'),
      email:   val('[name="email"]') || 'לא צוין',
      interest: val('[name="interest"]'),
      property: document.getElementById('modalFormSub')?.textContent || '',
      message: val('[name="message"]') || 'לא צוין',
      marketing_consent: form.querySelector('[name="marketingConsent"]')?.checked ? 'כן' : 'לא',
    };
    const ok = await deliverInquiry(form, payload, {
      subject: payload.interest, title: payload.property,
      propertyNumber: Number.isSafeInteger(number) && number > 0 ? number : null,
    });
    const visible = isCurrent();
    if (ok && draftValues(form) === draft && (visible || propertyForms.get(number) === form)) {
      form.reset();
      if (visible) closeModalBtn();
    }
    if (visible) showToast(ok ? 'הפנייה נשלחה! ניצור קשר בקרוב.' : 'שגיאה בשליחה — נסה שוב.');
  } catch { if (isCurrent()) showToast('שגיאה בשליחה — נסה שוב.'); }
  finally { btn.disabled = false; if(contents)btn.replaceChildren(...contents);else btn.textContent = origText; }
}

setupContactPhoneValidation(document);

document.addEventListener('keydown', e => {
  if(e.defaultPrevented || document.querySelector('dialog[open]'))return;
  const layer=document.querySelector('#lightbox.open') || document.querySelector('#propModalOverlay.open');
  if(e.key==='Escape'){
    if(layer)dismissProperty();
    else if(document.querySelector('#mobileMenu.open')){toggleMenu();document.getElementById('hamburger')?.focus();}
  }
  if(e.key!=='Tab'||!layer)return;
  const controls=[...layer.querySelectorAll('a[href],button,input,select,textarea,video[controls],[tabindex]')]
    .filter(el=>el.tabIndex>=0&&!el.disabled&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden');
  if(!controls.length)return;
  const first=controls[0],last=controls[controls.length-1];
  const at=document.activeElement;
  if(!layer.contains(at)||at===(e.shiftKey?first:last)||(e.shiftKey&&at.id==='propModal')){
    e.preventDefault();(e.shiftKey?last:first).focus();
  }
});

// ============================
// NAVBAR / UI
// ============================
const navbar = document.getElementById('navbar');
let navScrolled,topVisible;
function updateNavigation() {
  const isScrolled = window.scrollY > 60;
  const visible=window.scrollY>400;
  if(visible!==topVisible){
    topVisible=visible;
    const top=document.getElementById('scrollTop');
    top?.classList.toggle('visible',visible);
    if(top)top.inert=!visible;
  }
  if(isScrolled===navScrolled)return;
  navScrolled=isScrolled;
  navbar?.classList.toggle('scrolled', isScrolled);
}
window.addEventListener('scroll',updateNavigation,{passive:true});
updateNavigation();

// Keep navigation open until the user closes it or chooses a destination.
function toggleMenu() {
  const menu = document.getElementById('mobileMenu');
  const button = document.getElementById('hamburger');
  if (!menu || !button) return;
  const open = menu.classList.toggle('open');
  button.setAttribute('aria-expanded', String(open));
  button.setAttribute('aria-controls', 'mobileMenu');
}

function setTab(el, type) {
  document.querySelectorAll('.search-tabs .tab').forEach(t=>{t.classList.remove('active');t.setAttribute('aria-pressed',String(t===el));});
  el.classList.add('active');el.dataset.type=type;
}
function filterProps(el, type) {
  el.parentElement.querySelectorAll('button.filter-btn').forEach(b=>{
    b.classList.remove('active');
    b.setAttribute?.('aria-pressed',String(b===el));
  });
  el.classList.add('active');setDealType(type);applyCatalogFilters();applyMapFilters();
}

function scrollToContact() {
  document.getElementById('contact').scrollIntoView({ behavior: 'smooth' });
}

function quickSearch(e) {
  if (e) e.preventDefault();
  const input = document.getElementById('navSearchInput');
  const q = (input && input.value || '').trim();
  if (!q) { window.location.href = 'search.html'; return; }
  window.location.href = 'search.html?q=' + encodeURIComponent(q);
}

function doSearch() {
  window.location.href='search.html?'+heroSearchParams();
}
function heroSearchParams() {
  const params=new URLSearchParams();
  const value=id=>document.getElementById(id)?.value||'';
  const type=document.querySelector('.search-tabs .tab.active')?.dataset.type||'all';
  for(const [key,v] of Object.entries({city:value('heroCity'),hood:value('heroHood'),type,rooms:value('heroRooms'),priceMax:value('heroBudget')}))if(v&&v!=='all')params.set(key,v);
  if(window.MavoRegionSearch)window.MavoRegionSearch.writeParams(params,window.mavoMainRegions);
  return params;
}

// The two shortcuts stay on the home page. Apply the same choices as the search form.
function applyHomeSearch() {
  const params=heroSearchParams();
  const type=params.get('type')||'all';
  const rooms=params.get('rooms')||'';
  catalogFilters.priceMax=params.has('priceMax') ? Number(params.get('priceMax')) : Infinity;
  document.getElementById('mapRoomsMin').value=rooms;
  document.getElementById('mapRoomsMax').value=rooms==='5' ? '' : rooms;
  renderHomeSelections();
  filterProps(document.querySelector('#properties .filter-btn[data-type="'+type+'"]'),type);
  const selector=type==='commercial' ? '[data-filter^="commercial-"]' : '[data-filter="'+type+'"]';
  filterMap(document.querySelector('.map-controls '+selector),type);
}

function renderHomeSelections() {
  const {roomsMin:min,roomsMax:max,priceMax}=MavoCatalog.homeLimits(document,catalogFilters.priceMax);
  for(const id of ['mapSelections','listSelections']){
    const host=document.getElementById(id);
    host.replaceChildren();
    function add(text,clear) {
      const button=document.createElement('button');
      button.type='button';
      button.textContent=text;
      button.setAttribute('aria-label','הסרת סינון '+text);
      button.onclick=()=>{
        clear();
        filterMapByState();
        const fallback=id==='listSelections' ? '#properties .filter-btn.active' :
          (document.getElementById('mapFilterToggle').offsetWidth ? '#mapFilterToggle' : '.map-filter-btn.active');
        (host.firstElementChild||document.querySelector(fallback))?.focus({preventScroll:true});
      };
      host.append(button);
    }
    if(Number.isFinite(priceMax))add('עד '+priceMax.toLocaleString('he-IL')+' ₪',()=>{
      catalogFilters.priceMax=Infinity;
      document.getElementById('heroBudget').value='';
    });
    if(id==='listSelections'&&(min||max)){
      const label=min===max ? min+' חדרים' : !max ? min+' חדרים ומעלה' :
        !min ? 'עד '+max+' חדרים' : min+'–'+max+' חדרים';
      add(label,()=>{
        document.getElementById('mapRoomsMin').value='';
        document.getElementById('mapRoomsMax').value='';
        document.getElementById('heroRooms').value='all';
      });
    }
  }
}
function setupHeroSearch(props) {
 if(window.MavoRegionDrawer&&document.getElementById('heroRegions')){updateMainRegionSummaries();return;}
 const city=document.getElementById('heroCity'),hood=document.getElementById('heroHood');if(!city||!hood)return;
 const locations=props.map(MavoCatalog.location);
 for(const c of [...new Set(locations.map(l=>l.city).filter(Boolean))])city.add(new Option(c,c));
 const update=()=>{hood.replaceChildren(new Option('כל השכונות',''));const hoods=locations.filter(l=>!city.value||l.city===city.value).map(l=>l.hood).filter(Boolean);for(const h of [...new Set(hoods)])hood.add(new Option(h,h));};
 city.addEventListener('change',update);update();
}

let mainRegionDrawer=null,mainRegionDrawerPromise=null,mainRegionOpenValue='[]';
function fitSelectedMapRegions(){
 if(!map)return;const visible=[...markers,...areaMarkers].filter(marker=>map.hasLayer(marker));
 const expanded=map.getContainer?.().closest('.mavo-map-view');
 const animate=!expanded&&!map._mavoFirstFit&&!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 const positions=visible.flatMap(marker=>marker._mavoPositions||[marker.getLatLng()]);
 const border=map._mavoOutline?.getBounds();
 if(border)positions.push(border.getSouthWest(),border.getNorthEast());
 MavoCatalog.fitMapListings(map,positions,animate);
 // A selection framed for the tall dialog may not fit the smaller inline map.
 if(expanded)map._mavoFitOnReturn=fitSelectedMapRegions;
}
function finishMainRegionSelection(value){
 const current=JSON.stringify(value.locations||[]);if(current===mainRegionOpenValue)return;
 mainRegionOpenValue=current;fitSelectedMapRegions();
}
function updateMainRegionSummaries(){
 const labels=window.MavoRegionSearch?.describe(window.mavoMainRegions,window.mavoMainRegionCatalog)||[];
 const label=labels.length?labels.slice(0,2).join(' · ')+(labels.length>2?' ועוד '+(labels.length-2):''):'כל הערים והשכונות';
 for(const id of ['heroRegionSummary','catalogRegionSummary','mapRegionSummary']){const el=document.getElementById(id);if(el){el.textContent=label;el.title=labels.join(' · ');}}
}
async function ensureMainRegionDrawer(){
 if(mainRegionDrawer)return mainRegionDrawer;
 if(!mainRegionDrawerPromise)mainRegionDrawerPromise=(async()=>{
  const drawer=await MavoRegionDrawer.create({onChange(value){
   window.mavoMainRegions=value;catalogFilters.city='';catalogFilters.hood='';updateMainRegionSummaries();applyCatalogFilters();applyMapFilters();
  },onClose:finishMainRegionSelection});
  mainRegionDrawer=drawer;window.mavoMainRegionCatalog=drawer.catalog;
  updateMainRegionSummaries();return drawer;
 })().catch(error=>{mainRegionDrawerPromise=null;for(const id of ['heroRegionSummary','catalogRegionSummary','mapRegionSummary']){const el=document.getElementById(id);if(el)el.textContent='לא ניתן לטעון אזורים כרגע. לחצו כדי לנסות שוב.';}throw error;});
 return mainRegionDrawerPromise;
}
async function openMainRegions(){try{const drawer=await ensureMainRegionDrawer();mainRegionOpenValue=JSON.stringify(drawer.getValue().locations);drawer.open();}catch{showToast('לא ניתן לטעון את בחירת האזורים כרגע. נסו שוב.');}}

async function submitForm(e) {
  e.preventDefault();
  const form = e.target;
  if (!validateContactPhone(form)) return;
  const name=form.querySelector('[name="name"]');
  if(name && !name.value.trim()){
    name.setCustomValidity('יש להזין שם מלא');
    name.addEventListener('input',()=>name.setCustomValidity(''),{once:true});
    name.focus();name.reportValidity();return;
  }
  if (form.querySelector('[name="_honey"]')?.value) {   // honeypot: bots fill it → drop silently
    showToast('הפנייה נשלחה! ניצור קשר בקרוב.'); form.reset(); return;
  }
  const btn = form.querySelector('button[type="submit"]');
  if(btn.disabled)return;
  const contents=btn.childNodes?[...btn.childNodes]:null;
  const origText = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'שולח...';
  const draft = draftValues(form);
  try {
    const payload = {
      _subject: 'פנייה חדשה מאתר מבוא נכסים',
      name:    form.querySelector('[name="name"]').value,
      phone:   form.querySelector('[name="phone"]').value.trim(),
      email:   form.querySelector('[name="email"]').value || 'לא צוין',
      subject: form.querySelector('[name="subject"]').value,
      message: form.querySelector('[name="message"]').value || 'לא צוין',
      marketing_consent: form.querySelector('[name="marketingConsent"]').checked ? 'כן' : 'לא',
    };
    const ok = await deliverInquiry(form, payload, { subject: payload.subject, title: '', propertyNumber: null });
    if (ok) {
      showToast('הפנייה נשלחה! ניצור קשר בקרוב.');
      if (draftValues(form) === draft) {
        form.reset();
        if (typeof updateContactPlaceholder === 'function') updateContactPlaceholder();
      }
    }
    else { showToast('שגיאה בשליחה — נסה שוב.'); }
  } catch { showToast('שגיאה בשליחה — נסה שוב.'); }
  finally { btn.disabled = false; if(contents)btn.replaceChildren(...contents);else btn.textContent = origText; }
}

function showToast(msg) {
  const t = document.getElementById('toast');
  clearTimeout(t.hideTimer);
  if (msg) t.textContent = msg;
  t.classList.add('show');
  t.hideTimer=setTimeout(() => t.classList.remove('show'), 4000);
}

// ============================
// ANIMATIONS
// ============================
function animateCounters() {
  document.querySelectorAll('.stat-num').forEach(el => {
    if (!el.dataset.count) return; // neighborhood pages use static text — skip
    const target = parseInt(el.dataset.count);
    const formatted = target.toLocaleString('he-IL'); 
    
    if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches||document.documentElement.classList.contains('a11y-stop-animations')){el.textContent=formatted;return;}
    el.setAttribute('aria-label',formatted);
    el.innerHTML = '';
    el.style.display = 'inline-flex';
    el.style.direction = 'ltr';
    el.style.overflow = 'hidden';
    el.style.height = '1.2em';
    el.style.lineHeight = '1.2em';
    el.style.verticalAlign = 'bottom';

    
    for (let i = 0; i < formatted.length; i++) {
      const char = formatted[i];
      if (isNaN(parseInt(char))) {
        const span = document.createElement('span');
        span.textContent = char;
        span.style.height = '1.2em';
        span.style.display = 'inline-flex';
        span.style.alignItems = 'center';
        el.appendChild(span);
        continue;
      }
      
      const digitWrapper = document.createElement('span');
      digitWrapper.setAttribute('aria-hidden','true');
      digitWrapper.style.display = 'inline-flex';
      digitWrapper.style.flexDirection = 'column';
      // Stagger transitions for a mechanical feel
      const duration = 1.5 + (formatted.length - i) * 0.3; 
      digitWrapper.style.transition = `transform ${duration}s cubic-bezier(0.22, 1, 0.36, 1)`;
      digitWrapper.style.transform = 'translateY(0)';
      
      let digitsHtml = '';
      const loops = 2; // Full rotations
      const endDigit = parseInt(char);
      const totalDigits = loops * 10 + endDigit;
      
      for (let d = 0; d <= totalDigits; d++) {
        digitsHtml += `<span style="height:1.2em; display:flex; align-items:center; justify-content:center;">${d % 10}</span>`;
      }
      digitWrapper.innerHTML = digitsHtml;
      el.appendChild(digitWrapper);
      
      // Trigger animation
      setTimeout(() => {
        digitWrapper.style.transform = `translateY(-${totalDigits * 1.2}em)`;
      }, 50);
    }
  });
}

const observer = window.IntersectionObserver && new IntersectionObserver(entries => {
  entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('in-view'); });
}, { threshold: 0.12 });

const style = document.createElement('style');
style.textContent = `.in-view { opacity: 1 !important; transform: translateY(0) !important; }`;
document.head.appendChild(style);

const isMobile = window.innerWidth <= 768;

document.querySelectorAll('.prop-card, .service-card, .agent-card, .testi-card, .why-item').forEach((el, i) => {
  if (!observer) return;
  el.style.opacity = '0';
  el.style.transform = 'translateY(30px)';
  el.style.transition = `all .5s ease ${isMobile ? 0 : i * 0.06}s`;
  observer.observe(el);
});

const statsSection = document.querySelector('.hero-stats');
if (statsSection && !window.IntersectionObserver) animateCounters();
else if (statsSection) {
  const statsObserver=new IntersectionObserver(([e]) => {
    if (e.isIntersecting) { statsObserver.disconnect();animateCounters(); }
  }, { threshold: 0.5 });statsObserver.observe(statsSection);
}

document.querySelectorAll('.btn-fav').forEach(btn => {
  btn.addEventListener('click', function(e) {
    e.preventDefault(); e.stopPropagation();
    const isFav = this.textContent === '♥';
    this.textContent = isFav ? '♡' : '♥';
    this.style.background = isFav ? 'rgba(255,255,255,.9)' : 'rgba(239,68,68,.15)';
  });
});

document.querySelectorAll('a[href^="#"]:not([href="#hoodMap"])').forEach(a => {
  a.addEventListener('click', function(e) {
    if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    if(!this.getAttribute('href')?.startsWith('#'))return;
    const id=this.hash.slice(1);
    const t=id?document.getElementById(id):document.documentElement;
    if (!t) return;
    e.preventDefault();
    if (this.closest('.hero-local-link') && (id==='map-section'||id==='properties')) {
      if (!document.querySelector('.home-search').reportValidity()) return;
      applyHomeSearch();
    }
    t.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  });
});

// ============================
// Shared cards
function renderPropertiesGrid(props) {
  const grid = document.getElementById('propertiesGrid');
  if (!grid) return;
  window.MavoCatalogUI.toolbar(document.querySelector('#properties .filter-bar'),applyCatalogFilters);
  window.MavoCatalogUI.render(grid,props.slice().sort((a,b)=>b.id-a.id),{open:openPropertyModal});
}

// === PAGINATION ===
const PAGE_SIZE = 12;
let _page = 0, _allCards = [];

function _addLoadMoreBtn() {
  const g = document.querySelector('.properties-grid') || document.getElementById('properties');
  if (!g) return;
  const b = document.createElement('button');
  b.id = 'loadMoreBtn'; b.className = 'load-more-btn';
  b.textContent = 'טען עוד נכסים'; b.onclick = loadMoreCards;
  g.parentNode.insertBefore(b, g.nextSibling);
}

function initPagination() {
  _allCards = Array.from(document.querySelectorAll('.prop-card'));
  const ex = document.getElementById('loadMoreBtn');
  if (ex) ex.remove();
  _allCards.forEach((c, i) => { c.classList.toggle('pg-hidden', i >= PAGE_SIZE); });
  _page = 1;
  if (_allCards.length > PAGE_SIZE) _addLoadMoreBtn();
}

function loadMoreCards() {
  const s = _page * PAGE_SIZE, e = s + PAGE_SIZE;
  _allCards.slice(s, e).forEach(c => { c.classList.remove('pg-hidden'); });
  _page++;
  if (e >= _allCards.length) { const b = document.getElementById('loadMoreBtn'); if (b) b.remove(); }
}

// Re-paginate after a filter — keeps filter (.hidden) and pagination (.pg-hidden) independent.
// keepPages: a catalog refresh keeps as many pages open as the visitor already loaded.
function syncPagination(keepPages) {
  const pages = keepPages ? Math.max(1, _page) : 1;
  document.querySelectorAll('.prop-card').forEach(c => c.classList.remove('pg-hidden'));
  _allCards = Array.from(document.querySelectorAll('.prop-card')).filter(c => !c.classList.contains('hidden'));
  _allCards.forEach((c, i) => { c.classList.toggle('pg-hidden', i >= pages * PAGE_SIZE); });
  _page = pages;
  const ex = document.getElementById('loadMoreBtn');
  if (_allCards.length <= pages * PAGE_SIZE) ex?.remove();
  else if(!ex) _addLoadMoreBtn();
}

function initLazySections() {
  function reveal(section) {
    section.classList.add('lazy-loaded');
    // Native lazy loading can request the whole guide while the hero is still visible.
    if (section.id === 'neighborhoods') {
      section.querySelectorAll('img[data-guide-src]').forEach(img => {
        img.src = img.dataset.guideSrc;
      });
    }
  }
  const sections = document.querySelectorAll('section');
  if (!window.IntersectionObserver) {
    sections.forEach(reveal);
    return;
  }
  const obs = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      obs.unobserve(entry.target);
      reveal(entry.target);
    }
  }, { rootMargin: '360px 0px' });
  sections.forEach(section => obs.observe(section));
}
// === END PAGINATION ===

// ============================
// INIT
// ============================
document.addEventListener('DOMContentLoaded', async () => {
  // During WebKit back navigation history.state already belongs to the
  // search results when pagehide clears the catalog. Don't overwrite that
  // entry with the outgoing modal URL. Media still expires as usual.
  window.addEventListener?.('pagehide',()=>{
    const overlay=document.getElementById('propModalOverlay');
    if(overlay)overlay.returnURL=null;
  },{capture:true});
  // Live catalog is authoritative; outages are disclosed without stale listings.
  const session=window.getMavoCatalogSession();
  document.addEventListener('mavo-inquiry-routes',()=>{
    const open=properties.find(p=>p.id===currentPropertyId);
    if(open)document.getElementById('modalWA').href=waLink(open);
  });
  const urlParams = new URLSearchParams(window.location.search);
  let propId = urlParams.get('prop');
  const toggle = document.getElementById('mapFilterToggle');
  const legend = document.querySelector('.map-kind-legend');
  if (legend) MavoCatalog.setupAmenityFilters(legend,document.querySelector('#catalogEmpty, #propertiesGrid'),()=>{
    applyCatalogFilters();
    applyMapFilters();
    fitSelectedMapRegions();
  });
  toggle?.addEventListener('click', () => {
    toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true'));
  });
  // A neighborhood's property grid grows above its map on the first live response.
  // Keep an early map tap or fragment in view once, unless the visitor moves on.
  const hoodAnchor = document.getElementById('hoodMap');
  let anchorWatch;
  function restoreHoodAnchor() {
    // The non-blocking card stylesheet can finish after the first catalog response.
    if (!anchorWatch || anchorWatch.signal.aborted || document.readyState !== 'complete') return;
    if (session.current.loading || session.current.degraded) return;
    anchorWatch.abort();
    hoodAnchor.scrollIntoView({block:'center', behavior:'instant'});
  }
  function watchHoodAnchor() {
    anchorWatch?.abort();
    anchorWatch = new AbortController();
    const {signal} = anchorWatch;
    for (const event of ['pointerdown', 'wheel', 'keydown', 'touchstart', 'hashchange']) {
      window.addEventListener(event, () => anchorWatch.abort(), {passive:true, signal});
    }
    window.addEventListener('load', restoreHoodAnchor, {once:true, signal});
  }
  if (hoodAnchor) {
    if (!propId && window.location.hash === '#hoodMap') watchHoodAnchor();
    document.querySelector('.guide-map-link')?.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      hoodAnchor.scrollIntoView({block:'center', behavior:'instant'});
      if (session.current.loading || document.readyState !== 'complete') watchHoodAnchor();
    });
  }
  session.subscribe(result => {
    updatePublicCatalog(result);
    restoreHoodAnchor();
    // A background tab can mount before the first verified catalog is available.
    if (!propId || result.degraded || result.loading) return;
    const found = result.properties.find(p => String(p.id) === propId);
    propId = null;
    if (found && currentPropertyId === null) openPropertyModal(found, null, true);
  });
  // The map needs its libraries and the area catalog, about half a megabyte together.
  // Both wait until the map is close to the screen, so the listings never wait for them.
  const mapEl = document.getElementById('mainMap');
  if (mapEl) {
    setupMapAreas(properties);
    const startMap = async () => {
      const loader = window.MavoMapLoader;
      if (!loader) {
        mapEl.textContent='לא ניתן לטעון את המפה. נסו לרענן את הדף.';
        return;
      }
      await loader.near(mapEl);
      const [regions] = await Promise.all([MavoCatalog.loadMapRegions(), loader.prepare(mapEl)]);
      mapRegions = regions;
      if(!regions)window.addEventListener('online',async()=>{
        mapRegions=await MavoCatalog.loadMapRegions();
        renderMapCatalog(properties);
      },{once:true});
      setupMapHoods();
      if (!map) initMap(properties);
    };
    startMap().catch(() => { mapEl.textContent='לא ניתן להציג את המפה. הנכסים זמינים ברשימה.'; });
  }
  initLazySections();
  await session.refresh();
  setupHeroSearch(properties);
  // The session subscriber already applied filters and pagination to these rows.
});
