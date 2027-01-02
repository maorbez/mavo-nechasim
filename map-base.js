/* Shared keyless basemap; Leaflet retains property markers and controls. */
(function () {
  'use strict';
  function wheelZoomDelta(event, height) {
    const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1);
    // Browser trackpad pinch arrives as ctrl+wheel; fine pixel scrolling needs its own gain.
    // Chrome reports 100 * ln(scale), so 50 is a steady 1.4x of the fingers.
    const divisor = event.ctrlKey ? 50 : event.deltaMode === 0 && Math.abs(event.deltaY) < 40 ? 120 : 550;
    return Math.max(-0.55, Math.min(0.55, pixels / divisor));
  }
  function isMapNightTime(date = new Date()) {
    const hour = date.getHours();
    return hour < 6 || hour >= 19;
  }
  function shouldHandleWheelZoom(event) {
    if (event.defaultPrevented || (!event.deltaY && !event.deltaX)) return false;
    if (event.target?.closest('.leaflet-control')) return false;
    const list = event.target?.closest('.mavo-area-list');
    return !list || list.scrollHeight <= list.clientHeight + 1 || Boolean(event.ctrlKey || event.metaKey);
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
      // Paint now. Waiting for MapLibre's own frame leaves streets behind the pins.
      gl.redraw();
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
    const price = document.createElement('strong'); price.textContent = property.priceLabel || property.price ? MavoCatalog.mapPriceLabel(property) : 'מחיר בתיאום';
    price.dir = MavoCatalog.priceDirection(price.textContent);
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
    view.innerHTML = '<div class="mavo-view-bar"><strong tabindex="-1" autofocus>מפת נכסים</strong><button type="button" class="mavo-view-close" aria-label="סגירת המפה וחזרה לאתר">×</button></div>';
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
      map.dragging.enable();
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

    // Block iOS Safari native page pinch-zoom over the map so pinch always stays inside the map.
    const preventPageZoom = function (event) {
      if (event.cancelable) event.preventDefault();
    };
    container.addEventListener('gesturestart', preventPageZoom, {passive:false});
    container.addEventListener('gesturechange', preventPageZoom, {passive:false});
    // Mac Safari reports a trackpad pinch only as gesture events.
    let gestureScale = 1;
    const onGesture = function (event) {
      if (!(event.scale > 0) || 'ontouchstart' in window) return;
      if (event.type === 'gesturechange') {
        zoomBy(2*Math.log(event.scale/gestureScale),map.mouseEventToContainerPoint(event),true);
      }
      gestureScale = event.scale;
    };
    container.addEventListener('gesturestart', onGesture);
    container.addEventListener('gesturechange', onGesture);

    // One finger always moves the map. Two fingers zoom the map, never the page.
    const keepPinchInside = function (event) {
      if (event.touches.length >= 2 && event.cancelable) event.preventDefault();
    };
    container.addEventListener('touchstart', keepPinchInside, {passive:false, capture:true});
    container.addEventListener('touchmove', keepPinchInside, {passive:false, capture:true});
    // Interpolate wheel input each animation frame rather than whole zoom jumps.
    map.options.zoomSnap = 0;
    map.options.zoomDelta = 1;
    map.scrollWheelZoom.disable();
    // All zoom input feeds one target. The view closes the gap every frame:
    // almost at once for fingers, softly for mouse notches and buttons. Cards
    // regroup once, after the input rests, never in the middle of a gesture.
    let frame = 0, targetZoom, anchor, focus, previous, pace, restAt = 0, moving = false;
    const finishZoom = function () {
      if (!moving) return;
      moving = false;
      map._moveEnd(true);
    };
    const cancelWheel = function () {
      cancelAnimationFrame(frame);
      frame = 0;
      finishZoom();
    };
    const step = function (now) {
      // Clear the pending handle before our own movestart. Any other
      // movestart between frames supersedes this trajectory.
      frame = 0;
      const current = map.getZoom(), gap = targetZoom-current;
      const elapsed = Math.max(0,Math.min(now-previous,64));
      previous = now;
      const next = !pace || Math.abs(gap)<0.002 ? targetZoom : current+gap*(1-Math.exp(-elapsed/pace));
      // Use the same move cycle as Leaflet touch zoom: reproject the existing
      // markers during the gesture and rebuild the catalog only at zoomend.
      if (!moving) {
        moving = true;
        map._moveStart(true);
      }
      if (next !== current) {
        const offset = anchor.subtract(map.getSize().divideBy(2));
        map._move(map.unproject(map.project(focus,next).subtract(offset),next),next,{pinch:true});
      }
      if (next !== targetZoom || now < restAt) frame = requestAnimationFrame(step);
      else finishZoom();
    };
    map.on('movestart', () => {
      if (!frame) return;
      cancelAnimationFrame(frame);
      frame = 0;
      // The incoming view or drag owns moveend.
      if (moving) {
        moving = false;
        map.fire('zoomend');
      }
    });
    const onPress = event => {
      if (!event.target?.closest?.('.leaflet-control-zoom,.leaflet-marker-icon')) cancelWheel();
    };
    container.addEventListener('mousedown',onPress,true);
    container.addEventListener('touchstart',onPress,{passive:true});
    // Pixel scrolling pans both axes. Keep a burst together even when its
    // momentum happens to pass through a conventional mouse notch (100/120).
    let panTimer = 0, remainderX = 0, remainderY = 0;
    const finishPan = function () {
      if (!panTimer) return;
      clearTimeout(panTimer);
      panTimer = remainderX = remainderY = 0;
      map.fire('moveend');
    };
    const onWheel = function (event) {
      // Capture before Leaflet stops wheel events on listing previews.
      if (!shouldHandleWheelZoom(event)) return;
      const dx = event.deltaX || 0, dy = event.deltaY || 0;
      const notch = !dx && (dy % 100 === 0 || dy % 120 === 0);
      if (event.deltaMode === 0 && !event.ctrlKey && !event.metaKey && (panTimer || !notch)) {
        event.preventDefault();
        // Lifting the fingers from a pinch leaks a few scroll events.
        if (frame && performance.now() < restAt) return;
        cancelWheel();
        if (!panTimer) {
          if (map._panAnim?._inProgress) map.stop();
          delete map._mavoFitOnReturn;
          map.fire('movestart');
        }
        remainderX += dx;
        remainderY += dy;
        const offset = L.point(Math.round(remainderX), Math.round(remainderY));
        remainderX -= offset.x;
        remainderY -= offset.y;
        clearTimeout(panTimer);
        panTimer = setTimeout(finishPan, 140);
        // Leaflet panBy fires moveend on each tick, rebuilding every photo.
        // Move the same pane as a drag and regroup once after momentum ends.
        if (offset.x || offset.y) {
          map._rawPanBy(offset);
          map.fire('move');
        }
        return;
      }
      if (!dy) return;
      event.preventDefault();
      zoomBy(-wheelZoomDelta(event,container.clientHeight),map.mouseEventToContainerPoint(event),event.ctrlKey||event.metaKey);
    };
    function zoomBy(delta,point,pinch) {
      finishPan();
      const now = performance.now();
      if (!frame) {
        targetZoom = map.getZoom();
        previous = now;
      }
      targetZoom = Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(),targetZoom+delta));
      // Hold the place first touched: re-reading it each event adds up rounding.
      const at = point || map.getSize().divideBy(2);
      if (!frame || !anchor || at.distanceTo(anchor) > 1) {
        anchor = at;
        focus = map.containerPointToLatLng(anchor);
      }
      pace = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : pinch ? 20 : 40;
      restAt = point ? now+120 : 0;
      if (!frame) frame = requestAnimationFrame(step);
    }
    // Leaflet's default 250 ms button transition ignores clicks while active.
    // Share the wheel timeline so repeated +/- clicks can accumulate.
    const onButton = function (event) {
      const button = event.target.closest?.('.leaflet-control-zoom-in,.leaflet-control-zoom-out');
      if (!button || (!frame && button.classList.contains('leaflet-disabled'))) return;
      event.preventDefault();
      event.stopPropagation();
      const direction = button.classList.contains('leaflet-control-zoom-in') ? 1 : -1;
      zoomBy(direction * map.options.zoomDelta * (event.shiftKey ? 3 : 1));
    };
    container.addEventListener('click',onButton,true);
    map.on('dragstart zoomstart', finishPan);
    container.addEventListener('wheel', onWheel, {passive:false, capture:true});
    map.on('unload', () => {
      cancelAnimationFrame(frame);
      if (panTimer) clearTimeout(panTimer);
      container.removeEventListener('wheel', onWheel, true);
      container.removeEventListener('click', onButton, true);
      container.removeEventListener('mousedown',onPress,true);
      container.removeEventListener('touchstart',onPress);
      container.removeEventListener('gesturestart', preventPageZoom);
      container.removeEventListener('gesturechange', preventPageZoom);
      container.removeEventListener('gesturestart', onGesture);
      container.removeEventListener('gesturechange', onGesture);
      container.removeEventListener('touchstart', keepPinchInside, true);
      container.removeEventListener('touchmove', keepPinchInside, true);
    });

  };
})();
