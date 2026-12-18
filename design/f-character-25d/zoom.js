/* Click any figure (an <img> or an inline <svg>) to open it full screen.
   Click again, or press Esc, to close. Arrow keys step through the figures
   on the page. Include with: <script src="zoom.js" defer></script>
   Opt an element out with data-nozoom on it or on an ancestor. */
(function () {
  if (window.__noodleZoom) return;
  window.__noodleZoom = true;

  var MIN = 40; // ignore icons smaller than this
  var overlay, stage, caption, items = [], index = -1;

  function isFigure(el) {
    if (!el || el.closest('[data-nozoom]') || el.closest('.nz-overlay')) return false;
    var r = el.getBoundingClientRect();
    return r.width >= MIN && r.height >= MIN;
  }

  function collect() {
    items = Array.prototype.filter.call(document.querySelectorAll('img, svg'), function (el) {
      // only top-level svgs, not ones nested in another svg
      if (el.tagName.toLowerCase() === 'svg' && el.parentElement && el.parentElement.closest('svg')) return false;
      return isFigure(el);
    });
  }

  function labelFor(el) {
    if (el.getAttribute('data-zoom-label')) return el.getAttribute('data-zoom-label');
    var fig = el.closest('figure');
    var cap = fig && fig.querySelector('figcaption');
    if (cap) return cap.textContent.trim();
    return el.getAttribute('alt') || el.getAttribute('aria-label') || el.getAttribute('title') || '';
  }

  function build() {
    var style = document.createElement('style');
    style.textContent =
      '.nz-overlay{position:fixed;inset:0;z-index:99999;display:none;flex-direction:column;align-items:center;' +
      'justify-content:center;background:rgba(18,14,12,.94);cursor:zoom-out;padding:24px;box-sizing:border-box}' +
      '.nz-overlay.open{display:flex}' +
      '.nz-stage{flex:1;min-height:0;width:100%;display:flex;align-items:center;justify-content:center}' +
      '.nz-stage>*{max-width:100%;max-height:100%;width:auto;height:100%;object-fit:contain;' +
      'background:#fff;border-radius:12px}' +
      '.nz-caption{color:#f3ece1;font:15px/1.4 system-ui,sans-serif;margin-top:12px;text-align:center;max-width:80ch}' +
      'img:not([data-nozoom]),svg:not([data-nozoom]){cursor:zoom-in}' +
      '.nz-overlay svg,.nz-overlay img{cursor:zoom-out}';
    document.head.appendChild(style);

    overlay = document.createElement('div');
    overlay.className = 'nz-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    stage = document.createElement('div');
    stage.className = 'nz-stage';
    caption = document.createElement('div');
    caption.className = 'nz-caption';
    overlay.appendChild(stage);
    overlay.appendChild(caption);
    overlay.addEventListener('click', close);
    document.body.appendChild(overlay);
  }

  // the nearest painted background behind a figure (a colour or a gradient), or null for the default white
  function backgroundFor(el) {
    for (var n = el; n && n !== document.documentElement; n = n.parentElement) {
      var cs = getComputedStyle(n);
      if (cs.backgroundImage && cs.backgroundImage !== 'none' && !/url\(/.test(cs.backgroundImage)) return cs.backgroundImage + ', ' + cs.backgroundColor;
      if (cs.backgroundColor && !/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor)) {
        if (n === document.body) return null;
        return cs.backgroundColor;
      }
    }
    return null;
  }

  function show(i) {
    if (!items.length) return;
    index = (i + items.length) % items.length;
    var el = items[index];
    var copy = el.cloneNode(true);
    copy.removeAttribute('style');
    copy.removeAttribute('width');
    copy.removeAttribute('height');
    copy.removeAttribute('class');
    // keep what the page relied on: pixel art stays pixelated, and a figure drawn for a dark stage keeps that stage
    var cs = getComputedStyle(el);
    if (cs.imageRendering && cs.imageRendering !== 'auto') copy.style.imageRendering = cs.imageRendering;
    var bg = backgroundFor(el);
    if (bg) copy.style.background = bg;
    if (copy.tagName.toLowerCase() === 'svg' && !copy.getAttribute('viewBox')) {
      var r = el.getBoundingClientRect();
      copy.setAttribute('viewBox', '0 0 ' + r.width + ' ' + r.height);
    }
    stage.innerHTML = '';
    stage.appendChild(copy);
    var text = labelFor(el);
    caption.textContent = text ? text + '  (' + (index + 1) + ' of ' + items.length + ')' : (index + 1) + ' of ' + items.length;
    overlay.classList.add('open');
  }

  function close() {
    overlay.classList.remove('open');
    stage.innerHTML = '';
    index = -1;
  }

  document.addEventListener('click', function (e) {
    if (overlay && overlay.classList.contains('open')) return;
    if (e.target.closest('a, button, input, select, label')) return;
    var el = e.target.closest('img, svg');
    if (!el) return;
    while (el.parentElement && el.parentElement.closest('svg')) el = el.parentElement.closest('svg');
    if (!isFigure(el)) return;
    if (!overlay) build();
    collect();
    show(items.indexOf(el));
  });

  document.addEventListener('keydown', function (e) {
    if (!overlay || !overlay.classList.contains('open')) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') show(index + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') show(index - 1);
    else return;
    e.preventDefault();
    e.stopPropagation();
  });
})();
