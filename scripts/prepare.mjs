// Runs on GitHub before a deploy. Finds the database (creating it the first time) and writes the config to deploy with.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const wrangler = (...a) => execFileSync('npx', ['wrangler', ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
const find = () => JSON.parse(wrangler('d1', 'list', '--json')).find(d => d.name === 'kitchen');
let db = find();
if (!db) {
  // A missing database after the first deploy means something is wrong. Stop, rather than carry on with an empty one.
  if (process.env.FIRST_DEPLOY !== 'yes') throw new Error('The "kitchen" database was not found. For the very first deploy, run this workflow by hand and tick "first deploy". Otherwise check the Cloudflare account before doing anything else.');
  wrangler('d1', 'create', 'kitchen', '--location', 'weur'); db = find();
}
const id = db?.uuid; if (!id) throw new Error('No database id');
let c = readFileSync('wrangler.jsonc', 'utf8').replace('"database_id": "local"', `"database_id": "${id}"`);
if (!c.includes(id)) throw new Error('Could not set the database id');
const domain = (process.env.DOMAIN || '').trim();
if (domain) {
  if (!/^[a-z0-9.-]+\.[a-z0-9-]{2,}$/.test(domain)) throw new Error('DOMAIN should look like example.com');
  // With its own domain, the workers.dev address is switched off
  c = c.replace('"workers_dev": true', `"workers_dev": false,\n  "routes": [{ "pattern": "${domain}", "custom_domain": true }]`);
  if (!c.includes('custom_domain')) throw new Error('Could not set the domain');
}
writeFileSync('wrangler.deploy.jsonc', c);
