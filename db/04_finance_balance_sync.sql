-- Existing transactions are deliberately not replayed.
ALTER TABLE finance ADD COLUMN IF NOT EXISTS balance_source_id UUID;
ALTER TABLE finance ADD COLUMN IF NOT EXISTS balance_source_kind TEXT;

CREATE OR REPLACE FUNCTION sync_finance_balance() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  target_id UUID;
  target_kind TEXT;
  matches INTEGER;
  delta NUMERIC;
  owner_id TEXT;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.source = '' THEN RETURN NEW; END IF;
    SELECT count(*) INTO matches FROM (
      SELECT id FROM finance_accounts WHERE user_id = NEW.user_id AND name = NEW.source
      UNION ALL SELECT id FROM finance_cash WHERE user_id = NEW.user_id AND name = NEW.source
      UNION ALL SELECT id FROM finance_cards WHERE user_id = NEW.user_id AND name = NEW.source
    ) sources;
    IF matches <> 1 THEN
      RAISE EXCEPTION 'Transaction source must identify exactly one account' USING ERRCODE = '22023';
    END IF;
    SELECT id, kind INTO target_id, target_kind FROM (
      SELECT id, 'account' AS kind FROM finance_accounts WHERE user_id = NEW.user_id AND name = NEW.source
      UNION ALL SELECT id, 'cash' FROM finance_cash WHERE user_id = NEW.user_id AND name = NEW.source
      UNION ALL SELECT id, 'card' FROM finance_cards WHERE user_id = NEW.user_id AND name = NEW.source
    ) sources;
    NEW.balance_source_id := target_id;
    NEW.balance_source_kind := target_kind;
    owner_id := NEW.user_id;
    delta := CASE WHEN NEW.type = 'income' THEN NEW.amount ELSE -NEW.amount END;
  ELSE
    IF OLD.balance_source_id IS NULL THEN RETURN OLD; END IF;
    target_id := OLD.balance_source_id;
    target_kind := OLD.balance_source_kind;
    owner_id := OLD.user_id;
    delta := CASE WHEN OLD.type = 'income' THEN -OLD.amount ELSE OLD.amount END;
  END IF;
  IF target_kind = 'account' THEN
    UPDATE finance_accounts SET balance = balance + delta, updated_at = NOW() WHERE id = target_id AND user_id = owner_id;
  ELSIF target_kind = 'cash' THEN
    UPDATE finance_cash SET balance = balance + delta, updated_at = NOW() WHERE id = target_id AND user_id = owner_id;
  ELSIF target_kind = 'card' THEN
    UPDATE finance_cards SET balance = balance - delta, updated_at = NOW() WHERE id = target_id AND user_id = owner_id;
  END IF;
  IF TG_OP = 'INSERT' AND NOT FOUND THEN
    RAISE EXCEPTION 'Transaction source no longer exists' USING ERRCODE = '22023';
  END IF;
  IF TG_OP = 'INSERT' THEN RETURN NEW; END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS finance_balance_sync ON finance;
CREATE TRIGGER finance_balance_sync BEFORE INSERT OR DELETE ON finance
FOR EACH ROW EXECUTE FUNCTION sync_finance_balance();
