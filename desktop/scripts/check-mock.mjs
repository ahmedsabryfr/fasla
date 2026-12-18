// Walks every surface of the Windows app in mock mode and fails on any console error.
//   cd desktop && npm install && node scripts/check-mock.mjs [--shots <dir>] [--headed]
// Needs Playwright's Chromium (npx playwright install chromium, or the one in ~/.cache/ms-playwright).
// The macOS flow is checked by check-mock-mac.mjs; both use check-kit.mjs.
import {readFile} from 'node:fs/promises';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {BY_KEY, settingsFor} from '../../core/settings.js';
import {agrees, finish, frame, gone, launch, mock, ok, openDesk, see, sel, setSetting, settle, shot, step, visible, warp} from './check-kit.mjs';

const here = dirname(fileURLToPath(import.meta.url));

// Noodle in window `label`, found by `css`: his framing ('full' or 'bust') and his box on the page.
const figureIn = async (page, label, css) => {
    const n = frame(page, label).locator(css).first();
    return {frame: await n.getAttribute('data-frame'), cast: await n.getAttribute('data-cast'), box: await n.boundingBox()};
};

// ---- the settings match the GNOME schema

console.log('settings schema');
await step('desktop keys have the GNOME names, defaults and ranges; only GNOME-only keys are missing', async () => {
    const xml = await readFile(join(here, '..', '..', 'extension', 'schemas', 'org.gnome.shell.extensions.noodle-break.gschema.xml'), 'utf8');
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

await step('the pill shows Noodle and the minutes left', async () => {
    await visible(page, 'pill');
    await see(page, 'pill', /^50m$/);
    await shot(page, '01-pill');
});

await step('first run: he says hello from the pill, once', async () => {
    await see(page, 'card', "Hi. I'm Noodle.", 6000);
    await see(page, 'card', /I live down here/);
    // the first hello celebrates: the whole figure, not head and chest
    const f = await figureIn(page, 'card', '.toast .noodle');
    ok(f.frame === 'full' && f.cast === 'intro', `hello Noodle is ${f.frame} ${f.cast}`);
    ok(await mock(page, m => m.docs.settings?.['intro-shown']) === true, 'intro-shown not saved');
});

await step('the tray has an icon and a tooltip', async () => {
    const tip = await page.locator('#tray').getAttribute('title');
    ok(/^Noodle · 50 min till you stand up$/.test(tip), `tooltip is "${tip}"`);
    const lit = await page.evaluate(() => [...document.getElementById('tray').getContext('2d').getImageData(0, 0, 32, 32).data].filter((v, i) => i % 4 === 3 && v > 0).length);
    ok(lit > 50, `tray icon has ${lit} drawn pixels`);
});

await step('clicking the pill opens the popover', async () => {
    await frame(page, 'pill').locator('.pill').click();
    await visible(page, 'popover');
    await see(page, 'popover', 'MINUTE 0 OF 55');
    await see(page, 'popover', "Break now, I'm standing");
    // placement.js, asked through the brain: above the pill, right edges lined up, 4 px apart
    const [pill, pop] = [await page.locator(sel('pill')).boundingBox(), await page.locator(sel('popover')).boundingBox()];
    ok(Math.abs(pop.x + pop.width - pill.x - pill.width) < 1 && Math.abs(pop.y + pop.height + 4 - pill.y) < 1, 'popover above the pill');
    // the whole figure on a stage beside the headline, and the footer: Stats, Make him yours (greyed), Settings
    const f = await figureIn(page, 'popover', '.stage .noodle');
    ok(f.frame === 'full' && f.box.height >= 140, `popover Noodle is ${f.frame}, ${Math.round(f.box.height)} px`);
    const foot = frame(page, 'popover').locator('.foot-btns .fb');
    ok(await foot.count() === 3, 'three footer buttons');
    ok((await foot.allInnerTexts()).map(t => t.trim()).join('|') === 'Stats|Make him yours|Settings', 'footer words');
    ok(await foot.nth(1).isDisabled(), 'Make him yours is not greyed');
    ok(await frame(page, 'popover').locator('.row', {hasText: "Today's stats"}).count() === 0, 'stats still a row');
    await shot(page, '02-popover');
});

await step('the popover opens the settings window, and a change reaches the timer', async () => {
    await frame(page, 'popover').getByText('Settings').click();
    await gone(page, 'popover');
    await page.locator('[data-window="settings"]').waitFor();
    const input = frame(page, 'settings').locator('input[name="move-every-min"]');
    await input.waitFor();
    ok(await input.inputValue() === '50', 'move-every-min is not 50');
    await input.fill('30');
    await input.press('Tab');
    await see(page, 'pill', /^30m$/);
    await shot(page, '03-settings');
    await input.fill('50');
    await input.press('Tab');
    await see(page, 'pill', /^50m$/);
    await page.locator('[data-window="settings"] .bar button').click();
});

await step('the tray menu opens the stats window', async () => {
    await page.locator('#seed').click();
    await page.locator('#tray').click({button: 'right'});
    await page.locator('#tray-menu [data-item="stats"]').click();
    await see(page, 'stats', 'LONGEST SITTING STRETCH TODAY');
    await see(page, 'stats', 'This week');
    const bars = await frame(page, 'stats').locator('.week-fill').count();
    ok(bars >= 6, `${bars} week bars drawn from the seeded log`);
    const f = await figureIn(page, 'stats', '.stats-head .noodle');
    ok(f.frame === 'full' && f.box.height >= 180, `stats Noodle is ${f.frame}, ${Math.round(f.box.height)} px`);
    await shot(page, '04-stats');
    await page.locator('[data-window="stats"] .bar button').click();
});

await step('20 minutes in: the eye break toast, click-through', async () => {
    await warp(page, 20 * 60);
    await visible(page, 'card');
    await see(page, 'card', /^\d+ s$/);
    ok(await page.locator(sel('card')).evaluate(e => e.classList.contains('through')), 'toast is not click-through');
    const f = await figureIn(page, 'card', '.toast .noodle');
    ok(f.frame === 'bust' && f.cast === 'eye', `eye note Noodle is ${f.frame} ${f.cast}`);
    await shot(page, '05-eye');
});

await step('due: the nudge, with snooze', async () => {
    await page.locator('#to-due').click();
    await settle(page);
    await see(page, 'card', 'Start break');
    await see(page, 'card', /more min/);
    await see(page, 'card', /BREAK IS DUE/);
    await agrees(page, 'card', 'card');
    ok(!(await page.locator(sel('card')).evaluate(e => e.classList.contains('through'))), 'nudge is click-through');
    await see(page, 'pill', /^now$/);
    // Noodle stands beside the card, on its right, whole
    const f = await figureIn(page, 'card', '.nudge > .noodle');
    const c = await frame(page, 'card').locator('.nudge > .card').boundingBox();
    ok(f.frame === 'full' && f.box.height >= 160, `nudge Noodle is ${f.frame}, ${Math.round(f.box.height)} px`);
    ok(f.box.x >= c.x + c.width - 1, 'Noodle is not to the right of the card');
    ok(Math.abs(f.box.y + f.box.height - c.y - c.height) < 2, 'Noodle\'s feet are not on the card\'s bottom line');
    await shot(page, '06-nudge');
});

await step('a nudge left alone for 20 seconds goes away', async () => {
    await warp(page, 21);
    await gone(page, 'card');
});

await step('3 minutes ignored: the nag on every monitor', async () => {
    await warp(page, 3 * 60);
    await settle(page);
    for (const l of ['alert-0', 'alert-1']) {
        await visible(page, l);
        await see(page, l, /IGNORED FOR 3 MINUTES/);
        await agrees(page, l, 'alert');
        const f = await figureIn(page, l, '.nag .noodle');
        ok(f.frame === 'full' && f.cast === 'late' && f.box.height >= 180, `${l}: Noodle is ${f.frame} ${f.cast}, ${Math.round(f.box.height)} px`);
    }
    await see(page, 'pill', /^\+\dm$/);
    ok((await mock(page, m => m.log)).some(t => t.includes('dialog-warning')), 'no warning sound');
    await shot(page, '07-nag');
});

await step('8 minutes ignored: pressure glow on every monitor, no grey by default', async () => {
    await warp(page, 5 * 60);
    await settle(page);
    for (const i of [0, 1]) {
        await visible(page, `glow-${i}`);
        await see(page, `alert-${i}`, /Takeover in \d+:\d\d/);
        await agrees(page, `alert-${i}`, 'alert');
        // he stands on the card's top edge
        const f = await figureIn(page, `alert-${i}`, '.press > .noodle');
        const c = await frame(page, `alert-${i}`).locator('.press > .card').boundingBox();
        ok(f.frame === 'full' && f.cast === 'pressure', `pressure Noodle is ${f.frame} ${f.cast}`);
        ok(f.box.y < c.y && f.box.y + f.box.height > c.y && f.box.y + f.box.height < c.y + 40, 'Noodle is not standing on the card\'s top edge');
    }
    ok(!/colour/.test(await frame(page, 'alert-0').locator('body').innerText()), 'the colour line without grey');
    ok(await page.locator(sel('glow-0')).evaluate(e => e.classList.contains('through')), 'glow is not click-through');
    ok(!(await mock(page, m => m.gray)), 'grey without the setting');
    await shot(page, '08-pressure');
});

await step('the grey setting greys the screen at the pressure level', async () => {
    await setSetting(page, 'grayscale', true);
    ok(await mock(page, m => m.gray), 'not grey with the setting on');
    await shot(page, '09-pressure-grey');
    await setSetting(page, 'grayscale', false);
    ok(!(await mock(page, m => m.gray)), 'still grey after the setting went off');
});

await step('15 minutes ignored: the takeover covers every monitor', async () => {
    await warp(page, 7 * 60);
    await settle(page);
    await visible(page, 'take-0');
    await visible(page, 'take-1');
    await see(page, 'take-0', 'GET UP.');
    await see(page, 'take-1', 'Stand up. All the way up.');
    for (const l of ['alert-0', 'glow-0', 'card'])
        ok(await page.locator(sel(l)).count() === 0, `${l} still open during the takeover`);
    await see(page, 'pill', /^\d:\d\d$/);
});

await step('typing during the takeover gets teased, not blocked', async () => {
    await frame(page, 'take-0').locator('.take').click();
    for (const k of 'abc')
        await page.keyboard.press(k);
    await frame(page, 'take-0').locator('.tease.on').waitFor();
    await shot(page, '10-takeover');
});

await step('Esc let go early does nothing', async () => {
    await page.keyboard.down('Escape');
    await page.waitForTimeout(1200);
    await page.keyboard.up('Escape');
    await page.waitForTimeout(2500);
    await visible(page, 'take-0');
});

await step('Esc held for 3 seconds leaves, as a skip', async () => {
    await page.keyboard.down('Escape');
    await frame(page, 'take-0').locator('.esc.holding').waitFor();
    await page.waitForTimeout(3300);
    await page.keyboard.up('Escape');
    await gone(page, 'take-0');
    await see(page, 'card', /Skipped|Noted/);
    await shot(page, '11-after-skip');
});

await step('a break started from the popover runs and ends as taken', async () => {
    await warp(page, 10);
    await frame(page, 'pill').locator('.pill').click();
    await frame(page, 'popover').getByText("Break now, I'm standing").click();
    await see(page, 'take-0', 'Go. Be vertical.');
    await frame(page, 'take-0').getByText('I drank a glass').click();
    await see(page, 'take-0', /^1 of 8$/);
    await shot(page, '12-chosen-break');
    await warp(page, 5 * 60 + 5);
    await gone(page, 'take-0');
    await see(page, 'card', /Break done|Welcome back/);
});

await step('a live mic holds the break', async () => {
    await page.locator('[data-reason="mic"]').check();
    await warp(page, 51 * 60);
    await see(page, 'pill', /^held$/);
    ok(await page.locator(sel('card')).count() === 0 || !(await see(page, 'card', 'Start break', 500).then(() => true, () => false)), 'nudge during a call');
    await frame(page, 'pill').locator('.pill').click();
    await see(page, 'popover', /HELD · MIC IS LIVE/);
    await shot(page, '13-held');
    await page.locator('.monitor[data-monitor="1"]').click({position: {x: 50, y: 700}});
    await page.locator('[data-reason="mic"]').uncheck();
    // a minute of grace after the call, then the nudge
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
    await see(page, 'pill', 'locked');
    await warp(page, 6 * 60);
    await page.locator('#unlock').click();
    await see(page, 'pill', /^\d+m$/);
    const after = await mock(page, m => JSON.stringify(m.docs.log).split('"away"').length);
    ok(after === before + 1, `away entries ${before - 1} -> ${after - 1}`);
});

await step('done for today from the popover: a feedback toast, the pill says off, and back on duty', async () => {
    await frame(page, 'pill').locator('.pill').click();
    await frame(page, 'popover').getByText('Done for today').click();
    await see(page, 'card', "Done for today. I'm putting my feet up too.");
    await see(page, 'pill', /^off$/);
    await warp(page, 60 * 60);
    ok(await page.locator(sel('card')).count() === 0 && await page.locator(sel('alert-0')).count() === 0, 'a card while paused');
    await settle(page); // a click within 250 ms of the popover closing does not reopen it
    await frame(page, 'pill').locator('.pill').click();
    await see(page, 'popover', 'PAUSED');
    await frame(page, 'popover').getByText('Back on duty').click();
    await see(page, 'card', 'Back on duty. Sit up straight, we start fresh.');
    await see(page, 'pill', /^50m$/);
});

await step('the feedback-toasts setting turns the confirmations off', async () => {
    await setSetting(page, 'feedback-toasts', false);
    await warp(page, 10);
    await frame(page, 'pill').locator('.pill').click();
    await frame(page, 'popover').getByText('30 min').click();
    await settle(page);
    ok(!(await see(page, 'card', /Holding the break/, 800).then(() => true, () => false)), 'a toast with the setting off');
    await setSetting(page, 'feedback-toasts', true);
    // let go of the hold again, or the posture wiggle stays quiet
    await frame(page, 'pill').locator('.pill').click();
    await see(page, 'popover', /Holding, \d+ min left/);
    await frame(page, 'popover').getByText('Release').click();
    await see(page, 'card', 'Hold released. Back to normal volume.');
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
    const count = () => frame(page, 'pill').locator('.pill').evaluate(e => Number(e.dataset.wiggles ?? 0));
    const before = await count();
    await warp(page, 11 * 60);
    await settle(page);
    const after = await count();
    ok(after > before, `wiggles ${before} -> ${after}`);
});
await page.close();

console.log('mock desktop, one monitor');
const one = await openDesk('?monitors=1');
await step('a single monitor gets the break and the stretches on one screen', async () => {
    await visible(one, 'pill');
    await one.locator('#tray').click({button: 'right'});
    await one.locator('#tray-menu [data-item="break"]').click();
    await see(one, 'take-0', 'Go. Be vertical.');
    await see(one, 'take-0', 'Walk somewhere with a door.');
    ok(await one.locator(sel('take-1')).count() === 0, 'a second takeover window');
    await shot(one, '14-one-monitor');
});
await one.close();

await finish();
