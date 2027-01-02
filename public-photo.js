/* Public presentation only: never writes back to Office or the media provider. */
(function (root) {
  'use strict';
  const doc = root.document;
  const enabled = !/^\/office(?:\/|$)/.test(root.location.pathname);
  const states = new WeakMap();
  const protectedElements = new WeakSet();
  let artworkPromise;
  let mapCovers = false;
  const previews = new Map();
  let fallbacksPromise;
  // Branded photos already drawn on this page, so reopening a property or a gallery photo is instant.
  const rendered = new Map();
  const RENDERED_LIMIT = 48;
  const MAX_SIDE = 1600;
  // Share recent downloads across views without retaining an entire decoded gallery.
  const sources = new Map();
  const pixelBudget = root.innerWidth <= 768 ? 6000000 : 12000000;
  function trimSources() {
    let pixels = 0;
    for (const [url, source] of [...sources].reverse()) {
      pixels += source.pixels || 0;
      if (pixels > pixelBudget && source.pixels) sources.delete(url);
    }
  }
  // Cards and thumbnails are drawn at the size they are shown, in steps of this many pixels.
  const SIZE_STEP = 160;
  // A few photos at a time, so the ones on screen finish first instead of all finishing late.
  const MAX_ACTIVE = root.navigator?.connection?.saveData || /2g/.test(root.navigator?.connection?.effectiveType) ? 3 : 6;
  const waiting = [];
  let active = 0;

  function geometry(width, height) {
    return {
      side: Math.min(Math.max(40, Math.round(width * .24)), Math.round(Math.min(width, height) * .32)),
      margin: Math.max(8, Math.round(Math.min(width, height) * .025))
    };
  }

  function load(url, priority, preview = false) {
    return new Promise((resolve, reject) => {
      const source = new root.Image();
      source.crossOrigin = 'anonymous';
      source.referrerPolicy = 'no-referrer';
      if (priority) source.fetchPriority = priority;
      const timer = root.setTimeout?.(() => {
        source.removeAttribute?.('src');
        reject(new Error('Public photo timeout'));
      }, 12000);
      source.onload = () => { root.clearTimeout?.(timer); resolve(source); };
      source.onerror = () => { root.clearTimeout?.(timer); reject(new Error('Public photo unavailable')); };
      const src = root.MavoMedia?.deliveryUrl ? root.MavoMedia.deliveryUrl(url) : url;
      if (preview) {
        const delivery = new URL(src);
        delivery.pathname = '/map-cover' + delivery.pathname;
        source.src = delivery.href;
      } else source.src = src;
    });
  }

  function artwork(priority) {
    if (!artworkPromise) {
      artworkPromise = load('/assets/brand/photo-badge-v5.png', priority).catch(error => {
        artworkPromise = null;
        throw error;
      });
    }
    return artworkPromise;
  }

  // A property deep link needs the badge for its first photo. Start before the
  // thumbnail strip can occupy the available connections.
  if (enabled && /(?:^|[?&])prop=[1-9]\d*(?:&|$)/.test(root.location.search || '')
      && !doc.hidden && root.navigator?.onLine !== false) artwork('high').catch(() => {});

  async function publicSource(url, priority) {
    try {
      return await load(url, priority);
    } catch (error) {
      // A gated R2 failure is authoritative; never revive a local legacy copy.
      if (url.startsWith('https://media.mavorealestate.com/')) throw error;
      // Some legacy public hosts forbid canvas CORS. Only verified, prebuilt
      // public derivatives may replace them; never proxy Office/private media.
      if (!root.crypto?.subtle || !root.fetch) throw error;
      const digest = await root.crypto.subtle.digest('SHA-256', new root.TextEncoder().encode(url));
      const key = Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('');
      if (!fallbacksPromise) {
        fallbacksPromise = root.fetch('/public-photo-fallbacks.json', { credentials: 'omit', cache: 'no-store' })
          .then(response => { if (!response.ok) throw error; return response.json(); })
          .catch(failure => { fallbacksPromise = null; throw failure; });
      }
      const path = (await fallbacksPromise)[key];
      if (typeof path !== 'string' || !/^\/assets\/property-photos\/v5\/[a-f0-9]{64}\.webp$/.test(path)) throw error;
      return load(path, priority);
    }
  }

  function source(url, priority) {
    let pending = sources.get(url);
    if (pending) sources.delete(url);
    else {
      pending = publicSource(url, priority).then(async image => {
        // Decode away from the main thread so drawing does not stall scrolling.
        try { await image.decode?.(); } catch (_) {}
        pending.pixels = image.naturalWidth * image.naturalHeight;
        trimSources();
        return image;
      });
      pending.catch(() => { if (sources.get(url) === pending) sources.delete(url); });
    }
    sources.set(url, pending);

    return pending;
  }

  async function mapSource(url, priority, thumbnailOnly) {
    if (thumbnailOnly && (!mapCovers || !url.startsWith('https://media.mavorealestate.com/'))) {
      throw new Error('No protected map thumbnail');
    }
    // Prefer a cover already being downloaded by a card or the full gallery.
    if (!sources.has(url) && mapCovers && url.startsWith('https://media.mavorealestate.com/')) {
      let preview = previews.get(url);
      if (!preview) {
        preview = load(url, priority || 'low', true);
        previews.set(url, preview);
        const clear = () => previews.delete(url);
        preview.then(clear, clear);
      }
      // Fall back for this file only. The catalog response controls whether
      // other photos support thumbnails, including during a service rollback.
      return thumbnailOnly ? preview : preview.catch(() => source(url, priority));
    }
    return source(url, priority);
  }

  function pump() {
    while (active < MAX_ACTIVE && waiting.length) {
      // Recheck positions after scrolling or replacing the results.
      const visible = waiting.findIndex(job => job.visible());
      waiting.splice(Math.max(0, visible), 1)[0].begin();
    }
  }

  // side: longest edge to draw. urgent: a photo the visitor asked for now skips the line.
  function render(url, side = MAX_SIDE, urgent = false, consumer = null, cover = false) {
    let sizes = rendered.get(url);
    if (sizes) rendered.delete(url);
    else sizes = new Map();
    rendered.set(url, sizes);
    while (rendered.size > RENDERED_LIMIT) rendered.delete(rendered.keys().next().value);
    let entry;
    for (const [size, known] of sizes) if (size >= side) { entry = known; break; }
    if (!entry) {
      let started = false, begin;
      const consumers = new Set();
      const live = state => !state || (!state.cancelled && state.element.isConnected !== false);
      const promise = new Promise((resolve, reject) => {
        begin = () => {
          if (started) return;
          started = true;
          const needed = [...consumers].some(live);
          consumers.clear();
          if (!needed) {
            sizes.delete(side);
            reject(new Error('Photo no longer needed'));
            return;
          }
          active++;
          draw(url, side, entry.highPriority ? 'high' : undefined, cover).then(resolve, reject).finally(() => { active--; pump(); });
        };
      });
      entry = { promise, begin, highPriority: urgent,
        add(state) { if (!started) consumers.add(state); },
        visible() {
          return [...consumers].some(state => {
            if (!state || !live(state)) return false;
            const box = state.element.getBoundingClientRect?.();
            return box && box.bottom > 0 && box.top < root.innerHeight && box.right > 0 && box.left < root.innerWidth;
          });
        }
      };
      promise.catch(() => { if (sizes.get(side) === entry) sizes.delete(side); });
      sizes.set(side, entry);
      waiting.push(entry);
    }
    entry.add(consumer);
    if (urgent) {
      entry.highPriority = true;
      const index = waiting.indexOf(entry);
      if (index !== -1) waiting.splice(index, 1);
      entry.begin();
    }
    pump();
    return entry.promise;
  }

  // The size an element needs on this screen. Unknown layout keeps the full gallery size.
  function fitted(element) {
    const box = element.clientWidth ? element : element.parentElement;
    const shown = Math.max(box?.clientWidth || 0, box?.clientHeight || 0);
    if (!shown) return MAX_SIDE;
    const density = Math.min(root.devicePixelRatio || 1, 2);
    return Math.min(MAX_SIDE, Math.max(SIZE_STEP, Math.ceil(shown * density / SIZE_STEP) * SIZE_STEP));
  }

  async function draw(url, side, priority, cover) {
    const [photo, badge] = await Promise.all([cover ? mapSource(url, priority, cover === 'thumbnail') : source(url, priority), artwork(priority)]);
    const canvas = doc.createElement('canvas');
    const scale = Math.min(1, side / Math.max(photo.naturalWidth || 1, photo.naturalHeight || 1));
    canvas.width = Math.round(photo.naturalWidth * scale);
    canvas.height = Math.round(photo.naturalHeight * scale);
    const context = canvas.getContext('2d');
    if (!context || !photo.naturalWidth || !photo.naturalHeight) throw new Error('Public photo unavailable');
    context.imageSmoothingQuality = 'high';
    context.drawImage(photo, 0, 0, canvas.width, canvas.height);
    const { side: badgeSide, margin } = geometry(canvas.width, canvas.height);
    context.drawImage(badge, margin, margin, badgeSide, badgeSide);
    try {
      return await new Promise((resolve, reject) => {
        canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Public photo unavailable')), 'image/jpeg', side < MAX_SIDE ? 0.86 : 0.9);
      });
    } finally {
      canvas.width = canvas.height = 1;
    }
  }

  function protect(element) {
    element.dataset.mavoPhoto = 'loading';
    element.draggable = false;
    if (protectedElements.has(element)) return;
    protectedElements.add(element);
    for (const type of ['contextmenu', 'dragstart', 'copy']) {
      element.addEventListener(type, event => event.preventDefault());
    }
  }

  function dispose(element) {
    const previous = states.get(element);
    if (!previous) return;
    previous.cancelled = true;
    if (previous.observer) previous.observer.disconnect();
    if (previous.blobUrl) root.URL.revokeObjectURL(previous.blobUrl);
    delete element.dataset.mavoSourceUrl;
    states.delete(element);
  }

  function assign(element, url, kind, options) {
    if (!enabled) {
      if (kind === 'background') element.style.backgroundImage = 'url(' + JSON.stringify(url) + ')';
      else element[kind] = url;
      return;
    }
    dispose(element);
    protect(element);
    element.dataset.mavoSourceUrl = url;
    if (kind === 'background') element.style.backgroundImage = 'none';
    else element.removeAttribute(kind);
    const state = { element, cancelled: false, blobUrl: null, observer: null, start: null };
    states.set(element, state);
    let started = false;
    const start = state.start = async (urgent = false) => {
      if (started) return;
      started = true;
      if (state.observer) state.observer.disconnect();
      try {
        // Cards, list photos and thumbnails are drawn at the size shown; the gallery stays full size.
        const mapPhoto = options?.fit && element.closest?.('.mavo-area-photo,.mavo-map-preview-photo,.mavo-pin-photo');
        const side = kind === 'background' || options?.fit ? fitted(element) : MAX_SIDE;
        const cover = options?.thumbnailOnly ? 'thumbnail' : mapCovers && (Boolean(mapPhoto) || (kind === 'background' && side <= 384)
          || (options?.fit && side <= 320));
        // A reduced preview must never satisfy a later full-gallery request.
        const size = cover ? 384 : side;
        const requested = urgent || Boolean(element.closest?.('.mavo-map-preview-photo'));
        const blob = await render(url, size, kind === 'src' && (requested || element.loading !== 'lazy'), state, cover);
        if (state.cancelled || states.get(element) !== state) return;
        state.blobUrl = root.URL.createObjectURL(blob);
        element.dataset.mavoPhoto = 'ready';
        if (kind === 'background') element.style.backgroundImage = 'url("' + state.blobUrl + '")';
        else {
          // The download is complete. Don't make Safari lazy-load a local blob a second time.
          if (kind === 'src') element.loading = 'eager';
          element[kind] = state.blobUrl;
        }
      } catch (_) {
        if (state.cancelled || states.get(element) !== state) return;
        element.dataset.mavoPhoto = 'unavailable';
        // Use existing image fallback/notice handlers. Never fall back to an unbranded image.
        if (kind === 'src') element.dispatchEvent(new root.Event('error'));
      }
    };
    if ((element.loading === 'lazy' || kind === 'background') && root.IntersectionObserver) {
      state.observer = new root.IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) start();
      }, { rootMargin: options?.thumbnailOnly ? '0px' : kind === 'background' ? '0px 60px'
          : element.closest?.('.mavo-card-photo') ? (MAX_ACTIVE === 3 ? '0px' : root.innerWidth <= 600 && !root.scrollY ? '32px 0px' : '240px 0px') : '1200px 200px' });
      state.observer.observe(element);
    } else start();
  }

  // Sliding gallery: the shown photo follows the finger, slides out, and the next one slides in.
  // step(+1 forward / -1 back) swaps the photo; current() returns the node now on screen.
  // Pinch and vertical scrolling pass through, and the click after a swipe is swallowed.
  // Returns go(dir) so arrow buttons slide the same way.
  function swipe(host, step, current = () => host.firstElementChild) {
    const still = root.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let start = null, node = null, dragging = false, swiped = false, busy = false;
    const place = (el, x, ms, faded) => {
      if (!el?.style) return;
      el.style.transition = ms ? `transform ${ms}ms ease-out, opacity ${ms}ms ease-out` : 'none';
      el.style.transform = x ? `translateX(${x}px)` : '';
      el.style.opacity = faded ? '0' : '';
    };
    const rtl = () => root.getComputedStyle(host).direction === 'rtl';
    // Forward moves toward the reading direction, so in RTL the photo leaves to the right.
    function go(dir, from = current()) {
      if (busy) return;
      if (still || !from?.style) { step(dir); return; }
      busy = true;
      const out = ((dir > 0) === rtl() ? 1 : -1) * (host.clientWidth || 320);
      place(from, out, 160, true);
      root.setTimeout(() => {
        place(from, 0, 0);
        step(dir);
        const next = current();
        place(next, -out * .35, 0, true);
        next?.getBoundingClientRect?.();
        place(next, 0, 220);
        busy = false;
      }, 160);
    }
    host.addEventListener('touchstart', e => {
      start = e.touches.length === 1 && !busy ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
      node = start && current(); dragging = false;
    }, { passive: true });
    host.addEventListener('touchmove', e => {
      if (!start) return;
      if (e.touches.length > 1) { place(node, 0, 150); start = null; return; }
      const dx = e.touches[0].clientX - start.x, dy = e.touches[0].clientY - start.y;
      if (!dragging && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.5) dragging = true;
      if (dragging && !still) place(node, dx, 0);
    }, { passive: true });
    host.addEventListener('touchend', e => {
      if (!start) return;
      const dx = e.changedTouches[0].clientX - start.x, dy = e.changedTouches[0].clientY - start.y;
      start = null;
      if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.5) { place(node, 0, 180); return; }
      swiped = true; root.setTimeout(() => { swiped = false; }, 400);
      go((dx > 0) === rtl() ? 1 : -1, node);
    });
    host.addEventListener('touchcancel', () => { if (start) place(node, 0, 150); start = null; });
    host.addEventListener('click', e => { if (swiped) { e.stopPropagation(); e.preventDefault(); } }, true);
    return go;
  }

  if (enabled && root.MutationObserver) {
    new root.MutationObserver(records => {
      for (const record of records) for (const node of record.removedNodes) {
        if (node.nodeType !== 1 || node.isConnected) continue;
        dispose(node);
        node.querySelectorAll('[data-mavo-photo]').forEach(dispose);
      }
    }).observe(doc.documentElement, { childList: true, subtree: true });
  }
  root.MavoPhoto = {
    canShowThumbnail: url => mapCovers && url.startsWith('https://media.mavorealestate.com/'),
    enableMapCovers: enabled => { mapCovers = enabled === true; },
    // options.fit draws at the size shown instead of the full gallery size.
    setSource: (image, url, options) => assign(image, url, 'src', options),
    setBackground: (element, url) => assign(element, url, 'background'),
    setPoster: (video, url) => assign(video, url, 'poster'),
    // Warm the cache for a photo the visitor is likely to open next.
    prefetch: url => { if (enabled && url && MAX_ACTIVE > 3 && !doc.hidden) render(url).catch(() => {}); },
    // Start a waiting (lazy) photo now, before it comes near the screen.
    warm: (element, urgent = false) => { states.get(element)?.start?.(urgent); },
    // Only the lead photo of a visible group. Use the normal branded render and the
    // same size cache that the tooltip or the sheet will request, never a full gallery render.
    prepareCover(url, marker) {
      if (!enabled || !url || !marker.isConnected || doc.hidden) return;
      const size = mapCovers ? 384 : (root.devicePixelRatio > 1 ? 640 : 320);
      render(url, size, false, {element:marker}, mapCovers).catch(() => {});
    },
    swipe,
    dispose,
    geometry
  };
})(window);
