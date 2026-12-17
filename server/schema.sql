PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 4000;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 email TEXT NOT NULL COLLATE NOCASE UNIQUE,
 hash TEXT NOT NULL, salt TEXT NOT NULL,
 name TEXT NOT NULL, city TEXT NOT NULL DEFAULT '', bio TEXT NOT NULL DEFAULT '',
 created INTEGER NOT NULL
) STRICT;

CREATE TABLE IF NOT EXISTS sessions (
 hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
 expires INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS session_owner ON sessions(user_id);

CREATE TABLE IF NOT EXISTS vehicles (
 id TEXT PRIMARY KEY, owner INTEGER REFERENCES users ON DELETE CASCADE,
 brand TEXT NOT NULL, model TEXT NOT NULL, version TEXT NOT NULL DEFAULT '',
 year INTEGER, km INTEGER CHECK(km >= 0), category TEXT NOT NULL, color TEXT NOT NULL,
 price_cents INTEGER NOT NULL CHECK(price_cents>0), city TEXT NOT NULL DEFAULT '',
 power INTEGER, sprint REAL, gearbox TEXT NOT NULL DEFAULT '', fuel TEXT NOT NULL DEFAULT '',
 description TEXT NOT NULL DEFAULT '', generation TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL CHECK(status IN ('colecao','rascunho','publicado','pausado','vendido')),
 created INTEGER NOT NULL, updated INTEGER NOT NULL,
 CHECK((owner IS NULL AND status='colecao') OR
       (owner IS NOT NULL AND year IS NOT NULL AND km IS NOT NULL AND status<>'colecao'))
) STRICT;
CREATE INDEX IF NOT EXISTS public_cars ON vehicles(status,updated DESC);
CREATE INDEX IF NOT EXISTS owner_cars ON vehicles(owner,updated DESC);

CREATE TABLE IF NOT EXISTS library (
 vehicle TEXT PRIMARY KEY REFERENCES vehicles ON DELETE CASCADE,
 package TEXT UNIQUE NOT NULL, aliases TEXT NOT NULL CHECK(json_valid(aliases)),
 rights TEXT NOT NULL DEFAULT 'revisar', notes TEXT NOT NULL DEFAULT ''
) STRICT;

CREATE TABLE IF NOT EXISTS photos (
 id TEXT PRIMARY KEY, vehicle TEXT NOT NULL REFERENCES vehicles ON DELETE CASCADE,
 position INTEGER NOT NULL CHECK(position BETWEEN 0 AND 7), jpeg BLOB NOT NULL,
 UNIQUE(vehicle,position)
) STRICT;

CREATE TABLE IF NOT EXISTS previews (
 vehicle TEXT PRIMARY KEY REFERENCES vehicles ON DELETE CASCADE,
 source TEXT NOT NULL CHECK(source IN ('local','carimages','meshy')),
 state TEXT NOT NULL CHECK(state IN ('fila','enviando','processando','revisar','aprovado','erro')),
 local_model TEXT REFERENCES library(vehicle), remote_ref TEXT, glb BLOB,
 message TEXT NOT NULL DEFAULT '', token TEXT UNIQUE NOT NULL, updated INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS jobs ON previews(state,updated);
CREATE TABLE IF NOT EXISTS usage (
 id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users ON DELETE SET NULL,
 service TEXT NOT NULL, created INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS quotas ON usage(service,created,user_id);

CREATE TABLE IF NOT EXISTS favorites (
 user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
 vehicle TEXT NOT NULL REFERENCES vehicles ON DELETE CASCADE,
 PRIMARY KEY(user_id,vehicle)
) STRICT;
CREATE TABLE IF NOT EXISTS comparisons (
 user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
 vehicle TEXT NOT NULL REFERENCES vehicles ON DELETE CASCADE,
 position INTEGER NOT NULL CHECK(position BETWEEN 0 AND 2),
 PRIMARY KEY(user_id,vehicle), UNIQUE(user_id,position)
) STRICT;
CREATE TABLE IF NOT EXISTS designs (
 user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
 vehicle TEXT NOT NULL REFERENCES vehicles ON DELETE CASCADE,
 settings TEXT NOT NULL CHECK(json_valid(settings)),
 PRIMARY KEY(user_id,vehicle)
) STRICT;
CREATE TABLE IF NOT EXISTS simulations (
 id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
 vehicle TEXT NOT NULL REFERENCES vehicles ON DELETE CASCADE,
 settings TEXT NOT NULL CHECK(json_valid(settings)), total_cents INTEGER NOT NULL,
 down_cents INTEGER NOT NULL, months INTEGER NOT NULL CHECK(months BETWEEN 1 AND 120),
 payment REAL NOT NULL, created INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS user_simulations ON simulations(user_id,id DESC);

CREATE TABLE IF NOT EXISTS messages (
 id INTEGER PRIMARY KEY AUTOINCREMENT, vehicle TEXT NOT NULL REFERENCES vehicles ON DELETE CASCADE,
 sender INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
 recipient INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
 body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 1200), created INTEGER NOT NULL,
 seen INTEGER NOT NULL DEFAULT 0, CHECK(sender<>recipient)
) STRICT;
CREATE INDEX IF NOT EXISTS inbox ON messages(recipient,seen,created);
CREATE INDEX IF NOT EXISTS outbox ON messages(sender,created);
PRAGMA user_version=1;
