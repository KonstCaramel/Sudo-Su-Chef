// Copies the live database, photos included, into a new database of its own in the same Cloudflare account,
// checks the copy, and only then drops the oldest copies. This repository is public, so nothing she
// wrote may reach GitHub: no artifacts, and no command output that could quote it.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const KEEP = 5, NAME = /^kitchen-backup-\d{14}$/;
const wrangler = (...a) => { try { return execFileSync('npx', ['wrangler', 'd1', ...a, '-c', 'wrangler.deploy.jsonc'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1e9 }); } catch (e) { throw new Error(`wrangler d1 ${a[0]} failed (exit ${e.status})`); } };
const query = (db, sql) => JSON.parse(wrangler('execute', db, '--remote', '--json', '--command', sql))[0].results[0];
const COUNTS = "SELECT (SELECT count(*) FROM docs) docs, (SELECT coalesce(sum(length(data)), 0) FROM docs) text, (SELECT count(*) FROM history) old, (SELECT coalesce(sum(length(body)), 0) FROM photos) photos";
const counts = db => JSON.stringify(query(db, COUNTS));

if (!query('kitchen', "SELECT count(*) AS n FROM sqlite_master WHERE name = 'docs'").n) { console.log('The database is still empty. Nothing to back up.'); process.exit(0); }
const dir = mkdtempSync(join(tmpdir(), 'backup-')), file = join(dir, 'backup.sql');
try {
  let before, name;
  for (let i = 0; ; i++) { // again if she saved something in the middle
    before = counts('kitchen'); wrangler('export', 'kitchen', '--remote', '--output', file);
    if (counts('kitchen') === before) break;
    if (i === 3) throw new Error('The database kept changing during the backup.');
  }
  name = 'kitchen-backup-' + new Date().toISOString().replace(/\D/g, '').slice(0, 14);
  wrangler('create', name, '--location', 'weur');
  try {
    wrangler('execute', name, '--remote', '--yes', '--file', file);
    if (counts(name) !== before) throw new Error(`${name} does not match the live database.`);
  } catch (e) { wrangler('delete', name, '--skip-confirmation'); throw e; } // a bad copy must not count as one of the kept five
  console.log(`Saved ${name} (${statSync(file).size} bytes) and checked it.`);
  for (const old of JSON.parse(wrangler('list', '--json')).map(d => d.name).filter(n => NAME.test(n)).sort().slice(0, -KEEP)) { wrangler('delete', old, '--skip-confirmation'); console.log(`Dropped ${old}.`); }
} finally { rmSync(dir, { recursive: true, force: true }); }
