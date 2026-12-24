/* Who is drawn, as data: Noodle and his sister Noona (نونة). look.who picks one by key; missing or unknown is Noodle. Both share the skeleton, the height, the
   gloves, the line and every pose, so any pose, crop or prop works for either.
     key, name
     lash      two short lashes at the outer corner of each eye, in both face kits and on the tray icon
     top       the head top when the look names none (a HEAD_TOPS key, or hair of their own from CHARACTER_TOPS)
     outfit    the everyday clothes when the look names none
     prayer    {key: outfit}, prayer clothes; the first is the default */
import {OUTFITS, PRAYER_OUTFITS} from './garments.js';
import {DEFAULT_TOP} from './tops/index.js';

export const CHARACTERS = {
  noodle: {key: 'noodle', name: 'Noodle', lash: false, top: DEFAULT_TOP, outfit: OUTFITS.desk, prayer: PRAYER_OUTFITS.noodle},
  sister: {key: 'sister', name: 'Noona', lash: true, top: {style: 'bunches', colour: '#c9793a', tie: '#ff6f61'},
    outfit: {name: 'Tunic', skin: 'egg', top: {style: 'tunic', colour: '#ff6f61', print: '#fff2e0'}, bottom: {style: 'trousers', colour: '#4d6ea8'}, shoes: {kind: 'sneaker', colour: '#fff2e0'}},
    prayer: PRAYER_OUTFITS.sister},
};
export const characterOf = who => (Object.hasOwn(CHARACTERS, who) ? CHARACTERS[who] : CHARACTERS.noodle);
// the prayer clothes a look asks for: null when it asks for none; true or an unknown key is the character's default
export const prayerOutfit = (c, key) => (!key ? null : typeof key === 'string' && Object.hasOwn(c.prayer, key) ? c.prayer[key] : Object.values(c.prayer)[0]);
