-- Notification mention/delivery schema (reference).
-- Tables are auto-created by sequelize.sync (models/notification_deliveries.ts);
-- this script documents the SQL for manual provisioning.

CREATE TABLE IF NOT EXISTS notification_deliveries (
  id SERIAL PRIMARY KEY,
  notification_id INTEGER,
  channel VARCHAR(32) NOT NULL,                  -- 'inbox' | 'email' | future channels
  status VARCHAR(16) NOT NULL DEFAULT 'pending', -- pending | sending | sent | skipped | failed
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  detail JSONB NOT NULL DEFAULT '{}',
  recipient_email VARCHAR(255) NOT NULL,
  scheduled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS notification_deliveries_notification_channel
  ON notification_deliveries (notification_id, channel);
CREATE INDEX IF NOT EXISTS notification_deliveries_status_scheduled
  ON notification_deliveries (status, scheduled_at);
