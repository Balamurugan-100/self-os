# Finance reconciliation (web + Android)

Reference: [LifeOS reconciliation wizard](https://github.com/Balamurugan-100/lifeOS/blob/main/app/lib/navigation/finance/reconcile_wizard_screen.dart) and its finance repository and reconciliation record model.

## Scope
- Account details: explicit Reconcile balance action, account-specific activity, last reconciliation date, edit metadata and confirmed deletion.
- Wizard: recorded balance, actual balance, signed difference, multiple missing income/expense entries with category and note, live progress, optional explicit remaining adjustment.
- Stage entries locally until confirmation; cancel must not mutate balances.
- Bank, investment and cash accounts initially; credit-card debt semantics require separate handling.
- Web and Flutter use the same authenticated API.

## Backend design
Add migration 06 with reconciliation audit records (user, account kind/id, initial balance, actual balance, discrepancy, adjustment, timestamp, request ID) and stable account references for catch-up transactions. Use a single PostgreSQL function to lock the owned account, compare expected balance, validate amounts to paise precision, insert catch-up entries using existing balance synchronization exactly once, apply any explicitly approved residual adjustment separately from ordinary income/expense, and insert audit record. Roll back on any error. Idempotency key must prevent duplicate submissions; stale balances return conflict and require refresh. Avoid name-based ambiguity in new writes. Preserve existing records and transfer behavior. Do not replay historical transactions.

## Acceptance tests
- Matching balance; positive/negative gaps; multiple entries; residual adjustment; cancel.
- Duplicate request, concurrent transfer, unauthorized account, invalid amount, rollback.
- Adjustment excluded from normal income/expense totals; history and balances agree across clients.
- Dark theme, keyboard-safe mobile layout, privacy toggle respected outside explicit reconciliation view.
- Apply migration before deploying dependent clients; verify on test database and run web/Flutter CI.

This is a planning PR, not an implementation. No production migration or code changes yet.
