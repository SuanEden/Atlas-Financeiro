create function atlas_private.lock_bank_reconciliation_entry() returns trigger language plpgsql security invoker set search_path=pg_catalog as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(new.user_id::text||':atlas-bank-reconciliation',0));
 return new;
end $$;
revoke all on function atlas_private.lock_bank_reconciliation_entry() from public,anon,authenticated;
create trigger bank_reconciliation_00_lock before insert on atlas_private.bank_reconciliation_entries for each row execute function atlas_private.lock_bank_reconciliation_entry();
create function atlas_private.guard_import_against_bank_reconciliation() returns trigger language plpgsql security invoker set search_path=pg_catalog as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(new.user_id::text||':atlas-bank-reconciliation',0));
 if exists(select 1 from atlas_private.bank_reconciliation_entries r where r.user_id=new.user_id and r.bank_id=new.id) then
  raise exception 'Bank movement already reconciled' using errcode='23505';
 end if;
 return new;
end $$;
revoke all on function atlas_private.guard_import_against_bank_reconciliation() from public,anon,authenticated;
create trigger financial_event_bank_reconciliation_guard before insert on atlas_private.financial_events for each row when (new.source='import') execute function atlas_private.guard_import_against_bank_reconciliation();