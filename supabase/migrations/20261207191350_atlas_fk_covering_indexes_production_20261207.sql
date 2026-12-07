-- Reconciliation: staging already has these exact FK covering indexes.
-- Production registered equivalent DDL at 20261207191350.
-- This file is idempotent for clean builds and the reviewed staging catalog.
set local lock_timeout='3s';
set local statement_timeout='30s';
create index if not exists account_reconciliations_user_event_fk_idx on atlas_private.account_reconciliations(user_id,event_id);
create index if not exists financial_events_user_recurrence_fk_idx on atlas_private.financial_events(user_id,recurrence_rule_id);
