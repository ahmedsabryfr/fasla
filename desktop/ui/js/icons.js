// The line drawings of core/icons.js as elements. Their colour is the text's.
import {svgIcon} from '../core/icons.js';

export function icon(name) {
    const t = document.createElement('template');
    t.innerHTML = svgIcon(name, 'currentColor', null, 'class="ico" aria-hidden="true"');
    return t.content.firstElementChild;
}
