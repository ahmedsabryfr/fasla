// Who is in the app: Noodle or his sister Noona, the one the user picked. The `look` setting says which (its `who`).
// Copy that names them is written with {name}, {he}, {him}, {his} and {noodle}; words() fills it in. Everything else
// they say is in the first person and works for both.
export const PEOPLE = Object.freeze({
    noodle: {name: 'Noodle', he: 'he', him: 'him', his: 'his', He: 'He', His: 'His', noodle: 'noodle', kin: 'sister', other: 'Noona'},
    sister: {name: 'Noona', he: 'she', him: 'her', his: 'her', He: 'She', His: 'Her', noodle: 'pasta', kin: 'brother', other: 'Noodle'},
});

export const isWho = who => typeof who === 'string' && Object.hasOwn(PEOPLE, who);

// Who a stored look asks for: the JSON text, or the object. Anything unknown is Noodle.
export function whoOf(raw) {
    let o = raw;
    if (typeof o === 'string') {
        try {
            o = JSON.parse(o);
        } catch {
            o = null;
        }
    }
    return isWho(o?.who) ? o.who : 'noodle';
}

const SLOT = /\{(name|he|him|his|He|His|noodle|kin|other)\}/g;

// The words for one of them. x: a string, or anything made of strings, lists and plain objects (a whole picture).
export function words(x, who) {
    const p = PEOPLE[who] ?? PEOPLE.noodle;
    const go = v => {
        if (typeof v === 'string')
            return v.includes('{') ? v.replace(SLOT, (_m, k) => p[k]) : v;
        if (Array.isArray(v))
            return v.map(go);
        if (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype)
            return Object.fromEntries(Object.entries(v).map(([k, w]) => [k, go(w)]));
        return v;
    };
    return go(x);
}
