
-- Add soft-delete support.
-- Existing applications remain active because deleted_at defaults to NULL.

ALTER TABLE applications
ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_applications_deleted_at
ON applications(deleted_at);

-- Add the immutable history event used by the application service.
ALTER TYPE application_event_type
ADD VALUE IF NOT EXISTS 'APPLICATION_DELETED';
