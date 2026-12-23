-- Everything she writes: recipes/<id> and kitchen/pantry, one JSON document each.
CREATE TABLE docs (path TEXT PRIMARY KEY, data TEXT NOT NULL CHECK (json_valid(data)), updated INTEGER NOT NULL);

-- Every earlier version of a recipe. Filled by the database itself, so a bug in the app cannot skip it.
CREATE TABLE history (id INTEGER PRIMARY KEY AUTOINCREMENT, path TEXT NOT NULL, data TEXT NOT NULL, at INTEGER NOT NULL, op TEXT NOT NULL);
CREATE INDEX history_path ON history (path, id);
CREATE TRIGGER keep_changed AFTER UPDATE ON docs WHEN OLD.path LIKE 'recipes/%' AND OLD.data <> NEW.data
BEGIN INSERT INTO history (path, data, at, op) VALUES (OLD.path, OLD.data, unixepoch() * 1000, 'change'); END;
CREATE TRIGGER keep_deleted AFTER DELETE ON docs WHEN OLD.path LIKE 'recipes/%'
BEGIN INSERT INTO history (path, data, at, op) VALUES (OLD.path, OLD.data, unixepoch() * 1000, 'delete'); END;

-- Photos as base64, in parts small enough for a backup file to be loaded back into D1. Never deleted.
CREATE TABLE photos (id TEXT NOT NULL, part INTEGER NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY (id, part));

-- Approved devices and one-time codes. Only hashes are stored.
CREATE TABLE devices (id TEXT PRIMARY KEY, hash TEXT NOT NULL UNIQUE, name TEXT NOT NULL, created INTEGER NOT NULL, seen INTEGER NOT NULL);
CREATE TABLE codes (hash TEXT PRIMARY KEY, expires INTEGER NOT NULL);
CREATE TABLE ai_use (day TEXT PRIMARY KEY, n INTEGER NOT NULL);
