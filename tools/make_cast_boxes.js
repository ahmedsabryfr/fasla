// Measures how far each pose of the rig reaches, for core/cast.js to trim whole figures to the sides they use.
// Writes core/cast-boxes.js. Run after changing a pose in core/noodle/: gjs -m tools/make_cast_boxes.js
// tests/cast.test.js fails when the committed file is not what this would write.
import GLib from 'gi://GLib';
import {boxesJs} from './cast_boxes.js';

const root = GLib.path_get_dirname(GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0]));
GLib.file_set_contents(GLib.build_filenamev([root, 'core', 'cast-boxes.js']), boxesJs());
print('wrote core/cast-boxes.js');
