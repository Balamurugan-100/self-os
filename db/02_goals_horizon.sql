-- Add horizon (short, long, not_now) to goals table
ALTER TABLE goals
  ADD COLUMN IF NOT EXISTS horizon VARCHAR(20) NOT NULL DEFAULT 'short';

CREATE INDEX IF NOT EXISTS idx_goals_horizon ON goals(user_id, horizon);
