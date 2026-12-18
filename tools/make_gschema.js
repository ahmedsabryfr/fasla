// Writes the GNOME settings schema from core/settings.js. Run from anywhere: gjs -m tools/make_gschema.js
// tests/settings.test.js fails when the committed file is not what this would write.
import GLib from 'gi://GLib';
import {SCHEMA_FILE, gschemaXml} from './gschema.js';

const root = GLib.path_get_dirname(GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0]));
const path = GLib.build_filenamev([root, SCHEMA_FILE]);
GLib.file_set_contents(path, gschemaXml());
print(`wrote ${SCHEMA_FILE}`);
