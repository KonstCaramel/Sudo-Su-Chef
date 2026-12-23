// Finds the Cloudflare account that owns the domain, so it does not have to be entered by hand.
import { appendFileSync } from 'node:fs';
const { CLOUDFLARE_API_TOKEN: token, DOMAIN: domain, GITHUB_ENV: out } = process.env;
if (!token) throw new Error('The CLOUDFLARE_API_TOKEN secret is missing.');
const r = await fetch(`https://api.cloudflare.com/client/v4/zones?name=${encodeURIComponent(domain)}`, { headers: { authorization: `Bearer ${token}` } });
const body = await r.json(), id = body.result?.[0]?.account?.id;
if (!r.ok) throw new Error(`Cloudflare refused the token (${r.status}): ${body.errors?.map(e => e.message).join(', ')}`);
if (!/^[0-9a-f]{32}$/.test(id ?? '')) throw new Error(`The token cannot see ${domain}. It needs Zone > Zone > Read for this domain.`);
console.log(`::add-mask::${id}`);
appendFileSync(out, `CLOUDFLARE_ACCOUNT_ID=${id}\n`);
