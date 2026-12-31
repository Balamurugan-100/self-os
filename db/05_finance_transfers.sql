ALTER TABLE finance ADD COLUMN IF NOT EXISTS transfer_from UUID;
ALTER TABLE finance ADD COLUMN IF NOT EXISTS transfer_to UUID;
ALTER TABLE finance ADD COLUMN IF NOT EXISTS transfer_from_kind TEXT;
ALTER TABLE finance ADD COLUMN IF NOT EXISTS transfer_to_kind TEXT;

CREATE OR REPLACE FUNCTION sync_finance_transfer() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  entry finance%ROWTYPE;
  endpoint RECORD;
  label TEXT;
  from_label TEXT;
  to_label TEXT;
BEGIN
  IF TG_OP = 'INSERT' THEN entry := NEW; ELSE entry := OLD; END IF;
  IF entry.type <> 'transfer' THEN
    IF TG_OP = 'INSERT' THEN RETURN NEW; ELSE RETURN OLD; END IF;
  END IF;
  IF entry.transfer_from IS NULL OR entry.transfer_to IS NULL
    OR entry.transfer_from_kind IS NULL OR entry.transfer_to_kind IS NULL
    OR entry.transfer_from_kind NOT IN ('account','cash')
    OR entry.transfer_to_kind NOT IN ('account','cash')
    OR (entry.transfer_from = entry.transfer_to AND entry.transfer_from_kind = entry.transfer_to_kind)
    OR entry.amount <= 0 THEN
    RAISE EXCEPTION 'Invalid transfer' USING ERRCODE = '22023';
  END IF;
  -- Stable lock order for simultaneous transfers in opposite directions.
  FOR endpoint IN
    SELECT * FROM (VALUES
      (entry.transfer_from_kind, entry.transfer_from, -entry.amount, true),
      (entry.transfer_to_kind, entry.transfer_to, entry.amount, false)
    ) AS e(kind, id, delta, is_source) ORDER BY kind, id
  LOOP
    IF TG_OP = 'DELETE' THEN endpoint.delta := -endpoint.delta; END IF;
    IF endpoint.kind = 'account' THEN
      UPDATE finance_accounts SET balance = balance + endpoint.delta, updated_at = NOW()
        WHERE id = endpoint.id AND user_id = entry.user_id RETURNING name INTO label;
    ELSE
      UPDATE finance_cash SET balance = balance + endpoint.delta, updated_at = NOW()
        WHERE id = endpoint.id AND user_id = entry.user_id RETURNING name INTO label;
    END IF;
    IF NOT FOUND THEN RAISE EXCEPTION 'Transfer account not found' USING ERRCODE = '22023'; END IF;
    IF endpoint.is_source THEN from_label := label; ELSE to_label := label; END IF;
  END LOOP;
  IF TG_OP = 'INSERT' THEN
    NEW.source := left(from_label || ' → ' || to_label, 255);
    RETURN NEW;
  END IF;
  RETURN OLD;
END;
$$;
DROP TRIGGER IF EXISTS finance_transfer_sync ON finance;
CREATE TRIGGER finance_transfer_sync BEFORE INSERT OR DELETE ON finance
FOR EACH ROW EXECUTE FUNCTION sync_finance_transfer();
