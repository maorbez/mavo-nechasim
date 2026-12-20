/* The map libraries are large. They load when a map is about to be shown, so pages paint without them. */
(function (root) {
  'use strict';
  const doc = root.document;
  const SCRIPTS = [
    'assets/maps/leaflet.js',
    'assets/maps/maplibre-gl.js',
    'assets/maps/leaflet-maplibre-gl.js',
    'map-base.js?v=20261220-listings'
  ];
  let pending;

  // The map stylesheets reserve their place in the cascade without an href
  // and start downloading only when a map is requested.
  function styles() {
    return Promise.all(Array.from(doc.querySelectorAll('link[data-mavo-map-style]'), link => new Promise((resolve,reject) => {
      // An aborted same-origin CSS request may still leave an empty CSSStyleSheet.
      const loaded = () => {
        try { return link.sheet?.cssRules.length > 0; }
        catch { return false; }
      };
      function done(event) {
        root.clearTimeout(timer);
        link.removeEventListener('load',done);
        link.removeEventListener('error',done);
        if (event?.type !== 'error' && loaded()) resolve();
        else {
          link.dataset.retry = 'true';
          reject(new Error('Map stylesheet unavailable'));
        }
      }
      if (link.dataset.retry) {
        const copy = link.cloneNode();
        delete copy.dataset.retry;
        link.replaceWith(copy);
        link = copy;
      }
      const timer = root.setTimeout(done,6000);
      link.addEventListener('load',done);
      link.addEventListener('error',done);
      if (!link.hasAttribute('href') && link.dataset.href) link.href = link.dataset.href;
      link.media = 'all';
      if (loaded()) done();
    })));
  }

  function script(src) {
    return new Promise((resolve, reject) => {
      const node = doc.createElement('script');
      node.src = src;
      node.async = false; // fetched together, run in the listed order
      const fail = () => {
        root.clearTimeout(timer);
        node.remove();
        reject(new Error('Map library unavailable'));
      };
      const timer = root.setTimeout(fail, 18000);
      node.onload = () => { root.clearTimeout(timer); resolve(); };
      node.onerror = fail;
      doc.head.appendChild(node);
    });
  }

  function load() {
    if (pending) return pending;
    // On retry, re-execute dependents of a failed library but keep Leaflet itself.
    const first = !root.L ? 0 : !root.maplibregl ? 1 : !root.L.maplibreGL ? 2 : !root.addMavoBasemap ? 3 : 4;
    pending = Promise.allSettled([styles(), ...SCRIPTS.slice(first).map(script)]).then(results => {
      if (results.some(r => r.status === 'rejected') || !root.L?.maplibreGL || !root.maplibregl || !root.addMavoBasemap) {
        pending = null;
        throw new Error('Map unavailable');
      }
    });
    return pending;
  }

  // Resolves when the element is close to the screen. A map that is still below the screen
  // waits for the page itself to finish loading (three seconds at most), so it never
  // competes with the first screen.
  // The home map sits about 210px below the fold on phones. A 250px margin
  // starts tile and font downloads while a visitor is still using the search form.
  function near(element, margin = element.id === 'mainMap' ? '96px' : '250px') {
    return new Promise(resolve => {
      let timer, visible;
      const start = () => {
        root.clearTimeout(timer);
        visible?.disconnect();
        root.removeEventListener?.('load', start);
        resolve();
      };
      if (!root.IntersectionObserver) { start(); return; }
      const observer = new root.IntersectionObserver(entries => {
        if (!entries.some(entry => entry.isIntersecting)) return;
        observer.disconnect();
        if (element.getBoundingClientRect().top < root.innerHeight || doc.readyState === 'complete') {
          start();
          return;
        }
        // Crossing into the viewport must bypass the idle wait, even during a slow page load.
        visible = new root.IntersectionObserver(changes => {
          if (changes.some(change => change.isIntersecting)) start();
        });
        visible.observe(element);
        root.addEventListener('load', start, { once: true });
        timer = root.setTimeout(start, 3000);
      }, { rootMargin: margin });
      observer.observe(element);
    });
  }

  async function prepare(element) {
    for (;;) {
      try { await load(); return; }
      catch {
        const status = doc.createElement('div');
        status.className = 'map-retry';
        status.innerHTML = '<span role="status">המפה לא נטענה. הנכסים זמינים ברשימה.</span><button type="button">טעינה חוזרת</button>';
        element.replaceChildren(status);
        await new Promise(resolve => { status.querySelector('button').onclick = resolve; });
        status.remove();
      }
    }
  }
  root.MavoMapLoader = { load, near, prepare };
})(window);
