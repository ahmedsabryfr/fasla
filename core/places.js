// Cities, for the prayer times: found by name, or suggested from the computer's own time zone. No location is asked
// for and nothing goes out. The list is core/data/cities.json (GeoNames, CC BY 4.0, made by tools/make_cities.py);
// the platform reads the file and passes it in, and only when someone is choosing.
//
// A place, as it is kept in the `prayer-place` setting: {name, ar, country, lat, lon, tz}.

export function placeOf(raw) {
    let o = raw;
    if (typeof o === 'string') {
        try {
            o = JSON.parse(o);
        } catch {
            return null;
        }
    }
    const ok = o && typeof o === 'object' && typeof o.name === 'string' && o.name && Number.isFinite(o.lat) && Number.isFinite(o.lon) &&
        Math.abs(o.lat) <= 90 && Math.abs(o.lon) <= 180 && validZone(o.tz);
    return ok ? {name: o.name, ar: typeof o.ar === 'string' ? o.ar : '', country: typeof o.country === 'string' ? o.country : '', lat: o.lat, lon: o.lon, tz: o.tz} : null;
}

export function validZone(tz) {
    try {
        return typeof tz === 'string' && !!tz && !!new Intl.DateTimeFormat('en', {timeZone: tz});
    } catch {
        return false;
    }
}

// "Asia/Calcutta" and "Asia/Kolkata" are one zone.
const canon = tz => {
    try {
        return new Intl.DateTimeFormat('en', {timeZone: tz}).resolvedOptions().timeZone;
    } catch {
        return tz;
    }
};

const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u064b-\u0655]/g, '').replace(/['’‘ʻ`-]/g, ' ')
    .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();

export class Places {
    constructor(data) {
        this._data = data;
        this._keys = null;
    }

    _place([, name, , ar, country, lat, lon, zone]) {
        return {name, ar: ar || '', country, lat, lon, tz: this._data.zones[zone]};
    }

    // "Egypt", for under a city's name.
    country(place) {
        return this._data.countries[place?.country] ?? '';
    }

    // The biggest cities on this computer's clock.
    suggest(tz, n = 4) {
        const want = canon(tz), zones = this._data.zones;
        let at = zones.indexOf(tz);
        if (at < 0)
            at = zones.findIndex(z => canon(z) === want);
        return at < 0 ? [] : this._data.cities.filter(c => c[7] === at).slice(0, n).map(c => this._place(c));
    }

    // By the start of the name, then the start of any word in it; big cities first.
    search(text, n = 8) {
        const q = plain(text);
        if (!q)
            return [];
        this._keys ??= this._data.cities.map(c => [...new Set([c[1], c[2], c[3]].filter(Boolean).map(plain))]);
        const first = [], later = [];
        for (let i = 0; i < this._keys.length && first.length < n; i++) {
            const keys = this._keys[i];
            if (keys.some(k => k.startsWith(q) || k.startsWith(`al ${q}`) || k.startsWith(`ال${q}`)))
                first.push(this._data.cities[i]);
            else if (later.length < n && keys.some(k => k.includes(` ${q}`)))
                later.push(this._data.cities[i]);
        }
        return [...first, ...later].slice(0, n).map(c => this._place(c));
    }
}
