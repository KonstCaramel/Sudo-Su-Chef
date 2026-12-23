// Connects the app to its own server: saved documents, photos and Claude, in the shape app.js expects.
(() => {
  const fail = code => Object.assign(new Error(code), { code });
  async function call(path, opt = {}) {
    let r; try { r = await fetch('/api/' + path, opt); } catch (e) { throw fail(e.name === 'AbortError' ? 'cancelled' : 'offline'); }
    if (r.status === 401) { location.reload(); throw fail('unknown_device'); } // this device was removed
    if (!r.ok) throw fail((await r.json().catch(() => ({}))).error || 'failed');
    return r;
  }
  let docs = null, version = 0; const subs = new Set();
  const copy = x => structuredClone(x), meta = { fromCache: false, hasPendingWrites: false };
  async function load() { const v = ++version, list = await (await call('docs')).json(); if (v !== version) return; docs = Object.fromEntries(list.map(d => [d.path, d.data])); subs.forEach(s => s.next()); }
  const write = async (path, method, data) => { await call('docs/' + path, { method, body: data && JSON.stringify(data) }); await load().catch(() => {}); };
  const watch = (snap, err) => { const s = { next: () => snap(), err }; subs.add(s); if (docs) s.next(); return () => subs.delete(s); };
  const db = {
    doc: path => { const snap = () => ({ exists: path in docs, data: () => copy(docs[path]), metadata: meta });
      return { get: async () => { await load(); return snap(); }, set: d => write(path, 'PUT', d), update: d => write(path, 'PATCH', d), delete: () => write(path, 'DELETE'), onSnapshot: (f, e) => watch(() => f(snap()), e) }; },
    collection: c => ({ onSnapshot: (f, e) => watch(() => { const d = Object.keys(docs).filter(k => k.startsWith(c + '/')).map(k => ({ id: k.slice(c.length + 1), data: () => copy(docs[k]) })); f({ docs: d, empty: !d.length, metadata: meta }); }, e) }),
  };
  const refresh = () => load().catch(e => subs.forEach(s => s.err?.(e)));
  document.addEventListener('visibilitychange', () => { if (!document.hidden && docs) refresh(); });
  addEventListener('online', refresh);

  const b64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = no; r.readAsDataURL(blob); });
  async function sample(prompt, { signal, images = [], onText, quick = true } = {}) {
    const r = await call('claude', { method: 'POST', signal, body: JSON.stringify({ prompt, quick, images: await Promise.all(images.map(b64)) }) });
    const rd = r.body.pipeThrough(new TextDecoderStream()).getReader(); let buf = '', text = '', stop = '';
    try {
      for (;;) {
        const { done, value } = await rd.read(); if (done) break; buf += value;
        for (let i; (i = buf.indexOf('\n')) >= 0;) {
          const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!l.startsWith('data:')) continue;
          const e = JSON.parse(l.slice(5));
          if (e.type === 'error') throw fail(e.error?.type === 'overloaded_error' ? 'rate_limited' : 'failed');
          if (e.type === 'content_block_delta' && e.delta.type === 'text_delta') { text += e.delta.text; onText?.({ text }); }
          if (e.type === 'message_delta' && e.delta.stop_reason) stop = e.delta.stop_reason;
        }
      }
    } catch (e) { throw e.code && typeof e.code === 'string' ? e : fail(signal?.aborted ? 'cancelled' : 'failed'); }
    if (stop !== 'end_turn') throw fail('failed');
    return { text };
  }
  sample.json = async (prompt, opt) => { const { text } = await sample(prompt, { ...opt, quick: false }); const i = text.search(/[[{]/), j = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']')); try { return JSON.parse(text.slice(i, j + 1)); } catch { throw fail('invalid_json'); } };
  sample.limits = async () => ({ images: { maxCount: 6 } });
  const assets = { upload: async blob => (await call('photos', { method: 'POST', body: blob })).json(), delete: async () => {} }; // photos are kept, so a deleted recipe can come back whole

  const me = call('me').then(r => r.json());
  window.claude = { use: async n => n === 'db' ? (refresh(), db) : n === 'assets' ? assets : n === 'sample' ? (await me).ai ? sample : null : null };
})();
