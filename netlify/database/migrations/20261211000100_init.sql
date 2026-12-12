-- Handover: core schema

CREATE TABLE IF NOT EXISTS handovers (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug            text NOT NULL UNIQUE,
  edit_key_hash   text NOT NULL,
  title           text NOT NULL,
  owner_name      text NOT NULL,
  owner_role      text NOT NULL DEFAULT '',
  team            text NOT NULL DEFAULT '',
  away_from       date,
  return_on       date,
  reachability    text NOT NULL DEFAULT '',
  content         jsonb NOT NULL,
  status          text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  is_demo         boolean NOT NULL DEFAULT false,
  last_catchup    jsonb,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  published_at    timestamptz,
  expires_at      timestamptz
);

CREATE INDEX IF NOT EXISTS handovers_expires_idx ON handovers (expires_at) WHERE is_demo = false;

CREATE TABLE IF NOT EXISTS questions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  handover_id  uuid NOT NULL REFERENCES handovers (id) ON DELETE CASCADE,
  asker        text NOT NULL DEFAULT '',
  question     text NOT NULL,
  answer       text NOT NULL,
  coverage     text NOT NULL CHECK (coverage IN ('covered', 'partial', 'not_covered')),
  refer_to     text NOT NULL DEFAULT '',
  seen         boolean NOT NULL DEFAULT false,
  is_seed      boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS questions_handover_idx ON questions (handover_id, created_at DESC);

-- Short-lived counters for abuse protection. Subjects are salted hashes,
-- never raw IP addresses. Rows older than two days are purged daily.
CREATE TABLE IF NOT EXISTS rate_events (
  id          bigserial PRIMARY KEY,
  bucket      text NOT NULL,
  subject     text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS rate_events_lookup_idx ON rate_events (bucket, subject, created_at);
