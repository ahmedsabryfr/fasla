// Walks every surface of the macOS app in mock mode (/mock/?os=mac) and fails on any console error:
// the menu bar item, cards hanging from the menu bar, the wash, the takeover over the menu bar and
// the Dock, and a display showing another app's fullscreen Space. Placement follows mock/mac.js.
//   cd desktop && node scripts/check-mock-mac.mjs [--shots <dir>] [--headed]
import {agrees, finish, frame, gone, launch, mock, ok, openDesk, see, sel, setSetting, settle, shot, step, visible, warp} from './check-kit.mjs';

const VIEW = {width: 2800, height: 1100};
const near = (a, b, what, tol = 1.5) => ok(Math.abs(a - b) <= tol, `${what}: ${Math.round(a)} vs ${Math.round(b)}`);

const display = (page, i) => page.locator(`.monitor[data-monitor="${i}"]`);
const item = (page, i = 0) => display(page, i).locator('.noodle-item');
const title = page => mock(page, m => m?.item?.title ?? null); // m is undefined until mock.js has loaded
const box = (page, label) => page.locator(sel(label)).boundingBox();
const screen = (page, i) => display(page, i).boundingBox();
// where the menu bar ends on display i: its top when it is hidden (fullscreen Space)
const barBottom = async (page, i) => {
    const s = await screen(page, i);
    const b = await display(page, i).locator('.menubar').boundingBox();
    return Math.max(s.y, b.y + b.height);
};
const titled = async (page, re, timeout = 4000) => {
    const end = Date.now() + timeout;
    let t;
    while (Date.now() < end) {
        t = await title(page);
        if (re.test(t ?? ''))
            return;
        await page.waitForTimeout(100);
    }
    throw new Error(`menu bar item says "${t}", wanted ${re}`);
};
// the iframe the pointer would hit at a page point
const hitAt = (page, x, y) => page.evaluate(([px, py]) => document.elementFromPoint(px, py)?.dataset?.label ?? document.elementFromPoint(px, py)?.className, [x, y]);
const centre = b => [b.x + b.width / 2, b.y + b.height / 2];
// a click on bare wallpaper; then wait out the 250 ms in which the popover will not reopen
const empty = async (page, i) => {
    await display(page, i).click({position: {x: 40, y: 700}});
    await page.waitForTimeout(300);
};
// the menu bar slides away and back in .25 s
const slide = page => page.waitForTimeout(400);

await launch();

console.log('macOS mock desktop, two displays');
const page = await openDesk('?os=mac', VIEW);

await step('Noodle lives in the menu bar of every display, with the minutes left; no pill', async () => {
    await titled(page, /^50m$/);
    ok(await page.locator(sel('pill')).count() === 0, 'a pill window on macOS');
    for (const i of [0, 1]) {
        const lit = await item(page, i).locator('canvas').evaluate(c => [...c.getContext('2d').getImageData(0, 0, c.width, c.height).data].filter((v, k) => k % 4 === 3 && v > 0).length);
        ok(lit > 400, `display ${i}: item has ${lit} drawn pixels`);
        const b = await item(page, i).locator('canvas').boundingBox();
        near(b.height, 18, 'item height');
    }
    ok(/^Noodle · 50 min till you stand up$/.test(await item(page).getAttribute('title')), 'tooltip');
    await shot(page, 'mac-01-menubar');
});

await step('first run: he says hello from the menu bar, once', async () => {
    await see(page, 'card', "Hi. I'm Noodle.", 6000);
    await see(page, 'card', /I live up here in the menu bar/);
});

await step('a click on the item drops the popover from under it', async () => {
    await item(page, 0).click();
    await visible(page, 'popover');
    await see(page, 'popover', 'MINUTE 0 OF 55');
    const p = await box(page, 'popover'), it = await item(page, 0).boundingBox();
    near(p.y, await barBottom(page, 0), 'popover top vs menu bar');
    ok(p.x < it.x && p.x + p.width > it.x + it.width, 'popover is not under the item');
    ok(await item(page, 0).evaluate(e => e.classList.contains('open')), 'item not highlighted while open');
    await shot(page, 'mac-02-popover');
    await empty(page, 0);
    await gone(page, 'popover');
});

await step('on the second display the popover hangs under that display\'s item', async () => {
    await item(page, 1).click();
    await visible(page, 'popover');
    const p = await box(page, 'popover'), s = await screen(page, 1);
    ok(p.x >= s.x && p.x + p.width <= s.x + s.width, 'popover not on display 2');
    near(p.y, await barBottom(page, 1), 'popover top vs menu bar');
    await empty(page, 0);
    await gone(page, 'popover');
});

await step('settings speak macOS (no grey, no pill), and a change reaches the menu bar', async () => {
    await item(page, 0).click();
    await frame(page, 'popover').getByText('Settings').click();
    await gone(page, 'popover');
    await page.locator('[data-window="settings"]').waitFor();
    const input = frame(page, 'settings').locator('input[name="move-every-min"]');
    await input.waitFor();
    const text = await frame(page, 'settings').locator('body').innerText();
    for (const word of [/pill/i, /taskbar/i, /Windows/, /monitor/i, /grey/i])
        ok(!word.test(text), `settings say ${word}`);
    for (const want of ['Warning in the menu bar', 'A Focus is on', 'Open Noodle when you log in', 'menu bar and Dock too'])
        ok(text.includes(want), `settings lack "${want}"`);
    ok(await frame(page, 'settings').locator('input[name="grayscale"]').count() === 0, 'grey toggle on macOS');
    await input.fill('30');
    await input.press('Tab');
    await titled(page, /^30m$/);
    await shot(page, 'mac-03-settings');
    await input.fill('50');
    await input.press('Tab');
    await titled(page, /^50m$/);
    await page.locator('[data-window="settings"] .bar button').click();
});

await step('right click on the item gives the menu, which opens the stats', async () => {
    await page.locator('#seed').click();
    await item(page, 0).click({button: 'right'});
    await page.locator('#tray-menu [data-item="stats"]').click();
    await see(page, 'stats', 'LONGEST SITTING STRETCH TODAY');
    ok(await frame(page, 'stats').locator('.week-fill').count() >= 6, 'week bars');
    await shot(page, 'mac-04-stats');
    await page.locator('[data-window="stats"] .bar button').click();
});

// the card hangs under the item, top on the menu bar. The toast: right edges lined up (the card's shadow margin
// is 22). The nudge: Noodle stands at its right, his middle under the item's middle (placement.js NUDGE_FIGURE).
async function underItem(i, kind = 'toast') {
    const c = await box(page, 'card'), it = await item(page, i).boundingBox();
    near(c.y, await barBottom(page, i), 'card top vs menu bar');
    if (kind === 'toast') {
        near(c.x + c.width, it.x + it.width + 22, 'card right vs item right');
        return;
    }
    const n = await frame(page, 'card').locator('.nudge > .noodle').boundingBox();
    const k = await frame(page, 'card').locator('.nudge > .card').boundingBox();
    near(n.x + n.width / 2, it.x + it.width / 2, 'Noodle under the item', 4);
    ok(k.x + k.width <= n.x + 1, 'the card is not to the left of Noodle');
    ok(n.height >= 140, `Noodle is ${Math.round(n.height)} px tall, not a whole figure`);
}

await step('20 minutes in: the eye toast drops from the item, click-through, the item counts down', async () => {
    await warp(page, 20 * 60);
    await visible(page, 'card');
    await see(page, 'card', /^\d+ s$/);
    ok(await page.locator(sel('card')).evaluate(e => e.classList.contains('through')), 'toast is not click-through');
    await titled(page, /^eyes \d+$/);
    await settle(page);
    await underItem(0);
    await shot(page, 'mac-05-eye');
});

await step('due: the nudge under the item, with snooze', async () => {
    await page.locator('#to-due').click();
    await settle(page);
    await see(page, 'card', 'Start break');
    await see(page, 'card', /more min/);
    await see(page, 'card', /BREAK IS DUE/);
    await agrees(page, 'card', 'card');
    ok(!(await page.locator(sel('card')).evaluate(e => e.classList.contains('through'))), 'nudge is click-through');
    await titled(page, /^now$/);
    await page.waitForTimeout(500);
    await underItem(0, 'nudge');
    await shot(page, 'mac-06-nudge');
});

await step('a nudge left alone for 20 seconds goes away', async () => {
    await warp(page, 21);
    await gone(page, 'card');
});

await step('3 minutes ignored: the nag top right under the menu bar, on every display', async () => {
    await warp(page, 3 * 60);
    await settle(page);
    for (const i of [0, 1]) {
        await visible(page, `alert-${i}`);
        await see(page, `alert-${i}`, /IGNORED FOR 3 MINUTES/);
        await agrees(page, `alert-${i}`, 'alert');
        const a = await box(page, `alert-${i}`), s = await screen(page, i);
        near(a.y, await barBottom(page, i), `display ${i}: nag top`);
        near(a.x + a.width, s.x + s.width, `display ${i}: nag right`);
    }
    await titled(page, /^\+\dm$/);
    await shot(page, 'mac-07-nag');
});

await step('8 minutes ignored: a dark wash and the glow over every display, card centred', async () => {
    await warp(page, 5 * 60);
    await settle(page);
    for (const i of [0, 1]) {
        await visible(page, `glow-${i}`);
        await frame(page, `glow-${i}`).locator('.wash').waitFor({state: 'attached'});
        await see(page, `alert-${i}`, /Takeover in \d+:\d\d/);
        await agrees(page, `alert-${i}`, 'alert');
        ok(!/colour/.test(await frame(page, `alert-${i}`).locator('body').innerText()), 'the colour line on macOS');
        const g = await box(page, `glow-${i}`), s = await screen(page, i), a = await box(page, `alert-${i}`);
        ok(g.x === s.x && g.y === s.y && g.width === s.width && g.height === s.height, `glow ${i} does not cover display ${i}`);
        near(a.x + a.width / 2, s.x + s.width / 2, `display ${i}: pressure card centre`);
    }
    ok(await page.locator(sel('glow-0')).evaluate(e => e.classList.contains('through')), 'glow is not click-through');
    ok(!(await mock(page, m => m.gray)), 'grey on macOS');
    await shot(page, 'mac-08-pressure');
});

await step('clicks pass through the wash to the app below', async () => {
    // a point beside the pressure card: its window (shadow margin included) takes clicks, as on Windows
    await display(page, 1).locator('[data-app="Safari"] .hero').click({position: {x: 50, y: 40}});
    ok(await mock(page, m => m.frontApp) === 'Safari', 'Safari did not get the click');
    ok(await display(page, 0).locator('.app-name').innerText() === 'Safari', 'menu bar does not show Safari');
    await display(page, 0).locator('[data-app="Notes"] .side').click();
    ok(await mock(page, m => m.active) === 0, 'display 1 is not active again');
});

await step('the grey setting is never asked for on macOS', async () => {
    await setSetting(page, 'grayscale', true);
    ok(!(await mock(page, m => m.gray || m.want.gray)), 'grey with the setting on');
    await setSetting(page, 'grayscale', false);
});

await step('15 minutes ignored: the takeover covers every display, menu bar and Dock included', async () => {
    await warp(page, 7 * 60);
    await settle(page);
    await visible(page, 'take-0');
    await visible(page, 'take-1');
    await see(page, 'take-0', 'GET UP.');
    await see(page, 'take-1', 'Stand up. All the way up.');
    for (const i of [0, 1]) {
        const t = await box(page, `take-${i}`), s = await screen(page, i);
        ok(t.x === s.x && t.y === s.y && t.width === s.width && t.height === s.height, `take ${i} does not cover display ${i}`);
        ok(await hitAt(page, ...centre(await item(page, i).boundingBox())) === `take-${i}`, `menu bar ${i} is not covered`);
    }
    ok(await hitAt(page, ...centre(await display(page, 0).locator('.dock').boundingBox())) === 'take-0', 'the Dock is not covered');
    for (const l of ['alert-0', 'glow-0', 'card'])
        ok(await page.locator(sel(l)).count() === 0, `${l} still open during the takeover`);
    await titled(page, /^\d:\d\d$/);
});

await step('typing during the takeover gets teased, not blocked', async () => {
    await frame(page, 'take-0').locator('.take').click();
    for (const k of 'abc')
        await page.keyboard.press(k);
    await frame(page, 'take-0').locator('.tease.on').waitFor();
    await shot(page, 'mac-09-takeover');
});

await step('Esc let go early does nothing; held for 3 seconds it leaves, as a skip', async () => {
    await page.keyboard.down('Escape');
    await page.waitForTimeout(1200);
    await page.keyboard.up('Escape');
    await page.waitForTimeout(2500);
    await visible(page, 'take-0');
    await page.keyboard.down('Escape');
    await frame(page, 'take-0').locator('.esc.holding').waitFor();
    await page.waitForTimeout(3300);
    await page.keyboard.up('Escape');
    await gone(page, 'take-0');
    await see(page, 'card', /Skipped|Noted/);
});

await step('another app full screen on display 2: no menu bar there, the nudge drops in at its top right', async () => {
    await warp(page, 10);
    await page.locator('[data-fullscreen="1"]').check();
    await slide(page);
    const s = await screen(page, 1);
    near(await barBottom(page, 1), s.y, 'menu bar still showing');
    ok(await mock(page, m => m.active) === 1, 'the fullscreen display is not the active one');
    await page.locator('#to-due').click();
    await settle(page);
    await see(page, 'card', 'Start break');
    await page.waitForTimeout(500);
    const c = await box(page, 'card');
    near(c.y, s.y, 'card top');
    near(c.x + c.width, s.x + s.width, 'card right');
    await shot(page, 'mac-10-fullscreen-nudge');
});

await step('the nag, the wash and the takeover reach the fullscreen Space too', async () => {
    await warp(page, 21 + 3 * 60);
    await settle(page);
    const s = await screen(page, 1);
    await see(page, 'alert-1', /IGNORED FOR 3 MINUTES/);
    near((await box(page, 'alert-1')).y, s.y, 'nag top on the fullscreen display');
    await warp(page, 5 * 60);
    await settle(page);
    await visible(page, 'glow-1');
    await shot(page, 'mac-11-fullscreen-pressure');
    await warp(page, 7 * 60);
    await settle(page);
    // the active display (the fullscreen one) gets the message and the Esc key
    await see(page, 'take-1', 'GET UP.');
    await see(page, 'take-0', 'Stand up. All the way up.');
    await shot(page, 'mac-12-fullscreen-takeover');
    await frame(page, 'take-1').locator('.take').click();
    await page.keyboard.down('Escape');
    await page.waitForTimeout(3300);
    await page.keyboard.up('Escape');
    await gone(page, 'take-1');
    await page.locator('[data-fullscreen="1"]').uncheck();
    await slide(page);
    ok(await barBottom(page, 1) > s.y + 20, 'menu bar did not come back');
    await empty(page, 0);
});

await step('a break started from the popover runs and ends as taken', async () => {
    await warp(page, 10);
    await item(page, 0).click();
    await frame(page, 'popover').getByText("Break now, I'm standing").click();
    await see(page, 'take-0', 'Go. Be vertical.');
    await frame(page, 'take-0').getByText('I drank a glass').click();
    await see(page, 'take-0', /^1 of 8$/);
    await warp(page, 5 * 60 + 5);
    await gone(page, 'take-0');
    await see(page, 'card', /Break done|Welcome back/);
});

await step('a live mic holds the break', async () => {
    await page.locator('[data-reason="mic"]').check();
    await warp(page, 51 * 60);
    await titled(page, /^held$/);
    await item(page, 0).click();
    await see(page, 'popover', /HELD · MIC IS LIVE/);
    await shot(page, 'mac-13-held');
    await empty(page, 0);
    await page.locator('[data-reason="mic"]').uncheck();
    await warp(page, 90);
    await see(page, 'card', /Start break/);
    await frame(page, 'card').getByText('Start break').click();
    await visible(page, 'take-0');
    await warp(page, 5 * 60 + 5);
    await gone(page, 'take-0');
});

await step('a lock of 6 minutes counts as a break', async () => {
    const before = await mock(page, m => JSON.stringify(m.docs.log).split('"away"').length);
    await page.locator('#lock').click();
    await warp(page, 6 * 60);
    await page.locator('#unlock').click();
    await titled(page, /^\d+m$/);
    const after = await mock(page, m => JSON.stringify(m.docs.log).split('"away"').length);
    ok(after === before + 1, `away entries ${before - 1} -> ${after - 1}`);
});

await step('the posture wiggle reaches the menu bar item', async () => {
    const before = await mock(page, m => m.wiggleFrames);
    await warp(page, 11 * 60);
    await page.waitForTimeout(1800);
    const after = await mock(page, m => m.wiggleFrames);
    ok(after >= before + 10, `wiggle frames ${before} -> ${after}`);
    await titled(page, /^\d+m$/);
});
await page.close();

console.log('macOS mock desktop, one display');
const one = await openDesk('?os=mac&monitors=1', VIEW);
await step('one display gets the break and the stretches, over the menu bar and the Dock', async () => {
    await titled(one, /^50m$/);
    await item(one, 0).click({button: 'right'});
    await one.locator('#tray-menu [data-item="break"]').click();
    await see(one, 'take-0', 'Go. Be vertical.');
    await see(one, 'take-0', 'Walk somewhere with a door.');
    ok(await one.locator(sel('take-1')).count() === 0, 'a second takeover window');
    ok(await hitAt(one, ...centre(await item(one, 0).boundingBox())) === 'take-0', 'menu bar is not covered');
    await shot(one, 'mac-14-one-display');
});
await one.close();

const flat = await openDesk('?os=mac&monitors=1&notch=0&fullscreen=1', VIEW);
await step('one display, no notch, an app full screen: the nudge still drops in, the popover still opens', async () => {
    await titled(flat, /^50m$/);
    const s = await screen(flat, 0);
    near(await barBottom(flat, 0), s.y, 'menu bar showing in the fullscreen Space');
    await flat.locator('#to-due').click();
    await see(flat, 'card', 'Start break');
    await flat.waitForTimeout(500);
    const c = await box(flat, 'card');
    near(c.y, s.y, 'card top');
    near(c.x + c.width, s.x + s.width, 'card right');
    await shot(flat, 'mac-15-one-display-fullscreen');
    // leave the Space: the menu bar is back, 24 points without a notch, and the popover hangs from it
    await flat.locator('[data-fullscreen="0"]').uncheck();
    await slide(flat);
    near(await barBottom(flat, 0), s.y + 24, 'menu bar height without a notch');
    await item(flat, 0).click();
    await visible(flat, 'popover');
    near((await box(flat, 'popover')).y, s.y + 24, 'popover top');
});
await flat.close();

await finish();
