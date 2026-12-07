// What check-mock.mjs (Windows) and check-mock-mac.mjs share: steps, the browser, the mock's
// windows as iframes, and the console watch.
import {mkdir} from 'node:fs/promises';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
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

export async function launch() {
    server = await serve(0);
    base = `http://127.0.0.1:${server.address().port}`;
    browser = await chromium.launch({headless: !argv.includes('--headed')});
}

export async function openDesk(query = '', viewport = {width: 2720, height: 1000}) {
    const page = await browser.newPage({viewport});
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
export const warp = (page, seconds) => mock(page, (m, s) => m.warp(s), seconds);
export const shot = (page, name) => page.screenshot({path: join(shots, `${name}.png`)});
export const settle = page => page.waitForTimeout(400);

// The window `label` shows what the brain's picture says for `part` ('card' or 'alert'), word for word.
export async function agrees(page, label, part) {
    const want = await mock(page, (m, k) => m.lastState?.[k], part);
    ok(want, `no ${part} in the picture`);
    const words = [want.kicker, want.title, want.body, want.otherScreen, ...(want.buttons ?? []).map(b => b.label)].filter(Boolean);
    const shown = await frame(page, label).locator('body').innerText();
    const flat = t => t.replace(/\s+/g, ' ').trim().toLowerCase();
    for (const w of words)
        ok(flat(shown).includes(flat(w)), `${label} lacks "${w}"`);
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
