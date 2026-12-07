// Noodle's colours, by name. Each platform writes its own stylesheet (St CSS, GTK CSS, web CSS)
// and keeps these values by hand; tests/palette.test.js fails when one of them drifts.
export const PALETTE = {
    pasta: '#ffc95c',     // Noodle, the main button, big numbers
    pastaDeep: '#ef9a3c', // the main button's edge
    mint: '#7ef0c4',      // breaks
    tomato: '#ff6f61',    // trouble
    sky: '#8fd6ff',       // eyes and water
    amber: '#f09a3d',     // a break taken after a snooze (stats)
    ink: '#fff2e0',       // text
    muted: '#d4b3bf',     // secondary text
    dim: '#9c7a89',       // small print
    pop: '#3d2136',       // the popover
    card: '#43243b',      // the cards on GNOME (the desktop draws #47263f to #3a1f33 instead)
    pressureCard: '#2a1524',
    takeTop: '#3a1a30',   // the takeover and the stats, top to bottom
    takeBottom: '#1d0f1a',
    kickerHot: '#ff9a8f',
    badInk: '#ffb2a8',
    goInk: '#3b1609',
    brkInk: '#08321f',
    lateInk: '#2e0703',
    heldInk: '#c9f8e6',
    eyeInk: '#bfe6ff',
    warnInk: '#ffd88f',
};

// Pairs that are close on purpose: two names, two roles. The check does not call them drift.
export const NEAR_ON_PURPOSE = [['pastaDeep', 'amber']];
