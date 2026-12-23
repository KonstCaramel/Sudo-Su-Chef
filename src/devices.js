// Which devices may use the site. A device proves itself once with a one-time code
// and then holds a long random key in a cookie that page scripts cannot read.
const COOKIE = '__Host-device', YEAR = 34560000, DAY = 864e5, MAX_DEVICES = 8, MAX_GUESSES = 10;
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const random = n => { let s = ''; while (s.length < n) for (const b of crypto.getRandomValues(new Uint8Array(n))) if (b < 248 && s.length < n) s += ALPHABET[b % 31]; return s; };
const hash = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const norm = s => String(s ?? '').toUpperCase().replace(/[\s-]/g, '');
const cookie = (v, age) => `${COOKIE}=${v}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;

export async function current(req, env) {
  const key = (req.headers.get('cookie') || '').match(/(?:^|;\s*)__Host-device=([A-Z0-9]{40})(?:;|$)/)?.[1];
  if (!key) return null;
  const d = await env.DB.prepare('SELECT id, name, seen FROM devices WHERE hash = ?').bind(await hash(key)).first();
  if (!d) return null;
  // Once a day: note the visit and give the cookie a fresh 400 days
  if (Date.now() - d.seen > DAY) { await env.DB.prepare('UPDATE devices SET seen = ? WHERE id = ?').bind(Date.now(), d.id).run(); d.renew = cookie(key, YEAR); }
  return d;
}

export async function pair(env, { code, name }) {
  const c = norm(code), h = await hash(c), setup = norm(env.SETUP_CODE);
  // The setup code lives in GitHub's secrets. It adds the first device and then stops working,
  // and it allows only a few wrong guesses an hour, so it need not be strong.
  const first = !(await env.DB.prepare('SELECT 1 FROM devices LIMIT 1').first());
  let ok = false;
  if (first) {
    const { n } = await env.DB.prepare('INSERT INTO setup_guesses VALUES (?, 1) ON CONFLICT (hour) DO UPDATE SET n = n + 1 RETURNING n').bind(Math.floor(Date.now() / 36e5)).first();
    if (n > MAX_GUESSES) return { status: 429, error: 'too_many_guesses' };
    ok = setup.length >= 8 && h === await hash(setup);
  } else ok = !!(await env.DB.prepare('DELETE FROM codes WHERE hash = ? AND expires > ? RETURNING hash').bind(h, Date.now()).first());
  if (!ok) return { status: 403, error: 'bad_code' };
  const key = random(40), now = Date.now();
  const r = await env.DB.prepare('INSERT INTO devices (id, hash, name, created, seen) SELECT ?, ?, ?, ?, ? WHERE (SELECT count(*) FROM devices) < ?')
    .bind(random(10), await hash(key), String(name || '').trim().slice(0, 40) || 'מכשיר', now, now, first ? 1 : MAX_DEVICES).run();
  return r.meta.changes ? { cookie: cookie(key, YEAR) } : { status: 409, error: 'too_many' };
}

export async function invite(env) {
  const code = random(10), expires = Date.now() + 15 * 6e4;
  await env.DB.batch([env.DB.prepare('DELETE FROM codes WHERE expires < ?').bind(Date.now()), env.DB.prepare('INSERT INTO codes VALUES (?, ?)').bind(await hash(code), expires)]);
  return { code: code.slice(0, 5) + '-' + code.slice(5), expires };
}
export const list = async env => (await env.DB.prepare('SELECT id, name, created, seen FROM devices ORDER BY created').all()).results;
export const remove = (env, id) => env.DB.prepare('DELETE FROM devices WHERE id = ?').bind(id).run();
