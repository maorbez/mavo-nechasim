// HTML for both existing public link formats. Only the existing anonymous
// Office preview may confirm visibility. No CRM fields or private API calls.
const SITE = 'https://mavorealestate.com';
const FORMS = 'https://forms.mavorealestate.com';
const OFFICE = 'https://mavo-office-production.up.railway.app';
const PREFIX = '/public/property-preview/';
const GENERIC = SITE + '/assets/brand/mavo-share-v38.png';
const BADGE = SITE + '/assets/brand/photo-badge-v5.png';
const MEDIA = 'https://media.mavorealestate.com/';
const ID = /^[1-9]\d{0,9}$/;
// Keep the Office preview's immediate human redirect and crawler HTML.
const BOT = /bot|crawl|spider|preview|facebookexternalhit|whatsapp|telegram|slack|discord|linkedin|skype|viber|embedly|iframely|pinterest|vkshare/i;
// A Pages permalink knows the number, never a cached revision or private URL.
const DIRECT_COVER = /^\/share-cover\/([1-9]\d{0,9})\.jpg$/;
const DELIVERY = 'https://mavo-catalog-pilot-20261011.maor-bezalel.workers.dev';
const COVER = /^\/public\/property-preview\/([1-9]\d{0,9})\/cover\/v5-([a-f0-9]{64})\.jpg$/;
const NO_STORE = {'cache-control':'no-store', 'x-content-type-options':'nosniff', 'referrer-policy':'no-referrer'};
const HTML = {...NO_STORE, 'content-type':'text/html; charset=utf-8'};
const escapeHtml = value => String(value).replace(/&/g,'&amp;').replace(/"/g,'&quot;')
  .replace(/'/g,'&#39;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const clean = (value, length) => String(value ?? '').replace(/\s+/g,' ').trim().slice(0,length);

// Same-origin fetch passes through to Pages on a Worker Route. For static
// assets deployments use the ASSETS binding. Never forward user headers.
function asset(env, url) {
  const request = new Request(url, {redirect:'manual'});
  return env.ASSETS ? env.ASSETS.fetch(request) : fetch(request);
}

async function officeAllows(env, id) {
  // Read the existing Office handler at its origin, never recurse through
  // our forms route. Office also checks pending withdrawals and availability.
  const request = new Request(OFFICE + PREFIX + id, {
    headers:{'user-agent':'MAVO-Property-Preview', accept:'text/html'},
    redirect:'manual', cache:'no-store', signal:AbortSignal.timeout(3500)
  });
  const reply = await (env.OFFICE_PREVIEW ? env.OFFICE_PREVIEW.fetch(request) : fetch(request));
  if (reply.status !== 200 || !/^text\/html\b/i.test(reply.headers.get('content-type'))) return false;
  const head = (await reply.text()).split('</head>',1)[0];
  return head.includes('<link rel="canonical" href="' + SITE + '/?prop=' + id + '"') &&
    head.includes('<meta property="og:url" content="' + FORMS + PREFIX + id + '"');
}

// Input comes exclusively from verifiedRow. Do not fall through to a
// different gallery image when a selected cover is missing.
function coverImageFor(p) {
  const manifest = p.media_manifest;
  const item = manifest?.items.find(i => i.id === manifest.cover_media_id);
  const source = manifest
    ? (item.type === 'video' ? item.poster_url : item.url)
    : p.photos.find(url => /\.(jpg|png|webp)$/i.test(url));
  if (!source?.startsWith(MEDIA + 'property-' + p.id + '/')) return null;
  const hash = /-([a-f0-9]{64})\.(jpg|png|webp)$/.exec(source)?.[1];
  return hash && {source, url:SITE + PREFIX + p.id + '/cover/v5-' + hash + '.jpg'};
}

function facts(p, cover, forms) {
  const rent = p.type.endsWith('rent');
  let price = clean(p.price_label,60) || clean(p.price,60) || 'מחיר בתיאום';
  if (/^\d[\d,]*(?:\.\d+)?$/.test(price)) {
    price = '₪ ' + price.replace(/,/g,'').replace(/\B(?=(\d{3})+(?!\d))/g,',');
  }
  if (rent && /\d/.test(price) && !/[א-ת/]/.test(price)) price += ' לחודש';
  const desc = [price, rent ? 'להשכרה' : 'למכירה', clean(p.location,110),
    Number(p.rooms)>0 && p.rooms + ' חדרים', Number(p.sqm)>0 && p.sqm + ' מ״ר'];
  const canonical = SITE + '/?prop=' + p.id;
  const title = clean(p.title,200).replace(/ · ₪\s?[\d,]+$/,'') || 'נכס במבוא נכסים';
  return {title, canonical, url:forms ? FORMS + PREFIX + p.id : canonical,
    description:desc.filter(Boolean).join(' · '), image:cover?.url || GENERIC};
}

const home = {title:'מבוא נכסים', canonical:SITE+'/', url:SITE+'/', image:GENERIC,
  description:'דירות למכירה ולהשכרה בתל אביב ובבת ים'};

function metadata(data) {
  const photo = data.image !== GENERIC;
  const alt = photo ? data.title : 'מבוא נכסים';
  const tags = {
    'og:title':data.title, 'og:description':data.description, 'og:url':data.url,
    'og:image':data.image, 'og:image:type':photo ? 'image/jpeg' : 'image/png',
    'og:image:width':1200, 'og:image:height':photo ? 900 : 630, 'og:image:alt':alt,
    'twitter:title':data.title, 'twitter:description':data.description,
    'twitter:image':data.image, 'twitter:image:alt':alt, description:data.description
  };
  return '<title>' + escapeHtml(data === home ? data.title : data.title + ' | מבוא נכסים') + '</title>\n' +
    '<link rel="canonical" href="' + data.canonical + '" />\n' +
    Object.entries(tags).map(([name,value]) => '<meta ' + (name.startsWith('og:')?'property':'name') +
      '="' + name + '" content="' + escapeHtml(value) + '" />').join('\n');
}

// Replace the static social tags once, before any scripts. Keep the site's
// business JSON-LD and all application code intact.
function renderPropertyOgHtml(html, data) {
  const end = html.indexOf('</head>');
  if (end === -1) return html;
  const head = html.slice(0,end)
    .replace(/<link\s+rel="canonical"[^>]*>/gi,'')
    .replace(/<meta\s+(?:property|name)="(?:og:(?:title|url|description|image(?::[^"]+)?)|twitter:(?:title|description|image(?::alt)?)|description)"[^>]*>/gi,'')
    .replace(/<title>[\s\S]*?<\/title>/i, () => metadata(data));
  return head + html.slice(end);
}

function previewPage(data) {
  return '<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8">' +
    '<meta property="og:type" content="website"><meta property="og:site_name" content="מבוא נכסים">' +
    '<meta name="twitter:card" content="summary_large_image">' + metadata(data) +
    '<meta http-equiv="refresh" content="1;url=' + data.canonical + '"></head>' +
    '<body><a href="' + data.canonical + '">' + escapeHtml(data.title) + '</a></body></html>';
}

async function brandedCover(env, body) {
  const badge = await asset(env, BADGE);
  if (badge.status !== 200 || badge.headers.get('content-type') !== 'image/png') throw Error('missing_badge');
  // At 1200 x 900, public-photo.js V5 geometry is 24% wide, 2.5% inset.
  const mark = env.IMAGES.input(badge.body).transform({width:288, height:288});
  const output = await env.IMAGES.input(body).transform({width:1200, height:900, fit:'cover'})
    .draw(mark, {top:23, left:23}).output({format:'image/jpeg', quality:85});
  const image = output.response();
  if (!image.ok || !image.body || image.headers.get('content-type') !== 'image/jpeg') throw Error('bad_cover');
  return image.body;
}

async function coverResponse(request, env, url, listing, readMedia) {
  const direct = url.origin === DELIVERY && DIRECT_COVER.exec(url.pathname);
  const match = direct || COVER.exec(url.pathname);

  const denied = () => new Response(null, {status:404, headers:NO_STORE});
  if (!match || url.search || (!direct && request.headers.has('range'))) return denied();
  const id = Number(match[1]);
  const selected = async () => {
    const row = await listing(id);
    const cover = row && coverImageFor(row);
    return direct || cover?.url === url.href ? cover : null;
  };
  const cover = await selected();
  if (!cover || !await officeAllows(env,id)) return denied();
  const method = request.method;
  let body;
  // A static permalink may be fetched only once by a messaging client.
  // Return the complete transformed JPEG even for a browser's range probe.
  for (let attempt=0; ; attempt++) {
    try {
      if (!env.IMAGES) throw Error('renderer_unavailable');
      const raw = await readMedia(cover.source, method);
      if (!raw.ok) throw Error('missing_cover');
      body = method === 'HEAD' ? null : await brandedCover(env, raw.body);
      break;
    } catch {
      if (direct && attempt === 0 && env.IMAGES && method === 'GET'
          && (await selected())?.source === cover.source && await officeAllows(env,id)) continue;
      return new Response(null, {status:302, headers:{...NO_STORE, location:GENERIC}});
    }
  }
  // An old cover may remain in the gallery. Check the selected cover again
  // after rendering, not just whether the original is still public.
  if (!await officeAllows(env,id) || (await selected())?.source !== cover.source) {
    await body?.cancel().catch(()=>{});
    return denied();
  }
  return new Response(body, {headers:{...NO_STORE, 'content-type':'image/jpeg'}});
}

export async function propertyPreview(request, env, url, listing, readMedia) {
  if (url.origin === DELIVERY && url.pathname.startsWith('/share-cover/')) {
    if (!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405,headers:NO_STORE});
    try { return await coverResponse(request,env,url,listing,readMedia); }
    catch { return new Response(null,{status:404,headers:NO_STORE}); }
  }
  const forms = url.origin === FORMS;
  const site = url.origin === SITE || url.origin === 'https://www.mavorealestate.com';
  const permalink = site && /^\/property\/([1-9]\d{0,9})\/?$/.exec(url.pathname);
  const page = site && (url.pathname === '/' || url.pathname === '/index.html');
  if (!site && !forms) return null;
  const preview = url.pathname.startsWith(PREFIX) || url.pathname === PREFIX.slice(0,-1);
  // A route covering the whole Pages host must leave normal assets and
  // other pages at their origin, and never expose the publisher API.
  if (!page && !permalink && !preview) {
    if (site && ['GET','HEAD'].includes(request.method)) return env.ASSETS ? env.ASSETS.fetch(request) : fetch(request);
    return new Response(null,{status:404,headers:NO_STORE});
  }
  if (!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405,headers:NO_STORE});
  if (site && preview) {
    try { return await coverResponse(request,env,url,listing,readMedia); }
    catch { return new Response(null,{status:404,headers:NO_STORE}); }
  }
  const values = url.searchParams.getAll('prop');
  const number = permalink ? permalink[1] : forms ? (!url.search && url.pathname.slice(PREFIX.length)) : (values.length === 1 && values[0]);
  const head = request.method === 'HEAD';
  const index = page ? await asset(env, SITE + '/') : null;
  if (page && !values.length) return head ? new Response(null,index) : index;
  let data = home;
  if (typeof number === 'string' && ID.test(number)) {
    try {
      const id = Number(number);
      const p = await listing(id);
      if (p) {
        let cover = coverImageFor(p);
        try {
          if (cover && (!env.IMAGES || !(await readMedia(cover.source,'HEAD')).ok)) cover = null;
        } catch { cover = null; }
        // Read the Office decision after storage, then check the exact
        // projection again before returning any property fields.
        if (await officeAllows(env,id) && await listing(id,p)) data = facts(p,cover,forms);
      }
    } catch { /* Unverified, hidden or unavailable: return only the public brand. */ }
  }
  if (permalink) {
    // Keep the existing viewer and the old sold/rented status dialog intact.
    const canonical = SITE + '/?prop=' + number;
    const share = data === home ? {...home, canonical} :
      {...data, url:SITE+'/property/'+number+'/'};
    return new Response(head ? null : previewPage(share),{headers:{...HTML,'x-robots-tag':'noindex, noarchive'}});
  }
  if (forms) {
    const ua = request.headers.get('user-agent') || '';
    if (data !== home && /^Mozilla\//.test(ua) && !BOT.test(ua)) {
      return new Response(null,{status:302,headers:{...NO_STORE,location:data.canonical}});
    }
    return new Response(head ? null : previewPage(data),{headers:{...HTML,'x-robots-tag':'noindex, noarchive'}});
  }
  if (index.status !== 200 || !/^text\/html\b/i.test(index.headers.get('content-type'))) {
    return head ? new Response(null,index) : index;
  }
  const headers = new Headers(index.headers);
  for (const name of ['etag','last-modified','content-length','content-encoding','accept-ranges','expires']) headers.delete(name);
  for (const [key,value] of Object.entries(HTML)) headers.set(key,value);
  const content = head ? null : data === home ? index.body : renderPropertyOgHtml(await index.text(),data);
  return new Response(content,{headers});
}
