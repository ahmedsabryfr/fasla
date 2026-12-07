// Builds the GSettings schema XML from core/settings.js. Used by make_gschema.js and tests/settings.test.js.
import {SETTINGS, has} from '../core/settings.js';

export const SCHEMA_FILE = 'extension/schemas/org.gnome.shell.extensions.noodle-break.gschema.xml';

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function key(s) {
    const def = s.type === 's' ? `'${s.def}'` : String(s.def);
    const range = s.min !== undefined ? `<range min="${s.min}" max="${s.max}"/>` : '';
    return `    <key name="${s.key}" type="${s.type}"><default>${esc(def)}</default>${range}<summary>${esc(s.summary)}</summary></key>`;
}

export function gschemaXml() {
    const lines = [];
    let group = null;
    for (const s of SETTINGS.filter(x => has(x, 'gnome'))) {
        if (group !== null && s.group !== group)
            lines.push('');
        group = s.group;
        lines.push(key(s));
    }
    return `<?xml version="1.0" encoding="UTF-8"?>
<!-- Generated from core/settings.js by tools/make_gschema.js. Edit that, then run: gjs -m tools/make_gschema.js -->
<schemalist>
  <schema id="org.gnome.shell.extensions.noodle-break" path="/org/gnome/shell/extensions/noodle-break/">
${lines.join('\n')}
  </schema>
</schemalist>
`;
}
