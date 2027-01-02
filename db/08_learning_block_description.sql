-- Add description field to learning_blocks so users can define what to learn separately from study notes
ALTER TABLE learning_blocks
  ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '';
