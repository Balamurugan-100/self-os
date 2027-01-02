ALTER TABLE finance ADD COLUMN IF NOT EXISTS exclude_from_stats boolean NOT NULL DEFAULT false;
