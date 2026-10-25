-- Reference schema for user_notifications (ORM sync also creates/updates this table).

CREATE TABLE IF NOT EXISTS user_notifications (
  id SERIAL PRIMARY KEY,
  recipient_email VARCHAR(255) NOT NULL,
  type VARCHAR(48) NOT NULL,
  dedupe_key VARCHAR(256),
  project_id INTEGER,
  project_name VARCHAR(255),
  title VARCHAR(255) NOT NULL,
  summary TEXT NOT NULL,
  actor_email VARCHAR(255),
  payload JSONB NOT NULL DEFAULT '{}',
  action_required BOOLEAN NOT NULL DEFAULT FALSE,
  action_status VARCHAR(16) NOT NULL DEFAULT 'none',
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS user_notifications_recipient_created
  ON user_notifications (recipient_email, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS user_notifications_recipient_dedupe
  ON user_notifications (recipient_email, dedupe_key)
  WHERE dedupe_key IS NOT NULL;
