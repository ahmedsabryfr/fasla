// The few line drawings the surfaces use, by the names core/surfaces.js and core/settings.js give them. 24 px box.
export const DRAWINGS = {
    stand: '<circle cx="12" cy="4.5" r="2.3"/><path d="M12 8v7M12 15l-3 6M12 15l3 6M7 11l5-2 5 2"/>',
    eye: '<path d="M2.5 12Q12 3 21.5 12 12 21 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    water: '<path d="M6 4h12l-1.6 16H7.6z"/><path d="M6.8 11h10.4"/>',
    call: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.6"/><rect x="17" y="14" width="4" height="6" rx="1.6"/>',
    moon: '<path d="M19 14A8 8 0 1 1 10 5a6.4 6.4 0 0 0 9 9z"/>',
    stats: '<path d="M4 20V11M10 20V5M16 20v-6M21 20H3"/>',
    look: '<path d="M12 7a2 2 0 1 1 1.6-3.2M12 7l9 8.5H3z"/>',
    gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
    up: '<path d="M12 20V6M6 11l6-6 6 6"/>',
    back: '<path d="M14 6l-6 6 6 6"/>',
    pray: '<path d="M3 20h18M8 20V7M8 20l10-5"/><circle cx="8" cy="4.6" r="1.4"/>',
    pin: '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0C18.5 15 12 21 12 21z"/><circle cx="12" cy="10" r="2.3"/>',
    next: '<path d="M10 6l6 6-6 6"/>',
};

// colour: any SVG colour ('currentColor' on a web page). size: px, or null to leave it to the page.
export const svgIcon = (name, colour, size = null, attrs = '') =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" ${size ? `width="${size}" height="${size}"` : ''} fill="none" stroke="${colour}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" ${attrs}>${DRAWINGS[name]}</svg>`;
