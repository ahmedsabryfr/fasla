/* The wardrobe: data only. The body renderer (body.js) reads these fields; adding a garment is adding an entry that
   uses them, and an outfit picks garments by style and gives them colours. Field reference: README.md ("Garments").

   TOPS     a body ribbon on the spine (half width added to the torso's) and a sleeve ribbon on each arm.
            t0, t1      where the garment's body starts and ends along the spine (0 neck .. 1 pelvis; >1 runs past it)
            body        [[t, ease px], ...] half-width ease over the torso along the spine
            neck        'crew' | 'hood' | 'roll' | 'collar'          armhole  'set' (seam round the arm) | 'raglan'
            rib         height (spine t) of a ribbed hem band        hem      'arc' (only a hint; hems follow the pelvis tilt)
            sleeve      {t1: end along the arm (0..1), hw: [[t, ease px]], hem: px of a hem band, rib: t of a rib cuff,
                         slant: deg the cuff's edge is cut at, on the armpit side}
            robe        to the ankle (t1 is worked out from the pose); with it: drape (the isdal's cape), placket [t0, t1],
                        flowers {colour, centre}. sleeve.stay: the cuff stays at the wrist of a raised arm
            extras      pocket, strings, hood (a hood behind the head), stripes [t...] (with outfit stripe colour),
                        buttons [t...], print (outfit colour of a round chest print)
   BOTTOMS  seat [t0, t1] on the spine; leg {t1 along the leg, hw: [[t, ease]]}; turnup; bib (overalls)
   SHOES    in foot space (ankle 0,0, toe +x): parts [{p: [[x, y]...], w}], sole, detail {d, w} (a line in the core colour)
   OUTFITS  {name, skin (suggested skin when the look gives none), top: {style, colour, ...any TOPS field to override},
            bottom: {style, colour, ...}, shoes: {kind, colour}, hat: {style: 'beanie'|'chef', colour}, acc: 'glasses'|'headphones'} */

export const TOPS = {
  tee:    {t0: -.02, t1: .8, body: [[0, 2.4], [.8, 3.6]], neck: 'crew', armhole: 'set', sleeve: {t1: .3, hw: [[0, 2.2], [.3, 3.2]], hem: 3, slant: 12}, hem: 'arc'},
  hoodie: {t0: -.04, t1: .93, body: [[0, 5.4], [.45, 7.2], [.84, 7], [.93, 4.6]], neck: 'hood', armhole: 'raglan', rib: .08, sleeve: {t1: .9, hw: [[0, 5], [.55, 5.6], [.8, 5], [.9, 3.8]], rib: .1}, pocket: true, strings: true, hood: true},
  knit:   {t0: -.16, t1: .86, body: [[-.16, 1.4], [0, 2.8], [.86, 3]], neck: 'roll', armhole: 'set', rib: .07, sleeve: {t1: .86, hw: [[0, 3], [.86, 3]], rib: .09}, stripes: [.22, .37, .52, .67]},
  rain:   {t0: -.06, t1: 1.22, body: [[0, 3.6], [.35, 5], [1.22, 17]], neck: 'collar', armhole: 'raglan', sleeve: {t1: .84, hw: [[0, 5.4], [.84, 7.4]]}, buttons: [.2, .45, .7, .95], hem: 'arc'},
  // Noona's everyday top: a long-sleeved tunic to the hip
  tunic:  {t0: -.02, t1: 1.1, body: [[0, 2.4], [.5, 3.4], [1.1, 9]], neck: 'crew', armhole: 'set', sleeve: {t1: .86, hw: [[0, 2.4], [.86, 3]], hem: 2.4}, hem: 'arc'},
  // prayer clothes: robes to the ankle. Only for standing poses (README.md, "Prayer clothes")
  galabeya: {robe: true, t0: -.02, t1: 1.69, body: [[0, 3.6], [.35, 5], [1, 10], [1.69, 15]], neck: 'crew', placket: [.12, .36], sleeve: {t1: .88, hw: [[0, 4.2], [.88, 6]], stay: true}},
  isdal:    {robe: true, drape: true, t0: -.02, t1: 1.69, body: [[0, 4], [.35, 6.5], [1, 13], [1.69, 20]], sleeve: {t1: .88, hw: [[0, 4.6], [.5, 6], [.88, 8]], stay: true}},
};

export const BOTTOMS = {
  shorts:   {seat: [.74, 1.04], leg: {t1: .44, hw: [[0, 4.6], [.44, 7]]}},
  trousers: {seat: [.74, 1.04], leg: {t1: .88, hw: [[0, 4], [.88, 4.6]]}, turnup: true},
  overalls: {seat: [.74, 1.04], leg: {t1: .88, hw: [[0, 4.4], [.88, 5.2]]}, turnup: true, bib: true},
};

export const SHOES = {
  sneaker: {parts: [{p: [[-5, -1], [2, -2], [9, 0]], w: 12}], sole: true, detail: {d: 'M-1 -5.4 Q2.5 -3.2 4.6 -6.4', w: 1.4}},
  boot:    {parts: [{p: [[-4, -14], [-4, -2]], w: 13}, {p: [[-5, 0], [2, -1], [9.5, 1]], w: 12.5}], sole: true, detail: {d: 'M-10.6 -15 L2.6 -15', w: 1.6}},
  sock:    {parts: [{p: [[-4, -12], [-4, -2]], w: 11.5}, {p: [[-5, 0], [2, 0], [8.5, 1.2]], w: 12}]},
};

export const OUTFITS = {
  desk:   {name: 'Desk default', skin: 'egg', top: {style: 'tee', colour: '#7ef0c4', print: '#fff2e0'}, bottom: {style: 'trousers', colour: '#4d6ea8'}, shoes: {kind: 'sneaker', colour: '#ff6f61'}},
  hoodie: {name: 'Hoodie season', skin: 'spinach', hat: {style: 'beanie', colour: '#ff6f61'}, top: {style: 'hoodie', colour: '#c792ea'}, bottom: {style: 'shorts', colour: '#4a3a52'}, shoes: {kind: 'sneaker', colour: '#fff2e0'}},
  knit:   {name: "Chef's special", skin: 'ink', hat: {style: 'chef'}, acc: 'glasses', top: {style: 'knit', colour: '#fff2e0', stripe: '#ff6f61'}, bottom: {style: 'trousers', colour: '#9a6440'}, shoes: {kind: 'sneaker', colour: '#ffc95c'}},
  rain:   {name: 'Puddle weather', skin: 'tomato', top: {style: 'rain', colour: '#ffd54a'}, bottom: null, shoes: {kind: 'boot', colour: '#3d6b8f'}},
  dungas: {name: 'Weekend', skin: 'wheat', top: {style: 'tee', colour: '#ff6f61'}, bottom: {style: 'overalls', colour: '#4d6ea8'}, shoes: {kind: 'sneaker', colour: '#fff2e0'}},
};

/* Prayer clothes: {character: {key: outfit}}, the first key is the default and
   the chosen one (white galabeya, cream isdal with lilac flowers). Kept out of OUTFITS, so they are not a choice
   in the look settings: a look asks for them with `prayer` (characters.js). No shoes, only socks. */
const galabeya = (name, colour) => ({name, top: {style: 'galabeya', colour}, bottom: null, shoes: {kind: 'sock', colour: '#f7f1ea'}, hat: {style: 'taqiyah', colour: '#fff2e0'}});
const isdal = (name, colour, flowers) => ({name, top: {style: 'isdal', colour, ...(flowers ? {flowers} : {})}, bottom: null, shoes: {kind: 'sock', colour: '#f7f1ea'}, hat: {style: 'isdal', colour, ...(flowers ? {flowers} : {})}});
export const PRAYER_OUTFITS = {
  noodle: {
    a: galabeya('White galabeya', '#fbf7f2'),
    b: galabeya('Grey-blue galabeya', '#d6dde8'),
    c: galabeya('Beige galabeya', '#e6d6bc'),
    cap: {...OUTFITS.desk, name: 'Everyday clothes and the cap', hat: {style: 'taqiyah', colour: '#fff2e0'}},
  },
  sister: {
    a: isdal('Cream isdal, lilac flowers', '#fff2e0', {colour: '#c3b8ff', centre: '#8d80e0'}),
    b: isdal('Dusty rose isdal, cream flowers', '#f4c6cc', {colour: '#fff2e0', centre: '#e59aa6'}),
    c: isdal('Plain grey-blue isdal', '#9fb4cc'),
  },
};
