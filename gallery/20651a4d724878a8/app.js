(function () {
  'use strict';

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ---------- תמונה שנכשלה בטעינה: עד שלושה ניסיונות נוספים ---------- */
  document.addEventListener('error', function (e) {
    var img = e.target;
    if (!img || img.tagName !== 'IMG') return;
    var src = img.getAttribute('src');
    var tries = Number(img.dataset.retry || 0);
    if (!src || tries >= 3) return;
    img.dataset.retry = tries + 1;
    setTimeout(function () {
      if (img.getAttribute('src') !== src) return;
      img.removeAttribute('src');
      img.setAttribute('src', src);
    }, 500 * (tries + 1));
  }, true);

  /* ---------- גלילה: סרגל התקדמות, ניווט, תזוזת תמונת הפתיחה ---------- */
  var top = $('[data-top]');
  var bar = $('.progress span');
  var media = $('[data-parallax]');
  var hero = $('#hero');
  var navLinks = $$('.top__nav a');
  var sections = navLinks.map(function (a) { return $(a.getAttribute('href')); });
  var ticking = false;

  function onScroll() {
    ticking = false;
    var y = window.scrollY;
    var max = document.documentElement.scrollHeight - window.innerHeight;
    bar.style.setProperty('--p', max > 0 ? (y / max).toFixed(4) : 0);
    top.classList.toggle('is-solid', y > hero.offsetHeight - 90);
    if (!reduce && y < hero.offsetHeight) media.style.setProperty('--shift', (y * 0.22).toFixed(1) + 'px');
    var current = -1;
    sections.forEach(function (s, i) { if (s && s.getBoundingClientRect().top < window.innerHeight * 0.45) current = i; });
    navLinks.forEach(function (a, i) { a.classList.toggle('is-current', i === current); });
  }
  window.addEventListener('scroll', function () {
    if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
  }, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();

  /* ---------- הופעה בגלילה וספירת מספרים ---------- */
  function countUp(el) {
    var target = parseFloat(el.dataset.count);
    var decimals = (el.dataset.count.split('.')[1] || '').length;
    if (reduce) { el.textContent = target.toFixed(decimals); return; }
    var start = null;
    function frame(t) {
      if (start === null) start = t;
      var k = Math.min(1, (t - start) / 1500);
      var eased = 1 - Math.pow(1 - k, 4);
      el.textContent = (target * eased).toFixed(decimals);
      if (k < 1) requestAnimationFrame(frame);
      else el.textContent = target.toFixed(decimals);
    }
    requestAnimationFrame(frame);
  }

  var revealEls = $$('[data-reveal]');
  if ('IntersectionObserver' in window) {
    $$('.stats > div, .features li').forEach(function (el, i) {
      var cols = el.parentElement.classList.contains('stats') ? 4 : 3;
      el.style.setProperty('--d', ((i % cols) * 0.09) + 's');
    });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('is-in');
        $$('[data-count]', e.target).forEach(countUp);
        if (e.target.matches('[data-compare]')) nudge(e.target);
        io.unobserve(e.target);
      });
    }, { threshold: 0.18, rootMargin: '0px 0px -6% 0px' });
    revealEls.forEach(function (el) { io.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add('is-in'); });
  }

  /* ---------- השוואה: היום / אחרי ---------- */
  function setPos(root, value) {
    var stage = $('.compare__stage', root);
    var range = $('.compare__range', root);
    var v = Math.max(0, Math.min(100, value));
    stage.style.setProperty('--pos', v + '%');
    stage.classList.toggle('hide-before', v < 16);
    stage.classList.toggle('hide-after', v > 84);
    range.value = Math.round(v);
    range.setAttribute('aria-valuetext', Math.round(v) + '% צילום של היום, ' + (100 - Math.round(v)) + '% הדמיית שיפוץ AI');
    $$('[data-go]', root).forEach(function (b) {
      var on = Math.abs(Number(b.dataset.go) - v) < 1;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }

  function tween(root, to, ms, done) {
    var range = $('.compare__range', root);
    var from = Number(range.value);
    if (reduce || !ms) { setPos(root, to); if (done) done(); return; }
    var start = null;
    root._tween = (root._tween || 0) + 1;
    var token = root._tween;
    function frame(t) {
      if (token !== root._tween) return;
      if (start === null) start = t;
      var k = Math.min(1, (t - start) / ms);
      var eased = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      setPos(root, from + (to - from) * eased);
      if (k < 1) requestAnimationFrame(frame); else if (done) done();
    }
    requestAnimationFrame(frame);
  }

  function nudge(root) {
    if (reduce) return;
    setTimeout(function () {
      tween(root, 78, 900, function () { tween(root, 50, 900); });
    }, 500);
  }

  $$('[data-compare]').forEach(function (root) {
    var range = $('.compare__range', root);
    range.addEventListener('input', function () { root._tween = (root._tween || 0) + 1; setPos(root, Number(range.value)); });
    $$('[data-go]', root).forEach(function (b) {
      b.addEventListener('click', function () { tween(root, Number(b.dataset.go), 700); });
    });
    setPos(root, 50);
  });

  /* ---------- גלריה ---------- */
  var viewer = $('[data-viewer]');
  var thumbs = $$('.thumb', viewer);
  var slots = $$('[data-slot]', viewer);
  var capEl = $('[data-cap]', viewer);
  var countEl = $('[data-count-label]', viewer);
  var visible = thumbs.slice();
  var index = 0;
  var slot = 0;

  function info(btn) {
    var img = $('img', btn);
    return { src: img.getAttribute('src'), alt: img.getAttribute('alt'), caption: btn.dataset.caption };
  }

  function show(i, opts) {
    opts = opts || {};
    index = (i + visible.length) % visible.length;
    var btn = visible[index];
    var item = info(btn);
    var next = slots[1 - slot];
    var prev = slots[slot];
    if (opts.instant || prev.getAttribute('src') === item.src) { next = prev; } else { slot = 1 - slot; }
    next.src = item.src;
    next.alt = item.alt;
    next.removeAttribute('aria-hidden');
    next.classList.add('is-on');
    if (next !== prev) { prev.classList.remove('is-on'); prev.setAttribute('aria-hidden', 'true'); }
    capEl.textContent = item.caption;
    countEl.textContent = (index + 1) + ' / ' + visible.length;
    thumbs.forEach(function (t) { t.setAttribute('aria-current', String(t === btn)); });
    if (opts.scroll !== false) {
      var list = btn.closest('[data-thumbs]');
      var li = btn.parentElement;
      list.scrollTo({ left: li.offsetLeft - (list.clientWidth - li.offsetWidth) / 2, behavior: reduce ? 'auto' : 'smooth' });
    }
    var ahead = info(visible[(index + 1) % visible.length]);
    new Image().src = ahead.src;
  }

  thumbs.forEach(function (btn) {
    btn.setAttribute('aria-label', 'הצגת התמונה: ' + btn.dataset.caption);
    btn.addEventListener('click', function () { show(visible.indexOf(btn)); });
  });
  $('[data-next]', viewer).addEventListener('click', function () { show(index + 1); });
  $('[data-prev]', viewer).addEventListener('click', function () { show(index - 1); });

  $$('[data-filter]').forEach(function (chip) {
    chip.addEventListener('click', function () {
      var cat = chip.dataset.filter;
      $$('[data-filter]').forEach(function (c) { c.setAttribute('aria-pressed', String(c === chip)); });
      visible = thumbs.filter(function (t) {
        var on = cat === 'all' || t.dataset.cat === cat;
        t.parentElement.hidden = !on;
        return on;
      });
      show(0);
    });
  });

  /* החלקה במגע על התמונה הראשית */
  function swipe(el, onStep) {
    var x0 = null, y0 = null;
    el.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) { x0 = null; return; }
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
    }, { passive: true });
    el.addEventListener('touchend', function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0;
      var dy = e.changedTouches[0].clientY - y0;
      x0 = null;
      if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.4) onStep(dx > 0 ? 1 : -1);
    }, { passive: true });
  }
  var stage = $('.viewer__stage', viewer);
  var swiped = false;
  swipe(stage, function (d) { swiped = true; show(index + d); setTimeout(function () { swiped = false; }, 350); });

  stage.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') { e.preventDefault(); show(index + 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); show(index - 1); }
  });

  show(0, { instant: true, scroll: false });

  /* ---------- מסך מלא ---------- */
  var dialog = $('#lightbox');
  if (!dialog || typeof dialog.showModal !== 'function') return;
  var lbImg = $('[data-lb-img]', dialog);
  var lbCaption = $('[data-lb-caption]', dialog);
  var lbCount = $('[data-lb-count]', dialog);
  var opener = null;

  function render() {
    var item = info(visible[index]);
    lbImg.src = item.src;
    lbImg.alt = item.alt;
    lbCaption.textContent = item.caption;
    lbCount.textContent = (index + 1) + ' / ' + visible.length;
    lbImg.classList.remove('is-swap');
    void lbImg.offsetWidth;
    lbImg.classList.add('is-swap');
  }
  function step(d) { show(index + d, { scroll: false }); render(); }

  $('[data-open]', viewer).addEventListener('click', function (e) {
    if (swiped) return;
    opener = e.currentTarget;
    render();
    dialog.showModal();
    $('[data-lb-close]', dialog).focus();
  });
  $('[data-lb-close]', dialog).addEventListener('click', function () { dialog.close(); });
  $('[data-lb-next]', dialog).addEventListener('click', function () { step(1); });
  $('[data-lb-prev]', dialog).addEventListener('click', function () { step(-1); });
  /* Escape סוגר דרך dialog עצמו; בעמוד מימין לשמאל חץ שמאלה מתקדם */
  dialog.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') { e.preventDefault(); step(1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); step(-1); }
  });
  dialog.addEventListener('click', function (e) {
    if (e.target === dialog || e.target.classList.contains('lb__stage')) dialog.close();
  });
  dialog.addEventListener('close', function () {
    lbImg.removeAttribute('src');
    show(index);
    if (opener && document.contains(opener)) opener.focus();
    opener = null;
  });
  swipe(dialog, step);
})();

document.addEventListener('contextmenu', function (event) {
  if (event.target instanceof HTMLImageElement) event.preventDefault();
});
