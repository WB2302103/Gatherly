ALTER TABLE events
    ADD COLUMN status text NOT NULL DEFAULT 'approved'
        CHECK (status IN ('pending', 'approved', 'rejected'));

CREATE INDEX events_created_by_idx ON events (created_by, created_at DESC);
CREATE INDEX events_status_starts_at_idx ON events (status, starts_at);
