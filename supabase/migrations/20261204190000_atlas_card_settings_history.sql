-- Card configuration is part of the append-only liability history.
-- Existing card and purchase rows remain valid and are not rewritten.
alter table atlas_private.liability_entries
 drop constraint if exists liability_entries_record_check;
alter table atlas_private.liability_entries
 add constraint liability_entries_record_check check (
  jsonb_typeof(record)='object'
  and octet_length(record::text)<=4096
  and record ? 'id' and record ? 'kind'
  and record->>'id' ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
  and record->>'kind' in ('debt','card','purchase','card_settings','allocation','renegotiation','goal','goal_contribution')
 );

alter table atlas_private.liability_entries
 drop constraint if exists liability_entry_types;
alter table atlas_private.liability_entries
 add constraint liability_entry_types check ((
  jsonb_typeof(record->'id')='string'
  and jsonb_typeof(record->'kind')='string'
  and (not(record ? 'name') or (jsonb_typeof(record->'name')='string' and length(btrim(record->>'name')) between 1 and 120))
  and (not(record ? 'reason') or (jsonb_typeof(record->'reason')='string' and length(btrim(record->>'reason')) between 1 and 120))
  and (not(record ? 'installments') or (jsonb_typeof(record->'installments')='number' and record->>'installments' ~ '^([1-9]|[1-9][0-9]|1[01][0-9]|120)$'))
  and (not(record ? 'closingDay') or (jsonb_typeof(record->'closingDay')='number' and record->>'closingDay' ~ '^([1-9]|[12][0-9]|3[01])$'))
  and (not(record ? 'dueDay') or (jsonb_typeof(record->'dueDay')='number' and record->>'dueDay' ~ '^([1-9]|[12][0-9]|3[01])$'))
  and (not(record ? 'eventId') or (jsonb_typeof(record->'eventId')='string' and record->>'eventId' ~ '^[0-9a-fA-F-]{36}$'))
  and (not(record ? 'target') or (jsonb_typeof(record->'target')='string' and length(record->>'target') between 1 and 100))
  and (not(record ? 'cardId') or (jsonb_typeof(record->'cardId')='string' and record->>'cardId' ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'))
  and (not(record ? 'archived') or jsonb_typeof(record->'archived')='boolean')
 ) is true);

create or replace function atlas_private.guard_liability_entry() returns trigger
 language plpgsql security invoker set search_path=pg_catalog as $$
declare expected integer; fields text[]; k text; required_fields text[];
begin
 perform pg_advisory_xact_lock(hashtextextended(new.user_id::text||':atlas-liabilities',0));
 select coalesce(max(ordinal),0)+1 into expected from atlas_private.liability_entries where user_id=new.user_id;
 if new.ordinal<>expected then raise exception 'Noncontiguous liability history' using errcode='23505';end if;
 k:=new.record->>'kind';
 required_fields:=case k
  when 'debt' then array['id','kind','name','originalCents','balanceCents','chargesCents','firstDue','installments']
  when 'card' then array['id','kind','name','limitCents','closingDay','dueDay']
  when 'purchase' then array['id','kind','cardId','name','amountCents','date','firstDue','installments'] || case when new.record ? 'dueDay' then array['dueDay'] else array[]::text[] end
  when 'card_settings' then array['id','kind','cardId','name','limitCents','closingDay','dueDay','archived']
  when 'allocation' then array['id','kind','target','eventId','amountCents']
  when 'renegotiation' then array['id','kind','debtId','previousId','previousCents','totalCents','firstDue','installments','date','reason']
  when 'goal' then array['id','kind','name','targetCents','due','date']
  when 'goal_contribution' then array['id','kind','goalId','amountCents','date']
  else array[]::text[] end;
 select array_agg(key order by key) into fields from jsonb_object_keys(new.record) as t(key);
 if cardinality(required_fields)=0 or not(new.record ?& required_fields) or cardinality(fields)<>cardinality(required_fields) then
  raise exception 'Invalid liability fields' using errcode='22023';
 end if;
 if exists(select 1 from jsonb_each(new.record) e where e.key like '%Cents' and (jsonb_typeof(e.value)<>'string' or e.value#>>'{}' !~ '^(0|[1-9][0-9]{0,10})$')) then
  raise exception 'Invalid liability amount' using errcode='22023';
 end if;
 if exists(select 1 from jsonb_each(new.record) e where e.key in ('date','due','firstDue') and (jsonb_typeof(e.value)<>'string' or e.value#>>'{}' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')) then
  raise exception 'Invalid liability date' using errcode='22023';
 end if;
 if k in ('purchase','card_settings') and not exists(
  select 1 from atlas_private.liability_entries r
  where r.user_id=new.user_id and r.record->>'id'=new.record->>'cardId' and r.record->>'kind'='card'
 ) then raise exception 'Missing card' using errcode='22023';end if;
 if k='renegotiation' and not exists(select 1 from atlas_private.liability_entries r where r.user_id=new.user_id and r.record->>'id'=new.record->>'debtId' and r.record->>'kind'='debt') then
  raise exception 'Missing debt' using errcode='22023';end if;
 if k='goal_contribution' and not exists(select 1 from atlas_private.liability_entries r where r.user_id=new.user_id and r.record->>'id'=new.record->>'goalId' and r.record->>'kind'='goal') then
  raise exception 'Missing goal' using errcode='22023';end if;
 return new;
end $$;
revoke all on function atlas_private.guard_liability_entry() from public,anon,authenticated;
