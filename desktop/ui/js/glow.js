// The pressure level's tomato glow along every edge of one monitor.
// The window is click-through and transparent; only the four strips are drawn.
// On macOS, which cannot grey other apps, the same window also lays a dark wash over the display.
import {os} from './bridge.js';
import {h} from './dom.js';

if (os === 'mac')
    document.body.append(h('div', {class: 'wash'}));
document.body.append(h('div', {class: 'glow'}, h('i', {class: 't'}), h('i', {class: 'b'}), h('i', {class: 'l'}), h('i', {class: 'r'})));
