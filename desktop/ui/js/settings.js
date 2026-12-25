// The settings window. It opens on one short page: what he watches, and what he does when you ignore him. The quiet
// times and the numbers are one level down, and "Make him yours" is his own page.
// The groups, rows and words come from core/settings.js, as in extension/prefs.js. Every change is saved at once; the
// native side writes the file and tells every window.
import {invoke, emit, listen, now} from './bridge.js';
import {fill, h, noodle, setLook} from './dom.js';
import {icon} from './icons.js';
import {SCHEMA, normalize, rows as rowsOf} from './settings-schema.js';
import {PAGES, STRICTNESS, strictnessOf} from '../core/settings.js';
import {Places, placeOf} from '../core/places.js';
import {prayerToday} from '../core/surfaces.js';
import {choose, chosen, lookKey, lookRows} from '../core/cast.js';
import {whoOf, words as fillIn} from '../core/who.js';
import {look as L, prayer as P, updates as U} from '../core/copy.js';
import {calmMotion} from './actor.js';

document.title = 'Fasla settings';
let settings = normalize({});
let tab = 'settings';      // 'settings' or 'look'
let page = 'main';         // 'main', one of PAGES, or 'city'
let version = '';
let live = {};             // key -> {row, set(value), input}
let who = whoOf(settings.look);
let ROWS = rowsOf(who);    // in the words of whoever is here
const tabs = h('nav', {class: 'tabs', role: 'tablist'}, [['settings', 'Settings'], ['look', L.title]].map(([id, text]) =>
    h('button', {role: 'tab', 'data-tab': id, text, onclick: () => go(id)})));
const body = h('div', {class: 'page'});
document.body.append(tabs, body);

function save(changes) {
    settings = normalize({...settings, ...changes});
    sync();
    invoke('save_settings', {settings});
}

function go(to, sub = 'main') {
    tab = to;
    page = sub;
    draw();
    scrollTo(0, 0);
}

// ---- the short page

const COLOUR = {'move-enabled': 'var(--pasta)', 'eye-enabled': 'var(--sky)', 'water-enabled': 'var(--sky)', 'prayer-enabled': 'var(--lilac)'};

function tile(r) {
    const under = h('small');
    const el = h('button', {class: 'kind', role: 'switch', name: r.key, 'aria-label': r.title, style: `--on:${COLOUR[r.key]}`,
        onclick: () => save({[r.key]: !settings[r.key]})}, icon(r.icon), h('i', {class: 'sw'}, h('i')), h('strong', {text: r.title}), under);
    live[r.key] = {row: el, input: el, set: v => {
        el.setAttribute('aria-checked', v);
        under.textContent = r.tile(settings);
    }};
    return el;
}

// Three levels, and Noodle shows what each one means.
function strictness() {
    const him = noodle('balanced', 0, {stage: 'strict'});
    const say = h('p', {class: 't2'});
    const levels = STRICTNESS.map(s => h('button', {class: 'level', role: 'radio', 'data-level': s.id, text: s.label, onclick: () => save({strictness: s.id})}));
    const box = h('div', {class: 'strict'}, h('div', {class: 'levels', role: 'radiogroup', 'aria-label': ROWS.find(g => g.id === 'ignore').title}, levels), say, him.el);
    live.strictness = {row: box, input: box, set: () => {
        const now = strictnessOf(k => settings[k] ?? null);
        const s = STRICTNESS.find(x => x.id === now);
        levels.forEach(b => b.setAttribute('aria-checked', b.dataset.level === now));
        say.textContent = s.say(settings);
        if (him.pose !== s.cast) {
            him.setPose(s.cast);
            hop(him.el);
        }
    }};
    return box;
}

const hop = el => !calmMotion() && el.animate([{transform: 'scaleY(.9)'}, {transform: 'scaleY(1.04)'}, {transform: 'none'}], {duration: 260, easing: 'ease-out'});

const down = id => h('button', {class: 'down', 'data-page': id, onclick: () => go('settings', id)}, h('span', {text: PAGES[id]}), icon('next'));

function mainPage() {
    const [watch, ignore] = ['watch', 'ignore'].map(id => ROWS.find(g => g.id === id));
    return [
        h('section', {class: 'group'}, h('h2', {text: watch.title}), h('div', {class: 'kinds'}, watch.rows.map(tile))),
        h('section', {class: 'group'}, h('h2', {text: ignore.title}), strictness()),
        h('div', {class: 'downs'}, Object.keys(PAGES).map(down)),
    ];
}

// ---- one level down: plain rows

const words = r => h('span', {class: 'set-text'}, h('span', {class: 'set-title', text: r.title}), r.sub && h('span', {class: 'set-sub', text: r.sub}));

function spin(r) {
    const s = SCHEMA[r.key];
    const input = h('input', {type: 'number', min: s.min, max: s.max, step: 1, name: r.key, 'aria-label': r.title});
    input.addEventListener('change', () => save({[r.key]: Number(input.value)}));
    const row = h('label', {class: 'set'}, words(r), input);
    live[r.key] = {row, input, set: v => { input.value = v; }};
    return row;
}

function toggle(r) {
    const input = h('input', {type: 'checkbox', role: 'switch', name: r.key, 'aria-label': r.title});
    input.addEventListener('change', () => save({[r.key]: input.checked}));
    const row = h('label', {class: 'set'}, words(r), h('span', {class: 'switch'}, input, h('span')));
    live[r.key] = {row, input, set: v => { input.checked = v; }};
    return row;
}

// "Meet Noodle again": he says hello the next time Fasla starts.
function introRow(r) {
    const btn = h('button', {class: 'b b-soft', text: r.button, onclick: () => save({[r.key]: false})});
    // greyed out while the introduction is already queued
    live[r.key] = {row: h('div', {class: 'set'}, words(r), btn), input: btn, set: v => { btn.disabled = !v; }};
    return live[r.key].row;
}

// One of a few, by name.
function pick(r) {
    const input = h('select', {name: r.key, 'aria-label': r.title}, r.options.map(([value, text]) => h('option', {value, text})));
    input.addEventListener('change', () => save({[r.key]: input.value}));
    const row = h('label', {class: 'set'}, words(r), input);
    live[r.key] = {row, input, set: v => {
        input.value = v;
        if (r.only === 'high')
            row.hidden = !prayerToday(settings, now())?.high;
    }};
    return row;
}

const KINDS = {intro: introRow, spin, pick, city: cityRow, switch: toggle};
const row = r => KINDS[r.kind](r);

// ---- prayer times: the city, and what today looks like with the settings as they are

let places = null;
async function cities() {
    places ??= new Places(await (await fetch(new URL('../core/data/cities.json', import.meta.url))).json());
    return places;
}

function cityRow(r) {
    const name = h('span', {class: 'set-sub'}), day = h('div', {class: 'day-times'});
    const btn = h('button', {class: 'set', name: r.key, onclick: () => go('settings', 'city')}, h('span', {class: 'set-text'}, h('span', {class: 'set-title', text: r.title}), name), icon('next'));
    live[r.key] = {row: btn, input: btn, set: v => {
        const p = placeOf(v);
        name.textContent = p?.name ?? P.noCity;
        if (p)
            cities().then(all => { name.textContent = [p.name, all.country(p)].filter(Boolean).join(', '); });
    }};
    // follows every prayer setting, see sync()
    live.day = {row: day, input: day, set: () => {
        const t = prayerToday(settings, now());
        day.hidden = !t;
        if (t)
            fill(day, h('h3', {text: t.title}), t.times.map(x => h('span', {}, h('small', {text: x.name}), h('b', {text: x.clock}))), h('small', {style: 'width:100%', text: t.method}));
    }};
    return [btn, day];
}

// The biggest cities on this computer's clock, and a search through all of them.
function cityPage() {
    const input = h('input', {class: 'search', type: 'search', name: 'city', placeholder: P.search, 'aria-label': P.search});
    const title = h('h2'), none = h('p'), list = h('div', {class: 'group-rows'});
    const show = async () => {
        const all = await cities(), text = input.value.trim();
        const found = text ? all.search(text) : all.suggest(new Intl.DateTimeFormat().resolvedOptions().timeZone, 6);
        title.textContent = !text && found.length ? P.near : '';
        none.textContent = text && !found.length ? P.none : '';
        fill(list, found.map(p => h('button', {class: 'set', 'data-city': p.name, onclick: () => {
            save({'prayer-place': JSON.stringify(p)});
            go('settings', 'prayer');
        }}, h('span', {class: 'set-text'}, h('span', {class: 'set-title', text: p.ar ? `${p.name} · ${p.ar}` : p.name}), h('span', {class: 'set-sub', text: all.country(p)})))));
    };
    input.addEventListener('input', show);
    show();
    setTimeout(() => input.focus());
    return [
        h('button', {class: 'back', onclick: () => go('settings', 'prayer')}, icon('back'), h('span', {text: PAGES.prayer})),
        input, h('section', {class: 'group'}, title, none, list), h('p', {class: 'version', text: P.source}),
    ];
}

function subPage() {
    return [
        h('button', {class: 'back', onclick: () => go('settings')}, icon('back'), h('span', {text: 'Settings'})),
        h('h1', {text: PAGES[page]}),
        ROWS.filter(g => g.page === page).map(g => h('section', {class: 'group'},
            g.title !== PAGES[page] && h('h2', {text: g.title}), g.description && h('p', {text: g.description}), h('div', {class: 'group-rows'}, g.rows.map(row).flat()))),
        // the version that is running, for whoever reports a problem
        page === 'numbers' && version && h('p', {class: 'version', text: U.have(version)}),
    ];
}

// ---- make him yours

function lookPage() {
    const him = noodle('watch', 0, {stage: 'look', breathe: true});
    const chips = [];
    const pick = (field, value) => {
        const next = choose(settings.look, field, value);
        if (lookKey(next) === lookKey(settings.look))
            return;
        spinOnce(him, () => save({look: JSON.stringify(next)}));
    };
    const rows = lookRows(settings.look).map(([field, values]) => h('div', {class: 'look-row', role: 'radiogroup', 'aria-label': L[field][0]}, h('div', {class: 'kick', text: L[field][0]}),
        h('div', {class: 'look-chips'}, values.map(v => {
            const b = h('button', {class: 'level', role: 'radio', 'data-look': `${field}-${v}`, text: L[field][1][v], onclick: () => pick(field, v)});
            chips.push([b, field, v]);
            return b;
        }))));
    live.look = {row: body, input: body, set: raw => {
        setLook(raw);
        for (const [b, field, v] of chips)
            b.setAttribute('aria-checked', chosen(raw, field) === v);
    }};
    return h('div', {class: 'dressing'}, h('div', {class: 'dressing-stage'}, him.el), h('div', {class: 'dressing-rows'}, rows));
}

// A turn on his heel: thin at the change, then a small landing.
function spinOnce(him, change) {
    if (calmMotion()) {
        change();
        return;
    }
    him.el.animate([{transform: 'scaleX(1)'}, {transform: 'scaleX(.06)'}], {duration: 130, easing: 'ease-in'}).onfinish = () => {
        change();
        him.setPose(him.pose === 'watch' ? 'intro' : 'watch');
        him.el.animate([{transform: 'scaleX(.06)'}, {transform: 'scale(1.06, .92)', offset: .5}, {transform: 'scale(.98, 1.03)', offset: .75}, {transform: 'none'}], {duration: 330, easing: 'ease-out'});
    };
}

// ---- drawing

function draw() {
    live = {};
    for (const b of tabs.children)
        b.setAttribute('aria-selected', b.dataset.tab === tab);
    tabs.querySelector('[data-tab=look]').textContent = fillIn(L.title, who);
    document.body.dataset.tab = tab;
    fill(body, ...[tab === 'look' ? lookPage() : page === 'main' ? mainPage() : page === 'city' ? cityPage() : subPage()].flat(3));
    sync();
}

function sync() {
    // the other one was picked: every title that names them, and her own rows of clothes
    if (whoOf(settings.look) !== who) {
        who = whoOf(settings.look);
        ROWS = rowsOf(who);
        setLook(settings.look);
        draw();
        return;
    }
    for (const [key, i] of Object.entries(live)) {
        if (document.activeElement !== i.input || i.input.type !== 'number')
            i.set(settings[key]);
    }
    // a row that only makes sense while its switch is on
    for (const r of ROWS.flatMap(g => g.rows).filter(x => x.dependsOn && live[x.key])) {
        live[r.key].row.classList.toggle('off', !settings[r.dependsOn]);
        live[r.key].input.disabled = !settings[r.dependsOn];
    }
}

function show(s) {
    settings = normalize(s);
    sync();
}

let asked = 0; // the menu can ask for his page while the window is open already
listen('settings', show);
listen('state', s => {
    if (s.tab && s.tab.n !== asked) {
        asked = s.tab.n;
        const to = s.tab.page ?? 'main';
        // nothing to set there before there is a city
        const sub = to === 'prayer' && !placeOf(s.settings?.['prayer-place']) ? 'city' : to;
        if (s.tab.name !== tab || (sub !== 'main' && sub !== page))
            go(s.tab.name, sub);
    }
});
invoke('load').then(d => {
    version = d?.version ?? '';
    settings = normalize(d?.settings);
    draw();
});
draw();
emit('hello');
