create table atlas_private.bank_reconciliation_entries (
 user_id uuid not null, bank_id uuid not null, event_id uuid not null, account_id uuid not null,
 bank_date date not null, amount_cents bigint not null check(amount_cents between 1 and 99999999999),
 kind text not null check(kind in ('income','expense')),
 primary key(user_id,bank_id),unique(user_id,event_id)
);
alter table atlas_private.bank_reconciliation_entries enable row level security;
alter table atlas_private.bank_reconciliation_entries force row level security;
revoke all on atlas_private.bank_reconciliation_entries from public,anon,authenticated;
grant select,insert on atlas_private.bank_reconciliation_entries to authenticated;
create policy bank_reconciliation_read on atlas_private.bank_reconciliation_entries for select to authenticated using(user_id=(select auth.uid()) and exists(select 1 from atlas_security.app_access a where a.user_id=(select auth.uid()) and a.active));
create policy bank_reconciliation_insert on atlas_private.bank_reconciliation_entries for insert to authenticated with check(user_id=(select auth.uid()) and exists(select 1 from atlas_security.app_access a where a.user_id=(select auth.uid()) and a.active) and exists(select 1 from atlas_security.integration_control c where c.id and c.writes_enabled));
create function atlas_private.guard_bank_reconciliation() returns trigger language plpgsql security invoker set search_path=pg_catalog as $$
begin
 if not exists(select 1 from atlas_private.financial_events e where e.user_id=new.user_id and e.id=new.event_id and e.account_id=new.account_id and e.kind=new.kind and e.amount_cents=new.amount_cents and e.status='confirmed' and e.source='manual' and e.reverses_event_id is null and e.recurrence_json is null
 and not exists(select 1 from atlas_private.financial_events x where x.user_id=new.user_id and (x.reverses_event_id=e.id or x.replaces_event_id=e.id))
 and (e.competence_date=new.bank_date or e.due_date=new.bank_date or exists(select 1 from atlas_private.settlements s where s.user_id=new.user_id and s.event_id=e.id and (s.payment_date=new.bank_date or s.settlement_date=new.bank_date)))
 and (select coalesce(sum(s.amount_cents),0) from atlas_private.settlements s where s.user_id=new.user_id and s.event_id=e.id)=new.amount_cents)
 or exists(select 1 from atlas_private.financial_events e where e.user_id=new.user_id and e.id=new.bank_id)
 then raise exception 'Invalid bank reconciliation' using errcode='22023'; end if;
 return new;
end $$;
revoke all on function atlas_private.guard_bank_reconciliation() from public,anon,authenticated;
create trigger bank_reconciliation_guard before insert on atlas_private.bank_reconciliation_entries for each row execute function atlas_private.guard_bank_reconciliation();
create function api.bank_reconciliation_list() returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
begin
 perform api.i3_readiness();
 return coalesce((select jsonb_agg(jsonb_build_object('bankId',bank_id,'eventId',event_id,'accountId',account_id,'date',bank_date,'amountCents',amount_cents::text,'kind',kind) order by bank_id) from atlas_private.bank_reconciliation_entries where user_id=auth.uid()),'[]'::jsonb);
end $$;
create function api.bank_reconciliation_append(p_row jsonb) returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare uid uuid:=auth.uid(); existing atlas_private.bank_reconciliation_entries%rowtype;
begin
 if not coalesce((api.i3_readiness()->>'financialWritesEnabled')::boolean,false) or uid is null then raise exception 'Write disabled' using errcode='42501';end if;
 if p_row is null or jsonb_typeof(p_row)<>'object' or octet_length(p_row::text)>2048 or not(p_row ?& array['bankId','eventId','accountId','date','amountCents','kind']) or (select count(*) from jsonb_object_keys(p_row))<>6 then raise exception 'Invalid reconciliation' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text||':atlas-bank-reconciliation',0));
 select * into existing from atlas_private.bank_reconciliation_entries where user_id=uid and bank_id=(p_row->>'bankId')::uuid;
 if found then
 if existing.event_id<>(p_row->>'eventId')::uuid or existing.account_id<>(p_row->>'accountId')::uuid or existing.bank_date<>(p_row->>'date')::date or existing.amount_cents<>(p_row->>'amountCents')::bigint or existing.kind<>p_row->>'kind' then raise exception 'Conflicting bank reconciliation' using errcode='23505';end if;
 else
 insert into atlas_private.bank_reconciliation_entries(user_id,bank_id,event_id,account_id,bank_date,amount_cents,kind) values(uid,(p_row->>'bankId')::uuid,(p_row->>'eventId')::uuid,(p_row->>'accountId')::uuid,(p_row->>'date')::date,(p_row->>'amountCents')::bigint,p_row->>'kind');
 end if;
 return api.bank_reconciliation_list();
end $$;
revoke all on function api.bank_reconciliation_list(),api.bank_reconciliation_append(jsonb) from public,anon,authenticated;
grant execute on function api.bank_reconciliation_list(),api.bank_reconciliation_append(jsonb) to authenticated;