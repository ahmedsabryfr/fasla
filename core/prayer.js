// Prayer times: worked out here, from a place and a date. Pure functions, no clock and no network. The sums are
// adhan-js (core/vendor/adhan.js, MIT); this file adds the methods people actually follow, the city's own calendar day,
// and the stretch of time each prayer has.
//
// Times are milliseconds since the epoch. A place is {name, country, lat, lon, tz} (core/places.js).
import * as Adhan from './vendor/adhan.js';

const MIN = 60000;
export const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
// What a day lists: the five, and sunrise, where Fajr ends.
export const MOMENTS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];

// ---- methods
//
// make(): adhan's parameters. add: minutes on top of them, what that country's own tables add. Each entry names who
// publishes the tables it follows.

const std = name => () => Adhan.CalculationMethod[name]();
const angles = (fajr, isha, interval = 0, maghrib = 0) => () => new Adhan.CalculationParameters('Other', fajr, isha, interval, maghrib);

export const METHODS = Object.freeze({
    egypt: {name: 'Egyptian General Authority of Survey', make: std('Egyptian'), add: {dhuhr: -1}},
    makkah: {name: 'Umm al-Qura, Makkah', make: std('UmmAlQura'), ramadanIsha: 30},
    mwl: {name: 'Muslim World League', make: std('MuslimWorldLeague')},
    karachi: {name: 'University of Islamic Sciences, Karachi', make: std('Karachi')},
    dubai: {name: 'Dubai', make: std('Dubai')},
    qatar: {name: 'Qatar Calendar House', make: std('Qatar'), ramadanIsha: 30},
    kuwait: {name: 'Kuwait', make: std('Kuwait')},
    turkey: {name: 'Diyanet, Turkey', make: std('Turkey')},
    singapore: {name: 'MUIS, Singapore', make: std('Singapore')},
    jakim: {name: 'JAKIM, Malaysia', make: angles(18, 18), add: {fajr: 2, sunrise: -1, dhuhr: 2, asr: 2, maghrib: 2, isha: 2}},
    kemenag: {name: 'Kemenag, Indonesia', make: std('Singapore'), add: {fajr: 2, sunrise: -2, dhuhr: 2, asr: 2, maghrib: 2, isha: 2}},
    tehran: {name: 'Institute of Geophysics, Tehran', make: std('Tehran')},
    jafari: {name: 'Shia Ithna-Ashari, Qum', make: angles(16, 14, 0, 4)},
    moonsighting: {name: 'Moonsighting Committee', make: std('MoonsightingCommittee')},
    isna: {name: 'Islamic Society of North America', make: std('NorthAmerica')},
});

const BY_COUNTRY = {};
for (const [method, list] of Object.entries({
    egypt: 'EG SD SS LY SY LB PS IL IQ JO',
    makkah: 'SA YE BH OM',
    karachi: 'PK IN BD AF NP LK',
    dubai: 'AE', qatar: 'QA', kuwait: 'KW', turkey: 'TR CY', singapore: 'SG BN', jakim: 'MY', kemenag: 'ID', tehran: 'IR',
    moonsighting: 'GB IE US CA',
})) {
    for (const c of list.split(' '))
        BY_COUNTRY[c] = method;
}

// The method most mosques of a country follow; the Muslim World League where no other is known.
export const methodFor = country => BY_COUNTRY[country] ?? 'mwl';

// How Fajr and Isha are found where the sky never gets dark enough in summer.
export const HIGH_LAT = Object.freeze({
    middle: Adhan.HighLatitudeRule.MiddleOfTheNight,
    seventh: Adhan.HighLatitudeRule.SeventhOfTheNight,
    twilight: Adhan.HighLatitudeRule.TwilightAngle,
});
export const HIGH_LAT_FROM = 48; // degrees: from here on it matters, and the setting shows
export const isHigh = place => Math.abs(place?.lat ?? 0) >= HIGH_LAT_FROM;

// ---- the city's calendar and clock

const formats = new Map();
function parts(tz, ms) {
    let f = formats.get(tz);
    if (!f) {
        f = new Intl.DateTimeFormat('en-GB', {timeZone: tz, calendar: 'gregory', numberingSystem: 'latn', hourCycle: 'h23',
            year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'});
        formats.set(tz, f);
    }
    const o = {};
    for (const p of f.formatToParts(new Date(ms)))
        o[p.type] = Number(p.value);
    return o;
}

const pad = n => String(n).padStart(2, '0');

// The day it is in tz: '2026-12-17'.
export function dayIn(tz, ms) {
    const p = parts(tz, ms);
    return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

// The clock on the wall in tz: '14:39'.
export function clockIn(tz, ms) {
    const p = parts(tz, ms);
    return `${pad(p.hour)}:${pad(p.minute)}`;
}

// How far tz is ahead of UTC at that moment, in minutes.
export function offsetIn(tz, ms) {
    const p = parts(tz, ms);
    return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - ms) / MIN);
}

const ymd = day => day.split('-').map(Number);
export function shiftDay(day, n) {
    const [y, m, d] = ymd(day);
    return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
export const weekday = day => new Date(`${day}T00:00:00Z`).getUTCDay();
export const isFriday = day => weekday(day) === 5;

let hijri = null;
function isRamadan(day) {
    hijri ??= new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {month: 'numeric', timeZone: 'UTC'});
    return Number(hijri.formatToParts(new Date(`${day}T12:00:00Z`)).find(p => p.type === 'month')?.value) === 9;
}

// ---- one day

// {fajr, sunrise, dhuhr, asr, maghrib, isha} for a place on one of its own calendar days, each in ms, or null on a day
// with no sunrise or sunset there. opts: {method (a METHODS name or 'auto'), hanafi, highLat ('auto' or a HIGH_LAT
// name), adjust {fajr: minutes...}}
export function timesFor(place, day, {method = 'auto', hanafi = false, highLat = 'auto', adjust = {}} = {}) {
    const M = METHODS[method] ?? METHODS[methodFor(place.country)];
    const at = new Adhan.Coordinates(place.lat, place.lon);
    const p = M.make();
    p.madhab = hanafi ? Adhan.Madhab.Hanafi : Adhan.Madhab.Shafi;
    p.highLatitudeRule = HIGH_LAT[highLat] ?? Adhan.HighLatitudeRule.recommended(at);
    for (const k of MOMENTS)
        p.adjustments[k] = (M.add?.[k] ?? 0) + (Number(adjust[k]) || 0);
    if (M.ramadanIsha && isRamadan(day))
        p.adjustments.isha += M.ramadanIsha;

    const run = d => {
        const [y, m, dd] = ymd(d);
        return new Adhan.PrayerTimes(at, new Date(y, m - 1, dd, 12), p);
    };
    let t = run(day);
    // near the date line the day of the sums is not the day on the wall
    if (!Number.isNaN(t.dhuhr?.getTime() ?? NaN)) {
        const got = dayIn(place.tz, t.dhuhr.getTime());
        if (got !== day)
            t = run(shiftDay(day, got > day ? -1 : 1));
    }
    const out = {};
    for (const k of MOMENTS) {
        const ms = t[k]?.getTime();
        if (!Number.isFinite(ms))
            return null;
        out[k] = ms;
    }
    return out;
}

// ---- the time each prayer has

// Every prayer from yesterday's Isha to the end of tomorrow, in order: {id: 'asr@2026-12-17', key, day, friday, at, end}.
// A prayer ends when the next one begins; Fajr ends at sunrise. now: any moment of the day in the middle.
export function schedule(place, now, opts) {
    const today = dayIn(place.tz, now), list = [];
    for (let n = -1; n <= 2; n++) {
        const day = shiftDay(today, n), t = timesFor(place, day, opts);
        if (t)
            list.push(...PRAYERS.map(key => ({id: `${key}@${day}`, key, day, friday: isFriday(day), at: t[key], end: key === 'fajr' ? t.sunrise : 0})));
    }
    list.forEach((w, i) => {
        w.end ||= list[i + 1]?.at ?? w.at + 6 * 60 * MIN;
    });
    return list;
}
