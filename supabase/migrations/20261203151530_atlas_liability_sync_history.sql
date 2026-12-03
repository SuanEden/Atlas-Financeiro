create table atlas_private.liability_entries (
 user_id uuid not null,
 ordinal integer not null check (ordinal between 1 and 10000),
 record jsonb not null check (jsonb_typeof(record)='object' and octet_length(record::text)<=4096 and record ? 'id' and record ? 'kind' and record->>'id' ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' and record->>'kind' in ('debt','card','purchase','allocation','renegotiation','goal','goal_contribution')),
 primary key(user_id,ordinal),
 unique(user_id,record)
);
create unique index liability_entries_id on atlas_private.liability_entries(user_id,(record->>'id'));
alter table atlas_private.liability_entries enable row level security;
alter table atlas_private.liability_entries force row level security;
revoke all on atlas_private.liability_entries from public,anon,authenticated;
grant select,insert on atlas_private.liability_entries to authenticated;
create policy liability_owner_read on atlas_private.liability_entries for select to authenticated using(user_id=(select auth.uid()) and exists(select 1 from atlas_security.app_access a where a.user_id=(select auth.uid()) and a.active));
create policy liability_owner_append on atlas_private.liability_entries for insert to authenticated with check(user_id=(select auth.uid()) and exists(select 1 from atlas_security.app_access a where a.user_id=(select auth.uid()) and a.active) and exists(select 1 from atlas_security.integration_control c where c.id and c.writes_enabled));
create function atlas_private.guard_liability_entry() returns trigger language plpgsql security invoker set search_path=pg_catalog as $$
declare expected integer; fields text[]; k text; required_fields text[];
begin
 perform pg_advisory_xact_lock(hashtextextended(new.user_id::text||':atlas-liabilities',0));
 select coalesce(max(ordinal),0)+1 into expected from atlas_private.liability_entries where user_id=new.user_id;
 if new.ordinal<>expected then raise exception 'Noncontiguous liability history' using errcode='23505';end if;
 k:=new.record->>'kind';
 required_fields:=case k
 when 'debt' then array['id','kind','name','originalCents','balanceCents','chargesCents','firstDue','installments']
 when 'card' then array['id','kind','name','limitCents','closingDay','dueDay']
 when 'purchase' then array['id','kind','cardId','name','amountCents','date','firstDue','installments']
 when 'allocation' then array['id','kind','target','eventId','amountCents']
 when 'renegotiation' then array['id','kind','debtId','previousId','previousCents','totalCents','firstDue','installments','date','reason']
 when 'goal' then array['id','kind','name','targetCents','due','date']
 when 'goal_contribution' then array['id','kind','goalId','amountCents','date']
 else array[]::text[] end;
 select array_agg(key order by key) into fields from jsonb_object_keys(new.record) as t(key);
 if cardinality(required_fields)=0 or not(new.record ?& required_fields) or cardinality(fields)<>cardinality(required_fields) then raise exception 'Invalid liability fields' using errcode='22023';end if;
 if exists(select 1 from jsonb_each(new.record) e where e.key like '%Cents' and (jsonb_typeof(e.value)<>'string' or e.value#>>'{}' !~ '^(0|[1-9][0-9]{0,10})$')) then raise exception 'Invalid liability amount' using errcode='22023';end if;
 if exists(select 1 from jsonb_each(new.record) e where e.key in ('date','due','firstDue') and (jsonb_typeof(e.value)<>'string' or e.value#>>'{}' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')) then raise exception 'Invalid liability date' using errcode='22023';end if;
 if k='purchase' and not exists(select 1 from atlas_private.liability_entries r where r.user_id=new.user_id and r.record->>'id'=new.record->>'cardId' and r.record->>'kind'='card') then raise exception 'Missing card' using errcode='22023';end if;
 if k='renegotiation' and not exists(select 1 from atlas_private.liability_entries r where r.user_id=new.user_id and r.record->>'id'=new.record->>'debtId' and r.record->>'kind'='debt') then raise exception 'Missing debt' using errcode='22023';end if;
 if k='goal_contribution' and not exists(select 1 from atlas_private.liability_entries r where r.user_id=new.user_id and r.record->>'id'=new.record->>'goalId' and r.record->>'kind'='goal') then raise exception 'Missing goal' using errcode='22023';end if;
 return new;
end $$;
revoke all on function atlas_private.guard_liability_entry() from public,anon,authenticated;
create trigger liability_entry_guard before insert on atlas_private.liability_entries for each row execute function atlas_private.guard_liability_entry();
create function api.liability_list() returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
begin
 perform api.i3_readiness();
 return coalesce((select jsonb_agg(record order by ordinal) from atlas_private.liability_entries where user_id=auth.uid()),'[]'::jsonb);
end $$;
create function api.liability_append(p_history jsonb) returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare uid uuid:=auth.uid(); current_history jsonb; n integer; i integer;
begin
 if not coalesce((api.i3_readiness()->>'financialWritesEnabled')::boolean,false) then raise exception 'Write disabled' using errcode='42501';end if;
 if uid is null or p_history is null or jsonb_typeof(p_history)<>'array' or octet_length(p_history::text)>5242880 then raise exception 'Invalid liability history' using errcode='22023';end if;
 n:=jsonb_array_length(p_history);if n>10000 then raise exception 'History too large' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text||':atlas-liabilities',0));
 current_history:=api.liability_list();
 for i in 0..least(n,jsonb_array_length(current_history))-1 loop
  if p_history->i is distinct from current_history->i then raise exception 'Conflicting liability histories' using errcode='23505';end if;
 end loop;
 for i in jsonb_array_length(current_history)..n-1 loop
  insert into atlas_private.liability_entries(user_id,ordinal,record) values(uid,i+1,p_history->i);
 end loop;
 return api.liability_list();
end $$;
revoke all on function api.liability_list() from public,anon,authenticated;
revoke all on function api.liability_append(jsonb) from public,anon,authenticated;
grant execute on function api.liability_list() to authenticated;
grant execute on function api.liability_append(jsonb) to authenticated;;
alter table atlas_private.liability_entries add constraint liability_entry_types check ((
 jsonb_typeof(record->'id')='string' and jsonb_typeof(record->'kind')='string'
 and (not(record ? 'name') or (jsonb_typeof(record->'name')='string' and length(btrim(record->>'name')) between 1 and 120))
 and (not(record ? 'reason') or (jsonb_typeof(record->'reason')='string' and length(btrim(record->>'reason')) between 1 and 120))
 and (not(record ? 'installments') or (jsonb_typeof(record->'installments')='number' and record->>'installments' ~ '^([1-9]|[1-9][0-9]|1[01][0-9]|120)$'))
 and (not(record ? 'closingDay') or (jsonb_typeof(record->'closingDay')='number' and record->>'closingDay' ~ '^([1-9]|[12][0-9]|3[01])$'))
 and (not(record ? 'dueDay') or (jsonb_typeof(record->'dueDay')='number' and record->>'dueDay' ~ '^([1-9]|[12][0-9]|3[01])$'))
 and (not(record ? 'eventId') or (jsonb_typeof(record->'eventId')='string' and record->>'eventId' ~ '^[0-9a-fA-F-]{36}$'))
 and (not(record ? 'target') or (jsonb_typeof(record->'target')='string' and length(record->>'target') between 1 and 100))
 ) is true);;
