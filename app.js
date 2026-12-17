// ============================
// Mavo Nechasim — App Logic
// ============================

const WA_NUMBER = '972548026123';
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

function bathsLabel(value) {
  return Number(value) === 1 ? 'אמבטיה 1' : value + ' אמבטיות';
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

// ---- WhatsApp rich message ----
function waLink(p) {
  const features = [];
  if (hasDisplayValue(p.rooms)) features.push(`🛏 ${p.rooms} חדרים`);
  if (hasDisplayValue(p.baths)) features.push(`🚿 ${bathsLabel(p.baths)}`);
  if (hasDisplayValue(p.balconySqm)) features.push(`☀️ ${p.balconySqm} מ״ר מרפסות`);
  if (hasDisplayValue(p.sqm)) features.push(`📐 ${p.sqm} מ"ר`);
  if (hasDisplayValue(p.extra)) features.push(`✅ ${p.extra}`);
  const featLine = features.join(' | ');
  const propUrl = MavoMedia.shareUrl(p);
  const msg =
    `${p.emoji} *${p.title}*\n` +
    `📍 ${MavoCatalog.locationLabel(p)}\n` +
    `💰 ${p.priceLabel}\n` +
    `${featLine}\n\n` +
    `🔗 לצפייה בנכס:\n${propUrl}\n\n` +
    (MavoCatalog.navigationUrl(p) ? `🗺 ניווט בוויז:\n${MavoCatalog.navigationUrl(p)}\n\n` : '') +
    `📞 מבוא נכסים | 054-802-6123`;
  return `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(msg)}`;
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
  L.control.zoom({ position: 'bottomright' }).addTo(map);
  addMavoBasemap(map);

  map.on('zoomend',applyMapFilters);
  map._mavoFirstFit = true;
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

function filterMap(el, type) {
  if (el) {
    document.querySelectorAll('.map-filter-btn').forEach(b => {
      b.classList.toggle('active', b === el);
      b.setAttribute('aria-pressed',String(b === el));
    });
    activeType = type;
  }
  applyMapFilters();
}

function filterMapByState() {
  applyMapFilters();
}

function applyMapFilters() {
  const cEl = document.getElementById('mapCount');
  if (!cEl && !map) return;
  const minEl = document.getElementById('mapRoomsMin');
  const maxEl = document.getElementById('mapRoomsMax');
  const roomsMin = minEl && minEl.value ? parseFloat(minEl.value) : null;
  const roomsMax = maxEl && maxEl.value ? parseFloat(maxEl.value) : null;

  const requiredAmenities = [['mapParking','hasParking'],['mapElevator','hasElevator'],['mapShelter','hasShelter']]
    .filter(([id]) => document.getElementById(id)?.checked).map(([,field]) => field);
  const [city,hood]=(document.getElementById('mapArea')?.value||'').split('|');
  const badge = document.getElementById('mapFilterCount');
  if (badge) {
    const region = city || window.mavoMainRegions?.locations?.length;
    const filters = requiredAmenities.length + Number(activeType !== 'all')
      + Number(roomsMin !== null || roomsMax !== null) + Number(Boolean(region));
    badge.textContent = filters ? String(filters) : '';
  }
  const matches=p=>{
    const r=parseFloat(p.rooms);
    return (typeof window==='undefined'||!window.MavoRegionSearch||window.MavoRegionSearch.matches(p,window.mavoMainRegions,window.mavoMainRegionCatalog))&&MavoCatalog.matchesType(p,activeType)&&MavoCatalog.inScope(p,{city,hood})&&requiredAmenities.every(field=>p[field]===true)&&
      (roomsMin===null&&roomsMax===null||Number.isFinite(r)&&(roomsMin===null||r>=roomsMin)&&(roomsMax===null||r<=roomsMax));
  };
  const filtered=properties.filter(matches);
  // All matches count, including properties without a map position. Only the layers wait for Leaflet.
  updateMapCount(cEl,filtered.length);
  if(!map)return;
  const groups=MavoCatalog.mapGroups(filtered,mapRegions);
  const clusters=MavoCatalog.clusterMapGroups([...groups.precise,...groups.area],position=>map.latLngToContainerPoint(position));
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

// ============================
// CITY + NEIGHBORHOOD FILTERS (dynamic, grouped by city)
// ============================
function filterByCity(el, city) {
  catalogFilters.city = city; catalogFilters.hood = '';
  document.querySelectorAll('.city-btn, .hood-btn').forEach(b => b.classList.remove('active'));
  el.classList.add('active'); applyCatalogFilters();
}
const catalogFilters = { type: 'all', city: '', hood: '' };
function applyCatalogFilters(options) {
  const keepPages = !!(options && options.keepPages === true);
  let count = 0;
  document.querySelectorAll('.prop-card').forEach(card => {
    const p = card._propData || {type:card.dataset.type, location:card.dataset.location, hood:card.dataset.hood};
    const match = MavoCatalog.matchesType(p,catalogFilters.type) && MavoCatalog.inScope(p,catalogFilters) && (!window.MavoRegionSearch || window.MavoRegionSearch.matches(p,window.mavoMainRegions,window.mavoMainRegionCatalog)) && (!window.MavoCatalogUI || window.MavoCatalogUI.matches(p));
    card.classList.toggle('hidden', !match); if(match) count++;
  });
  const empty = document.getElementById('catalogEmpty');
  if(empty) empty.hidden = count > 0 || catalogLoading;
  document.getElementById("searchRequestCta")?.classList.toggle("no-results", count === 0 && !catalogLoading);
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
function openPropertyModal(p) {
  // Event closures may predate a catalog refresh. Always resolve current identity.
  p=properties.find(row=>row.id===p.id);if(!p)return;
  currentPropertyId=p.id;publicDetailSignature=JSON.stringify(p);
  const overlay = document.getElementById('propModalOverlay');
  if (!overlay) { window.location.href='index.html?prop='+encodeURIComponent(p.id); return; }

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
        document.querySelectorAll('.gallery-thumb').forEach(x => x.classList.remove('active'));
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
    (p.thumbs || [p.emoji]).forEach((t, i) => {
      const d = document.createElement('div');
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
  document.getElementById('modalPrice').textContent = p.priceLabel || ('₪ ' + p.price);
  document.getElementById('modalTitle').textContent = p.title;
  document.getElementById('modalLocation').innerHTML =
    `<svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg> ${esc(MavoCatalog.locationLabel(p))}`;

  const modalFeatures = [];
  if (hasDisplayValue(p.rooms)) modalFeatures.push(`<span>🛏 ${esc(p.rooms)} חדרים</span>`);
  if (hasDisplayValue(p.baths)) modalFeatures.push(`<span>🚿 ${esc(bathsLabel(p.baths))}</span>`);
  if (hasDisplayValue(p.sqm)) modalFeatures.push(`<span>📐 ${esc(p.sqm)} מ"ר</span>`);
  if (hasDisplayValue(p.balconySqm)) modalFeatures.push(`<span title="שטח המרפסות במטרים רבועים, בנפרד משטח הדירה">☀️ ${esc(p.balconySqm)} מ״ר מרפסות</span>`);
  if (hasDisplayValue(p.extra)) modalFeatures.push(`<span>✅ ${esc(p.extra)}</span>`);
  if (!p.rooms) modalFeatures.push(`<span>${esc(p.emoji)} נדל"ן מסחרי</span>`);
  document.getElementById('modalFeatures').innerHTML = modalFeatures.join('');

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
  const agPhone = document.createElement('div');
  agPhone.style.cssText = 'margin-right:auto;font-size:.8rem;color:var(--text-muted)';
  agPhone.textContent = ag.phone || '';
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
  document.getElementById('modalPhone').textContent = ag.phone || '054-802-6123';
  document.getElementById('modalPhone').href = `tel:${(ag.phone||'').replace(/-/g,'')}`;

  overlay.classList.add('open');
  document.body.style.overflow = 'hidden';
}

function switchImg(el, emoji) {
  document.querySelectorAll('.gallery-thumb').forEach(t => t.classList.remove('active'));
  el.classList.add('active');
  const main = document.getElementById('galleryMain');
  main.style.opacity = '0';
  setTimeout(() => { main.textContent = emoji; main.style.opacity = '1'; }, 150);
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
    lb.classList.add('open');
    if (node.tagName === 'VIDEO') { try { node.play(); } catch (e) {} }
    return;
  }
  imgEl.style.display = '';
  lb.querySelectorAll('.lb-nav').forEach(n => n.style.display = '');
  const imgs = _galleryImages.includes(src) ? _galleryImages : [src, ..._galleryImages];
  _lightboxImages = imgs;
  _lbIndex = Math.max(0, imgs.indexOf(src));
  setLightboxPhoto(imgs[_lbIndex]);
  counter.textContent = (_lbIndex + 1) + ' / ' + imgs.length;
  lb.classList.add('open');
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
    MavoPhoto.prefetch(_galleryImages[(next + step + _galleryImages.length) % _galleryImages.length]);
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
    if (e.key === 'Escape') closeLightbox();
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const forwardKey = getComputedStyle(lb).direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
      lightboxNav(e.key === forwardKey ? 1 : -1);
    }
  });
})();

function closeModal(e) {
  if (e.target === document.getElementById('propModalOverlay')) closeModalBtn();
}

function closeModalBtn() {
  document.querySelectorAll('#galleryMain video').forEach(video => video.pause());
  document.getElementById('propModalOverlay')?.classList.remove('open');
  currentPropertyId=null;publicDetailSignature='';
  document.getElementById('galleryMain')?.replaceChildren();document.getElementById('galleryThumbs')?.replaceChildren();
  const main=document.getElementById('galleryMain');if(main?.dataset)main.dataset.lightbox='';_galleryImages=[];_lightboxImages=[];
  for(const id of ['modalPrice','modalTitle','modalLocation','modalFeatures','modalDesc','modalAgent','modalFormSub','galleryBadge']){const el=document.getElementById(id);if(el)el.textContent='';}
  for(const id of ['modalWA','modalWaze'])document.getElementById(id)?.removeAttribute('href');
  document.body.style.overflow = '';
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
async function deliverInquiry(form, emailPayload, inquiry) {
  const val = sel => (form.querySelector(sel)?.value || '').trim();
  const office = fetch(OFFICE_CONTACT_ENDPOINT, {
    method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      schema_version: 1, idempotency_key: crypto.randomUUID(), source: 'mavo_public_contact', website: '',
      contact: { name: val('[name="name"]'), phone: val('[name="phone"]'), email: val('[name="email"]') },
      inquiry: { subject: inquiry.subject.slice(0, 60), message: val('[name="message"]').slice(0, 2000),
                 property_number: inquiry.propertyNumber, property_title: inquiry.title.slice(0, 200) },
      consent: { privacy_version: '2026-10-02', privacy_accepted: true, contact: true },
    }),
  }).then(res => res.ok, () => false);
  const email = fetch(`https://formsubmit.co/ajax/${CONTACT_EMAIL}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(emailPayload),
  // FormSubmit answers 200 with success "false" until the inbox activates the form.
  }).then(res => res.ok && res.json().then(body => String(body?.success) === 'true', () => false), () => false);
  const [saved, emailed] = await Promise.all([office, email]);
  return saved || emailed;
}

async function submitModalForm(e) {
  e.preventDefault();
  const form = e.target;
  if (!validateContactPhone(form)) return;
  if (form.querySelector('[name="_honey"]')?.value) {   // honeypot: bots fill it → drop silently
    closeModalBtn(); showToast('הפנייה נשלחה! ניצור קשר בקרוב.'); form.reset(); return;
  }
  const btn = form.querySelector('button[type="submit"]');
  const origText = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'שולח...';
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
    const number = Number(currentPropertyId);
    const ok = await deliverInquiry(form, payload, {
      subject: payload.interest, title: payload.property,
      propertyNumber: Number.isSafeInteger(number) && number > 0 ? number : null,
    });
    if (ok) { closeModalBtn(); showToast('הפנייה נשלחה! ניצור קשר בקרוב.'); form.reset(); }
    else { showToast('שגיאה בשליחה — נסה שוב.'); }
  } catch { showToast('שגיאה בשליחה — נסה שוב.'); }
  finally { btn.disabled = false; btn.textContent = origText; }
}

setupContactPhoneValidation(document);

document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModalBtn(); });

// ============================
// NAVBAR / UI
// ============================
const navbar = document.getElementById('navbar');
window.addEventListener('scroll', () => {
  const isScrolled = window.scrollY > 60;
  navbar.classList.toggle('scrolled', isScrolled);
  document.getElementById('scrollTop').classList.toggle('visible', window.scrollY > 400);
  // logo-on-white: show original blue bg when navbar is white
  document.querySelectorAll('.logo-img').forEach(img => {
    img.classList.toggle('logo-on-white', isScrolled);
  });
});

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
  el.parentElement.querySelectorAll('.filter-btn').forEach(b=>b.classList.remove('active'));
  el.classList.add('active');catalogFilters.type=type;applyCatalogFilters();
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
  const params=new URLSearchParams();
  const value=id=>document.getElementById(id)?.value||'';
  const type=document.querySelector('.search-tabs .tab.active')?.dataset.type||'all';
  for(const [key,v] of Object.entries({city:value('heroCity'),hood:value('heroHood'),type,rooms:value('heroRooms'),priceMax:value('heroBudget')}))if(v&&v!=='all')params.set(key,v);
  if(window.MavoRegionSearch)window.MavoRegionSearch.writeParams(params,window.mavoMainRegions);
  window.location.href='search.html?'+params.toString();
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
 if(visible.length)map.fitBounds(visible.flatMap(marker=>marker._mavoPositions||[marker.getLatLng()]),{padding:[45,45],maxZoom:15,animate:!map._mavoFirstFit});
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
  if (form.querySelector('[name="_honey"]')?.value) {   // honeypot: bots fill it → drop silently
    showToast('הפנייה נשלחה! ניצור קשר בקרוב.'); form.reset(); return;
  }
  const btn = form.querySelector('button[type="submit"]');
  const origText = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'שולח...';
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
    if (ok) { showToast('הפנייה נשלחה! ניצור קשר בקרוב.'); form.reset(); }
    else { showToast('שגיאה בשליחה — נסה שוב.'); }
  } catch { showToast('שגיאה בשליחה — נסה שוב.'); }
  finally { btn.disabled = false; btn.textContent = origText; }
}

function showToast(msg) {
  const t = document.getElementById('toast');
  if (msg) t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 4000);
}

// ============================
// ANIMATIONS
// ============================
function animateCounters() {
  document.querySelectorAll('.stat-num').forEach(el => {
    if (!el.dataset.count) return; // neighborhood pages use static text — skip
    const target = parseInt(el.dataset.count);
    const formatted = target.toLocaleString('he-IL'); 
    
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

// Fix: prevent carousels from capturing vertical page scroll on mobile
if (isMobile) {
  document.querySelectorAll('.properties-grid, .services-grid, .agents-grid, .team-grid').forEach(carousel => {
    let startX = 0, startY = 0, lastY = 0, gestureDir = null;
    carousel.addEventListener('touchstart', e => {
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      lastY = startY;
      gestureDir = null;
    }, { passive: true });
    carousel.addEventListener('touchmove', e => {
      const dx = Math.abs(e.touches[0].clientX - startX);
      const dy = Math.abs(e.touches[0].clientY - startY);
      if (!gestureDir && (dx > 5 || dy > 5)) {
        gestureDir = dy > dx ? 'vertical' : 'horizontal';
      }
      if (gestureDir === 'vertical') {
        e.preventDefault();
        window.scrollBy(0, lastY - e.touches[0].clientY);
        lastY = e.touches[0].clientY;
      }
    }, { passive: false });
  });
}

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
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting) animateCounters();
  }, { threshold: 0.5 }).observe(statsSection);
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
    const t = document.querySelector(this.getAttribute('href'));
    if (t) { e.preventDefault(); t.scrollIntoView({ behavior: 'smooth' }); }
  });
});

// ============================
// LOGO TRANSPARENCY (extract gold, remove blue bg via Canvas)
// ============================
function processLogoTransparency() {
  document.querySelectorAll('.logo-img').forEach(img => {
    const go = () => {
      // Skip if already processed (data URL) or cross-origin blocked
      if (img.src.startsWith('data:')) return;
      try {
        const c = document.createElement('canvas');
        c.width  = img.naturalWidth  || 512;
        c.height = img.naturalHeight || 512;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const d  = ctx.getImageData(0, 0, c.width, c.height);
        const px = d.data;
        for (let i = 0; i < px.length; i += 4) {
          const r = px[i], g = px[i+1], b = px[i+2];
          // "Blue excess" = how much bluer this pixel is vs. red/green channels
          const blueExcess = b - Math.max(r, g);
          if (blueExcess > 55 && b > 80 && r < 140) {
            // Definitely background blue → fully transparent
            px[i+3] = 0;
          } else if (blueExcess > 20 && b > 60 && r < 120) {
            // Anti-aliased edge → fade smoothly
            px[i+3] = Math.round(255 * (1 - (blueExcess - 20) / 40));
          } else if (r < 18 && g < 18 && b < 40) {
            // Near-black corners → transparent
            px[i+3] = 0;
          }
        }
        ctx.putImageData(d, 0, 0);
        img.src = c.toDataURL('image/png');
        img.classList.add('logo-transparent');
      } catch(e) {
        // CORS or security error — keep original logo, no crash
      }
    };
    // Process immediately if loaded, else wait for load event
    if (img.complete && img.naturalWidth > 0) go();
    else img.addEventListener('load', go, { once: true });
  });
}


// ============================
// DYNAMIC CARD RENDERING
// ============================
const _TYPE_BADGE = { sale:'למכירה', rent:'להשכרה', 'commercial-sale':'מסחרי-מכירה', 'commercial-rent':'מסחרי-השכרה' };

function _mkSvgLocPin() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('width','14'); svg.setAttribute('height','14');
  svg.setAttribute('fill','none'); svg.setAttribute('stroke','currentColor');
  svg.setAttribute('stroke-width','2'); svg.setAttribute('viewBox','0 0 24 24');
  const path = document.createElementNS('http://www.w3.org/2000/svg','path');
  path.setAttribute('d','M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z');
  const circle = document.createElementNS('http://www.w3.org/2000/svg','circle');
  circle.setAttribute('cx','12'); circle.setAttribute('cy','10'); circle.setAttribute('r','3');
  svg.appendChild(path); svg.appendChild(circle);
  return svg;
}

function _mkSvgWA() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('width','15'); svg.setAttribute('height','15');
  svg.setAttribute('viewBox','0 0 24 24'); svg.setAttribute('fill','currentColor');
  const path = document.createElementNS('http://www.w3.org/2000/svg','path');
  path.setAttribute('d','M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z');
  svg.appendChild(path);
  return svg;
}

function renderPropertiesGrid(props) {
  const grid = document.getElementById('propertiesGrid');
  if (!grid) return;
  if(window.MavoCatalogUI){
    window.MavoCatalogUI.toolbar(document.querySelector('#properties .filter-bar'),applyCatalogFilters);
    window.MavoCatalogUI.render(grid,props.slice().sort((a,b)=>b.id-a.id),{open:openPropertyModal});
    return;
  }

  while (grid.firstChild) grid.removeChild(grid.firstChild);

  props.forEach(p => {
    const isLuxury = p.luxury || (Array.isArray(p.tags) && p.tags.includes('יוקרה'));
    const isHot    = p.hot    || (Array.isArray(p.tags) && p.tags.includes('חם'));
    const isComm   = p.type && p.type.startsWith('commercial');
    const typeKey  = p.type || 'sale';

    const card = document.createElement('div');
    card.className = 'prop-card';
    card._propData = p;
    card.dataset.type     = typeKey + (isLuxury ? ' luxury' : '');
    card.dataset.location = p.location || '';
    card.dataset.hood     = p.hood || '';
    card.dataset.id       = String(p.id || '');
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', p.title ? `פתח כרטיס נכס: ${p.title}` : 'פתח כרטיס נכס');
    card.addEventListener('click', e => {
      if (e.target.closest('a, button, input, select, textarea, label')) return;
      openPropertyModal(p);
    });
    card.addEventListener('keydown', e => {
      if (e.target !== card || (e.key !== 'Enter' && e.key !== ' ')) return;
      e.preventDefault();
      openPropertyModal(p);
    });

    // prop-img
    const propImg = document.createElement('div');
    propImg.className = 'prop-img';
    propImg.style.background = p.bg || 'linear-gradient(135deg,#193D35,#28574D)';

    // real photo if available (first non-video image; videos play inside the modal)
    const cardMedia = MavoMedia.resolve(p);
    const cardImg = MavoMedia.imageCandidates(cardMedia)[0];
    const hasVideo = cardMedia.hasVideo;
    if (cardImg) {
      const realImg = MavoMedia.mountStill(propImg, cardMedia, {alt:p.title || '', onUnavailable(){const fallback=propImg.querySelector('.prop-icon-big');if(fallback)fallback.textContent=p.emoji || '🏠';}});
      realImg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:0';
      propImg.style.position = 'relative';
      propImg.style.overflow = 'hidden';
    }
    if (hasVideo) {
      const vb = document.createElement('div');
      vb.className = 'prop-video-badge';
      vb.textContent = '▶ סרטון';
      propImg.style.position = 'relative';
      propImg.appendChild(vb);
    }

    const badge = document.createElement('div');
    badge.className = 'prop-badge ' + typeKey;
    badge.textContent = _TYPE_BADGE[typeKey] || 'למכירה';
    propImg.appendChild(badge);

    if (isLuxury) {
      const lux = document.createElement('div');
      lux.className = 'prop-badge luxury-badge';
      lux.textContent = 'יוקרה';
      propImg.appendChild(lux);
    }

    const overlay = document.createElement('div');
    overlay.className = 'prop-overlay';
    const fav = document.createElement('button');
    fav.className = 'btn-fav'; fav.textContent = '♡';
    fav.addEventListener('click', function(e) {
      e.preventDefault(); e.stopPropagation();
      const isFav = this.textContent === '♥';
      this.textContent = isFav ? '♡' : '♥';
      this.style.background = isFav ? 'rgba(255,255,255,.9)' : 'rgba(239,68,68,.15)';
    });
    overlay.appendChild(fav);
    propImg.appendChild(overlay);

    const iconBig = document.createElement('div');
    iconBig.className = 'prop-icon-big';
    // hide emoji if a real photo exists (video-only listings still show the emoji)
    if (!cardImg) iconBig.textContent = p.emoji || '🏠';
    propImg.appendChild(iconBig);
    // A listing may be published before its photos; say so instead of an empty frame.
    if (!cardImg && !hasVideo) {
      const pending = document.createElement('div');
      pending.className = 'prop-photos-pending';
      pending.textContent = 'תמונות בקרוב · אפשר לתאם צפייה';
      propImg.appendChild(pending);
    }

    const dot = document.createElement('div');
    dot.className = 'available-dot'; dot.title = 'זמין';
    propImg.appendChild(dot);

    if (isHot) {
      const hot = document.createElement('div');
      hot.className = 'hot-badge'; hot.textContent = '🔥 חם';
      propImg.appendChild(hot);
    }
    card.appendChild(propImg);

    // prop-body
    const body = document.createElement('div');
    body.className = 'prop-body';

    const price = document.createElement('div');
    price.className = 'prop-price';
    price.textContent = p.priceLabel || ('₪ ' + p.price);
    body.appendChild(price);

    const name = document.createElement('h3');
    name.className = 'prop-name'; name.textContent = p.title || '';
    body.appendChild(name);

    const loc = document.createElement('div');
    loc.className = 'prop-loc';
    loc.appendChild(_mkSvgLocPin());
    loc.appendChild(document.createTextNode(' ' + MavoCatalog.locationLabel(p)));
    body.appendChild(loc);

    const feats = document.createElement('div');
    feats.className = 'prop-features';
    const addSpan = txt => { const s = document.createElement('span'); s.textContent = txt; feats.appendChild(s); };
    if (!isComm && p.rooms) {
      addSpan('🛏 ' + p.rooms + ' חדרים');
      if (hasDisplayValue(p.baths)) addSpan('🚿 ' + bathsLabel(p.baths));
      if (hasDisplayValue(p.sqm)) addSpan('📐 ' + p.sqm + ' מ"ר');
      if (p.extra) addSpan('🏠 ' + p.extra);
    } else {
      if (hasDisplayValue(p.sqm)) addSpan('📐 ' + p.sqm + ' מ"ר');
      if (p.extra) addSpan('✅ ' + p.extra);
    }
    if (hasDisplayValue(p.balconySqm)) addSpan('☀️ ' + p.balconySqm + ' מ״ר מרפסות');
    body.appendChild(feats);

    // footer
    const footer = document.createElement('div');
    footer.className = 'prop-footer';

    const agMini = document.createElement('div');
    agMini.className = 'agent-mini';
    const agAv = document.createElement('div');
    agAv.className = 'agent-avatar';
    agAv.style.background = (p.agent && p.agent.color) || '#28574D';
    agAv.textContent = (p.agent && p.agent.init) || 'מ';
    const agName = document.createElement('span');
    agName.textContent = (p.agent && p.agent.name) || 'מבוא נכסים';
    agMini.appendChild(agAv); agMini.appendChild(agName);

    const actions = document.createElement('div');
    actions.className = 'prop-actions';

    const waA = document.createElement('a');
    waA.href = waLink(p); waA.className = 'btn-whatsapp';
    waA.target = '_blank'; waA.rel = 'noopener';
    waA.appendChild(_mkSvgWA());
    waA.appendChild(document.createTextNode(' וואטסאפ'));
    actions.appendChild(waA);

    const detBtn = document.createElement('button');
    detBtn.className = 'btn-details'; detBtn.textContent = 'פרטים';
    detBtn.addEventListener('click', (function(propRef) {
      return function(e) { e.stopPropagation(); openPropertyModal(propRef); };
    })(p));
    actions.appendChild(detBtn);

    footer.appendChild(agMini); footer.appendChild(actions);
    body.appendChild(footer);
    card.appendChild(body);
    grid.appendChild(card);
  });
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
  if (ex) ex.remove();
  if (_allCards.length > pages * PAGE_SIZE) _addLoadMoreBtn();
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
  // Live catalog is authoritative; outages are disclosed without stale listings.
  const session=window.getMavoCatalogSession();
  const urlParams = new URLSearchParams(window.location.search);
  let propId = urlParams.get('prop');
  const toggle = document.getElementById('mapFilterToggle');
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
    if (found && currentPropertyId === null) openPropertyModal(found);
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
      if (!map) initMap(properties);
    };
    startMap().catch(() => { mapEl.textContent='לא ניתן להציג את המפה. הנכסים זמינים ברשימה.'; });
  }
  initLazySections();
  await session.refresh();
  setupHeroSearch(properties);
  applyCatalogFilters();

  // Extract gold from logo (remove blue background via Canvas)
  // Brand SVGs are rendered without destructive canvas recoloring.

  initPagination();
  const lmb = document.getElementById("loadMoreBtn");
  if (lmb) lmb.textContent = "טען עוד נכסים";
});
