// Every line Noodle says. Early levels are Noodle, needy and dramatic.
// From the pressure level on, the deadpan voice takes over and he only does the acting.

const pick = (list, seed) => list[Math.abs(Math.floor(seed)) % list.length];

export const quip = {
    fresh: ['Spine like a breadstick. Enjoy it.', 'Fully upright. Take a picture.', 'New cycle. I believe in us.'],
    lean: ["I'm still mostly upright. Mostly.", 'A slight lean. Nothing to tell your mother about.', "We're fine. I'm fine. Are you fine?"],
    slump: ['I am becoming a croissant.', "This is the shape of someone who said 'one more commit'.", "I can't feel my lower half. Neither can you."],
    headsUp: ['Finish the thought, not the feature.', 'Two minutes. Wrap up the sentence.', 'Start landing the plane.'],
    due: ['One finger up. You know what it means. Stand up.', 'Time. Up. Both of us.', 'The chair has had enough of you.'],
    late: ["I'm holding my head about it.", "I'm sweating. Noodles shouldn't sweat.", 'Every minute you sit, I lose a vertebra. I had none to begin with.'],
    held: ['Headphones on. The break goes on your tab.', "Whispering. I'll collect later.", 'You talk. I count.'],
    snoozed: ['Fine. A few more minutes. I am timing it.', 'Snoozed. I wrote it down.'],
    brk: ["Don't look at Slack. Look at me.", 'Reaching for the ceiling.', 'This is the good part.'],
    away: ["You left. I'm so proud.", 'Empty chair. Beautiful.'],
    paused: ['Clocked out. The chair is yours, unsupervised.', 'Headphones on. Wake me if you stand up.'],
};

export function quipFor(key, seed) {
    return pick(quip[key], seed);
}

export const nudge = [
    {title: 'Psst. Down here.', body: "That's {w} minutes. Stand up with me for {b}?"},
    {title: 'Hello from your spine.', body: "It's time. {b} minutes, then you can sit like a shrimp again."},
    {title: 'Knock knock.', body: "It's your lower back. We need to talk. Standing."},
];

export const owe = [
    {title: "Call's over. You owe me one.", body: 'I kept quiet through the whole thing. {b} minutes, on your feet.'},
    {title: 'Welcome back. I kept the receipt.', body: 'One break, held while you were busy. Payable now, in legs.'},
];

export const nag = [
    {title: "Hi. It's me. Your spine.", body: 'You ignored the small card, so here is the big one. There are bigger ones. Do not make me fetch them.'},
    {title: 'Still here? Me too. Unfortunately.', body: "I've climbed out of the bar for this. Please make it worth the trip."},
    {title: 'Second notice.', body: 'The first one was polite. Excuse on file is "one more commit".'},
];

export const pressure = [
    // body by what the screen does at this level: grey (the colour drains) or glow (only the red edge)
    {title: 'FINAL NOTICE.', body: {
        grey: 'The colour is leaving your screen. It will come back when you do. There is no snooze button left, only the floor.',
        glow: 'Your screen has gone red at the edges. It calms down when you do. There is no snooze button left, only the floor.',
    }},
    {title: 'THE CHAIR HAS FILED A COMPLAINT.', body: 'Offence: sitting, with intent to continue. Stand up or skip. Skipping goes on your record.'},
    {title: 'THIS IS GETTING AWKWARD.', body: 'One of us has to stand up. I already am.'},
];

// The small print on the cards. Kept here so every platform says the same thing.
export const cards = {
    nudgeKicker: min => `MINUTE ${min} · BREAK IS DUE`,
    oweKicker: 'CALL OVER · BREAK OWED',
    letGo: sec => `I'll let go in ${sec} s`,
    snoozeBtn: min => `${min} more minutes`,
    snoozesLeft: n => n === 1 ? '1 snooze left' : `${n} snoozes left`,
    nagKicker: min => min === 1 ? 'IGNORED FOR 1 MINUTE' : `IGNORED FOR ${min} MINUTES`,
    otherScreen: "I'm on your other screen too. Looking away won't help.",
    eyeHint: "Keep typing if you like. I'll leave on my own.",
    start: min => `Start break, ${min} min`,
    lastSnooze: min => `Last ${min} min`,
    skip: 'Skip',
    skipCost: streak => streak > 1 ? `Skip, costs your ${streak} day streak` : 'Skip, goes on your record',
    pressureKicker: min => `LEVEL 4 OF 5 · ${min} MIN OVERDUE`,
    takeoverIn: left => `Takeover in ${left}`,
    noTakeover: 'No takeover set. Just this, forever.',
    count: sec => `${sec} s`,
    countDone: 'Done. Back to it.',
};

// Noodle's home (the top bar item, the pill, the menu bar item) and the popover that hangs from it.
export const bar = {
    eyes: sec => `eyes ${sec}`,
    spoken: (title, kicker) => `Noodle. ${title}. ${kicker.toLowerCase()}`,
    tooltip: title => `Noodle · ${title}`,
};

export const pop = {
    go: "Break now, I'm standing",
    goDue: "Start the break, I'm standing",
    eyesEvery: min => `eyes every ${min} min`,
    eyesOff: 'eye breaks off',
    move: min => `move, ${min} min`,
    moves: 'move breaks',
    glasses: 'glasses',
    streak: 'streak',
    noneYet: 'none yet',
    of: (n, total) => `${n} of ${total}`,
    days: n => n === 1 ? '1 day' : `${n} days`,
    plusOne: '+1',
    plusOneName: 'I drank a glass of water',
    snooze: min => `Snooze ${min} min`,
    snoozesLeft: n => n === 1 ? 'last one this break' : `${n} left this break`,
    skip: 'Skip this one',
    skipHint: 'goes on your record',
    hold: "Hold, I'm in a meeting",
    holding: min => `Holding, ${min} min left`,
    holdUsed: 'Hold used this cycle',
    holdUsedHint: 'back after the break',
    holdFor: min => `${min} min`,
    holdForName: min => `Hold the break for ${min} minutes`,
    release: 'Release',
    releaseName: 'Release the hold',
    pause: 'Done for today',
    pauseHint: 'pause till tomorrow',
    resume: 'Back on duty',
    resumeHint: 'start a fresh cycle',
    // the footer: three buttons under the rows
    stats: 'Stats',
    statsName: "Today's stats",
    look: 'Make him yours',
    lookSoon: 'Coming soon: dress Noodle up',
    settings: 'Settings',
};

// Where Noodle lives, for the lines that point at him.
export const home = {
    bar: 'up here',
    pill: 'down here',
    menubar: 'up here in the menu bar',
};

// One-liners after something the user did, so a click never goes unanswered.
export const said = {
    snoozed: min => `Snoozed for ${min} minutes. I wrote it down.`,
    held: min => `Holding the break for ${min} minutes. I'll whisper.`,
    released: 'Hold released. Back to normal volume.',
    paused: "Done for today. I'm putting my feet up too.",
    pausedBody: 'Nothing counts until tomorrow. Click me if you change your mind.',
    resumed: 'Back on duty. Sit up straight, we start fresh.',
    waterGoal: n => `${n} glasses. I'm mostly water, and now so are you.`,
};

// A new version. `can` is what this platform does about it (caps.update in core/surfaces.js):
// 'install' (the desktop app updates itself) or 'notice' (GNOME: he only tells you).
// None of it names the app, only the version.
export const updates = {
    kicker: v => `VERSION ${v} IS OUT`,
    title: {install: 'I got an upgrade. Well, almost.', notice: "There's a newer me on GitHub."},
    body: {
        install: 'It takes a few seconds. I close, I come back. Your timer waits for me.',
        notice: "I can't swap myself while I'm running. Download it from the release page, or run git pull && ./install.sh where you keep me. It loads after you log out and back in.",
    },
    go: {install: 'Update now', notice: 'See the release'},
    later: 'Not now',
    skip: 'Skip this version',
    row: v => `Update to ${v}`,
    rowHint: {install: 'one click', notice: 'how to get it'},
    workingKicker: v => `UPDATING TO ${v}`,
    workingTitle: "Hold still. I'm changing.",
    workingBody: "Checking the signature, then I'll vanish for a few seconds.",
    progress: (done, total) => total ? `${mb(done)} of ${mb(total)} MB` : `${mb(done)} MB`,
    failedKicker: "UPDATE · DIDN'T WORK",
    failedTitle: "That didn't take. I'm still the old me.",
    failedBody: 'Nothing changed and nothing broke. You can try again, or leave it till tomorrow.',
    retry: 'Try again',
    updatedHint: (from, to) => `Updated · ${from} → ${to}`,
    updatedTitle: 'New me. Same spine.',
    have: v => `You have version ${v}`,
};
const mb = bytes => (bytes / 1048576).toFixed(1);

// The first thing he says, once, right after install.
export const intro = {
    title: "Hi. I'm Noodle.",
    body: 'I live {here} and copy your spine. Every {w} minutes we stand up together. Click me for the details.',
};

export const takeover = {
    forcedKicker: min => `TAKEOVER · IGNORED FOR ${min} MINUTES`,
    forcedTitle: 'GET UP.',
    forcedSub: "Fine. I'm taking the break for both of us. Your code will still be there when you get back. So will the bugs.",
    chosenKicker: 'BREAK · YOU STARTED IT. RESPECT.',
    chosenTitle: 'Go. Be vertical.',
    chosenSub: 'Both screens are mine for a bit. Walk somewhere with a door.',
    owedSub: 'This is the break you owed from that call. Pay it standing.',
    escForced: streak => streak > 1
        ? `Hold Esc for 3 seconds to escape. It counts as a skip, ends your ${streak} day streak, and I sulk.`
        : 'Hold Esc for 3 seconds to escape. It counts as a skip, and I sulk.',
    escChosen: 'Hold Esc for 3 seconds to come back early. Past the halfway mark it still counts.',
    escHalf: 'Hold Esc for 3 seconds to come back. You did more than half, so this one counts.',
    escMouse: 'No keyboard? Press and hold the key.',
    escKey: 'Esc',
    escName: 'Press and hold to leave the break',
    clockCap: min => `of your ${min} minutes`,
    stepTime: sec => sec ? `0:${String(sec).padStart(2, '0')}` : 'rest',
    longest: "longest sit today. Don't beat it.",
    streak: n => n > 0 ? 'streak. Stay up and it grows.' : 'streak. Today can start one.',
    done: ['Back already? You look taller.', 'Break done. Sit like you mean it.'],
};

export const tease = [
    n => `That was ${n} keystrokes. Your hands aren't on a break either.`,
    () => "Still typing. I'm telling your chiropractor.",
    n => `${n} keys. We are counting these too.`,
    () => 'The keyboard will be here in {b} minutes. So will the bugs.',
    () => 'Typing during a break. Bold. Wrong, but bold.',
];

// cast: who Noodle plays for the step (core/cast.js)
export const stretches = [
    {text: 'Stand up. All the way up.', sec: 20, cast: 'step-stand'},
    {text: 'Reach for the ceiling, both arms.', sec: 30, cast: 'step-reach'},
    {text: 'Lean left, lean right, slowly.', sec: 40, cast: 'step-lean'},
    {text: 'Roll your shoulders back, 5 times.', sec: 30, cast: 'step-roll'},
    {text: 'Walk somewhere with a door.', sec: 0, cast: 'step-walk'},
];

export const stretchHeadline = [
    ['Reach up.', 'Like me.', 'Higher.', 'Pretend the ceiling owes you money.'],
    ['Stand tall.', 'Taller.', 'There.', 'This is what your spine is for.'],
];

export const eye = [
    {title: 'Look far away.', body: 'Something 6 metres off. A window counts. A second monitor does not.'},
    {title: 'Eyes off the screen.', body: 'Find the furthest thing in the room and stare at it like it owes you.'},
    {title: 'Twenty seconds, eyes up.', body: 'Look at something that is not a screen. Birds count double.'},
];

export const water = [
    'I drank a glass',
    'The kitchen is a walk. That is the point.',
];

export const ended = {
    taken: ['Break done. You look taller.', 'Welcome back. Sit like you mean it.'],
    skipped: ['Skipped. It is on your record.', 'Noted. I slumped a little.'],
    away: ["You were gone a while. That counts. I'm proud."],
    cancelled: ['Changed your mind? Fine. The clock carries on.'],
};

// The stats page.
export const stats = {
    kicker: 'LONGEST SITTING STRETCH TODAY',
    firstDay: "Day one. I'm counting from now, so sit like you mean it.",
    quietToday: 'Nothing on the clock yet today. Fresh noodle.',
    emptyWeek: "No week to show yet. Take a few breaks and I'll draw you a chart.",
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
    moves: 'move breaks',
    movesPct: pct => `breaks · ${pct}%`,
    streak: 'streak, 80%+',
    skipped: 'skipped',
    water: 'water glasses',
    today: 'Today',
    week: 'This week',
    weekNote: 'Bars show the share of move breaks you took. The line is the 80% a day needs to keep the streak.',
    legend: [['sit', 'sitting'], ['taken', 'taken'], ['snoozed', 'after a snooze'], ['skipped', 'skipped'], ['eye', 'eye break']],
    dayNames: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    todayName: 'Today',
    notYet: 'not yet',
    noData: 'no data',
};

// What to call each reason a break is held. The keys are the names a platform reports.
export const REASON_LABEL = {
    mic: 'mic is live',
    camera: 'camera is on',
    share: 'screen is shared',
    video: 'fullscreen video',
    dnd: 'Do Not Disturb',
    manual: 'you asked for quiet',
    paused: 'done for today',
};

export {pick};

export function fill(text, cfg) {
    return text.replace('{w}', cfg.moveEveryMin).replace('{b}', cfg.moveMin);
}

// What Noodle thinks of a sitting stretch this long.
export function verdict(ms) {
    const m = ms / 60000;
    return stats.verdict.find(([upTo], i) => i === 0 ? m < upTo : m <= upTo)[1];
}
