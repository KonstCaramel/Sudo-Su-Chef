#!/bin/sh
# Saves the whole database, photos included, to backup.sql.gz
set -eu
has=$(npx wrangler d1 execute kitchen --remote --json -c wrangler.deploy.jsonc --command "SELECT count(*) AS n FROM sqlite_master WHERE name = 'docs'" | node -p 'JSON.parse(require("fs").readFileSync(0, "utf8"))[0].results[0].n')
if [ "$has" = 0 ]; then
  echo "-- the database was still empty" > backup.sql
else
  npx wrangler d1 export kitchen --remote --output backup.sql -c wrangler.deploy.jsonc
  grep -q "INSERT INTO" backup.sql
fi
gzip -9 backup.sql
