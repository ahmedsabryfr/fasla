// The settings window: the same groups and rows as extension/prefs.js, from core/settings.js.
// Every change is saved at once; the native side writes the file and tells every window.
// The words follow the platform (pill or menu bar, monitor or display); macOS has no grey.
import {invoke, listen} from './bridge.js';
import {fill, h} from './dom.js';
import {ROWS, SCHEMA, normalize} from './settings-schema.js';
import {updates as U} from '../core/copy.js';

document.title = 'Noodle settings';
let settings = normalize({});
const inputs = {};
const page = h('div', {class: 'page'});
document.body.append(page);

function save(key, value) {
    settings = normalize({...settings, [key]: value});
    inputs[key].set(settings[key]);
    sync();
    invoke('save_settings', {settings});
}

function spin(key, title, sub) {
    const s = SCHEMA[key];
    const input = h('input', {type: 'number', min: s.min, max: s.max, step: 1, name: key, 'aria-label': title});
    input.addEventListener('change', () => save(key, Number(input.value)));
    const row = h('label', {class: 'set'}, h('span', {class: 'set-text'}, h('span', {class: 'set-title', text: title}), sub && h('span', {class: 'set-sub', text: sub})), input);
    inputs[key] = {row, set: v => { input.value = v; }, input};
    return row;
}

function toggle(key, title, sub) {
    const input = h('input', {type: 'checkbox', role: 'switch', name: key, 'aria-label': title});
    input.addEventListener('change', () => save(key, input.checked));
    const row = h('label', {class: 'set'}, h('span', {class: 'set-text'}, h('span', {class: 'set-title', text: title}), sub && h('span', {class: 'set-sub', text: sub})), h('span', {class: 'switch'}, input, h('span')));
    inputs[key] = {row, set: v => { input.checked = v; }, input};
    return row;
}

// "Meet Noodle again": he says hello the next time Noodle starts.
function introRow(r) {
    const btn = h('button', {class: 'btn ghost', text: r.button, onclick: () => save(r.key, false)});
    const row = h('div', {class: 'set'}, h('span', {class: 'set-text'}, h('span', {class: 'set-title', text: r.title}), r.sub && h('span', {class: 'set-sub', text: r.sub})), btn);
    // greyed out while the introduction is already queued
    inputs[r.key] = {row, set: v => { btn.disabled = !v; }, input: btn};
    return row;
}

const group = (g, rows) => h('section', {class: 'group'}, h('h2', {text: g.title}), g.description && h('p', {text: g.description}), h('div', {class: 'group-rows'}, rows));

// The groups, rows and words come from core/settings.js, for this platform.
fill(page,
    h('h1', {text: 'Settings'}),
    ROWS.map(g => group(g, g.rows.map(r => r.kind === 'intro' ? introRow(r) : r.kind === 'spin' ? spin(r.key, r.title, r.sub) : toggle(r.key, r.title, r.sub)))));

// the version that is running, under the last group (Updates), for whoever reports a problem
const version = h('p', {class: 'version', hidden: true});
page.append(version);

// a row that only makes sense while its switch is on
function sync() {
    for (const r of ROWS.flatMap(g => g.rows).filter(x => x.dependsOn)) {
        inputs[r.key].row.classList.toggle('off', !settings[r.dependsOn]);
        inputs[r.key].input.disabled = !settings[r.dependsOn];
    }
}

function show(s) {
    settings = normalize(s);
    for (const [key, i] of Object.entries(inputs)) {
        if (document.activeElement !== i.input)
            i.set(settings[key]);
    }
    sync();
}

listen('settings', show);
invoke('load').then(d => {
    show(d?.settings);
    if (d?.version) {
        version.textContent = U.have(d.version);
        version.hidden = false;
    }
});
