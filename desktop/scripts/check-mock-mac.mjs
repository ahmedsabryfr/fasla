// Walks every surface of the macOS app in mock mode (/mock/?os=mac) and fails on any console error:
// the menu bar item, the panel hanging from the menu bar, the dimmed room, the break screen over the menu bar and
// the Dock, and a display showing another app's fullscreen Space. Placement follows mock/mac.js.
//   cd desktop && node scripts/check-mock-mac.mjs [--shots <dir>] [--headed]
import {agrees, finish, frame, gone, launch, meet, mock, ok, openDesk, press, says, see, sel, setSetting, settle, shot, step, through, until, visible, warp} from './check-kit.mjs';
import {prayerSteps} from './check-prayer.mjs';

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
const openMenu = async (i = 0) => {
    await settle(page);
    await item(page, i).click();
    await visible(page, 'popover');
    await settle(page);
};
// the panel itself, on the page
const sheet = (p, label) => frame(p, label).locator('.sheet').last().boundingBox();

await step('Noodle lives in the menu bar of every display, a face and a line; no pill', async () => {
    await titled(page, /^$/);
    await settle(page);
    ok(await page.locator(sel('pill')).count() === 0, 'a pill window on macOS');
    for (const i of [0, 1]) {
        const lit = await item(page, i).locator('canvas').evaluate(c => [...c.getContext('2d').getImageData(0, 0, c.width, c.height).data].filter((v, k) => k % 4 === 3 && v > 0).length);
        ok(lit > 400, `display ${i}: item has ${lit} drawn pixels`);
        near((await item(page, i).locator('canvas').boundingBox()).height, 18, 'item height');
    }
    ok(/^Fasla · 50 min, then we both stand up$/.test(await item(page).getAttribute('title')), 'tooltip');
    await shot(page, 'mac-01-menubar');
});

await step('first run: he drops out of the menu bar and says hello', async () => {
    await says(page, 'card', 'I live up here', 6000);
    await agrees(page, 'card', 'hello');
    near((await sheet(page, 'card')).y, await barBottom(page, 0), 'panel top vs menu bar');
    await shot(page, 'mac-02-hello');
    await meet(page);
});

await step('a click on the item drops the menu from under it, on either display', async () => {
    for (const i of [1, 0]) {
        await openMenu(i);
        await says(page, 'popover', 'then we both stand up');
        const p = await sheet(page, 'popover'), it = await item(page, i).boundingBox(), s = await screen(page, i);
        near(p.y, await barBottom(page, i), 'menu top vs menu bar');
        ok(p.x < it.x && p.x + p.width > it.x + it.width, 'the menu is not under the item');
        ok(p.x >= s.x && p.x + p.width <= s.x + s.width, `menu not on display ${i}`);
        ok(await item(page, i).evaluate(e => e.classList.contains('open')), 'item not highlighted while open');
        if (!i)
            await shot(page, 'mac-03-menu');
        await empty(page, 0);
        await gone(page, 'popover');
    }
});

await step('settings speak macOS (no grey, no pill), and a change reaches the menu bar', async () => {
    await openMenu();
    await press(page, 'popover', 'Settings');
    await gone(page, 'popover');
    const w = frame(page, 'settings');
    await see(page, 'settings', 'When you ignore him');
    await shot(page, 'mac-04-settings');
    for (const sub of ['Quiet times', 'Times and numbers']) {
        await w.getByText(sub).click();
        await w.locator('.back').waitFor();
        const text = await w.locator('body').innerText();
        for (const word of [/pill/i, /taskbar/i, /Windows/, /monitor/i, /grey/i])
            ok(!word.test(text), `settings say ${word}`);
        if (sub === 'Quiet times')
            ok(text.includes('A Focus is on'), 'no Focus row');
        else
            ok(text.includes('Open Fasla when you log in'), 'no log in row');
        if (sub === 'Quiet times')
            await w.locator('.back').click();
    }
    ok(await w.locator('input[name="grayscale"]').count() === 0, 'grey toggle on macOS');
    const input = w.locator('input[name="move-every-min"]');
    await input.fill('9');
    await input.press('Tab');
    await titled(page, /^[89]m$/);
    await input.fill('50');
    await input.press('Tab');
    await titled(page, /^$/);
    await page.locator('[data-window="settings"] .bar button').click();
});

await step('right click on the item gives the plain menu, which opens the history', async () => {
    await page.locator('#seed').click();
    await settle(page);
    await item(page, 0).click({button: 'right'});
    await page.locator('#tray-menu [data-item="stats"]').click();
    await says(page, 'stats', 'Longest sit today');
    ok(await frame(page, 'stats').locator('.week-fill').count() >= 6, 'week bars');
    await page.locator('[data-window="stats"] .bar button').click();
});

// he is under his item, the panel's top on the menu bar
async function underItem(i) {
    const c = await sheet(page, 'card'), it = await item(page, i).boundingBox();
    near(c.y, await barBottom(page, i), 'panel top vs menu bar');
    ok(c.x < it.x && c.x + c.width > it.x + it.width / 2, 'the panel is not under the item');
}

await step('eye break: a small panel, clicks go through it', async () => {
    await warp(page, 15 * 60);
    await until(page, s => s.panel?.kind === 'eye', 3);
    await agrees(page, 'card', 'eye');
    ok(await through(page, 'card'), 'the eye panel takes clicks');
    await titled(page, /^\d+$/);
    await underItem(0);
    await shot(page, 'mac-05-eye');
    await warp(page, 25);
});

await step('due: the panel under the item, with snooze', async () => {
    await page.locator('#to-due').click();
    await agrees(page, 'card', 'due');
    ok(!(await through(page, 'card')), 'the panel is click-through');
    await titled(page, /^now$/);
    await underItem(0);
    await shot(page, 'mac-06-due');
});

await step('left alone it tucks away and he stays, hanging from the menu bar', async () => {
    await warp(page, 21);
    await until(page, s => s.hang?.stay && !s.panel, 1);
    await page.waitForTimeout(900);
    ok(await through(page, 'card'), 'he takes clicks');
    await shot(page, 'mac-07-hanging');
});

await step('3 minutes ignored: the bigger panel under the menu bar of every display', async () => {
    await warp(page, 3 * 60);
    for (const i of [0, 1]) {
        await visible(page, `alert-${i}`);
        await agrees(page, `alert-${i}`, 'late');
        near((await sheet(page, `alert-${i}`)).y, await barBottom(page, i), `display ${i}: panel top`);
    }
    await titled(page, /^\dm late$/);
    await shot(page, 'mac-08-late');
});

await step('8 minutes ignored: the last call in the middle of every display, the room dims', async () => {
    await warp(page, 5 * 60);
    for (const i of [0, 1]) {
        await agrees(page, `alert-${i}`, 'final');
        await frame(page, `glow-${i}`).locator('.room.on').waitFor({state: 'attached'});
        const g = await box(page, `glow-${i}`), s = await screen(page, i), a = await sheet(page, `alert-${i}`);
        ok(g.x === s.x && g.y === s.y && g.width === s.width && g.height === s.height, `the room does not cover display ${i}`);
        near(a.x + a.width / 2, s.x + s.width / 2, `display ${i}: panel centre`);
    }
    ok(await through(page, 'glow-0'), 'the room takes clicks');
    ok(!(await mock(page, m => m.gray)), 'grey on macOS');
    await shot(page, 'mac-09-final');
});

await step('clicks pass through the room to the app below', async () => {
    await display(page, 1).locator('[data-app="Safari"] .hero').click({position: {x: 50, y: 40}});
    ok(await mock(page, m => m.frontApp) === 'Safari', 'Safari did not get the click');
    await display(page, 0).locator('[data-app="Notes"] .side').click();
    ok(await mock(page, m => m.active) === 0, 'display 1 is not active again');
});

await step('the grey setting is never asked for on macOS', async () => {
    await setSetting(page, 'grayscale', true);
    ok(!(await mock(page, m => m.gray || m.want.gray)), 'grey with the setting on');
    await setSetting(page, 'grayscale', false);
});

await step('the break screen covers every display, menu bar and Dock included', async () => {
    await until(page, s => !!s.take, 2);
    await visible(page, 'take-0');
    await visible(page, 'take-1');
    await says(page, 'take-0', 'Stand up.');
    await page.waitForTimeout(1200);
    for (const i of [0, 1]) {
        const t = await box(page, `take-${i}`), s = await screen(page, i);
        ok(t.x === s.x && t.y === s.y && t.width === s.width && t.height === s.height, `take ${i} does not cover display ${i}`);
        ok(await hitAt(page, ...centre(await item(page, i).boundingBox())) === `take-${i}`, `menu bar ${i} is not covered`);
    }
    ok(await hitAt(page, ...centre(await display(page, 0).locator('.dock').boundingBox())) === 'take-0', 'the Dock is not covered');
    for (const l of ['alert-0', 'glow-0', 'card'])
        ok(await page.locator(sel(l)).count() === 0, `${l} still open during the break`);
    await shot(page, 'mac-10-stage');
});

const leave = async i => {
    await frame(page, `take-${i}`).locator('.take').click({position: {x: 40, y: 300}});
    await page.keyboard.down('Escape');
    await frame(page, `take-${i}`).locator('.take.holding').waitFor();
    await page.waitForTimeout(3300);
    await page.keyboard.up('Escape');
    await gone(page, `take-${i}`);
};
await step('typing is teased, and Esc held for 3 seconds leaves', async () => {
    await frame(page, 'take-0').locator('.take').click({position: {x: 40, y: 300}});
    for (const k of 'abc')
        await page.keyboard.press(k);
    await frame(page, 'take-0').locator('.tease.on').waitFor();
    await leave(0);
});

await step('another app full screen on display 2: no menu bar there, the panel comes in from its top edge', async () => {
    await warp(page, 10);
    await page.locator('[data-fullscreen="1"]').check();
    await slide(page);
    const s = await screen(page, 1);
    near(await barBottom(page, 1), s.y, 'menu bar still showing');
    ok(await mock(page, m => m.active) === 1, 'the fullscreen display is not the active one');
    await page.locator('#to-due').click();
    await agrees(page, 'card', 'due');
    const c = await sheet(page, 'card');
    near(c.y, s.y, 'panel top');
    ok(c.x >= s.x && c.x + c.width <= s.x + s.width, 'not on display 2');
    await shot(page, 'mac-11-fullscreen-due');
});

await step('the later panels and the break screen reach the fullscreen Space too', async () => {
    const s = await screen(page, 1);
    await until(page, st => st.panel?.kind === 'late');
    await agrees(page, 'alert-1', 'late');
    near((await sheet(page, 'alert-1')).y, s.y, 'panel top on the fullscreen display');
    await until(page, st => st.panel?.kind === 'final');
    await agrees(page, 'alert-1', 'final');
    await until(page, st => !!st.take, 2);
    // the active display (the fullscreen one) is the main one
    await says(page, 'take-1', 'All the way.');
    await frame(page, 'take-0').locator('.take.companion').waitFor();
    await page.waitForTimeout(900);
    await shot(page, 'mac-12-fullscreen-stage');
    await leave(1);
    await page.locator('[data-fullscreen="1"]').uncheck();
    await slide(page);
    ok(await barBottom(page, 1) > s.y + 20, 'menu bar did not come back');
    await empty(page, 0);
});

await step('a break started from the menu runs to the end', async () => {
    await warp(page, 10);
    await openMenu();
    await press(page, 'popover', 'Stand up now');
    await says(page, 'take-0', 'Stand up.');
    await warp(page, 5 * 60 + 1, 1);
    await says(page, 'take-0', 'You look taller.');
    await warp(page, 5);
    await gone(page, 'take-0');
});

await step('a live mic holds the break: a quiet item, and what waits is in the menu', async () => {
    await page.locator('[data-reason="mic"]').check();
    await warp(page, 51 * 60);
    ok(await mock(page, m => m.lastState.bar.tone === 'held' && m.lastState.bar.dot === 'pasta' && !m.lastState.panel), 'not held with a dot');
    await openMenu();
    await says(page, 'popover', 'One break is waiting');
    await shot(page, 'mac-13-held');
    await empty(page, 0);
    await page.locator('[data-reason="mic"]').uncheck();
    await until(page, s => s.panel?.kind === 'owed', 3);
    await press(page, 'card', 'Stand up');
    await visible(page, 'take-0');
    await warp(page, 5 * 60 + 10);
    await gone(page, 'take-0');
});

await step('a lock of 6 minutes counts as a break', async () => {
    const away = () => mock(page, m => JSON.stringify(m.docs.log).split('"away"').length);
    const before = await away();
    await page.locator('#lock').click();
    await warp(page, 6 * 60);
    await page.locator('#unlock').click();
    await settle(page);
    ok(await away() === before + 1, 'no away entry');
});

await step('the posture wiggle reaches the menu bar item', async () => {
    const before = await mock(page, m => m.wiggleFrames);
    await warp(page, 11 * 60);
    await page.waitForTimeout(1800);
    const after = await mock(page, m => m.wiggleFrames);
    ok(after >= before + 10, `wiggle frames ${before} -> ${after}`);
});
await page.close();

console.log('macOS mock desktop, one display');
const one = await openDesk('?os=mac&monitors=1', VIEW);
await step('one display gets the break, over the menu bar and the Dock', async () => {
    await meet(one);
    await item(one, 0).click({button: 'right'});
    await one.locator('#tray-menu [data-item="break"]').click();
    await says(one, 'take-0', 'Stand up.');
    ok(await one.locator(sel('take-1')).count() === 0, 'a second break window');
    ok(await hitAt(one, ...centre(await item(one, 0).boundingBox())) === 'take-0', 'menu bar is not covered');
    await one.waitForTimeout(900);
    await shot(one, 'mac-14-one-display');
});
await one.close();

const notchless = await openDesk('?os=mac&monitors=1&notch=0&fullscreen=1', VIEW);
await step('one display, no notch, an app full screen: the panel still comes, the menu still opens', async () => {
    await meet(notchless);
    const s = await screen(notchless, 0);
    near(await barBottom(notchless, 0), s.y, 'menu bar showing in the fullscreen Space');
    await notchless.locator('#to-due').click();
    await agrees(notchless, 'card', 'due');
    near((await sheet(notchless, 'card')).y, s.y, 'panel top');
    await shot(notchless, 'mac-15-one-display-fullscreen');
    // leave the Space: the menu bar is back, 24 points without a notch, and the menu hangs from it
    await notchless.locator('[data-fullscreen="0"]').uncheck();
    await slide(notchless);
    near(await barBottom(notchless, 0), s.y + 24, 'menu bar height without a notch');
    await item(notchless, 0).click();
    await visible(notchless, 'popover');
    await settle(notchless);
    near((await sheet(notchless, 'popover')).y, s.y + 24, 'menu top');
});
await notchless.close();

await prayerSteps('mac', VIEW);

await finish();
