// Mavo Nechasim public inventory reader.
// Writes belong to the trusted server publisher; this browser module is read-only.
(function (root, factory) {
  'use strict';

  const api = factory(root);
  if (root) Object.assign(root, api);
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window === 'undefined' ? null : window, function (root) {
  'use strict';

  const DEFAULT_SUPABASE_URL = 'https://tnkiwgewdancvmkhzlwz.supabase.co';
  // Browser-safe publishable key. Never put a service-role key in this repository.
  const DEFAULT_SUPABASE_KEY = 'sb_publishable_vuUxH_RK_QqsRRGyUM165w_MQV4uq4j';
  const PUBLIC_SITE_URL = 'https://mavorealestate.com/';
  const STATUS_ID = 'mavo-data-status';
  const mediaApi = root && root.MavoMedia || (typeof require === 'function' ? require('./public-media.js') : null);
  const PUBLIC_PROPERTY_COLUMNS = [
    'id', 'type', 'price', 'price_label', 'title', 'location', 'rooms', 'baths', 'sqm',
    'extra', 'description', 'emoji', 'bg', 'lat', 'lng', 'photos', 'has_elevator',
    'has_shelter', 'has_parking', 'active', 'media_manifest'
  ];

  function canonicalPropertyId(value) {
    const id = typeof value === 'number' ? value : Number(value);
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new Error('Property row is missing a positive office-assigned id');
    }
    return id;
  }

  function verifiedPropertyList(value) {
    if (!Array.isArray(value)) throw new Error('Property source returned an invalid list');
    return value.map(function (property) {
      return Object.assign({}, property, { id: canonicalPropertyId(property.id) });
    });
  }

  // Older Office titles end with a raw price segment ("· ₪7200"); the card shows the price already.
  function cleanTitle(title) {
    if (typeof title !== 'string') return title;
    const parts = title.split(' · ');
    const kept = parts.filter(part => !/^₪\s?[\d,]+$/.test(part.trim()));
    return kept.length && kept.length < parts.length ? kept.join(' · ') : title;
  }

  function formatPropertyPrice(price, label, type) {
    const text = String(label || price || '').trim();
    if (!text) return 'מחיר בתיאום';
    // Keep qualifiers such as monthly rent; normalize only monetary numbers.
    if (!/\d/.test(text)) return text;
    const amount = text.replace(/₪|ש["״׳']?ח/g, '').trim()
      .replace(/\d[\d,]*(?:\.\d+)?/g, value => {
        const [integer, fraction] = value.replace(/,/g, '').split('.');
        return integer.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (fraction ? '.' + fraction : '');
      }).replace(/\s+/g, ' ');
    // Office labels arrive with and without the monthly qualifier; show rent one way.
    const monthly = /rent$/.test(String(type || '')) && !/[א-ת/]/.test(amount);
    return '₪ ' + amount + (monthly ? ' / חודש' : '');
  }

  // The public projection has no balcony-area column. Read only an explicit
  // balcony measurement from the approved copy, never a count or apartment area.
  function balconyAreaFromDescription(description) {
    const text = String(description || '');
    const match = text.match(/מרפס(?:ת|ות)\s+בשטח(?:\s+כולל)?(?:\s+של)?\s+(\d+(?:\.\d+)?)\s*מ["״']?ר/);
    return match && Number(match[1]) > 0 ? Number(match[1]) : null;
  }

  function mapDbRow(row) {
    // Server-owned marker in the existing public projection; no private address is fetched.
    const approximate = row.extra === 'מיקום משוער';
    return {
      publicLocationMode: approximate ? 'approximate' : 'exact',
      // Public id is the immutable property_number allocated by Office CRM.
      id: canonicalPropertyId(row.id),
      type: row.type,
      title: cleanTitle(row.title),
      price: row.price,
      priceLabel: formatPropertyPrice(row.price, row.price_label, row.type),
      location: row.location,
      rooms: row.rooms,
      baths: row.baths,
      sqm: row.sqm,
      balconySqm: balconyAreaFromDescription(row.description),
      extra: approximate ? '' : row.extra,
      desc: row.description,
      emoji: row.emoji || '🏠',
      bg: row.bg || 'linear-gradient(135deg,#1a3a5c,#2d6a9f)',
      lat: approximate ? null : row.lat,
      lng: approximate ? null : row.lng,
      photos: Array.isArray(row.photos) ? row.photos : [],
      media_manifest: row.media_manifest == null ? null : mediaApi ? mediaApi.sanitizeManifest(row.media_manifest) : {version:0,cover_media_id:'',items:[]},
      hasElevator: row.has_elevator === true,
      hasShelter: row.has_shelter === true,
      hasParking: row.has_parking === true,
      thumbs: ['🏠', '🛋️', '🚿', '🌅'],
      agent: { name: 'מבוא נכסים', title: 'צרו קשר', color: '#28574D', init: 'מ', phone: '054-802-6123' },
      active: row.active !== false
    };
  }

  // Keep the deadline active while reading the body, even for transports that ignore abort.
  async function readCatalog(request, timeoutMs, controller) {
    let timer;
    try {
      const deadline = new Promise((_, reject) => {
        timer = setTimeout(() => {
          controller?.abort();
          reject(new Error('Catalog timeout'));
        }, timeoutMs);
      });
      const body = request.then(response => {
        if (!response.ok) {
          const error = new Error('Public catalog ' + response.status);
          error.status = response.status;
          throw error;
        }
        const covers = response.headers?.get?.('X-Mavo-Map-Cover') === '384';
        return Promise.resolve(response.json()).then(data => ({data, covers}));
      });
      return await Promise.race([body, deadline]);
    } finally { clearTimeout(timer); }
  }

  async function earlyCatalogResponse(url, timeoutMs) {
    const early = root.MAVO_EARLY_CATALOG;
    root.MAVO_EARLY_CATALOG = null;
    const age = () => Date.now() - early.started;
    try {
      if (early.url !== url || early.cancelled || !(age() >= 0 && age() < 5000)) return null;
      const {data,covers} = await readCatalog(early.response, Math.min(timeoutMs, 5000 - age()));
      if (early.cancelled || !(age() >= 0 && age() < 5000)) return null;
      return { data, covers, requestedAt: early.started };
    } catch (error) {
      if (error.status >= 400 && error.status < 500) throw error;
      return null;
    } finally { early.cleanup?.(); }
  }

  function catalogProvider(options) {
    const provider = options.provider || (root && root.MAVO_CATALOG_PROVIDER) || 'cloudflare';
    if (!['cloudflare', 'supabase'].includes(provider)) throw new Error('Unsupported public catalog provider');
    return provider;
  }

  function catalogApiOrigin(value) {
    if (value == null || value === '') return '';
    if (typeof value !== 'string' || !/^https:\/\/[^/]+\/?$/.test(value)) throw new Error('Catalog API requires an HTTPS origin');
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
      throw new Error('Catalog API requires an HTTPS origin');
    }
    return url.origin;
  }

  function exactKeys(value, allowed, required) {
    return value && typeof value === 'object' && !Array.isArray(value) &&
      Object.keys(value).every(key => allowed.includes(key)) &&
      required.every(key => Object.prototype.hasOwnProperty.call(value, key));
  }

  // Defense in depth over the Worker's exact public projection. A malformed row
  // makes the whole read unavailable; it cannot silently expose private fields.
  function validatePublicProjection(row) {
    const fail = function () { throw new Error('Unverified public catalog projection'); };
    if (!exactKeys(row, PUBLIC_PROPERTY_COLUMNS, PUBLIC_PROPERTY_COLUMNS) ||
        typeof row.id !== 'number' || canonicalPropertyId(row.id) !== row.id || row.active !== true ||
        !['rent', 'sale', 'commercial-rent', 'commercial-sale'].includes(row.type)) fail();
    for (const key of ['price', 'title', 'location', 'extra', 'description']) {
      if (typeof row[key] !== 'string' || row[key].length > 12000) fail();
    }
    // Existing nullable public columns are retained verbatim. The established
    // display mapper alone supplies presentation defaults; it never rewrites rows.
    for (const key of ['price_label', 'emoji', 'bg']) {
      if (row[key] !== null && (typeof row[key] !== 'string' || row[key].length > 12000)) fail();
    }
    for (const key of ['has_elevator', 'has_shelter', 'has_parking']) {
      if (row[key] !== null && typeof row[key] !== 'boolean') fail();
    }
    for (const key of ['rooms', 'baths', 'sqm']) {
      const value = row[key];
      if (value !== null && value !== '' && !(typeof value === 'number' && Number.isFinite(value) && value >= 0) &&
          !(typeof value === 'string' && /^\d+(\.\d+)?$/.test(value))) fail();
    }
    for (const [key, min, max] of [['lat', -90, 90], ['lng', -180, 180]]) {
      if (row[key] !== null && !(typeof row[key] === 'number' && Number.isFinite(row[key]) && row[key] >= min && row[key] <= max)) fail();
    }
    if (row.extra === 'מיקום משוער' && (row.lat !== null || row.lng !== null)) fail();
    if (!mediaApi || !Array.isArray(row.photos) || row.photos.length > 80 || !row.photos.every(mediaApi.safePublicUrl)) fail();
    const immutableAsset = function (value) {
      if (!mediaApi.safePublicUrl(value)) return false;
      const url = new URL(value);
      const path = url.pathname.replace(/^\/storage\/v1\/object\/public\/property-photos/, '');
      return new RegExp('^/property-' + row.id + '/revision-[1-9][0-9]*/[0-9]{2,3}-[a-f0-9]{64}\\.(jpg|png|webp|mp4)$').test(path);
    };
    // Legacy bucket photos are retained only for explicit recovery compatibility.
    // R2 media and every explicit manifest are bound to this Office number.
    if (row.photos.some(value => new URL(value).origin === 'https://media.mavorealestate.com' && !immutableAsset(value))) fail();
    const manifest = row.media_manifest;
    if (manifest !== null) {
      if (!exactKeys(manifest, ['version', 'cover_media_id', 'items'], ['version', 'cover_media_id', 'items']) ||
          manifest.version !== 1 || !Array.isArray(manifest.items) || !manifest.items.length || manifest.items.length > 80) fail();
      for (const item of manifest.items) {
        if (!exactKeys(item, ['id', 'type', 'url', 'poster_url', 'fallback_url'], ['id', 'type', 'url'])) fail();
        const image = value => typeof value === 'string' && immutableAsset(value) && /\.(jpg|png|webp)$/.test(value);
        if (item.type === 'image') {
          if (!image(item.url) || ['poster_url', 'fallback_url'].some(key => item[key] !== undefined && !image(item[key]))) fail();
        } else if (item.type === 'video') {
          if (typeof item.url !== 'string' || !immutableAsset(item.url) || !item.url.endsWith('.mp4') || !image(item.poster_url) || !image(item.fallback_url)) fail();
        } else fail();
      }
      if (mediaApi.resolve({media_manifest:manifest}).mode !== 'explicit') fail();
    }
    return row;
  }

  async function fetchPropertiesFromDB(options) {
    const opts = options || {};
    const provider = catalogProvider(opts);
    const fetchImpl = opts.fetchImpl || (root && root.fetch
      ? root.fetch.bind(root)
      : (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null));
    let url;
    const headers = { Accept: 'application/json' };
    if (provider === 'supabase') {
      // Deliberate recovery switch only. An outage never selects this provider.
      const supabaseUrl = opts.supabaseUrl || (root && root.SUPABASE_URL) || DEFAULT_SUPABASE_URL;
      const supabaseKey = opts.supabaseKey || (root && root.SUPABASE_KEY) || DEFAULT_SUPABASE_KEY;
      url = catalogApiOrigin(supabaseUrl) + '/rest/v1/properties?select=' + PUBLIC_PROPERTY_COLUMNS.join(',') + '&active=eq.true&order=id.asc';
      headers.apikey = supabaseKey;
      headers.Authorization = 'Bearer ' + supabaseKey;
    } else {
      const origin = opts.apiOrigin !== undefined ? opts.apiOrigin : root && root.MAVO_CATALOG_API_ORIGIN;
      url = catalogApiOrigin(origin) + '/api/properties';
    }
    const timeoutMs = opts.timeoutMs || 8000;
    // Without an early answer the request below still leaves synchronously, as every subscriber expects.
    const waiting = provider === 'cloudflare' && !opts.fetchImpl && root?.MAVO_EARLY_CATALOG ? earlyCatalogResponse(url, timeoutMs) : null;
    const early = waiting ? await waiting : null;
    let result = early;
    if (!result) {
      if (waiting && (root.document?.hidden || root.navigator?.onLine === false)) throw new Error('Catalog paused');
      const controller = typeof AbortController === 'undefined' ? null : new AbortController();
      result = await readCatalog(fetchImpl(url, {
        cache: 'no-store', credentials: 'omit', redirect: 'error', headers, signal: controller?.signal
      }), timeoutMs, controller);
    }
    const {data, covers} = result;
    if (!Array.isArray(data) || data.length > 1000) throw new Error('Public catalog returned an invalid property list');
    const ids = new Set();
    const properties = data.map(function (row) {
      if (provider === 'cloudflare') validatePublicProjection(row);
      const property = mapDbRow(row);
      if (property.active !== true || ids.has(property.id)) throw new Error('Public catalog returned inactive or duplicate rows');
      ids.add(property.id);
      return property;
    }).sort((a, b) => a.id - b.id);
    // The old provider sends no flag, so clients never probe an unsupported route.
    root?.MavoPhoto?.enableMapCovers?.(provider === 'cloudflare' && covers);
    // An early answer is older than the refresh that used it; the session counts its age from here.
    if (early) Object.defineProperty(properties, 'requestedAt', { value: early.requestedAt });
    return properties;
  }

  function renderPropertyDataStatus(result) {
    if (!root || !root.document || !root.document.body) return;
    const existing = root.document.getElementById(STATUS_ID);
    // A first load or a background-tab pause is not an outage; show no warning.
    if (!result.degraded || result.loading) {
      if (existing) existing.remove();
      return;
    }

    const banner = existing || root.document.createElement('div');
    banner.id = STATUS_ID;
    banner.setAttribute('role', result.source === 'unavailable' ? 'alert' : 'status');
    banner.setAttribute('dir', 'rtl');
    banner.style.cssText = 'position:relative;z-index:1000;padding:11px 18px;text-align:center;font:700 14px/1.5 Heebo,Arial,sans-serif;color:#5b3b00;background:#fff3cd;border-bottom:1px solid #e7bd57;';
    banner.textContent = result.source === 'unavailable'
      ? 'מאגר הנכסים החי אינו זמין כרגע.'
      : 'מאגר הנכסים החי אינו זמין כרגע. מוצגת תמונת מצב שמורה שעשויה להיות לא מעודכנת.';
    if (result.source === 'unavailable' && catalogSession && banner.appendChild) {
      const retry = root.document.createElement('button');
      retry.type = 'button';
      retry.textContent = 'טעינה חוזרת';
      retry.className = 'catalog-retry';
      retry.onclick = async () => {
        retry.disabled = true;
        retry.textContent = 'טוענים נכסים…';
        await catalogSession.refresh();
      };
      banner.appendChild(retry);
    }
    banner.dataset.source = result.source;
    if (!existing) root.document.body.insertBefore(banner, root.document.body.firstChild);
  }

  async function loadMavoProperties(options) {
    const opts = options || {};
    const liveLoader = opts.fetchLive || function () { return fetchPropertiesFromDB(opts); };
    let result;
    try {
      const live = await liveLoader();
      const properties = verifiedPropertyList(live);
      result = { properties, source: catalogProvider(opts), degraded: false, error: null };
      if (Number.isFinite(live.requestedAt)) result.requestedAt = live.requestedAt;
    } catch (error) {
      // Privacy choices may have changed since any snapshot/cache was created.
      // Without current server authorization, never revive old public addresses.
      result = { properties: [], source: 'unavailable', degraded: true, error };
    }
    if (opts.renderStatus !== false) renderPropertyDataStatus(result);
    return result;
  }

  // One page-local display, shared by cards and every map. This bounded freshness
  // window is not an instant revocation guarantee or a signed provider lease.
  function createCatalogSession(options) {
    const opts=options||{},load=opts.load||loadMavoProperties,now=opts.now||Date.now;
    const later=opts.setTimeout||setTimeout,cancel=opts.clearTimeout||clearTimeout;
    const listeners=new Set(),empty=()=>({properties:[],source:'unavailable',degraded:true,error:null});
    // Still nothing verified to show, but no failure has happened yet.
    const waiting=()=>({properties:[],source:'loading',degraded:true,loading:true,error:null});
    let current=waiting(),generation=0,pending=null,renewal,expiry;
    // A failed widget must not block other views, expiry or the next refresh.
    function notify(fn){
      try{fn(current);}catch(error){
        if(root?.reportError)root.reportError(error);
        else root?.console?.error?.(error);
      }
    }
    const publish=value=>{current=value;listeners.forEach(notify);};
    function pause(soft){generation++;pending=null;cancel(renewal);cancel(expiry);publish(soft?waiting():empty());}
    function refresh(){
      if(opts.canLoad&& !opts.canLoad()){pause(!(opts.offline&&opts.offline()));return Promise.resolve(current);}
      if(pending)return pending;
      cancel(renewal);const own=++generation,started=now();
      const finish=value=>{
        if(own!==generation)return current;
        cancel(expiry);
        // An answer requested before this refresh began (the early page-load request) ages from its own request.
        const began=value&&Number.isFinite(value.requestedAt)?Math.min(started,value.requestedAt):started;
        const result=value&&!value.degraded&&Array.isArray(value.properties)&&now()-began<60000?value:empty();
        publish(result);
        if(own!==generation)return current;
        if(!result.degraded)expiry=later(()=>publish(empty()),Math.max(0,60000-(now()-began)));
        renewal=later(()=>refresh(),result.degraded?45000:Math.max(0,45000-(now()-began)));return current;
      };
      // Start synchronously so all subscribers reuse this exact request.
      try{pending=Promise.resolve(load()).then(finish,()=>finish(empty()));}catch{pending=Promise.resolve(finish(empty()));}
      const request=pending;request.finally(()=>{if(own===generation)pending=null;});return request;
    }
    return {get current(){return current;},refresh,pause,subscribe(fn){listeners.add(fn);notify(fn);return ()=>listeners.delete(fn);}};
  }
  let catalogSession;
  function getMavoCatalogSession(){
    if(!catalogSession){
      const offline=()=>root.navigator.onLine===false;
      catalogSession=createCatalogSession({load:()=>loadMavoProperties({renderStatus:false}),canLoad:()=>!root.document.hidden&&!offline(),offline});
      catalogSession.subscribe(renderPropertyDataStatus);
      const resume=()=>{if(!root.document.hidden&&!offline())catalogSession.refresh();else catalogSession.pause(!offline());};
      root.document.addEventListener('visibilitychange',resume);
      root.addEventListener('offline',()=>catalogSession.pause());root.addEventListener('online',resume);
      root.addEventListener('pagehide',()=>catalogSession.pause(true));root.addEventListener('pageshow',event=>{if(event.persisted)resume();});
      resume();
    }
    return catalogSession;
  }

  return {
    MAVO_PUBLIC_SITE_URL: PUBLIC_SITE_URL,
    PUBLIC_PROPERTY_COLUMNS: PUBLIC_PROPERTY_COLUMNS,
    canonicalPropertyId: canonicalPropertyId,
    verifiedPropertyList: verifiedPropertyList,
    mapDbRow: mapDbRow,
    validatePublicProjection: validatePublicProjection,
    fetchPropertiesFromDB: fetchPropertiesFromDB,
    loadMavoProperties: loadMavoProperties,
    createCatalogSession: createCatalogSession,
    getMavoCatalogSession: getMavoCatalogSession,
    renderPropertyDataStatus: renderPropertyDataStatus
  };
});
