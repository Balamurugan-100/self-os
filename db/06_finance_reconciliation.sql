
CREATE TABLE IF NOT EXISTS finance_reconciliations (
 id UUID PRIMARY KEY, user_id TEXT NOT NULL, account_id UUID NOT NULL,
 account_kind TEXT NOT NULL CHECK(account_kind IN ('account','cash')),
 recorded_balance NUMERIC(12,2) NOT NULL, actual_balance NUMERIC(12,2) NOT NULL,
 adjustment NUMERIC(12,2) NOT NULL, entries JSONB NOT NULL,
 reconciled_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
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
    IF NEW.type = 'transfer' THEN RETURN NEW; END IF;
    IF NEW.balance_source_id IS NOT NULL THEN
      target_id := NEW.balance_source_id;
      target_kind := NEW.balance_source_kind;
    ELSE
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
    END IF;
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


CREATE OR REPLACE FUNCTION reconcile_finance(p_user TEXT,p_id UUID,p_kind TEXT,p_expected NUMERIC,p_actual NUMERIC,p_entries JSONB,p_adjust BOOLEAN,p_request UUID)
RETURNS UUID LANGUAGE plpgsql AS $$
DECLARE current_balance NUMERIC; account_name TEXT; item JSONB; delta NUMERIC; remaining NUMERIC; existing finance_reconciliations%ROWTYPE;
BEGIN
 IF p_kind = 'account' THEN
 SELECT balance,name INTO current_balance,account_name FROM finance_accounts WHERE id=p_id AND user_id=p_user FOR UPDATE;
 ELSIF p_kind = 'cash' THEN
 SELECT balance,name INTO current_balance,account_name FROM finance_cash WHERE id=p_id AND user_id=p_user FOR UPDATE;
 ELSE RAISE EXCEPTION 'Invalid account kind'; END IF;
 IF NOT FOUND THEN RAISE EXCEPTION 'Account not found'; END IF;
 SELECT * INTO existing FROM finance_reconciliations WHERE id=p_request;
 IF FOUND THEN
 IF existing.user_id=p_user AND existing.account_id=p_id AND existing.account_kind=p_kind AND existing.recorded_balance=p_expected AND existing.actual_balance=p_actual AND existing.entries=p_entries THEN RETURN p_request; END IF;
 RAISE EXCEPTION 'Request already used';
 END IF;
 IF current_balance <> p_expected THEN RAISE EXCEPTION 'Balance changed'; END IF;
 remaining := p_actual-current_balance;
 FOR item IN SELECT * FROM jsonb_array_elements(p_entries) LOOP
 delta := (item->>'amount')::numeric;
 IF delta <= 0 OR delta <> round(delta,2) OR item->>'type' NOT IN ('income','expense') THEN RAISE EXCEPTION 'Invalid entry'; END IF;
 INSERT INTO finance(user_id,type,category,amount,source,description,balance_source_id,balance_source_kind)
 VALUES(p_user,item->>'type',coalesce(nullif(item->>'category',''),'Other'),delta,account_name,coalesce(item->>'note',''),p_id,p_kind);
 remaining := remaining - CASE WHEN item->>'type'='income' THEN delta ELSE -delta END;
 END LOOP;
 IF remaining <> 0 AND NOT p_adjust THEN RAISE EXCEPTION 'Unresolved difference'; END IF;
 IF p_kind='account' THEN UPDATE finance_accounts SET balance=balance+remaining,updated_at=NOW() WHERE id=p_id AND user_id=p_user;
 ELSE UPDATE finance_cash SET balance=balance+remaining,updated_at=NOW() WHERE id=p_id AND user_id=p_user; END IF;
 INSERT INTO finance_reconciliations(id,user_id,account_id,account_kind,recorded_balance,actual_balance,adjustment,entries)
 VALUES(p_request,p_user,p_id,p_kind,p_expected,p_actual,remaining,p_entries);
 RETURN p_request;
END; $$;
