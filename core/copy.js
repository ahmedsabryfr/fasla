// Every line Noodle says, or his sister Noona when she is the one picked. {name}, {he}, {him} and {his} are whoever is
// here (core/who.js words() fills them in). Few words: one line he says, one line that explains, one button. Early panels are Noodle,
// needy and dramatic. At the last call he goes deadpan.
//
// A title with an accent is a list: the last part is the coloured one ("You look" "taller.").

const pick = (list, seed) => list[Math.abs(Math.floor(seed)) % list.length];

const of = (n, total) => `${n} of ${total}`;
const mins = n => n === 1 ? '1 minute' : `${n} minutes`;

// ---- the panel, one entry per moment. title: \n breaks the line. {w} is the work time, {b} the break.

export const due = [
    {title: 'Up. Both of us.', sub: 'That was {w} minutes.'},
    {title: 'Knock knock.', sub: 'Your lower back. {w} minutes.'},
    {title: 'Psst. Stand up.', sub: "I'll do it with you."},
];
export const owed = [
    {title: "Call's over.\nYou owe me one.", sub: null},
    {title: 'I kept quiet.\nNow pay in legs.', sub: null},
];
export const late = [
    {title: 'Still here?\nMe too.', sub: 'I came out of the bar for this.', home: {pill: 'I climbed up here for this.'}},
    {title: "Hi. It's me.\nYour spine.", sub: 'You ignored the small one.'},
    {title: 'Second notice.', sub: 'The first one was polite.'},
];
export const final = [
    {title: 'Final notice.', sub: 'One of us has to stand up.\nI already am.'},
    {title: 'This is\nawkward.', sub: 'One of us has to stand up.\nI already am.'},
];
export const warning = {title: 'Break screen in'};
export const taken = {title: ['You look', 'taller.'], sub: null};
export const away = {title: ['You left.', "I'm proud."], sub: null};
export const eye = [
    {title: 'Look far away.', sub: 'Out of a window is best.'},
    {title: 'Eyes up.', sub: 'As far as you can see.'},
];
export const hello = {title: ["Hi. I'm", '{name}.'], sub: 'I live {here}\nand copy your spine.', go: 'Hi, {name}', other: 'Meet my {kin}'};
export const watch = {title: 'What should I watch?', go: "That's it, go"};

// the buttons
export const buttons = {
    up: 'Stand up',
    snooze: min => `${min} min`,
    lastSnooze: min => `Last ${min}`,
    snoozeName: (min, left) => `${min} more minutes, ${left} left`,
    skip: 'Skip',
    skipIt: 'Skip it',
    now: 'Go now',
    call: 'In a call',
};
// The streak, only on the day it grows.
export const streakGrew = n => n === 1 ? 'Day one of a streak.' : `${n} days in a row.`;

// A new version. `can` is what this platform does about it (caps.update in core/surfaces.js): 'install' (the
// desktop app updates itself) or 'notice' (GNOME: he only tells you, and the button opens the release page).
export const updates = {
    kicker: v => `Version ${v}`,
    title: "There's a newer me.",
    see: "See what's new",
    later: 'Later',
    skip: 'Skip this version',
    newTitle: "What's new",
    noNotes: 'Small repairs. Same spine.',
    install: 'Update now',
    working: "Hold still.\nI'm changing.",
    progress: (done, total) => total ? `${of(mb(done), mb(total))} MB` : `${mb(done)} MB`,
    failed: "That didn't take.",
    failedSub: "Nothing broke. I'm still the old me.",
    retry: 'Try again',
    updated: 'New me.\nSame spine.',
    updatedSub: (from, to) => `${from} to ${to}`,
    row: 'A newer me',
    have: v => `You have version ${v}`,
};
const mb = bytes => (bytes / 1048576).toFixed(1);

// ---- Noodle's home (the top bar item, the pill, the menu bar item) and the menu that hangs from it

export const bar = {
    left: min => `${min}m`,
    now: 'now',
    late: min => `${min}m late`,
    water: 'water?',
    glasses: of,
    spoken: (big, line) => `Fasla. ${big}, ${line}`,
    tooltip: (big, line) => `Fasla · ${big}, ${line}`,
};

export const home = {bar: 'up here', pill: 'down here', menubar: 'up here'};

// The top of the menu: a few big letters and a line under them.
export const head = {
    calm: ['{n} min', 'then we both stand up'],
    held: ['{n} min', '{why}, so I whisper'],
    waiting: ['Shh.', '{why}. One break is waiting.'],
    hold: ['{n} min', 'of quiet. I heard you.'],
    snoozed: ['{n} min', 'and no more excuses'],
    due: ['Now', 'Up. Both of us.'],
    late: ['{n} min late', 'I am still hanging here'],
    brk: ['{n}', 'left. Stay up.'],
    paused: ['Done', 'See you tomorrow.'],
    pausedShort: ['{n} min', 'till I am back'],
    eyes: ['{n} min', 'then we look out of a window'],
    water: ['{n} min', 'then a glass of water'],
    nothing: ['Hi.', 'Nothing to watch today.'],
};

export const menu = {
    eyes: 'Rest your eyes',
    up: 'Stand up',
    water: 'Water',
    min: n => `${n} min`,
    now: 'now',
    after: 'after the break',
    of,
    plusOne: '+1',
    plusOneName: 'I drank a glass of water',
    go: 'Stand up now',
    goDue: 'Stand up',
    call: 'In a call',
    callOver: "Call's over",
    done: 'Done today',
    back: "I'm back",
    skip: 'Skip',
    snooze: min => `${min} min`,
    today: 'Today',
    look: '{name}',
    lookName: 'Make {him} yours',
    settings: 'Settings',
    backTo: 'Back',
    history: 'All history',
};

// ---- prayer times. Plain words: no jokes, nothing about being late, nothing counted. {p} the prayer, {t} a time on
// the city's clock, {n} minutes. Names in sentences follow the `prayer-names` setting.

export const prayer = {
    names: {
        fajr: ['Fajr', 'الفجر'], sunrise: ['Sunrise', 'الشروق'], dhuhr: ['Dhuhr', 'الظهر'], jumuah: ["Jumu'ah", 'الجمعة'],
        asr: ['Asr', 'العصر'], maghrib: ['Maghrib', 'المغرب'], isha: ['Isha', 'العشاء'],
    },
    soon: '{p} in {n}.',
    time: ["It's time", 'for {p}.'],
    began: ['{p} began', 'at {t}.'],
    ends: ['{p} ends', 'at {t}.'],
    back: 'Welcome back.',
    going: 'Going now',
    later: 'In 10 minutes',
    dismiss: 'Dismiss',
    dismissName: 'Dismiss, nothing more about this prayer',
    zone: ['Your clock has moved.', 'Prayer times are still for {c}.'],
    zoneChange: 'Change city',
    zoneKeep: c => `Keep ${c}`,
    onBreak: {soon: '{p} in {n}', began: '{p} began at {t}'},
    chip: {left: (p, n) => `${p} ${n}m`, at: (p, t) => `${p} ${t}`},
    row: 'Prayer times',
    choose: 'choose a city',
    now: 'now',
    pausedRow: 'paused',
    // the page inside the menu
    next: 'next prayer, in {n}',
    nowLine: 'since {t}',
    pausedBig: 'Paused',
    pausedLine: 'until {d}',
    cityTime: c => `${c} time`,
    pauseTitle: 'Pause reminders',
    pauses: [['Today', 0], ['3 days', 3], ['7 days', 7]],
    resume: 'Turn back on',
    days: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    // the first run
    cityTitle: 'Which city are you in?',
    citySub: 'For the prayer times. It stays on this computer.',
    other: 'Another city',
    notForMe: 'Not for me',
    today: c => `Today in ${c}`,
    right: 'Looks right',
    adjust: 'Adjust',
    // the settings
    search: 'Search for a city',
    near: 'On this computer\'s clock',
    none: 'No city by that name. Try the nearest bigger one.',
    noCity: 'Choose one to start',
    source: 'City list: GeoNames, CC BY 4.0. Sums: adhan-js, MIT.',
};

// The Today page, inside the menu.
export const today = {
    big: n => n === 0 ? 'Not yet' : n === 1 ? 'Once' : n === 2 ? 'Twice' : `${n} times`,
    line: 'you stood up today',
    ouch: t => `${t}, ouch`,
    now: 'now',
    names: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
};

// ---- the break screen

export const stage = {
    next: 'Next stretch',
    water: 'I drank a glass',
    meeting: "I'm in a meeting",
    leave: 'Leave early',
    finish: 'Finish now',
    hold: 'hold',             // on the button that has to be held down
    escName: 'Press and hold to leave the break',
    esc: 'Or hold Esc',
    locked: 'Strict: no early exit',
    end: {title: ['You look', 'taller.'], sub: 'Your screen is back.'},
    companion: 'click to bring {him} here',
};

// The stretches: [what to do, the coloured word], one line of coaching, seconds, and who Noodle plays (core/cast.js).
export const stretches = [
    {title: ['Stand', 'up.'], sub: 'All the way.', sec: 20, cast: 'step-stand'},
    {title: ['Reach', 'up.'], sub: 'Both arms. Higher.', sec: 30, cast: 'step-reach'},
    {title: ['Lean', 'over.'], sub: 'Let your arm pull you.', sec: 40, cast: 'step-lean'},
    {title: ['Arm', 'across.'], sub: 'Pull it in. Then the other.', sec: 40, cast: 'step-cross'},
    {title: ['Drop your', 'ear.'], sub: 'To your shoulder. Slowly.', sec: 30, cast: 'step-neck'},
];
export const walk = {title: ['Now', 'walk.'], sub: 'Somewhere with a door.', water: 'Somewhere with water.', cast: 'step-walk'};

export const tease = [
    n => `${n} keys. Your hands aren't on a break either.`,
    () => "Still typing. I'm telling your spine.",
    n => `${n} keys. I count these too.`,
    () => 'Typing during a break. Bold. Wrong, but bold.',
];

// ---- the history window ("All history")

export const stats = {
    kicker: 'Longest sit today',
    firstDay: "Day one. I'm counting from now.",
    quietToday: 'Nothing yet today. Fresh {noodle}.',
    emptyWeek: 'No week to show yet. Take a few breaks first.',
    stillGoing: from => `${from} to now, still going`,
    fromTo: (from, to) => `${from} to ${to}`,
    // what Noodle thinks of the longest sit, by minutes
    verdict: [
        [1, 'Nothing on record yet. A clean sheet.'],
        [55, 'Under an hour. Your spine sends its regards.'],
        [90, 'A bit long. I leaned the whole time.'],
        [120, "That one hurt. Don't beat it."],
        [Infinity, 'I was a croissant by the end of that. Please.'],
    ],
    moves: 'times up',
    streak: 'streak',
    skipped: 'skipped',
    water: 'glasses',
    today: 'Today',
    week: 'This week',
    weekNote: 'Bars show how many breaks you took. Above the line keeps the streak.',
    legend: [['sit', 'sitting'], ['taken', 'taken'], ['snoozed', 'after a snooze'], ['skipped', 'skipped'], ['eye', 'eye break']],
    dayNames: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    todayName: 'Today',
    notYet: 'not yet',
    noneYet: 'none yet',
    of,
    days: n => n === 1 ? '1 day' : `${n} days`,
    noData: 'no data',
};

// "Make him yours": the rows and their words. The keys are the rig's (core/cast.js lookRows).
export const look = {
    title: 'Make {him} yours',
    who: ['Who', {noodle: 'Noodle', sister: 'Noona'}],
    top: ['Head', {bare: 'Bare', bow: 'Bow', strands: 'Hair'}],
    outfit: ['Outfit', {desk: 'Desk', hoodie: 'Hoodie', knit: 'Jumper', dungas: 'Dungarees', rain: 'Raincoat', own: 'Tunic'}],
    face: ['Eyes', {dots: 'Dots', eyes: 'Big'}],
};

// What to call each reason a break is held. The keys are the names a platform reports.
export const REASON_LABEL = {
    mic: 'Your mic is live',
    camera: 'Your camera is on',
    share: 'Your screen is shared',
    video: 'A video is playing',
    dnd: 'Do Not Disturb is on',
    manual: 'You are in a call',
};

export {pick, mins};

export function fill(text, cfg) {
    return text?.replace('{w}', cfg.moveEveryMin).replace('{b}', cfg.moveMin) ?? null;
}

// What Noodle thinks of a sitting stretch this long.
export function verdict(ms) {
    const m = ms / 60000;
    return stats.verdict.find(([upTo], i) => i === 0 ? m < upTo : m <= upTo)[1];
}
