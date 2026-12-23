// Runs the real server and a real (local, throwaway) database, with a stand-in for Claude.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 8791, URL_ = `http://localhost:${PORT}`, SETUP = 'TEST-SETUP-CODE-1234', root = process.cwd(), tmp = mkdtempSync(join(tmpdir(), 'kitchen-'));
// Each copy of the project gets a database of its own
const copy = n => { const d = join(tmp, n); mkdirSync(d); for (const f of ['src', 'public', 'migrations', 'wrangler.jsonc', 'package.json']) cpSync(f, join(d, f), { recursive: true }); symlinkSync(join(root, 'node_modules'), join(d, 'node_modules')); return d; };
const dir = copy('live');
let server, fake, asked = [];
const env = { ...process.env, CI: '1' };
const wrangler = (cwd, ...a) => execFileSync('npx', ['wrangler', ...a], { cwd, encoding: 'utf8', stdio: 'pipe', env });
const sql = (q, d = dir) => JSON.parse(wrangler(d, 'd1', 'execute', 'DB', '--local', '--json', '--command', q))[0].results;
const call = (path, { method = 'GET', cookie, body, origin = URL_, accept } = {}) => fetch(URL_ + path, { method, redirect: 'manual', headers: { ...(cookie && { cookie }), ...(method !== 'GET' && origin && { origin }), ...(accept && { accept }) }, body: body instanceof Uint8Array ? body : body && JSON.stringify(body) });
const pair = async (code, name = 'phone') => { const r = await call('/api/pair', { method: 'POST', body: { code, name } }); return { status: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0], raw: r.headers.get('set-cookie') }; };
let mine;

before(async () => {
  fake = createServer(async (q, r) => {
    let b = ''; for await (const c of q) b += c; asked.push({ key: q.headers['x-api-key'] || q.headers.authorization?.replace('Bearer ', ''), body: JSON.parse(b) });
    r.writeHead(200, { 'content-type': 'text/event-stream' });
    for (const e of [{ type: 'message_start', message: {} }, { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'שלום' } }, { type: 'message_delta', delta: { stop_reason: 'end_turn' } }]) r.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
    r.end();
  }).listen(8792);
  wrangler(dir, 'd1', 'migrations', 'apply', 'DB', '--local');
  server = spawn('npx', ['wrangler', 'dev', '--port', PORT, '--var', `SETUP_CODE:${SETUP}`, '--var', 'ANTHROPIC_API_KEY:test-key', '--var', 'ANTHROPIC_BASE_URL:http://localhost:8792'], { cwd: dir, detached: true, stdio: 'pipe', env });
  let log = ''; server.stdout.on('data', d => log += d); server.stderr.on('data', d => log += d);
  for (let i = 0; ; i++) { try { await fetch(URL_ + '/'); break; } catch { if (i > 60) throw new Error(log); await new Promise(r => setTimeout(r, 500)); } }
  assert.equal((await pair('WRONG')).status, 403);
  mine = (await pair(SETUP, 'first')).cookie;
}, { timeout: 60000 });
after(() => { try { process.kill(-server.pid); } catch {} fake.close(); rmSync(tmp, { recursive: true, force: true }); });

test('an unknown device gets nothing but the code page', async () => {
  for (const p of ['/', '/index.html', '/app.js', '/icon.png', '/settings', '/api/docs', '/api/me', '/api/devices', '/api/trash', '/_blob/x', '/%61pp.js', '//app.js', '/api/../app.js', '/skins/fine-dining/hero.jpg']) assert.equal((await call(p)).status, 401, p);
  const page = await call('/', { accept: 'text/html' }), html = await page.text();
  assert.equal(page.status, 401); assert.match(html, /המכשיר הזה עוד לא מחובר/); assert.doesNotMatch(html, /app\.js/);
  for (const [p, method] of [['/api/docs/recipes/majadra', 'DELETE'], ['/api/docs/recipes/x', 'PUT'], ['/api/devices/invite', 'POST'], ['/api/claude', 'POST'], ['/api/photos', 'POST']]) assert.equal((await call(p, { method, body: {} })).status, 401, p);
  assert.equal((await call('/api/docs', { cookie: '__Host-device=' + 'A'.repeat(40) })).status, 401);
  assert.equal(asked.length, 0);
});
test('codes: wrong is refused, an invite works once, an expired one does not', async () => {
  assert.equal((await pair('NOPE')).status, 403); assert.equal((await pair('')).status, 403);
  const { code } = await (await call('/api/devices/invite', { method: 'POST', cookie: mine })).json(), a = await pair(code.toLowerCase(), 'hers');
  assert.equal(a.status, 200); assert.match(a.raw, /HttpOnly; Secure; SameSite=Lax/);
  assert.equal((await call('/api/docs', { cookie: a.cookie })).status, 200);
  assert.equal((await pair(code)).status, 403);
  const late = (await (await call('/api/devices/invite', { method: 'POST', cookie: mine })).json()).code; sql('UPDATE codes SET expires = 1'); assert.equal((await pair(late)).status, 403);
});
test('the setup code works only for the first device', async () => {
  assert.ok(mine); assert.equal((await pair(SETUP)).status, 403);
});
test('a removed device is locked out', async () => {
  const { code } = await (await call('/api/devices/invite', { method: 'POST', cookie: mine })).json(), x = (await pair(code, 'lost')).cookie, { me } = await (await call('/api/devices', { cookie: x })).json();
  await call('/api/devices/' + me, { method: 'DELETE', cookie: mine });
  assert.equal((await call('/api/docs', { cookie: x })).status, 401);
});
test('plain http is sent to https', async () => {
  const { default: w } = await import('../src/worker.js'), r = await w.fetch(new Request('http://flotz-chef.party/pair?x=1'), {});
  assert.equal(r.status, 301); assert.equal(r.headers.get('location'), 'https://flotz-chef.party/pair?x=1');
});
test('another website cannot write with her cookie', async () => {
  for (const origin of ['https://evil.example', null]) assert.equal((await call('/api/docs/recipes/x', { method: 'PUT', cookie: mine, origin, body: { title: 'x' } })).status, 403);
});
test('recipes save, merge, keep old versions, and come back after deletion', async () => {
  const p = '/api/docs/recipes/t1', docs = async () => Object.fromEntries((await (await call('/api/docs', { cookie: mine })).json()).map(d => [d.path, d.data]));
  assert.equal(Object.keys(await docs()).filter(k => k.startsWith('recipes/')).length, 12);
  assert.equal((await call(p, { method: 'PATCH', cookie: mine, body: { a: 1 } })).status, 404);
  await call(p, { method: 'PUT', cookie: mine, body: { title: "לחם 'טוב'", foods: { a: 1 } } });
  await call(p, { method: 'PATCH', cookie: mine, body: { foods: { b: 2 }, stars: 5 } });
  assert.deepEqual((await docs())['recipes/t1'], { title: "לחם 'טוב'", foods: { a: 1, b: 2 }, stars: 5 });
  await call(p, { method: 'DELETE', cookie: mine }); assert.equal((await docs())['recipes/t1'], undefined);
  const gone = await (await call('/api/trash', { cookie: mine })).json(); assert.equal(gone[0].title, "לחם 'טוב'");
  assert.equal((await call('/api/restore', { method: 'POST', cookie: mine, body: { id: gone[0].id } })).status, 200);
  assert.equal((await docs())['recipes/t1'].stars, 5); assert.equal((await (await call('/api/trash', { cookie: mine })).json()).length, 0);
  assert.equal(sql("SELECT count(*) n FROM history WHERE path = 'recipes/t1'")[0].n, 2);
  for (const bad of ['/api/docs/devices/x', '/api/docs/recipes/a.b', '/api/docs/recipes/']) assert.equal((await call(bad, { method: 'PUT', cookie: mine, body: {} })).status, 400);
});
test('Claude gets the key and the photos, and the reply is passed on', async () => {
  const r = await call('/api/claude', { method: 'POST', cookie: mine, body: { prompt: 'שלום', images: ['QUJD'] } });
  assert.match(await r.text(), /text_delta/); const q = asked.at(-1);
  assert.equal(q.key, 'test-key'); assert.equal(q.body.stream, true); assert.equal(q.body.messages[0].content[0].source.data, 'QUJD');
  sql("UPDATE ai_use SET n = 150"); assert.equal((await call('/api/claude', { method: 'POST', cookie: mine, body: { prompt: 'x' } })).status, 429);
});
test('a photo survives, and a backup file restores everything into an empty database', async () => {
  const img = new Uint8Array(700000).map((_, i) => (i * 7919) >> 3); img[0] = 0xff; img[1] = 0xd8;
  const { id } = await (await call('/api/photos', { method: 'POST', cookie: mine, body: img })).json();
  assert.deepEqual(new Uint8Array(await (await call('/_blob/' + id, { cookie: mine })).arrayBuffer()), img);
  assert.equal((await call('/api/photos', { method: 'POST', cookie: mine, body: { not: 'a jpeg' } })).status, 400);
  wrangler(dir, 'd1', 'export', 'kitchen', '--local', '--output', 'backup.sql');
  const fresh = copy('fresh'), all = "SELECT (SELECT group_concat(path || data) FROM (SELECT * FROM docs ORDER BY path)) docs, (SELECT group_concat(body) FROM (SELECT * FROM photos ORDER BY id, part)) photos, (SELECT count(*) FROM history) old, (SELECT count(*) FROM sqlite_master WHERE type = 'trigger') triggers";
  wrangler(fresh, 'd1', 'execute', 'DB', '--local', '--file', join(dir, 'backup.sql'));
  assert.deepEqual(sql(all, fresh), sql(all));
  assert.ok(Math.max(...readFileSync(join(dir, 'backup.sql'), 'utf8').split('\n').map(l => l.length)) < 100000, 'Cloudflare refuses statements over 100 KB');
});
test('with no devices, guessing the setup code is cut off', async () => {
  sql('DELETE FROM devices'); sql('DELETE FROM setup_guesses');
  for (let i = 0; i < 10; i++) assert.equal((await pair('GUESS' + i)).status, 403);
  assert.equal((await pair(SETUP)).status, 429);
  sql('DELETE FROM setup_guesses'); assert.equal((await pair(SETUP)).status, 200);
});
test('no migration can throw data away', () => {
  for (const f of readdirSync('migrations')) assert.doesNotMatch(readFileSync('migrations/' + f, 'utf8').replace(/--.*$/gm, ''), /\b(DROP\s+(TABLE|COLUMN|TRIGGER)|DELETE\s+FROM|TRUNCATE|REPLACE\s+INTO)\b/i, f);
});
