# Sudo-Su-Chef

A private Hebrew recipe site: transcribes recipes from text and photos, works out nutrition, suggests what to cook from what is at home, and leads the cook step by step.

It is a web app on Cloudflare Workers. The data lives in a Cloudflare D1 database, separate from the code.

## First-time setup

1. **This repository is public**, so keep it to code: no recipes, photos, keys or backups.
2. **Cloudflare**: create a free account and turn on two-factor sign-in. Buy the domain under Domain Registration.
3. **Cloudflare API token**: My Profile > API Tokens > Create Token > Custom token, with
   - Account, Workers Scripts, Edit
   - Account, D1, Edit
   - Zone, Workers Routes, Edit
   - Zone, Zone, Read
4. **Claude API key**: create one at platform.claude.com, add credit and set a monthly spend limit.
5. **GitHub**: Settings > Secrets and variables > Actions. The domain is set in `.github/workflows/`.

   | Kind | Name | Value |
   |---|---|---|
   | Secret | `CLOUDFLARE_API_TOKEN` | the token from step 3 |
   | Secret | `ANTHROPIC_API_KEY` | the key from step 4. Can be added later; until then everything but transcription and questions works |
   | Secret | `SETUP_CODE` | at least 8 letters and digits, used once for the first device |

6. **Deploy**: Actions > Deploy > Run workflow, and tick "First deploy". Only this once.
7. Open https://flotz-chef.party, enter `SETUP_CODE` and name the device. Add every other device from "מכשירים וגיבוי" at the foot of the site.

## Changing the site

Merge to `main`. GitHub runs the tests, saves a backup, updates the database and deploys. If a test or the backup fails, the live site stays as it was.

`npm ci`, then `npm run dev` runs it locally with its own empty database. Put `SETUP_CODE=...` in `.dev.vars` first.

## Who gets in

- Every request, including for the site's own files, needs an approved device. An unknown one sees only a code form.
- A code works once and for 15 minutes. The device then holds a random key in a cookie; the database stores only its hash.
- Any approved device can remove another. `SETUP_CODE` works only while no device is connected, with ten guesses an hour. If all devices are lost, run Deploy by hand with "Disconnect every device" ticked, then use it again.

## Keeping the data safe

- The database records every earlier version of a recipe by itself (triggers in `migrations/0001_tables.sql`). Deleted recipes can be restored on the site, and photos are never deleted.
- Before each deploy and once a week, the whole database is copied to a new one in the same Cloudflare account, named `kitchen-backup-<date>`, and checked. The newest five are kept. Cloudflare can also rewind the live database (D1 Time Travel).
- For a copy outside Cloudflare, use "הורדת עותק" on the site.
- A test refuses any migration that drops a table or deletes rows. Change the database only by adding a new file to `migrations/`; never edit an old one.

To restore, put the backup's name and id in place of `kitchen` in `scripts/prepare.mjs`, or export it and load it into a new database. Check it before switching.

## Layout

- `src/`: the server (`worker.js`), devices, Claude calls
- `public/`: the site. `skins/` holds the looks; `skins.js` explains how to add one
- `migrations/`: the database

Ingredient icons are partly from Microsoft's Fluent Emoji (MIT, see `public/icons.js`).
