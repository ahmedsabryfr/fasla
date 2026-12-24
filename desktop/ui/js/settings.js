// The settings window. It opens on one short page: what he watches, and what he does when you ignore him. The quiet
// times and the numbers are one level down, and "Make him yours" is his own page.
// The groups, rows and words come from core/settings.js, as in extension/prefs.js. Every change is saved at once; the
// native side writes the file and tells every window.
import {invoke, emit, listen} from './bridge.js';
import {fill, h, noodle, setLook} from './dom.js';
import {icon} from './icons.js';
import {ROWS, SCHEMA, normalize} from './settings-schema.js';
import {PAGES, STRICTNESS, strictnessOf} from '../core/settings.js';
import {LOOK_ROWS, choose, lookKey, normalizeLook} from '../core/cast.js';
import {look as L, updates as U} from '../core/copy.js';
import {calmMotion} from './actor.js';

document.title = 'Fasla settings';
let settings = normalize({});
let tab = 'settings';      // 'settings' or 'look'
let page = 'main';         // 'main', or one of PAGES
let version = '';
let live = {};             // key -> {row, set(value), input}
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

const COLOUR = {'move-enabled': 'var(--pasta)', 'eye-enabled': 'var(--sky)', 'water-enabled': 'var(--sky)'};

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
    const box = h('div', {class: 'strict'}, h('div', {class: 'levels', role: 'radiogroup', 'aria-label': 'When you ignore him'}, levels), say, him.el);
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

const row = r => r.kind === 'intro' ? introRow(r) : r.kind === 'spin' ? spin(r) : toggle(r);

function subPage() {
    return [
        h('button', {class: 'back', onclick: () => go('settings')}, icon('back'), h('span', {text: 'Settings'})),
        h('h1', {text: PAGES[page]}),
        ROWS.filter(g => g.page === page).map(g => h('section', {class: 'group'},
            g.title !== PAGES[page] && h('h2', {text: g.title}), g.description && h('p', {text: g.description}), h('div', {class: 'group-rows'}, g.rows.map(row)))),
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
    const rows = LOOK_ROWS.map(([field, values]) => h('div', {class: 'look-row', role: 'radiogroup', 'aria-label': L[field][0]}, h('div', {class: 'kick', text: L[field][0]}),
        h('div', {class: 'look-chips'}, values.map(v => {
            const b = h('button', {class: 'level', role: 'radio', 'data-look': `${field}-${v}`, text: L[field][1][v], onclick: () => pick(field, v)});
            chips.push([b, field, v]);
            return b;
        }))));
    live.look = {row: body, input: body, set: raw => {
        const l = normalizeLook(raw);
        setLook(raw);
        for (const [b, field, v] of chips)
            b.setAttribute('aria-checked', l[field] === v);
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
    document.body.dataset.tab = tab;
    fill(body, ...[tab === 'look' ? lookPage() : page === 'main' ? mainPage() : subPage()].flat(3));
    sync();
}

function sync() {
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
        if (s.tab.name !== tab)
            go(s.tab.name);
    }
});
invoke('load').then(d => {
    version = d?.version ?? '';
    settings = normalize(d?.settings);
    draw();
});
draw();
emit('hello');
