// Opens a page in WebKitGTK 4.1 (the engine the Tauri app uses on Linux) and reads the demos' frame rate.
// Run it through ../gjs/run-webkit.sh, which gives it a throwaway headless GNOME Shell as its display, so no window
// ever appears on the desktop.  gjs -m webkit-fps.js <url> <seconds> <out.json> [width] [height]
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=3.0';
import WebKit2 from 'gi://WebKit2?version=4.1';

const [url, secs = '8', out, w = '1280', h = '800'] = ARGV;
Gtk.init(null);
const win = new Gtk.Window({default_width: +w, default_height: +h});
const view = new WebKit2.WebView();
view.get_settings().enable_developer_extras = true;
win.add(view);
win.show_all();
const loop = GLib.MainLoop.new(null, false);
const result = {url, engine: `WebKitGTK ${WebKit2.get_major_version()}.${WebKit2.get_minor_version()}.${WebKit2.get_micro_version()}`,
    window: [+w, +h], samples: []};
const read = () => new Promise(resolve => {
    view.evaluate_javascript('JSON.stringify({demos: window.__noodleDemos || null, errors: window.__errors || [], ua: navigator.userAgent, dpr: devicePixelRatio, reduced: matchMedia("(prefers-reduced-motion: reduce)").matches})',
        -1, null, null, null, (v, res) => {
            try { resolve(JSON.parse(v.evaluate_javascript_finish(res).to_string())); } catch (e) { resolve({error: `${e}`}); }
        });
});
view.connect('load-changed', (_v, ev) => {
    if (ev !== WebKit2.LoadEvent.FINISHED) return;
    // scroll each demo into view in turn would need page knowledge; the page's own readout is sampled over time
    let ticks = 0;
    GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1000, () => {
        ticks++;
        read().then(r => {
            result.samples.push({t: result.samples.length + 1, ...r});
            if (result.samples.length >= +secs) {
                GLib.file_set_contents(out, JSON.stringify(result, null, 2));
                loop.quit();
            }
        });
        return ticks < +secs ? GLib.SOURCE_CONTINUE : GLib.SOURCE_REMOVE;
    });
});
view.load_uri(url);
GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, +secs + 30, () => { loop.quit(); return GLib.SOURCE_REMOVE; });
loop.run();
print(JSON.stringify(result.samples[result.samples.length - 1] || {}, null, 1).slice(0, 2000));
