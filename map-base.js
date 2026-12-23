/* Shared keyless basemap; Leaflet retains property markers and controls. */
(function () {
  'use strict';
  function wheelZoomDelta(event, height) {
    const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1);
    // Browser trackpad pinch arrives as ctrl+wheel; fine pixel scrolling needs its own gain.
    const divisor = event.ctrlKey ? 30 : event.deltaMode === 0 && Math.abs(event.deltaY) < 40 ? 120 : 550;
    return Math.max(-0.55, Math.min(0.55, pixels / divisor));
  }
  function isMapNightTime(date = new Date()) {
    const hour = date.getHours();
    return hour < 6 || hour >= 19;
  }
  function shouldHandleWheelZoom(event, inFullView) {
    return Boolean(inFullView || event.ctrlKey || event.metaKey);
  }
  if (window.maplibregl) {
    const rtl = maplibregl.setRTLTextPlugin(new URL('assets/maps/rtl-text.js', document.baseURI).href, true);
    rtl?.catch?.(() => {});
  }
  // MapLibre 5 exposes a transform snapshot; use its public camera API.
  if (L.MaplibreGL) L.MaplibreGL.include({
    _transformGL: function (gl) {
      const center = this._map.getCenter();
      gl.jumpTo({center:[center.lng, center.lat], zoom:this._map.getZoom()-1, animate:false});
    },
    _pinchZoom: function () {
      if (!this._map || !this._glMap) return;
      this._offset = this._map.containerPointToLayerPoint([0, 0]);
      const offset = this._map.getSize().multiplyBy(this.options.padding);
      L.DomUtil.setPosition(this._container, this._roundPoint(this._offset.subtract(offset)));
      this._transformGL(this._glMap);
    }
  });
  window.createMavoMapPreview = function (property, count = 1) {
    const card = document.createElement('div');
    card.className = 'mavo-map-preview'; card.dir = 'rtl';
    const photo = document.createElement('div'); photo.className = 'mavo-map-preview-photo';
    const placeholder = document.createElement('span'); placeholder.textContent = 'מבוא נכסים';
    photo.appendChild(placeholder);
    const selection = window.MavoMedia.resolve(property);
    if (selection.mode !== 'legacy') {
      window.MavoMedia.mountStill(photo, selection, {alt:property.title || 'תמונת הנכס'});
      if (selection.cover?.type === 'video') {
        const badge = document.createElement('span'); badge.className = 'prop-video-badge'; badge.textContent = '▶ סרטון'; photo.appendChild(badge);
      }
    } else {
    const safeMedia = (property.photos || []).filter(value => {
      if (typeof value !== 'string') return false;
      try { return /^https?:$/.test(new URL(value, document.baseURI).protocol); } catch { return false; }
    });
    const videoPattern = /\.(mp4|webm|mov)(?:[?#]|$)|youtube\.com|youtu\.be|vimeo\.com/i;
    const url = safeMedia.find(value => videoPattern.test(value)) || safeMedia[0];
    if (url) {
      let media;
      const youtube = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([\w-]{11})/);
      const vimeo = url.match(/vimeo\.com\/(\d+)/);
      if (youtube || vimeo) {
        media = document.createElement('iframe'); media.title = 'סרטון הנכס';
        media.src = youtube ? 'https://www.youtube.com/embed/'+youtube[1]+'?autoplay=1&mute=1&playsinline=1' : 'https://player.vimeo.com/video/'+vimeo[1]+'?autoplay=1&muted=1';
        media.allow = 'autoplay; encrypted-media'; media.tabIndex = -1;
      } else if (videoPattern.test(url)) {
        media = document.createElement('video'); media.src = url;
        media.muted = true; media.autoplay = true; media.loop = true; media.playsInline = true; media.preload = 'metadata';
      } else {
        media = document.createElement('img'); media.alt = property.title || 'תמונת הנכס'; media.decoding = 'async'; media.loading = 'lazy';
      }
      media.onerror = function () {
        media.remove();
        const fallback = safeMedia.find(value => !videoPattern.test(value));
        if (videoPattern.test(url) && fallback) {
          const image = document.createElement('img'); image.alt = property.title || 'תמונת הנכס';
          image.loading = 'lazy'; image.onerror = () => image.remove(); photo.appendChild(image); window.MavoPhoto.setSource(image, fallback, {fit:true});
        }
      };
      photo.appendChild(media);
      if (media.tagName === 'IMG') window.MavoPhoto.setSource(media, url, {fit:true});
    }
    }
    const body = document.createElement('div'); body.className = 'mavo-map-preview-body';
    const price = document.createElement('strong'); price.textContent = property.priceLabel || (property.price ? '₪ ' + property.price : 'מחיר בתיאום');
    const title = document.createElement('div'); title.className = 'mavo-map-preview-title'; title.textContent = property.title || property.location || 'נכס';
    const facts = document.createElement('div'); facts.className = 'mavo-map-preview-facts';
    facts.textContent = [property.rooms ? property.rooms + ' חדרים' : '', property.sqm ? property.sqm + ' מ״ר' : '', MavoCatalog.locationLabel(property)].filter(Boolean).join(' · ');
    const hint = document.createElement('small'); hint.textContent = count > 1 ? 'ועוד ' + (count - 1) + ' נכסים באותו מיקום · לחצו לצפייה' : 'לחצו לפרטי הנכס';
    const perks = MavoCatalog.amenityRow(property);
    body.append(price, title, facts);
    if (perks) body.append(perks);
    body.append(hint); card.append(photo, body); return card;
  };
  // A modal viewport also works on phones without the browser fullscreen API.
  // Move the existing map and credits together, preserving its zoom and selection.
  function installMapView(map, container, footer) {
    if (!window.HTMLDialogElement?.prototype.showModal) return;
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'mavo-expand-map';
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/></svg>מסך מלא';
    const legend = container.parentElement.querySelector('.map-kind-legend');
    const filters = container.parentElement.querySelector('.map-amenities');
    if (legend) legend.append(trigger);
    else container.before(trigger);
    const view = document.createElement('dialog');
    view.dir = 'rtl';
    view.className = 'mavo-map-view';
    view.setAttribute('aria-label', 'מפת נכסים במסך מלא');
    view.innerHTML = '<div class="mavo-view-bar"><strong tabindex="-1" autofocus>מפת נכסים</strong><button type="button">חזרה לאתר ×</button></div>';
    const spacer = document.createElement('div');
    const resize = () => map.invalidateSize({animate:false});
    function exit() {
      if (!spacer.isConnected) return;
      if (view.open) view.close();
      spacer.replaceWith(container);
      if (filters) legend.before(filters);
      if (footer) container.after(footer);
      view.remove();
      resize();
      const refit = map._mavoFitOnReturn;
      delete map._mavoFitOnReturn;
      refit?.();
      trigger.focus({preventScroll:true});
    }
    trigger.onclick = () => {
      map.closePopup();
      spacer.style.height = container.offsetHeight + (footer?.offsetHeight || 0) + (filters?.offsetHeight || 0) + 'px';
      container.before(spacer);
      document.body.append(view);
      if (filters) view.append(filters);
      view.append(container);
      if (footer) view.append(footer);
      view.showModal();
      map._mavoSetMapUnlocked?.(false);
      map.dragging.enable();
      container.classList.remove('mavo-map-touch-hint');
      resize();
    };
    view.querySelector('button').onclick = exit;
    view.oncancel = event => { event.preventDefault(); exit(); };
    map._mavoExitView = exit;
    map.on('unload', () => { trigger.remove(); view.remove(); });
  }

  window.addMavoBasemap = function (map) {
    map.setMinZoom(2);
    map.setMaxZoom(19);
    const container = map.getContainer();
    const attribution = '<a href="https://openfreemap.org/">OpenFreeMap</a> © <a href="https://openmaptiles.org/">OpenMapTiles</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
    const listings = ['mainMap','hoodMap'].includes(container.id);
    const regionMap = Boolean(container.classList?.contains?.('mavo-region-map'));
    const styledMap = listings || regionMap;
    let currentNight = styledMap && isMapNightTime();
    if (styledMap) container.classList.toggle('mavo-map-night', currentNight);
    if (typeof L.maplibreGL === 'function') {
      try {
        const style = () => styledMap
          ? 'assets/maps/mavo-listings-' + (currentNight ? 'night' : 'day') + '.json'
          : 'assets/maps/mavo-light.json';
        const layer = L.maplibreGL({style: style(), attribution, interactive: false, updateInterval: 16}).addTo(map);
        if (styledMap) {
          const syncTheme = () => {
            const nextNight = isMapNightTime();
            if (nextNight === currentNight) return;
            currentNight = nextNight;
            container.classList.toggle('mavo-map-night', currentNight);
            layer.getMaplibreMap()?.setStyle(style());
            if (typeof CustomEvent === 'function' && container.dispatchEvent) {
              container.dispatchEvent(new CustomEvent('mavo-theme-change', {detail: {night: currentNight}}));
            }
          };
          const timer = window.setInterval(syncTheme, 60000);
          map.on('unload', () => window.clearInterval(timer));
        }
        map._mavoBasemap = layer;
        container.classList.add('mavo-vector-map');
      } catch (error) {
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {attribution:'© OpenStreetMap contributors', maxZoom:19}).addTo(map);
      }
    }
    let footer;
    if (map.attributionControl) {
      map.attributionControl.setPrefix(false);
      const credits = map.attributionControl.getContainer();
      footer = document.createElement('div');
      footer.className = 'mavo-map-attribution';
      footer.innerHTML = credits.innerHTML;
      container.insertAdjacentElement('afterend', footer);
      map.removeControl(map.attributionControl);
    }
    if (container.id === 'mainMap' || container.id === 'hoodMap') {
      installMapView(map, container, footer);
    }
    // Mobile lock/unlock control: locked by default so one-finger scroll never traps the page,
    // unlocked on tap for full single-finger pan + two-finger zoom strictly inside the map.
    let lockControl, lockButton;
    const lockIcons = {
      locked: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>',
      unlocked: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
    };
    const setMapUnlocked = function (unlocked) {
      container.classList.toggle('mavo-map-unlocked', unlocked);
      if (unlocked) {
        container.classList.remove('mavo-map-touch-hint');
        map.dragging.enable();
      }
      if (lockButton) {
        lockButton.setAttribute('aria-pressed', String(unlocked));
        lockButton.innerHTML = (unlocked ? lockIcons.unlocked : lockIcons.locked) + (unlocked ? 'נעל מפה' : 'הזזת מפה');
      }
    };
    map._mavoSetMapUnlocked = setMapUnlocked;
    if (listings && typeof L.control === 'function') {
      lockControl = L.control({position: 'bottomright'});
      lockControl.onAdd = function () {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'mavo-map-lock';
        btn.dir = 'rtl';
        btn.setAttribute('aria-pressed', 'false');
        btn.innerHTML = lockIcons.locked + 'הזזת מפה';
        if (L.DomEvent?.disableClickPropagation) L.DomEvent.disableClickPropagation(btn);
        btn.onclick = () => setMapUnlocked(!container.classList.contains('mavo-map-unlocked'));
        lockButton = btn;
        return btn;
      };
      lockControl.addTo(map);
    }
    const isInteractive = () => Boolean(container.closest?.('.mavo-map-view') || container.closest?.('.mavo-region-drawer') || container.classList.contains('mavo-map-unlocked'));
    const relockOutside = function (event) {
      if (!container.classList.contains('mavo-map-unlocked')) return;
      if (event.target && container.contains?.(event.target)) return;
      setMapUnlocked(false);
    };
    document.addEventListener?.('touchstart', relockOutside, {passive:true, capture:true});
    document.addEventListener?.('pointerdown', relockOutside, {passive:true, capture:true});

    // Block iOS Safari native page pinch-zoom over the map so pinch always stays inside the map.
    const preventPageZoom = function (event) {
      if (event.cancelable) event.preventDefault();
    };
    container.addEventListener('gesturestart', preventPageZoom, {passive:false});
    container.addEventListener('gesturechange', preventPageZoom, {passive:false});

    const onTouchStart = function (event) {
      if (isInteractive()) {
        if (event.touches.length >= 2 && event.cancelable) event.preventDefault();
        return;
      }
      map.dragging.disable();
      if (event.touches.length >= 2) {
        container.classList.remove('mavo-map-touch-hint');
        if (event.cancelable) event.preventDefault();
      } else {
        container.classList.toggle('mavo-map-touch-hint', event.touches.length === 1);
      }
    };
    const onTouchMove = function (event) {
      if (isInteractive()) {
        if (event.touches.length >= 2 && event.cancelable) event.preventDefault();
        return;
      }
      if (event.touches.length >= 2 && event.cancelable) {
        event.preventDefault();
      }
    };
    const finish = function (event) {
      const remaining = event.touches ? event.touches.length : 0;
      if (!remaining) {
        container.classList.remove('mavo-map-touch-hint');
        map.dragging.enable();
      }
    };
    container.addEventListener('touchstart', onTouchStart, {passive:false, capture:true});
    container.addEventListener('touchmove', onTouchMove, {passive:false, capture:true});
    window.addEventListener('touchend', finish, {passive:true});
    window.addEventListener('touchcancel', finish, {passive:true});
    container.dataset.touchHint = 'לחצו ״הזזת מפה״ להזזה וזום';
    // Interpolate wheel input each animation frame rather than whole zoom jumps.
    map.options.zoomSnap = 0;
    map.options.zoomDelta = 1;
    map.scrollWheelZoom.disable();
    let frame = 0, targetZoom = map.getZoom(), anchor;
    const cancelWheel = function () {
      cancelAnimationFrame(frame); frame = 0; targetZoom = map.getZoom();
    };
    map.on('dragstart', cancelWheel);
    container.addEventListener('touchstart', cancelWheel, {passive:true});
    container.addEventListener('wheel', function (event) {
      if (event.defaultPrevented || !event.deltaY) return;
      // Leave normal page scrolling uninterrupted over embedded maps; zoom on pinch, Ctrl/Cmd+wheel, or fullscreen.
      if (!shouldHandleWheelZoom(event, isInteractive())) return;
      event.preventDefault();
      if (!frame) targetZoom = map.getZoom();
      targetZoom = Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), targetZoom - wheelZoomDelta(event, container.clientHeight)));
      anchor = map.mouseEventToContainerPoint(event);
      if (frame) return;
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      let previous = performance.now();
      const step = function (now) {
        const current = map.getZoom(), difference = targetZoom - current;
        const fraction = reduced ? 1 : 1 - Math.exp(-Math.min(now-previous,64)/90);
        previous = now;
        const next = Math.abs(difference)<0.002 ? targetZoom : current + difference*fraction;
        map.setZoomAround(anchor,next,{animate:false});
        frame = next === targetZoom || reduced ? 0 : requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    }, {passive:false});
    map.on('unload', () => {
      cancelWheel();
      lockControl?.remove?.();
      document.removeEventListener?.('touchstart', relockOutside, true);
      document.removeEventListener?.('pointerdown', relockOutside, true);
      container.removeEventListener('gesturestart', preventPageZoom);
      container.removeEventListener('gesturechange', preventPageZoom);
      container.removeEventListener('touchstart', onTouchStart, true);
      container.removeEventListener('touchmove', onTouchMove, true);
      window.removeEventListener('touchend', finish);
      window.removeEventListener('touchcancel', finish);
    });

  };
})();
