/* Where work is kept. With studio/server.js running: noodle/user/poses.json, animations.json and exports/ (a copy is
   also kept in this browser). Without it (plain static hosting): this browser's storage only, plus download / copy. */
const LS = 'noodle-studio:';
export const local = {
  get(k, d) { try { const v = localStorage.getItem(LS + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(LS + k, JSON.stringify(v)); return true; } catch { return false; } },
};

export async function connect() {
  let server = false;
  try {
    const r = await fetch('studio/api/ping', {cache: 'no-store'});
    if (r.ok) server = !!(await r.json()).ok;
  } catch { server = false; }
  return new Store(server);
}

class Store {
  constructor(server) { this.server = server; }
  // {poses, animations}
  async loadAll() {
    const lp = local.get('poses', {}), la = local.get('animations', {});
    if (!this.server) return {poses: lp, animations: la, localOnly: {poses: [], animations: []}};
    const get = async f => { const r = await fetch('studio/api/load?file=' + f, {cache: 'no-store'}); if (!r.ok) throw new Error(await r.text()); return r.json(); };
    const [poses, animations] = await Promise.all([get('poses.json'), get('animations.json')]);
    // names this browser kept (while the folder could not be reached) that the folder does not have
    const localOnly = {poses: Object.keys(lp).filter(k => !(k in poses)), animations: Object.keys(la).filter(k => !(k in animations))};
    return {poses, animations, localOnly, browser: {poses: lp, animations: la}};
  }
  async save(kind, data) {          // kind: 'poses' | 'animations'
    local.set(kind, data);
    if (!this.server) return {where: 'browser'};
    const r = await fetch(`studio/api/save?file=${kind}.json`, {method: 'PUT', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data)});
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.statusText);
    return {where: 'folder'};
  }
  async exportFiles(dir, files, replace = true) {
    if (!this.server) return null;
    const r = await fetch('studio/api/export', {method: 'PUT', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({dir, files, replace})});
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || r.statusText);
    return j;
  }
}

// a file to the person's downloads
export function download(name, data, type = 'application/json') {
  const blob = data instanceof Blob ? data : new Blob([data], {type});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
