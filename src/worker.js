import * as devices from './devices.js';
import { pairPage } from './pair-page.js';
import { ask } from './claude.js';

const PATH = /^(recipes|kitchen)\/[\w-]{1,64}$/, MAX_DOC = 256e3, MAX_PHOTO = 3e6, PART = 60000;
const json = (x, status = 200) => Response.json(x, { status, headers: { 'cache-control': 'no-store' } });
const bad = (error, status = 400) => json({ error }, status);
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' blob: data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

async function api(req, env, url, me) {
  const m = req.method, p = url.pathname.slice(5), db = env.DB, now = Date.now();
  if (p === 'me') return json({ device: me.id, ai: !!env.ANTHROPIC_API_KEY });
  if (p === 'docs' && m === 'GET') return json((await db.prepare('SELECT path, data FROM docs').all()).results.map(r => ({ path: r.path, data: JSON.parse(r.data) })));
  if (p.startsWith('docs/')) {
    const path = p.slice(5); if (!PATH.test(path)) return bad('invalid_argument');
    if (m === 'DELETE') { await db.prepare('DELETE FROM docs WHERE path = ?').bind(path).run(); return json({}); }
    if (m !== 'PUT' && m !== 'PATCH') return bad('method', 405);
    const body = await req.text(); if (body.length > MAX_DOC) return bad('invalid_argument');
    let v; try { v = JSON.parse(body); } catch {} if (!v || typeof v !== 'object' || Array.isArray(v)) return bad('invalid_argument');
    const r = m === 'PUT'
      ? await db.prepare('INSERT INTO docs VALUES (?1, ?2, ?3) ON CONFLICT (path) DO UPDATE SET data = ?2, updated = ?3').bind(path, body, now).run()
      : await db.prepare('UPDATE docs SET data = json_patch(data, ?2), updated = ?3 WHERE path = ?1').bind(path, body, now).run(); // merges in one step, so two people can edit at once
    return r.meta.changes ? json({}) : bad('not_found', 404);
  }
  if (p === 'photos' && m === 'POST') {
    const b = new Uint8Array(await req.arrayBuffer()); if (b.length > MAX_PHOTO || b[0] !== 0xff || b[1] !== 0xd8) return bad('image_rejected');
    const s = Buffer.from(b).toString('base64'), id = crypto.randomUUID(), parts = [];
    for (let i = 0; i < s.length; i += PART) parts.push(db.prepare('INSERT INTO photos VALUES (?, ?, ?, ?)').bind(id, parts.length, s.slice(i, i + PART), now));
    await db.batch(parts); return json({ id });
  }
  if (p === 'claude' && m === 'POST') return env.ANTHROPIC_API_KEY ? ask(req, env) : bad('not_granted', 503);
  if (p === 'devices' && m === 'GET') return json({ me: me.id, devices: await devices.list(env) });
  if (p === 'devices/invite' && m === 'POST') return json(await devices.invite(env));
  if (p.startsWith('devices/') && m === 'DELETE') { await devices.remove(env, p.slice(8)); return json({}); }
  if (p === 'trash' && m === 'GET') return json((await db.prepare("SELECT max(id) AS id, path, json_extract(data, '$.title') AS title, at FROM history h WHERE op = 'delete' AND NOT EXISTS (SELECT 1 FROM docs d WHERE d.path = h.path) GROUP BY path ORDER BY id DESC LIMIT 100").all()).results);
  if (p === 'restore' && m === 'POST') { const { id } = await req.json(); const r = await db.prepare('INSERT OR IGNORE INTO docs SELECT path, data, ? FROM history WHERE id = ?').bind(now, id ?? 0).run(); return r.meta.changes ? json({}) : bad('not_found', 404); }
  return bad('not_found', 404);
}

async function photo(env, id) {
  const { results } = await env.DB.prepare('SELECT body FROM photos WHERE id = ? ORDER BY part').bind(id).all();
  if (!results.length) return bad('not_found', 404);
  return new Response(Buffer.from(results.map(r => r.body).join(''), 'base64'), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=31536000, immutable' } });
}

async function handle(req, env) {
  const url = new URL(req.url), read = req.method === 'GET' || req.method === 'HEAD';
  if (url.protocol === 'http:' && !['localhost', '127.0.0.1'].includes(url.hostname)) { url.protocol = 'https:'; return new Response(null, { status: 301, headers: { location: url.href } }); }
  if (!read && req.headers.get('origin') !== url.origin) return bad('origin', 403);
  if (url.pathname === '/api/pair' && req.method === 'POST') {
    const r = await devices.pair(env, await req.json().catch(() => ({})));
    if (r.error) return bad(r.error, r.status);
    const res = json({}); res.headers.append('set-cookie', r.cookie); return res;
  }
  // Nothing below this line runs for a device that was not approved
  const me = await devices.current(req, env);
  if (!me) {
    if (!read || url.pathname.startsWith('/api/') || !(req.headers.get('accept') || '').includes('text/html')) return bad('unknown_device', 401);
    const nonce = crypto.randomUUID();
    return new Response(pairPage(nonce), { status: 401, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': `default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` } });
  }
  let res;
  if (url.pathname === '/pair') res = Response.redirect(url.origin + '/', 302);
  else if (url.pathname.startsWith('/api/')) res = await api(req, env, url, me);
  else if (url.pathname.startsWith('/_blob/')) res = await photo(env, url.pathname.slice(7));
  else res = await env.ASSETS.fetch(req);
  res = new Response(res.body, res);
  if (!res.headers.has('cache-control') || /public/.test(res.headers.get('cache-control'))) res.headers.set('cache-control', 'private, no-cache');
  res.headers.set('content-security-policy', CSP);
  if (me.renew) res.headers.append('set-cookie', me.renew);
  return res;
}

export default {
  async fetch(req, env) {
    let res; try { res = await handle(req, env); } catch (e) { console.error(e); res = bad('failed', 500); }
    try { res.headers.set('x-content-type-options', 'nosniff'); } catch { res = new Response(res.body, res); }
    for (const [k, v] of [['x-content-type-options', 'nosniff'], ['referrer-policy', 'no-referrer'], ['x-robots-tag', 'noindex'], ['strict-transport-security', 'max-age=31536000']]) res.headers.set(k, v);
    return res;
  },
};
