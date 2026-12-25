// Noodle's pictures for the shell: the rig in core/noodle/ draws an SVG (core/cast.js), written once to
// ~/.cache/fasla/pictures/<hash of the SVG>.svg and shown from there as today's pictures were.
// Drawing is a few milliseconds and happens once per moment, size and look; the shell then rasterises the file
// when it is first shown. A name made from the content means a file on disk is never stale.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {actorBox, actorKey, drawActor, drawTray, lookKey, normalizeLook, trayKey} from '../core/cast.js';
import {svgIcon} from '../core/icons.js';
import {PICTURES, waveSvg} from '../core/wave.js';

const MAX_AGE_DAYS = 30;

export class Pictures {
    constructor(look) {
        this._dir = GLib.build_filenamev([GLib.get_user_cache_dir(), 'fasla', 'pictures']);
        GLib.mkdir_with_parents(this._dir, 0o755);
        this._paths = new Map();   // what is on it -> file
        this._live = new Set();    // Noodles on screen, redrawn when the look changes
        this._warm = [];           // pictures to draw when the shell is idle
        this._idleId = 0;
        this.setLook(look);
        this._pruneId = GLib.timeout_add_seconds(GLib.PRIORITY_LOW, 60, () => {
            this._pruneId = 0;
            this._prune();
            return GLib.SOURCE_REMOVE;
        });
    }

    // raw: the `look` setting. True when it changed; every Noodle on screen is redrawn.
    setLook(raw) {
        const id = lookKey(raw);
        if (id === this._lookId)
            return false;
        this._lookId = id;
        this.look = normalizeLook(raw);
        this._paths.clear();
        for (const n of this._live)
            n.redraw();
        return true;
    }

    track(n) {
        this._live.add(n);
    }

    untrack(n) {
        this._live.delete(n);
    }

    _file(key, draw) {
        let path = this._paths.get(key);
        if (path)
            return path;
        const svg = draw();
        const name = `${GLib.compute_checksum_for_string(GLib.ChecksumType.SHA1, svg, -1)}.svg`;
        path = GLib.build_filenamev([this._dir, name]);
        if (!GLib.file_test(path, GLib.FileTest.EXISTS)) {
            try {
                GLib.file_set_contents(path, svg);
            } catch (e) {
                console.warn(`Fasla: could not save a picture: ${e.message}`);
            }
        }
        this._paths.set(key, path);
        return path;
    }

    // Noodle as an actor (core/cast.js actorBox: every picture of him has the same frame) h px tall.
    // opts: blink, air. The picture says its own size: the shell rasterises an SVG at that size, once.
    actor(key, h, opts = {}) {
        return this._file(`${h}|${actorKey(key, this.look, h, opts)}`, () => {
            const b = actorBox(h);
            return drawActor(key, this.look, h, opts).replace('<svg ', `<svg width="${Math.ceil(b.w)}" height="${Math.ceil(b.h)}" `);
        });
    }

    // A line drawing of core/icons.js in a colour.
    icon(name, colour, size) {
        return this._file(`icon|${name}|${colour}|${size}`, () => svgIcon(name, colour, size));
    }

    // A soft round light: the floor he stands on. Smooth, so one small picture serves every size.
    light(colour, strength) {
        return this._file(`light|${colour}|${strength}`, () => '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="320" viewBox="0 0 400 320">' +
            `<defs><radialGradient id="g"><stop offset="0" stop-color="${colour}" stop-opacity="${strength}"/><stop offset="1" stop-color="${colour}" stop-opacity="0"/></radialGradient></defs>` +
            '<ellipse cx="200" cy="160" rx="200" ry="160" fill="url(#g)"/></svg>');
    }

    // The bare head for the top bar.
    tray(key) {
        return this._file(trayKey(key, this.look), () => drawTray(key, this.look));
    }

    // His head and a waving glove, one of core/wave.js PICTURES.
    wave(name) {
        return this._file(`wave|${name}|${lookKey(this.look)}`, () => waveSvg(PICTURES[name], this.look));
    }

    has(key, h, opts = {}) {
        return this._paths.has(`${h}|${actorKey(key, this.look, h, opts)}`);
    }

    // Draw these ahead, one per idle moment, so showing them later costs no drawing: [[key, h, opts], ...].
    warm(list) {
        this._warm.push(...list);
        if (this._idleId || !this._warm.length)
            return;
        this._idleId = GLib.idle_add(GLib.PRIORITY_LOW, () => {
            const job = this._warm.shift();
            if (job) {
                const [key, h, opts = {}] = job;
                if (!this.has(key, h, opts))
                    this.actor(key, h, opts);
            }
            if (this._warm.length)
                return GLib.SOURCE_CONTINUE;
            this._idleId = 0;
            return GLib.SOURCE_REMOVE;
        });
    }

    // Pictures nobody has used for a month go (a look tried once and dropped).
    _prune() {
        try {
            const dir = GLib.Dir.open(this._dir, 0);
            const old = GLib.get_real_time() / 1e6 - MAX_AGE_DAYS * 86400;
            for (let f = dir.read_name(); f; f = dir.read_name()) {
                const path = GLib.build_filenamev([this._dir, f]);
                if (f.endsWith('.svg') && !this._inUse(path) && this._mtime(path) < old)
                    GLib.unlink(path);
            }
            dir.close();
        } catch (e) {
            console.warn(`Fasla: could not tidy the picture cache: ${e.message}`);
        }
    }

    _inUse(path) {
        for (const p of this._paths.values()) {
            if (p === path)
                return true;
        }
        return false;
    }

    _mtime(path) {
        try {
            const info = Gio.File.new_for_path(path).query_info('time::modified', Gio.FileQueryInfoFlags.NONE, null);
            return info.get_attribute_uint64('time::modified');
        } catch {
            return Infinity;
        }
    }

    destroy() {
        if (this._idleId)
            GLib.source_remove(this._idleId);
        if (this._pruneId)
            GLib.source_remove(this._pruneId);
        this._idleId = this._pruneId = 0;
        this._warm = [];
        this._live.clear();
        this._paths.clear();
    }
}
