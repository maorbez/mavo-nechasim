// Accessibility Widget
// =============================================
(function () {
  var STORAGE_KEY = 'globes_a11y';
  var FONT_STEP = 10, FONT_MIN = 80, FONT_MAX = 140;

  var prefs = {};
  try { prefs = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); } catch (e) {}
  if(!prefs || typeof prefs!=='object' || Array.isArray(prefs))prefs={};
  var fontSize = typeof prefs.fontSize === 'number' ? Math.max(FONT_MIN, Math.min(FONT_MAX, Math.round(prefs.fontSize/10)*10)) : 100;

  function savePrefs() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.assign({}, prefs, { fontSize: fontSize }))); } catch (e) {}
  }

  function applyFilter() {
    var parts = [];
    if (prefs.highContrast)   parts.push('contrast(175%) brightness(1.1)');
    if (prefs.invertContrast) parts.push('invert(100%) hue-rotate(180deg)');
    if (prefs.grayscale)      parts.push('grayscale(100%)');
    document.documentElement.style.filter = parts.length ? parts.join(' ') : '';
  }

  function applyAll() {
    applyFilter();
    document.documentElement.style.fontSize = fontSize + '%';
    document.getElementById('a11yFontLabel').textContent = fontSize + '%';
    document.getElementById('a11yFontPlus').disabled  = fontSize >= FONT_MAX;
    document.getElementById('a11yFontMinus').disabled = fontSize <= FONT_MIN;

    var html = document.documentElement;
    html.classList.toggle('a11y-readable-font',    !!prefs.readableFont);
    html.classList.toggle('a11y-underline-links',  !!prefs.underlineLinks);
    html.classList.toggle('a11y-big-cursor',       !!prefs.bigCursor);
    html.classList.toggle('a11y-stop-animations',  !!prefs.stopAnimations);

    document.querySelectorAll('[data-a11y]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', !!prefs[btn.dataset.a11y] + '');
      btn.classList.toggle('a11y-btn--active', !!prefs[btn.dataset.a11y]);
    });
  }

  // Toggle features
  document.querySelectorAll('[data-a11y]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var f = btn.dataset.a11y;
      prefs[f] = !prefs[f];
      applyAll();
      savePrefs();
    });
  });

  // Font size
  document.getElementById('a11yFontPlus').addEventListener('click', function () {
    if (fontSize < FONT_MAX) { fontSize += FONT_STEP; applyAll(); savePrefs(); }
  });
  document.getElementById('a11yFontMinus').addEventListener('click', function () {
    if (fontSize > FONT_MIN) { fontSize -= FONT_STEP; applyAll(); savePrefs(); }
  });

  // Reset
  document.getElementById('a11yReset').addEventListener('click', function () {
    prefs = {};
    fontSize = 100;
    applyAll();
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
  });

  // Toggle menu open/close
  var widget = document.getElementById('a11yWidget');
  var toggle = document.getElementById('a11yToggle');
  var menu   = document.getElementById('a11yMenu');

  function openMenu() {
    widget.classList.add('open');
    toggle.setAttribute('aria-expanded', 'true');
    menu.inert=false; menu.setAttribute('aria-hidden', 'false');
    var first = menu.querySelector('.a11y-btn, .a11y-statement-btn');
    if (first) first.focus();
  }

  function closeMenu() {
    widget.classList.remove('open');
    toggle.setAttribute('aria-expanded', 'false');
    menu.inert=true; menu.setAttribute('aria-hidden', 'true');
  }

  toggle.addEventListener('click', function (e) {
    e.stopPropagation();
    widget.classList.contains('open') ? closeMenu() : openMenu();
  });

  // Close on Escape
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && widget.classList.contains('open')) {
      closeMenu();
      toggle.focus();
    }
  });

  // Close on outside click
  document.addEventListener('click', function (e) {
    if (!widget.contains(e.target)) closeMenu();
  });

  closeMenu();
  // Apply saved prefs on load
  applyAll();
})();
