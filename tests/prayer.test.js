// The prayer times: against timetables that mosques and ministries publish, and the places and days that are easy to get wrong.
import GLib from 'gi://GLib';
import {MOMENTS, METHODS, PRAYERS, clockIn, dayIn, isHigh, methodFor, offsetIn, schedule, shiftDay, timesFor} from '../core/prayer.js';
import {Places, placeOf} from '../core/places.js';
import {done, eq, ok, test} from './harness.js';

const MIN = 60000;
const mins = hm => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3));
// Published times: Fajr, sunrise, Dhuhr, Asr, Maghrib, Isha, as printed. Cairo and Jakarta are newspapers that reprint
// the official table; the others are the publisher's own page. within: the most minutes we may differ. London's mosque
// rounds sunrise and Isha its own way, and Oslo's follows rules of its own in winter (Asr most of all): that is what
// "Match your mosque" is for. The Cairo, London days include both ends of summer time.
const TABLES = [
    {place: {name: 'Cairo', lat: 30.044, lon: 31.236, tz: 'Africa/Cairo', country: 'EG'}, from: 'gate.ahram.org.eg', within: 1, days: [
        ['2025-04-23', '03:47 05:19 11:53 15:29 18:27 19:50'],
        ['2025-10-31', '04:40 ----- 11:39 14:45 17:09 18:27'],
        ['2026-04-23', '03:47 05:20 11:53 15:29 18:27 19:50'],
        ['2026-04-24', '04:46 06:19 12:53 16:30 19:28 20:51'],
        ['2026-10-23', '05:35 07:02 12:39 15:51 18:16 19:34'],
        ['2026-10-29', '05:39 07:06 12:39 15:47 18:10 19:29'],
        ['2026-10-30', '04:39 06:07 11:39 14:46 17:10 18:28']]},
    {place: {name: 'Istanbul', lat: 41.008, lon: 28.978, tz: 'Europe/Istanbul', country: 'TR'}, from: 'namazvakitleri.diyanet.gov.tr', within: 1, days: [
        ['2026-12-24', '06:47 08:20 13:08 15:27 17:47 19:14'],
        ['2027-01-15', '06:50 08:20 13:18 15:44 18:06 19:31'],
        ['2027-03-21', '05:35 07:00 13:17 16:41 19:23 20:43'],
        ['2027-06-21', '03:24 05:25 13:11 17:11 20:47 22:38'],
        ['2027-09-22', '05:19 06:44 13:02 16:27 19:10 20:30'],
        ['2027-12-21', '06:46 08:18 13:07 15:25 17:45 19:12']]},
    {place: {name: 'Kuala Lumpur', lat: 3.139, lon: 101.687, tz: 'Asia/Kuala_Lumpur', country: 'MY'}, from: 'www.e-solat.gov.my', within: 1, days: [
        ['2026-01-15', '06:13 07:23 13:25 16:48 19:23 20:36'],
        ['2026-06-21', '05:52 07:05 13:18 16:44 19:27 20:43'],
        ['2026-09-22', '05:56 07:02 13:09 16:14 19:11 20:20'],
        ['2026-12-21', '06:01 07:12 13:14 16:37 19:11 20:26']]},
    {place: {name: 'London', lat: 51.507, lon: -0.128, tz: 'Europe/London', country: 'GB'}, from: 'www.eastlondonmosque.org.uk', within: {sunrise: 3, fajr: 3, isha: 7, other: 2}, days: [
        ['2026-01-15', '06:20 07:57 12:15 14:02 16:24 18:01'],
        ['2026-03-28', '04:09 05:42 12:11 15:34 18:30 19:48'],
        ['2026-03-29', '05:07 06:40 13:10 16:35 19:32 20:49'],
        ['2026-06-21', '02:40 04:40 13:07 17:25 21:25 22:43'],
        ['2026-10-24', '06:02 07:37 12:50 15:18 17:52 19:17'],
        ['2026-10-25', '05:04 06:39 11:50 14:17 16:50 18:17'],
        ['2026-12-21', '06:21 08:01 12:04 13:38 15:57 17:34']]},
    {place: {name: 'Jakarta', lat: -6.175, lon: 106.827, tz: 'Asia/Jakarta', country: 'ID'}, from: 'www.liputan6.com', within: 1, days: [
        ['2026-06-21', '04:40 ----- 11:58 15:19 17:51 19:05'],
        ['2026-12-21', '04:13 ----- 11:54 15:20 18:08 19:24']]},
    {place: {name: 'Oslo', lat: 59.913, lon: 10.752, tz: 'Europe/Oslo', country: 'NO'}, from: 'www.rabita.no', within: {fajr: 7, isha: 17, asr: 22, other: 5}, days: [
        ['2026-12-01', '06:28 08:51 12:10 13:30 15:25 17:34'],
        ['2026-12-21', '06:49 09:18 12:19 13:25 15:16 17:32'],
        ['2026-12-28', '06:51 09:20 12:23 13:30 15:21 17:36'],
        ['2026-12-29', '06:51 09:19 12:23 13:31 15:22 17:37']]},
];
const place = name => TABLES.find(t => t.place.name === name).place;
const CAIRO = place('Cairo'), LONDON = place('London'), OSLO = place('Oslo');
const wall = (p, t) => MOMENTS.map(k => clockIn(p.tz, t[k])).join(' ');

print('prayer');

for (const t of TABLES) {
    test(`${t.place.name} agrees with ${t.from}, ${t.days.length} days`, () => {
        for (const [day, printed] of t.days) {
            const got = timesFor(t.place, day, {method: 'auto'});
            printed.split(' ').forEach((want, i) => {
                if (want.startsWith('-'))
                    return;
                const k = MOMENTS[i], off = Math.abs(mins(clockIn(t.place.tz, got[k])) - mins(want));
                const most = typeof t.within === 'number' ? t.within : t.within[k] ?? t.within.other;
                ok(off <= most, `${day} ${k}: ${clockIn(t.place.tz, got[k])}, printed ${want}`);
            });
        }
    });
}

test('each country has the method its own mosques use', () => {
    eq(['EG', 'SA', 'TR', 'PK', 'MY', 'ID', 'GB', 'US', 'FR', '', undefined].map(methodFor),
        ['egypt', 'makkah', 'turkey', 'karachi', 'jakim', 'kemenag', 'moonsighting', 'moonsighting', 'mwl', 'mwl', 'mwl']);
    for (const m of Object.keys(METHODS)) {
        const t = timesFor(CAIRO, '2026-12-16', {method: m});
        ok(MOMENTS.every((k, i) => !i || t[k] > t[MOMENTS[i - 1]]), `${m} is out of order`);
    }
});

test('summer time in Cairo: an hour on the wall, a minute in the sky', () => {
    const a = timesFor(CAIRO, '2026-04-23'), b = timesFor(CAIRO, '2026-04-24');
    ok(Math.abs(b.dhuhr - a.dhuhr - 24 * 60 * MIN) < 2 * MIN, 'the sun jumped');
    eq([clockIn(CAIRO.tz, a.dhuhr), clockIn(CAIRO.tz, b.dhuhr)], ['11:53', '12:53']);
    eq([offsetIn(CAIRO.tz, a.dhuhr), offsetIn(CAIRO.tz, b.dhuhr)], [120, 180]);
});

test('Hanafi Asr is later, and the minutes for a mosque move one prayer only', () => {
    const a = timesFor(CAIRO, '2026-12-16'), h = timesFor(CAIRO, '2026-12-16', {hanafi: true}), m = timesFor(CAIRO, '2026-12-16', {adjust: {isha: -4}});
    ok(h.asr - a.asr > 30 * MIN && h.maghrib === a.maghrib, 'Hanafi');
    eq([m.isha - a.isha, m.fajr - a.fajr], [-4 * MIN, 0]);
});

test('Makkah: Isha is half an hour later in Ramadan', () => {
    const m = {name: 'Makkah', lat: 21.43, lon: 39.83, tz: 'Asia/Riyadh', country: 'SA'};
    const gap = day => { const t = timesFor(m, day); return Math.round((t.isha - t.maghrib) / MIN); };
    eq([gap('2027-01-20'), gap('2027-02-20')], [90, 120]);
});

test('high latitudes: summer nights in Oslo still have a Fajr and an Isha, one night apart', () => {
    ok(isHigh(OSLO) && isHigh(LONDON) && !isHigh(CAIRO), 'which places are high');
    const byRule = Object.fromEntries(['auto', 'middle', 'seventh', 'twilight'].map(r => [r, wall(OSLO, timesFor(OSLO, '2026-06-21', {highLat: r}))]));
    ok(new Set(Object.values(byRule)).size >= 3, 'the rules are the same');
    for (let d = '2026-05-01'; d < '2026-08-15'; d = shiftDay(d, 1)) {
        const list = schedule(OSLO, timesFor(OSLO, d).dhuhr);
        ok(list.every((w, i) => w.end > w.at && (!i || w.at >= list[i - 1].end - 1)), `${d} overlaps`);
    }
});

test('where the sun does not rise or set there is no made-up time', () => {
    const t = {name: 'Tromsø', lat: 69.65, lon: 18.96, tz: 'Europe/Oslo', country: 'NO'};
    eq(timesFor(t, '2026-06-21'), null);
    eq(schedule(t, Date.UTC(2026, 5, 21, 12)), []);
});

test('an Isha after midnight belongs to the evening before', () => {
    const r = {name: 'Reykjavik', lat: 64.15, lon: -21.94, tz: 'Atlantic/Reykjavik', country: 'IS'};
    const t = timesFor(r, '2026-06-21');
    eq(dayIn(r.tz, t.isha), '2026-06-22');
    const w = schedule(r, t.isha).find(x => t.isha >= x.at && t.isha < x.end);
    eq(w.id, 'isha@2026-06-21');
});

test('by the date line the day is the one on the wall', () => {
    for (const [name, lat, lon, tz] of [['Suva', -18.14, 178.44, 'Pacific/Fiji'], ['Apia', -13.83, -171.77, 'Pacific/Apia'], ['Auckland', -36.85, 174.76, 'Pacific/Auckland'], ['Honolulu', 21.31, -157.86, 'Pacific/Honolulu']]) {
        const t = timesFor({name, lat, lon, tz, country: ''}, '2026-12-16');
        eq(PRAYERS.map(k => dayIn(tz, t[k])), PRAYERS.map(() => '2026-12-16'), name);
    }
});

test('a year in Cairo: every moment belongs to at most one prayer, and Isha reaches the next Fajr', () => {
    for (let d = '2026-01-01', n = 0; n < 365; n += 5, d = shiftDay(d, 5)) {
        const list = schedule(CAIRO, timesFor(CAIRO, d).dhuhr);
        list.slice(1).forEach((w, i) => ok(w.at >= list[i].end && (list[i].key === 'fajr' || w.at === list[i].end), `${w.id}`));
    }
});

// ---- the cities

const places = new Places(JSON.parse(new TextDecoder().decode(GLib.file_get_contents(
    GLib.build_filenamev([GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0]), '..', 'core', 'data', 'cities.json']))[1])));

test('the cities on this clock, the biggest first, and none for a clock that names no place', () => {
    eq(places.suggest('Africa/Cairo', 2).map(p => p.name), ['Cairo', 'Alexandria']);
    eq(places.suggest('Asia/Calcutta', 1)[0].country, 'IN');
    eq([places.suggest('UTC'), places.suggest('Etc/GMT-3'), places.suggest('nonsense')], [[], [], []]);
});

test('search: in English or Arabic, without accents or hamzas, big cities first', () => {
    const top = t => places.search(t, 3)[0]?.name;
    eq(['cairo', 'القاهرة', 'الاسكندريه', 'london', 'istanbul', 'OSLO', 'riyadh'].map(top), ['Cairo', 'Cairo', 'Alexandria', 'London', 'Istanbul', 'Oslo', 'Riyadh']);
    eq([places.search(''), places.search('zzzzqq')], [[], []]);
    eq(places.country(places.search('cairo')[0]), 'Egypt');
});

test('every city has a real zone and a time for a winter and a spring day', () => {
    const data = places._data;
    eq(data.zones.filter(z => !placeOf({name: 'x', lat: 0, lon: 0, tz: z})), []);
    for (let i = 0; i < data.cities.length; i += 50) {
        const p = places._place(data.cities[i]);
        ok(placeOf(p) && timesFor(p, '2026-12-16') && timesFor(p, '2026-04-10'), `${p.name}, ${p.country}`);
    }
});

test('a saved city: anything in, a place or nothing out', () => {
    const cairo = places.search('cairo')[0];
    eq(placeOf(JSON.stringify(cairo)), cairo);
    eq(['', 'no', '{}', null, {...cairo, tz: 'Mars/Base'}, {...cairo, lat: 'x'}, {...cairo, lat: 120}].map(placeOf), Array(7).fill(null));
});

done();
