-- Run once as owner on a fresh, dedicated Postgres database.
-- No legacy tables, grants or realtime publications are changed.
BEGIN;
CREATE TABLE IF NOT EXISTS arc_sessions (
  sid TEXT PRIMARY KEY CHECK (length(sid)=64),
  role TEXT NOT NULL CHECK (role IN ('intern','analyst','manager','engineer','hr_manager','hr_admin','external')),
  mode TEXT NOT NULL CHECK(mode IN ('demo','groq')),
  expires BIGINT NOT NULL,
  window_start BIGINT NOT NULL,
  used INTEGER NOT NULL CHECK (used BETWEEN 0 AND 20)
);
CREATE INDEX IF NOT EXISTS arc_expiry ON arc_sessions(expires);
CREATE TABLE IF NOT EXISTS arc_events (
  id TEXT PRIMARY KEY,
  sid TEXT NOT NULL REFERENCES arc_sessions(sid) ON DELETE CASCADE,
  created BIGINT NOT NULL,
  role TEXT NOT NULL,
  action TEXT NOT NULL CHECK(action IN ('BLOCK','ALLOW','UNAVAILABLE')),
  layer_triggered INTEGER NOT NULL CHECK(layer_triggered BETWEEN 1 AND 3),
  threat_score INTEGER CHECK(threat_score BETWEEN 0 AND 100),
  elapsed_ms INTEGER NOT NULL CHECK(elapsed_ms>=0),
  reason TEXT NOT NULL CHECK(length(reason)<=160),
  provider_attempted INTEGER NOT NULL CHECK(provider_attempted IN (0,1))
);
CREATE INDEX IF NOT EXISTS arc_history ON arc_events(sid,created DESC,id DESC);

ALTER TABLE arc_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE arc_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON arc_sessions, arc_events FROM PUBLIC;
DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS (SELECT FROM pg_roles WHERE rolname=r) THEN
      EXECUTE format('REVOKE ALL ON arc_sessions, arc_events FROM %I',r);
    END IF;
  END LOOP;
END $$;
COMMIT;
