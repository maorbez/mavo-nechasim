/* The map libraries are large. They load when a map is about to be shown, so pages paint without them. */
(function (root) {
  'use strict';
  const doc = root.document;
  const SCRIPTS = [
    'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
    'assets/maps/maplibre-gl.js',
    'assets/maps/leaflet-maplibre-gl.js',
    'map-base.js?v=34'
  ];
  let pending;

  // The map stylesheets sit in the page with media="print", which keeps their place in the cascade
  // without holding up the first paint. Switching the media applies them.
  function styles() {
    return Promise.all(Array.from(doc.querySelectorAll('link[data-mavo-map-style]'), link => new Promise(resolve => {
      link.media = 'all';
      if (link.sheet) { resolve(); return; }
      link.addEventListener('load', resolve, { once: true });
      link.addEventListener('error', resolve, { once: true });
      root.setTimeout(resolve, 4000);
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
    if (root.L?.maplibreGL && root.addMavoBasemap) return styles();
    pending = Promise.all([styles(), ...SCRIPTS.map(script)]).catch(error => { pending = null; throw error; });
    return pending;
  }

  // Resolves when the element is close to the screen. A map that is still below the screen
  // waits for the page itself to finish loading (three seconds at most), so it never
  // competes with the first screen.
  function near(element, margin = '600px') {
    return new Promise(resolve => {
      const go = () => {
        const onScreen = element.getBoundingClientRect().top < root.innerHeight;
        if (onScreen || doc.readyState === 'complete') { resolve(); return; }
        root.addEventListener('load', resolve, { once: true });
        root.setTimeout(resolve, 3000);
      };
      if (!root.IntersectionObserver) { go(); return; }
      const observer = new root.IntersectionObserver(entries => {
        if (!entries.some(entry => entry.isIntersecting)) return;
        observer.disconnect();
        go();
      }, { rootMargin: margin });
      observer.observe(element);
    });
  }

  root.MavoMapLoader = { load, near };
})(window);
