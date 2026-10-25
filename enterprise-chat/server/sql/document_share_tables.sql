-- Document share (manual migration reference; dev may still use sequelize.sync alter).
-- PostgreSQL

CREATE TABLE IF NOT EXISTS document_share_links (
  id SERIAL PRIMARY KEY,
  token VARCHAR(255) NOT NULL UNIQUE,
  "projectId" INTEGER NOT NULL,
  "filePath" TEXT NOT NULL,
  "ownerEmail" VARCHAR(255) NOT NULL,
  "linkMode" VARCHAR(32) NOT NULL DEFAULT 'request_edit',
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS document_share_links_project_file
  ON document_share_links ("projectId", "filePath");

CREATE TABLE IF NOT EXISTS document_share_guests (
  id SERIAL PRIMARY KEY,
  "shareId" INTEGER NOT NULL REFERENCES document_share_links(id) ON DELETE CASCADE,
  "guestEmail" VARCHAR(255) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'pending',
  message TEXT,
  "reviewedBy" VARCHAR(255),
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("shareId", "guestEmail")
);

CREATE INDEX IF NOT EXISTS document_share_guests_share_status
  ON document_share_guests ("shareId", status);
