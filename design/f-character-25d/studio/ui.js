/* Small DOM helpers: h() builds elements, and a few controls (slider + number, segmented choice, check) that keep a
   sync() so the page can refresh their values after any change. */
export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'on') for (const [e, f] of Object.entries(v)) el.addEventListener(e, f);
    else if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('.')) el[k.slice(1)] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c !== null && c !== undefined && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}
export const svgUrl = svg => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
export const icon = (name, cls = '') => h('span', {class: 'ic ' + cls, 'aria-hidden': 'true', html: ICONS[name] || ''});

const dec = step => (String(step).split('.')[1] || '').length;
/* slider({label, min, max, step, get, set(v, final), fmt, ends: [left, right], auto: {is(), clear()}}) */
export function slider(o) {
  const id = 'c' + Math.random().toString(36).slice(2, 8);
  const range = h('input', {type: 'range', id, min: o.min, max: o.max, step: o.step || 1});
  const num = h('input', {type: 'number', min: o.min, max: o.max, step: o.step || 1, inputmode: 'decimal', 'aria-label': o.label});
  const autoBtn = o.auto ? h('button', {type: 'button', class: 'mini', title: 'Let the rig choose this again', on: {click: () => { o.auto.clear(); }}}, 'Auto') : null;
  const round = v => +(+v).toFixed(dec(o.step || 1));
  range.addEventListener('input', () => { num.value = round(range.value); o.set(round(range.value), false); });
  range.addEventListener('change', () => o.set(round(range.value), true));
  num.addEventListener('change', () => { const v = Math.max(o.min, Math.min(o.max, +num.value || 0)); range.value = v; o.set(round(v), true); });
  const el = h('div', {class: 'ctl slider'},
    h('div', {class: 'ctl-head'}, h('label', {for: id}, o.label), autoBtn, num),
    range,
    o.ends ? h('div', {class: 'ends'}, h('span', {}, o.ends[0]), h('span', {}, o.ends[1])) : null);
  const sync = () => {
    const v = o.get();
    if (document.activeElement !== num) num.value = v === undefined || v === null ? '' : round(v);
    if (!range.matches(':active')) range.value = v === undefined || v === null ? o.min : v;
    if (autoBtn) { const a = o.auto.is(); autoBtn.disabled = a; autoBtn.textContent = a ? 'Auto' : 'Make auto'; el.classList.toggle('is-auto', a); }
  };
  return {el, sync};
}
/* seg({label, options: [[value, text, title?]], get, set}) */
export function seg(o) {
  const btns = o.options.map(([v, t, title]) => h('button', {type: 'button', class: 'seg-b', title, 'aria-pressed': 'false', on: {click: () => o.set(v, true)}}, t));
  const el = h('div', {class: 'ctl'}, o.label ? h('div', {class: 'ctl-label'}, o.label) : null, h('div', {class: 'seg', role: 'group', 'aria-label': o.label || ''}, btns));
  const sync = () => { const v = o.get(); btns.forEach((b, i) => { const on = JSON.stringify(o.options[i][0]) === JSON.stringify(v); b.setAttribute('aria-pressed', on); b.classList.toggle('on', on); }); };
  return {el, sync};
}
export function check(o) {
  const box = h('input', {type: 'checkbox', on: {change: () => o.set(box.checked, true)}});
  const el = h('label', {class: 'ctl check'}, box, h('span', {}, o.label));
  return {el, sync: () => { box.checked = !!o.get(); }};
}
export function section(title, open, ...kids) {
  const d = h('details', {class: 'sec', open: open || null}, h('summary', {}, h('span', {class: 'sec-t'}, title), icon('chev', 'chev')), h('div', {class: 'sec-b'}, kids));
  return d;
}
export function toast(msg, kind = '') {
  const t = h('div', {class: 'toast ' + kind, role: 'status'}, msg);
  document.body.append(t);
  requestAnimationFrame(() => t.classList.add('in'));
  setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 300); }, kind === 'bad' ? 5200 : 2600);
}
// a modal with a text box (copying when the clipboard is not allowed, e.g. over plain http)
export function textDialog(title, text, note) {
  const ta = h('textarea', {class: 'dlg-text', readonly: true, rows: 12}); ta.value = text;
  const d = h('dialog', {class: 'dlg'}, h('h3', {}, title), note ? h('p', {class: 'muted'}, note) : null, ta,
    h('div', {class: 'row end'}, h('button', {type: 'button', class: 'btn', on: {click: () => d.close()}}, 'Close')));
  d.addEventListener('close', () => d.remove());
  document.body.append(d); d.showModal(); ta.focus(); ta.select();
}
export function confirmDialog(msg, yes = 'Delete') {
  return new Promise(ok => {
    const d = h('dialog', {class: 'dlg small'}, h('p', {}, msg),
      h('div', {class: 'row end'}, h('button', {type: 'button', class: 'btn', on: {click: () => { d.close(); ok(false); }}}, 'Keep'),
        h('button', {type: 'button', class: 'btn danger', on: {click: () => { d.close(); ok(true); }}}, yes)));
    d.addEventListener('close', () => { d.remove(); ok(false); });
    document.body.append(d); d.showModal();
  });
}

const sv = (d, extra = '') => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
export const ICONS = {
  undo: sv('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
  redo: sv('<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>'),
  reset: sv('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'),
  flip: sv('<path d="M12 3v18"/><path d="M8 7 4 12l4 5V7Z"/><path d="M16 7l4 5-4 5V7Z"/>'),
  eye: sv('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>'),
  eyeOff: sv('<path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4"/><path d="M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a9.6 9.6 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'),
  play: sv('<path d="M7 4.5v15l12.5-7.5L7 4.5Z" fill="currentColor"/>'),
  pause: sv('<rect x="6" y="4.5" width="4" height="15" rx="1" fill="currentColor"/><rect x="14" y="4.5" width="4" height="15" rx="1" fill="currentColor"/>'),
  plus: sv('<path d="M12 5v14M5 12h14"/>'),
  copy: sv('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
  trash: sv('<path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12"/><path d="M9 7V4h6v3"/>'),
  left: sv('<path d="m15 18-6-6 6-6"/>'),
  right: sv('<path d="m9 18 6-6-6-6"/>'),
  down: sv('<path d="M12 4v12"/><path d="m7 11 5 5 5-5"/><path d="M5 20h14"/>'),
  save: sv('<path d="M5 4h11l3 3v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4Z"/><path d="M8 4v5h7V4"/><rect x="8" y="13" width="8" height="5" rx="1"/>'),
  sun: sv('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  moon: sv('<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z"/>'),
  auto: sv('<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16Z" fill="currentColor"/>'),
  chev: sv('<path d="m6 9 6 6 6-6"/>'),
  edit: sv('<path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="m13 7 4 4"/>'),
  check: sv('<path d="m5 12 5 5 9-10"/>'),
  folder: sv('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/>'),
  browser: sv('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/>'),
  film: sv('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>'),
  move: sv('<path d="M12 3v18M3 12h18"/><path d="m9 6 3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>'),
};
