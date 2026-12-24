// The one request Fasla ever makes: the manifest of the latest release, to see if there is a newer
// version. It reads; it never downloads or runs anything. Async, cancellable, and nothing is left
// behind after destroy().
//
// The answer is someone else's text: it is read up to a size limit, over HTTPS only, and handed back
// as a string for core/updates.js to parse and validate. Nothing about the user is sent: a fixed URL,
// no parameters, a fixed User-Agent.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Soup from 'gi://Soup?version=3.0';

import {MANIFEST_MAX_BYTES, MANIFEST_URL} from '../core/updates.js';

const TIMEOUT_SEC = 15;

export class UpdateCheck {
    constructor() {
        this._session = null;
        this._cancellable = null;
    }

    get busy() {
        return this._cancellable !== null;
    }

    // Is there a network at all? Without one there is no point asking, and nothing to remember.
    get online() {
        return Gio.NetworkMonitor.get_default().network_available;
    }

    // Fetch the manifest. done(text) gets its text, or null for any failure. Never called after destroy().
    fetch(done) {
        if (this.busy)
            return;
        const cancellable = this._cancellable = new Gio.Cancellable();
        const finish = text => {
            if (this._cancellable !== cancellable)
                return; // cancelled by destroy()
            this._cancellable = null;
            done(text);
        };
        this._session ??= new Soup.Session({timeout: TIMEOUT_SEC, user_agent: 'break-reminder-update-check'});
        const message = Soup.Message.new('GET', MANIFEST_URL);
        // GitHub redirects to where the file is kept. Follow that only while it stays HTTPS.
        message.connect('restarted', m => {
            if (m.get_uri().get_scheme() !== 'https')
                cancellable.cancel();
        });
        this._session.send_async(message, GLib.PRIORITY_LOW, cancellable, (session, res) => {
            let stream;
            try {
                stream = session.send_finish(res);
            } catch {
                finish(null); // offline, timed out, cancelled
                return;
            }
            // the number, not get_status(): that throws on a code libsoup has no name for
            if (message.status_code !== 200 || message.get_uri().get_scheme() !== 'https') {
                stream.close_async(GLib.PRIORITY_LOW, null, null);
                finish(null);
                return;
            }
            this._read(stream, cancellable, [], 0, finish);
        });
    }

    // Read to the end, or give up one byte past the limit.
    _read(stream, cancellable, chunks, size, finish) {
        stream.read_bytes_async(MANIFEST_MAX_BYTES + 1 - size, GLib.PRIORITY_LOW, cancellable, (s, res) => {
            let bytes;
            try {
                bytes = s.read_bytes_finish(res);
            } catch {
                finish(null);
                return;
            }
            const n = bytes.get_size();
            if (n > 0 && size + n <= MANIFEST_MAX_BYTES) {
                chunks.push(bytes.toArray());
                this._read(s, cancellable, chunks, size + n, finish);
                return;
            }
            s.close_async(GLib.PRIORITY_LOW, null, null);
            if (n > 0) {
                finish(null); // too big to be our manifest
                return;
            }
            const all = new Uint8Array(size);
            let at = 0;
            for (const c of chunks) {
                all.set(c, at);
                at += c.length;
            }
            try {
                finish(new TextDecoder('utf-8', {fatal: true}).decode(all));
            } catch {
                finish(null);
            }
        });
    }

    destroy() {
        const c = this._cancellable;
        this._cancellable = null;
        c?.cancel();
        this._session?.abort();
        this._session = null;
    }
}
