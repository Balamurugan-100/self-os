-- Cross-device sync for daily check-ins and custom reminders

CREATE TABLE IF NOT EXISTS daily_checkins (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id TEXT NOT NULL,
  checkin_date DATE NOT NULL,
  energy INTEGER NOT NULL DEFAULT 0 CHECK (energy >= 0 AND energy <= 5),
  mood VARCHAR(40) NOT NULL DEFAULT '',
  win TEXT NOT NULL DEFAULT '',
  tomorrow_priority TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE (user_id, checkin_date)
);

CREATE TABLE IF NOT EXISTS reminders (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id TEXT NOT NULL,
  title VARCHAR(255) NOT NULL,
  time_hhmm VARCHAR(5) NOT NULL, -- e.g. '09:00'
  repeat_mode VARCHAR(16) NOT NULL DEFAULT 'daily', -- daily, once
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  last_fired_date DATE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_daily_checkins_user_date ON daily_checkins(user_id, checkin_date);
CREATE INDEX IF NOT EXISTS idx_reminders_user_id ON reminders(user_id);
