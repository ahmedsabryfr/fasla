// Walks every surface of the Windows app in mock mode and fails on any console error.
//   cd desktop && npm install && node scripts/check-mock.mjs [--shots <dir>] [--headed]
// Needs Playwright's Chromium (npx playwright install chromium, or the one in ~/.cache/ms-playwright).
// The macOS flow is checked by check-mock-mac.mjs; both use check-kit.mjs.
import {readFile} from 'node:fs/promises';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {BY_KEY, settingsFor} from '../../core/settings.js';
import {prayerSteps} from './check-prayer.mjs';
import {action, agrees, finish, frame, gone, launch, meet, mock, noPrayer, ok, openDesk, press, says, see, sel, setSetting, settle, shot, step, through, until, visible, warp} from './check-kit.mjs';

const here = dirname(fileURLToPath(import.meta.url));

// ---- the settings match the GNOME schema

console.log('settings schema');
await step('desktop keys have the GNOME names, defaults and ranges; only GNOME-only keys are missing', async () => {
    const xml = await readFile(join(here, '..', '..', 'extension', 'schemas', 'org.gnome.shell.extensions.fasla.gschema.xml'), 'utf8');
    const keys = [...xml.matchAll(/<key name="([^"]+)" type="(\w)"><default>([^<]+)<\/default>(?:<range min="(-?\d+)" max="(-?\d+)"\/>)?/g)];
    const desk = Object.fromEntries(settingsFor('windows').map(s => [s.key, s]));
    let n = 0;
    for (const [, name, type, def, min, max] of keys) {
        if (!BY_KEY[name].on?.length || BY_KEY[name].on.includes('windows')) {
            const s = desk[name];
            ok(s, `${name} is missing`);
            const want = type === 'b' ? def === 'true' : type === 's' ? def.replace(/'/g, '') : Number(def);
            ok(s.def === want, `${name} default ${s.def}, GNOME has ${want}`);
            if (min !== undefined)
                ok(s.min === Number(min) && s.max === Number(max), `${name} range ${s.min}..${s.max}, GNOME has ${min}..${max}`);
            n++;
        }
    }
    ok(n >= 21, `only ${n} keys compared`);
    ok(desk['feedback-toasts'], 'feedback-toasts is missing');
});

// ---- the mock desktop

await launch();

console.log('mock desktop, two monitors');
const page = await openDesk();
const pill = frame(page, 'pill').locator('.pill');
const openMenu = async () => {
    await settle(page); // a click within 250 ms of the menu closing does not reopen it
    await pill.click();
    await visible(page, 'popover');
};
const tone = async want => {
    await page.waitForFunction(w => window.__noodleMock.lastState?.bar?.tone === w, want, {timeout: 4000});
    ok(await pill.getAttribute('data-tone') === want, `the pill's tone is not ${want}`);
};

await step('the pill is his face and a line, no number', async () => {
    await visible(page, 'pill');
    await frame(page, 'pill').locator('.pill-line').waitFor();
    ok((await pill.innerText()).trim() === '', `the pill says "${await pill.innerText()}"`);
    await shot(page, '01-pill');
});

await step('first run: hello, then what he should watch, water off', async () => {
    await says(page, 'card', "Hi. I'm Noodle.", 6000);
    await agrees(page, 'card', 'hello');
    await shot(page, '02-hello');
    await press(page, 'card', 'Hi, Noodle');
    await agrees(page, 'card', 'watch');
    const on = await frame(page, 'card').getByRole('switch').evaluateAll(l => l.map(e => `${e.innerText.trim()} ${e.getAttribute('aria-checked')}`));
    ok(on.join('|') === 'Breaks true|Eyes true|Water false|Prayer true', on.join('|'));
    await shot(page, '03-watch');
    await press(page, 'card', "That's it, go");
    await noPrayer(page);
});

await step('the tray has an icon and a tooltip', async () => {
    const tip = await page.locator('#tray').getAttribute('title');
    ok(/^Fasla · \d+ min, then we both stand up$/.test(tip), `tooltip is "${tip}"`);
    const lit = await page.evaluate(() => [...document.getElementById('tray').getContext('2d').getImageData(0, 0, 32, 32).data].filter((v, i) => i % 4 === 3 && v > 0).length);
    ok(lit > 50, `tray icon has ${lit} drawn pixels`);
});

await step('the menu leads with what is next', async () => {
    await openMenu();
    await says(page, 'popover', /^(50|49) min then we both stand up rest your eyes .* stand up now in a call done today today noodle settings$/);
    ok(await frame(page, 'popover').locator('.road').count() === 2, 'two rows, no water');
    await shot(page, '04-menu');
});

await step('settings: one page, the numbers one level down, and a change reaches the timer', async () => {
    await press(page, 'popover', 'Settings');
    await gone(page, 'popover');
    await page.locator('[data-window="settings"]').waitFor();
    await see(page, 'settings', 'When you ignore him');
    ok(await frame(page, 'settings').locator('input[type=number]').count() === 0, 'numbers on the first page');
    await shot(page, '05-settings');
    await frame(page, 'settings').getByText('Times and numbers').click();
    const input = frame(page, 'settings').locator('input[name="move-every-min"]');
    await input.waitFor();
    ok(await input.inputValue() === '50', 'move-every-min is not 50');
    await input.fill('9');
    await input.press('Tab');
    await see(page, 'pill', /^[89]m$/); // the last ten minutes have a number
    await input.fill('50');
    await input.press('Tab');
    await frame(page, 'pill').locator('.pill-line').waitFor();
    await frame(page, 'settings').locator('.back').click();
    for (const level of ['gentle', 'strict', 'balanced']) {
        await frame(page, 'settings').locator(`[data-level=${level}]`).click();
        await page.waitForFunction(l => window.__noodleMock.lastState.settings.strictness === l, level);
    }
    await page.locator('[data-window="settings"] .bar button').click();
});

await step('"Noodle" in the menu opens Make him yours, and he changes everywhere', async () => {
    await openMenu();
    await press(page, 'popover', 'Make him yours');
    await frame(page, 'settings').locator('[data-look=outfit-hoodie]').click();
    await page.waitForFunction(() => window.__noodleMock.lastState.settings.look.includes('hoodie'));
    await shot(page, '06-yours');
    await frame(page, 'settings').locator('[data-look=outfit-desk]').click();
    await page.locator('[data-window="settings"] .bar button').click();
});

await step('Today is a page in the menu, and All history opens the window', async () => {
    await page.locator('#seed').click();
    await settle(page);
    await warp(page, 15 * 60);
    await openMenu();
    await press(page, 'popover', 'Today');
    await says(page, 'popover', /you stood up today/);
    ok(await frame(page, 'popover').locator('.days i').count() === 7, 'seven days');
    ok(await frame(page, 'popover').locator('.hills path').count() >= 2, 'a hill');
    await settle(page);
    await shot(page, '07-today');
    await press(page, 'popover', 'All history');
    await says(page, 'stats', 'Longest sit today');
    ok(await frame(page, 'stats').locator('.week-fill').count() >= 6, 'week bars from the seeded log');
    await shot(page, '08-history');
    await page.locator('[data-window="stats"] .bar button').click();
});

await step('eye break: a small panel, clicks go through it', async () => {
    await until(page, s => s.panel?.kind === 'eye', 3);
    await agrees(page, 'card', 'eye');
    ok(await through(page, 'card'), 'the eye panel takes clicks');
    await tone('eye');
    await shot(page, '09-eye');
    await warp(page, 25);
    await gone(page, 'card');
});

await step('due: the panel at the pill, with snooze', async () => {
    await page.locator('#to-due').click();
    await agrees(page, 'card', 'due');
    ok(!(await through(page, 'card')), 'the panel is click-through');
    await see(page, 'pill', /^now$/);
    const c = await frame(page, 'card').locator('.sheet').boundingBox(), p = await page.locator(sel('pill')).boundingBox();
    ok(c.y + c.height <= p.y + 8 && c.x < p.x && c.x + c.width > p.x + p.width / 2, 'the panel does not stand on the pill');
    await shot(page, '10-due');
});

await step('left alone it tucks away and he stays there, looking out', async () => {
    await warp(page, 21);
    await page.waitForFunction(() => window.__noodleMock.lastState.hang?.stay && !window.__noodleMock.lastState.panel);
    await settle(page);
    await visible(page, 'card');
    ok(await through(page, 'card'), 'he takes clicks');
    await shot(page, '11-hanging');
});

await step('3 minutes ignored: the bigger panel on every monitor, one warning sound at most', async () => {
    await warp(page, 3 * 60);
    for (const l of ['alert-0', 'alert-1']) {
        await visible(page, l);
        await agrees(page, l, 'late');
    }
    await see(page, 'pill', /^\dm late$/);
    await shot(page, '12-late');
});

await step('8 minutes ignored: the last call in the middle, the room dims, no grey by default', async () => {
    await warp(page, 5 * 60);
    for (const i of [0, 1]) {
        await visible(page, `glow-${i}`);
        await agrees(page, `alert-${i}`, 'final');
        await frame(page, `glow-${i}`).locator('.room.on').waitFor({state: 'attached'});
    }
    ok(await through(page, 'glow-0'), 'the room takes clicks');
    ok(!(await mock(page, m => m.gray)), 'grey without the setting');
    await shot(page, '13-final');
});

await step('the grey setting greys the screen at the last call', async () => {
    await setSetting(page, 'grayscale', true);
    ok(await mock(page, m => m.gray), 'not grey with the setting on');
    await setSetting(page, 'grayscale', false);
    ok(!(await mock(page, m => m.gray)), 'still grey after the setting went off');
});

await step('ten seconds of warning, then the break screen covers every monitor', async () => {
    await until(page, s => s.panel?.kind === 'warning', 2);
    await agrees(page, 'alert-0', 'warning');
    await shot(page, '14-warning');
    await warp(page, 11);
    await visible(page, 'take-0');
    await visible(page, 'take-1');
    await says(page, 'take-0', 'Stand up.');
    await page.waitForTimeout(1200);
    for (const l of ['alert-0', 'glow-0', 'card'])
        ok(await page.locator(sel(l)).count() === 0, `${l} still open during the break`);
    await tone('brk');
    await shot(page, '15-stage');
});

await step('the buttons come with the mouse; typing is teased, not blocked', async () => {
    await page.mouse.move(400, 400);
    await page.mouse.move(420, 410);
    await frame(page, 'take-0').locator('.take.awake').waitFor();
    await frame(page, 'take-0').locator('.take').click({position: {x: 40, y: 300}});
    for (const k of 'abc')
        await page.keyboard.press(k);
    await frame(page, 'take-0').locator('.tease.on').waitFor();
    await shot(page, '16-dock');
});

await step('Next stretch moves on, on both monitors', async () => {
    await press(page, 'take-0', 'Next stretch');
    await says(page, 'take-0', 'Reach up.');
    await says(page, 'take-1', 'Reach up.');
});

await step('a click on the other monitor brings the main one there', async () => {
    await frame(page, 'take-1').locator('.take').click({position: {x: 60, y: 200}});
    await frame(page, 'take-0').locator('.take.companion').waitFor();
    ok(await frame(page, 'take-1').locator('.take.companion').count() === 0, 'monitor 2 is still a companion');
    await frame(page, 'take-0').locator('.take').click({position: {x: 60, y: 200}});
    await frame(page, 'take-1').locator('.take.companion').waitFor();
});

await step('Esc let go early does nothing, held for 3 seconds it leaves', async () => {
    await page.keyboard.down('Escape');
    await frame(page, 'take-0').locator('.take.holding').waitFor();
    await page.waitForTimeout(1000);
    await page.keyboard.up('Escape');
    await page.waitForTimeout(2500);
    await visible(page, 'take-0');
    await page.keyboard.down('Escape');
    await page.waitForTimeout(3300);
    await page.keyboard.up('Escape');
    await gone(page, 'take-0');
});

await step('a break from the menu runs to the end: taller, one sound, and it is counted', async () => {
    await warp(page, 10);
    await openMenu();
    await press(page, 'popover', 'Stand up now');
    await says(page, 'take-0', 'Stand up.');
    const sounds = () => mock(page, m => m.log.filter(t => t.includes('sound complete')).length);
    const before = await sounds();
    await warp(page, 2 * 60 + 50);
    await says(page, 'take-0', 'Now walk.');
    await shot(page, '17-walk');
    await warp(page, 2 * 60 + 11, 1);
    await says(page, 'take-0', 'You look taller.');
    await shot(page, '18-taller');
    await warp(page, 5);
    await gone(page, 'take-0');
    ok(await sounds() === before + 1, `done sounds ${before} -> ${await sounds()}`);
});

await step('a live mic holds the break: a quiet pill, one dot', async () => {
    await page.locator('[data-reason="mic"]').check();
    await warp(page, 51 * 60);
    await tone('held');
    await frame(page, 'pill').locator('.pill-dot').waitFor({state: 'visible'});
    ok(!(await mock(page, m => m.lastState.panel)), 'a panel during a call');
    await openMenu();
    await says(page, 'popover', /shh\. .*one break is waiting/);
    await shot(page, '19-held');
    await page.keyboard.press('Escape');
    await page.locator('[data-reason="mic"]').uncheck();
    // a minute of grace after the call, then he says it is owed
    await until(page, s => s.panel?.kind === 'owed', 3);
    await agrees(page, 'card', 'owed');
    await shot(page, '20-owed');
    await press(page, 'card', 'Stand up');
    await visible(page, 'take-0');
    await warp(page, 5 * 60 + 10);
    await gone(page, 'take-0');
});

await step('a lock of 6 minutes counts as a break', async () => {
    const away = () => mock(page, m => JSON.stringify(m.docs.log).split('"away"').length);
    const before = await away();
    await page.locator('#lock').click();
    await see(page, 'pill', 'locked');
    await warp(page, 6 * 60);
    await page.locator('#unlock').click();
    await frame(page, 'pill').locator('.pill-line').waitFor();
    ok(await away() === before + 1, 'no away entry');
});

await step('done today: he goes home, no panels, and back again', async () => {
    await openMenu();
    await press(page, 'popover', 'Done today');
    await tone('off');
    await warp(page, 60 * 60);
    ok(!(await mock(page, m => m.lastState.panel)), 'a panel while paused');
    await openMenu();
    await press(page, 'popover', "I'm back");
    await frame(page, 'pill').locator('.pill-line').waitFor();
});

await step('water, once turned on, is a word in the pill and a click counts the glass', async () => {
    await setSetting(page, 'water-enabled', true);
    await until(page, s => s.bar.click === 'water', 20);
    await see(page, 'pill', 'water?');
    await shot(page, '21-water');
    await pill.click();
    await see(page, 'pill', /^\d of 8$/);
    ok(await page.locator(sel('popover')).evaluate(e => getComputedStyle(e).display === 'none' || getComputedStyle(e).visibility === 'hidden').catch(() => true), 'the menu opened too');
    await setSetting(page, 'water-enabled', false);
});

await step('a new version: one line, what is new, a failed download, later', async () => {
    await action(page, 'startBreak');
    await warp(page, 5 * 60 + 10);
    await gone(page, 'take-0');
    await page.locator('#update-offer').click();
    await settle(page);
    await until(page, s => s.panel?.kind === 'update', 2);
    await agrees(page, 'card', 'update');
    await press(page, 'card', "See what's new");
    await agrees(page, 'card', 'notes');
    await shot(page, '22-notes');
    await page.locator('#update-fails').check();
    await press(page, 'card', 'Update now');
    await says(page, 'card', "Hold still. I'm changing.");
    await says(page, 'card', "That didn't take.", 6000);
    await press(page, 'card', 'Later');
    await gone(page, 'card');
});

await step('the pill can be dragged', async () => {
    const box = await page.locator(sel('pill')).boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x - 200, box.y - 300, {steps: 8});
    await page.mouse.up();
    const moved = await page.locator(sel('pill')).boundingBox();
    ok(moved.y < box.y - 100, `pill y ${box.y} -> ${moved.y}`);
});

await step('the posture wiggle reaches the pill', async () => {
    const count = () => pill.evaluate(e => Number(e.dataset.wiggles ?? 0));
    const before = await count();
    await warp(page, 11 * 60);
    await settle(page);
    ok(await count() > before, 'no wiggle');
});
await page.close();

console.log('mock desktop, one monitor');
const one = await openDesk('?monitors=1');
await step('one monitor gets the break on one screen', async () => {
    await visible(one, 'pill');
    await meet(one);
    await one.locator('#tray').click({button: 'right'});
    await one.locator('#tray-menu [data-item="break"]').click();
    await says(one, 'take-0', 'Stand up.');
    ok(await one.locator(sel('take-1')).count() === 0, 'a second break window');
    await one.waitForTimeout(900);
    await shot(one, '23-one-monitor');
});
await one.close();

const still = await openDesk('?monitors=1');
await still.emulateMedia({reducedMotion: 'reduce'});
await step('reduced motion: the panel only fades, and the seconds are written', async () => {
    await meet(still);
    await still.locator('#to-due').click();
    await says(still, 'card', /\d+ s$/);
    await shot(still, '24-reduced');
});
await still.close();

await prayerSteps('windows');

await finish();
