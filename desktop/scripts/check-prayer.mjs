// The character choice and the prayer times on a mock desktop, for check-mock.mjs (Windows) and check-mock-mac.mjs:
// Noona is chosen at hello, the city is Cairo, and one winter day goes by with everything a prayer can do.
import {PRAYERS, dayIn, timesFor} from '../../core/prayer.js';
import {agrees, frame, gone, mock, ok, openDesk, press, says, see, sel, setSetting, settle, shot, step, through, until, visible, warp} from './check-kit.mjs';

const CAIRO = {name: 'Cairo', lat: 30.06, lon: 31.25, tz: 'Africa/Cairo', country: 'EG'};
const DAY = '2026-12-16'; // a Wednesday
const MIN = 60000;

export async function prayerSteps(os, viewport) {
    const T = timesFor(CAIRO, DAY, {method: 'egypt'});
    const pre = os === 'mac' ? 'mac-p' : 'p';
    const page = await openDesk(os === 'mac' ? '?os=mac' : '', viewport, 'Africa/Cairo');
    const at = ms => mock(page, (m, t) => m.at(t), ms);
    const state = (fn, arg) => mock(page, fn, arg);
    const bar = () => state(m => m.lastState.bar);
    const reason = (r, on) => page.locator(`[data-reason="${r}"]`).setChecked(on);
    const openMenu = async () => {
        await settle(page);
        await (os === 'mac' ? page.locator('.monitor[data-monitor="0"] .noodle-item') : frame(page, 'pill').locator('.pill')).click();
        await visible(page, 'popover');
        await settle(page);
    };
    const settings = page.locator('[data-window="settings"]');
    const closeSettings = async () => {
        await (os === 'mac' ? settings.locator('.traffic button, .bar button') : settings.locator('.bar button')).first().click();
        await settings.waitFor({state: 'detached'});
    };

    console.log(`${os}: Noona, and a day of prayer times in Cairo`);

    await step('hello: "I would rather have her", and Noona says hello instead', async () => {
        await says(page, 'card', "Hi. I'm Noodle.", 6000);
        await at(T.dhuhr + 40 * MIN);
        await shot(page, `${pre}01-hello-noodle`);
        await frame(page, 'card').locator('[data-action="firstWho"]').click();
        await says(page, 'card', "Hi. I'm Noona.");
        await agrees(page, 'card', 'hello');
        await shot(page, `${pre}02-hello-noona`);
        ok((await state(m => m.docs.settings.look)).includes('sister'), 'the choice was not saved');
    });

    await step('then what she watches, prayer among them, and the city, which is not guessed in silence', async () => {
        await press(page, 'card', 'Hi, Noona');
        await agrees(page, 'card', 'watch');
        await shot(page, `${pre}03-watch`);
        await press(page, 'card', "That's it, go");
        await agrees(page, 'card', 'city');
        ok(!(await state(m => m.docs.settings['prayer-place'])), 'a city before anyone chose one');
        await shot(page, `${pre}04-city`);
        await press(page, 'card', 'Cairo');
        await agrees(page, 'card', 'times');
        const p = await state(m => m.lastState.panel);
        ok([p.title].flat().join(' ') === 'Today in Cairo' && p.times.length === 6, JSON.stringify(p));
        await shot(page, `${pre}05-today-in-cairo`);
        await press(page, 'card', 'Looks right');
        await gone(page, 'card');
    });

    await step('with her, no word on any surface is about him', async () => {
        const said = await state(m => JSON.stringify([m.lastState.bar, m.lastState.menu]));
        ok(!/Noodle|\b(he|him|his)\b/i.test(said), said);
    });

    await step('ten minutes before: a line, and the chip counts down', async () => {
        await at(T.asr - 10 * MIN + 500);
        await agrees(page, 'card', 'praysoon');
        await says(page, 'card', 'Asr in 10 minutes.');
        await shot(page, `${pre}06-heads-up`);
        await warp(page, 12);
        await gone(page, 'card');
        ok((await bar()).text === 'Asr 10m', (await bar()).text);
    });

    await step('at the time: the card on one screen, and it stays', async () => {
        await at(T.asr + 1000);
        await agrees(page, 'card', 'pray');
        ok(!(await through(page, 'card')), 'the card is click-through');
        await shot(page, `${pre}07-card`);
        await warp(page, 5 * 60);
        await agrees(page, 'card', 'pray');
        ok(await page.locator(sel('alert-0')).count() === 0, 'an alert already');
    });

    await step('10 minutes: every screen. 20 minutes: a calm full screen, answered with one button', async () => {
        await warp(page, 5 * 60 + 20);
        for (const l of ['alert-0', 'alert-1'])
            await agrees(page, l, 'praybig');
        await shot(page, `${pre}08-every-screen`);
        await warp(page, 10 * 60);
        for (const l of ['take-0', 'take-1'])
            await visible(page, l);
        await says(page, 'take-0', 'Going now');
        await page.waitForTimeout(1300);
        await shot(page, `${pre}09-full-screen`);
        const t = await state(m => m.lastState.take);
        ok(t.prayer && t.light === 'lilac' && t.step.ring === null, JSON.stringify(t));
        await press(page, 'take-0', 'Going now');
        await gone(page, 'take-0');
    });

    await step('gone to pray: nothing speaks, and coming back is a short welcome', async () => {
        await page.locator('#idle').fill('240');
        await warp(page, 4 * 60);
        ok(!(await state(m => m.lastState.panel)), 'a panel while away');
        await page.locator('#idle').fill('0');
        await warp(page, 1);
        await agrees(page, 'card', 'prayback');
        await shot(page, `${pre}10-welcome-back`);
        await warp(page, 10);
        await gone(page, 'card');
    });

    await step('while the screen is shared: no card, a small wave and the name', async () => {
        await reason('share', true);
        await at(T.maghrib + 1000);
        await page.waitForFunction(() => window.__noodleMock.lastState.bar.wave);
        await page.waitForTimeout(900);
        await shot(page, `${pre}11-wave`);
        await page.waitForTimeout(1500);
        await shot(page, `${pre}11-wave-name`);
        ok(!(await state(m => m.lastState.panel)), 'a card on a shared screen');
        ok(/^Maghrib \d+:\d\d$/.test((await bar()).text), (await bar()).text);
        if (os === 'windows')
            ok(Number(await frame(page, 'pill').locator('.pill').getAttribute('data-waves')) === 1, 'the pill did not wave');
        await reason('share', false);
        await warp(page, 1);
        await agrees(page, 'card', 'pray');
    });

    await step('"In 10 minutes" comes twice, and then it is only Going now', async () => {
        for (let i = 0; i < 2; i++) {
            await press(page, 'card', 'In 10 minutes');
            await gone(page, 'card');
            await warp(page, 10 * 60 + 5);
            await agrees(page, 'card', 'pray');
        }
        ok(await frame(page, 'card').getByRole('button', {name: 'In 10 minutes'}).count() === 0, 'a third time');
        await frame(page, 'card').locator('[data-action="prayDismiss"]').click();
        await gone(page, 'card');
    });

    await step('Do Not Disturb, and done for today: the prayer still comes', async () => {
        await openMenu();
        await press(page, 'popover', 'Done today');
        await reason('dnd', true);
        await at(T.isha + 1000);
        await agrees(page, 'card', 'pray');
        ok(await state(m => m.lastState.v.paused), 'the breaks came back');
        await reason('dnd', false);
        await frame(page, 'card').locator('[data-action="prayDismiss"]').click();
        await openMenu();
        await press(page, 'popover', "I'm back");
    });

    await step('the menu has the next prayer, and a page with today', async () => {
        await openMenu();
        await says(page, 'popover', /fajr/);
        await shot(page, `${pre}12-menu`);
        await frame(page, 'popover').locator('[data-id="pray"]').click();
        await settle(page);
        ok(await frame(page, 'popover').locator('.ptime').count() === PRAYERS.length + 1, 'five prayers and the sunrise');
        await says(page, 'popover', 'Cairo');
        await shot(page, `${pre}13-menu-prayer`);
        await press(page, 'popover', 'Pause reminders: 3 days');
        await says(page, 'popover', 'until saturday');
        await press(page, 'popover', 'Turn back on');
        await says(page, 'popover', 'pause reminders');
    });

    await step('settings: today at the top, and a minute more moves it', async () => {
        await frame(page, 'popover').locator('[data-id="place"]').click();
        await settings.waitFor();
        await see(page, 'settings', 'Today in Cairo');
        await settle(page);
        await shot(page, `${pre}14-settings-prayer`);
        const before = await frame(page, 'settings').locator('.day-times').innerText();
        await setSetting(page, 'prayer-adjust-asr', 7);
        ok(await frame(page, 'settings').locator('.day-times').innerText() !== before, 'the times did not follow');
        await setSetting(page, 'prayer-adjust-asr', 0);
    });

    await step('another city is a search away, in Arabic too, and high latitudes get their own row', async () => {
        const s = frame(page, 'settings'), search = async text => {
            await s.locator('button[name="prayer-place"]').click();
            await s.locator('input[name="city"]').fill(text);
        };
        ok(await s.locator('[name="prayer-high-lat"]').isHidden(), 'the high latitude row in Cairo');
        await search('الإسكندرية');
        await s.locator('[data-city="Alexandria"]').first().waitFor();
        await s.locator('input[name="city"]').fill('oslo');
        await s.locator('[data-city="Oslo"]').first().waitFor();
        await shot(page, `${pre}15-city-search`);
        await s.locator('[data-city="Oslo"]').first().click();
        await see(page, 'settings', 'Today in Oslo');
        await s.locator('[name="prayer-high-lat"]').waitFor({state: 'visible'});
        await search('cairo');
        await s.locator('[data-city="Cairo"]').first().click();
        await see(page, 'settings', 'Today in Cairo');
        await closeSettings();
    });

    await step('a trip: the clock moves to another zone, and the panel says whose times these are', async () => {
        await state(m => void (m.zone = 'Europe/Istanbul'));
        await warp(page, 2);
        await agrees(page, 'card', 'prayzone');
        await shot(page, `${pre}16-trip`);
        await press(page, 'card', 'Keep Cairo');
        await gone(page, 'card');
        await state(m => void (m.zone = null));
        await warp(page, 2);
    });

    await step('the last call comes before the next prayer, for someone who never said', async () => {
        const next = timesFor(CAIRO, '2026-12-17', {method: 'egypt'});
        ok(dayIn(CAIRO.tz, next.asr) === '2026-12-17', 'the next day');
        await at(next.asr + 1000);
        await agrees(page, 'card', 'pray');
        await page.locator('#lock').click(); // away: most likely that was the prayer
        await at(next.asr + 60 * MIN);
        await page.locator('#unlock').click();
        await warp(page, 5);
        ok(!['pray', 'praybig'].includes(await state(m => m.lastState.panel?.kind)), 'asked again at once');
        await until(page, s => s.panel?.kind === 'pray', 20);
        const p = await state(m => m.lastState.panel);
        ok(/^Asr ends at \d+:\d\d\.$/.test(p.title.join(' ')), p.title.join(' '));
        ok(!p.buttons.some(b => b.action === 'prayLater'), 'later, at the last call');
        await agrees(page, 'card', 'pray');
        await shot(page, `${pre}17-last-call`);
        await press(page, 'card', 'Going now');
        await gone(page, 'card');
    });

    await step('Noona on the breaks too, and back to Noodle in the settings', async () => {
        await page.locator('#idle').fill('0');
        await warp(page, 31 * 60);
        await state(m => m.port('test', window).emit('action', {name: 'startBreak', arg: null}));
        await visible(page, 'take-0');
        await page.waitForTimeout(1300);
        await shot(page, `${pre}18-break-noona`);
        await state(m => m.port('test', window).emit('action', {name: 'leaveBreak', arg: null}));
        await gone(page, 'take-0');
        await openMenu();
        await press(page, 'popover', 'Make her yours');
        const s = frame(page, 'settings');
        await s.locator('[data-look="who-sister"]').waitFor();
        await settle(page);
        await shot(page, `${pre}19-look`);
        await s.locator('[data-look="who-noodle"]').click();
        await page.waitForFunction(() => /he|him/.test(JSON.stringify(window.__noodleMock.lastState.menu.foot)));
        await closeSettings();
    });
    await page.close();
}
