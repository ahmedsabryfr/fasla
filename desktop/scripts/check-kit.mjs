// What check-mock.mjs (Windows) and check-mock-mac.mjs share: steps, the browser, the mock's
// windows as iframes, and the console watch.
import {mkdir} from 'node:fs/promises';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {PANELS} from '../../core/panels.js';
import {serve} from './serve.mjs';

const here = dirname(fileURLToPath(import.meta.url));
export const argv = process.argv.slice(2);
export const shots = argv.includes('--shots') ? argv[argv.indexOf('--shots') + 1] : join(here, '..', '.check-out');
await mkdir(shots, {recursive: true});

let passed = 0, failed = 0;
const errors = [];

export async function step(name, fn) {
    try {
        await fn();
        passed++;
        console.log(`  ok   ${name}`);
    } catch (e) {
        failed++;
        console.log(`  FAIL ${name}\n       ${e.message.split('\n').slice(0, argv.includes('--verbose') ? 12 : 1).join('\n       ')}`);
    }
}

export function ok(cond, what) {
    if (!cond)
        throw new Error(what);
}

let server = null, browser = null, base = '';

// The mock's clock starts at the real time and a run warps it on by more than three hours. "Done today" ends at
// four in the morning, so a run started after midnight would see it end by itself. Every page therefore lives
// where it is ten in the morning now (tests/acceptance.sh does the same); --hour 1 starts at one instead.
const HOUR = argv.includes('--hour') ? Number(argv[argv.indexOf('--hour') + 1]) : 10;
function zoneWhereItIs(hour) {
    let ahead = hour - new Date().getUTCHours();
    if (ahead < -12)
        ahead += 24;
    else if (ahead > 14)
        ahead -= 24;
    return ahead ? `Etc/GMT${ahead > 0 ? '-' : '+'}${Math.abs(ahead)}` : 'UTC'; // Etc/GMT-3 is three hours ahead
}

export async function launch() {
    server = await serve(0);
    base = `http://127.0.0.1:${server.address().port}`;
    browser = await chromium.launch({headless: !argv.includes('--headed')});
}

export async function openDesk(query = '', viewport = {width: 2720, height: 1000}, timezoneId = zoneWhereItIs(HOUR)) {
    const page = await browser.newPage({viewport, timezoneId});
    page.on('console', m => {
        if (m.type() === 'error' || m.type() === 'warning')
            errors.push(`${m.type()}: ${m.text()} (${m.location().url})`);
    });
    page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
    await page.goto(`${base}/mock/${query}`);
    return page;
}

export const sel = label => `iframe[data-label="${label}"]`;
export const frame = (page, label) => page.frameLocator(sel(label));
export const visible = (page, label, timeout = 4000) => page.locator(sel(label)).waitFor({state: 'visible', timeout});
export const gone = (page, label, timeout = 4000) => page.locator(sel(label)).waitFor({state: 'hidden', timeout});
export const see = (page, label, text, timeout = 4000) => frame(page, label).getByText(text).first().waitFor({state: 'visible', timeout});
export const mock = (page, fn, arg) => page.evaluate(([f, a]) => new Function('m', 'a', `return (${f})(m, a)`)(window.__noodleMock, a), [fn.toString(), arg]);
export const warp = (page, seconds, step) => mock(page, (m, [s, d]) => d ? m.warp(s, d) : m.warp(s), [seconds, step]);
// Let the clock run in steps of `by` seconds until fn(state) is true.
export const until = (page, fn, by = 5) => page.waitForFunction(([f, d]) => {
    const m = window.__noodleMock;
    if (new Function('s', `return (${f})(s)`)(m.lastState))
        return true;
    m.warp(d, d);
    return false;
}, [fn.toString(), by], {timeout: 20000, polling: 60});
export const action = (page, name, arg = null) => mock(page, (m, [n, a]) => m.port('test', window).emit('action', {name: n, arg: a}), [name, arg]);
export const shot = (page, name) => page.screenshot({path: join(shots, `${name}.png`)});
export const settle = page => page.waitForTimeout(400);

// Text split over lines and coloured words: compare what a reader sees.
const flat = t => t.replace(/\s+/g, ' ').trim().toLowerCase();
export async function says(page, label, text, timeout = 4000) {
    const end = Date.now() + timeout;
    let shown = '';
    do {
        shown = flat(await frame(page, label).locator('body').innerText({timeout}));
        if (text instanceof RegExp ? text.test(shown) : shown.includes(flat(text)))
            return;
        await page.waitForTimeout(80);
    } while (Date.now() < end);
    throw new Error(`${label} says "${shown}", wanted ${text}`);
}

// The window `label` shows the panel the brain's picture has, word for word, at the size core/panels.js gives it.
export async function agrees(page, label, kind) {
    const want = await mock(page, m => m.lastState?.panel);
    ok(want?.kind === kind, `the panel is ${want?.kind}, not ${kind}`);
    for (const w of [want.kicker, [want.title].flat().join(' '), want.sub, ...want.buttons.map(b => b.label), want.link?.label].filter(Boolean))
        await says(page, label, w);
    await page.waitForTimeout(700); // the pour, or the grow
    const b = await frame(page, label).locator('.sheet').last().boundingBox(), s = PANELS[kind];
    ok(Math.abs(b.width - s.w) < 2 && Math.abs(b.height - s.h) < 2, `${kind} is ${Math.round(b.width)}x${Math.round(b.height)}, not ${s.w}x${s.h}`);
}

export const press = (page, label, name) => frame(page, label).getByRole('button', {name, exact: true}).click();
export const through = (page, label) => page.locator(sel(label)).evaluate(e => e.classList.contains('through'));

// First run: hello, then what he should watch, then the city for the prayer times. The runs that are not about them say
// no there (check-prayer.mjs says yes).
export async function meet(page) {
    await says(page, 'card', "Hi. I'm Noodle.", 6000);
    await press(page, 'card', 'Hi, Noodle');
    await says(page, 'card', 'What should I watch?');
    await press(page, 'card', "That's it, go");
    await noPrayer(page);
    ok(await mock(page, m => m.docs.settings?.['intro-shown']) === true, 'intro-shown not saved');
}

export async function noPrayer(page) {
    await says(page, 'card', 'Which city are you in?');
    await press(page, 'card', 'Not for me');
    await gone(page, 'card');
    ok(await mock(page, m => m.docs.settings?.['prayer-enabled']) === false, 'prayer-enabled not saved');
}

export async function setSetting(page, key, value) {
    await mock(page, (m, [k, v]) => m.port('test', window).invoke('save_settings', {settings: {...m.docs.settings ?? {}, ...m.lastState.settings, [k]: v}}), [key, value]);
    await settle(page);
}

// Close the browser, check the console, print the totals and exit.
export async function finish() {
    await browser.close();
    server.close();
    console.log('console');
    await step('no errors or warnings in any window', async () => {
        ok(errors.length === 0, `${errors.length}:\n${errors.join('\n')}`);
    });
    if (errors.length)
        console.log(errors.map(e => `       ${e}`).join('\n'));
    console.log(`\n${passed} passed, ${failed} failed. Screenshots in ${shots}`);
    process.exit(failed ? 1 : 0);
}
