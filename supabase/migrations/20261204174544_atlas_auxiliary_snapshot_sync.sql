create table atlas_private.auxiliary_snapshots (
 user_id uuid not null references auth.users(id),
 module text not null check (module in ('asset_positions','card_payment_links')),
 revision bigint not null check (revision > 0),
 operation_id uuid not null,
 payload jsonb not null check (jsonb_typeof(payload)='array' and octet_length(payload::text)<=5242880),
 recorded_at timestamptz not null default clock_timestamp(),
 primary key(user_id,module,revision),
 unique(user_id,module,operation_id)
);
create index auxiliary_snapshot_latest on atlas_private.auxiliary_snapshots(user_id,module,revision desc);
alter table atlas_private.auxiliary_snapshots enable row level security;
alter table atlas_private.auxiliary_snapshots force row level security;
revoke all on atlas_private.auxiliary_snapshots from public,anon,authenticated;
grant select,insert on atlas_private.auxiliary_snapshots to authenticated;
create policy auxiliary_snapshot_read on atlas_private.auxiliary_snapshots for select to authenticated
 using(user_id=(select auth.uid()) and exists(select 1 from atlas_security.app_access a where a.user_id=(select auth.uid()) and a.active));
create policy auxiliary_snapshot_insert on atlas_private.auxiliary_snapshots for insert to authenticated
 with check(user_id=(select auth.uid()) and exists(select 1 from atlas_security.app_access a where a.user_id=(select auth.uid()) and a.active)
 and exists(select 1 from atlas_security.integration_control c where c.id and c.writes_enabled));
create function atlas_private.guard_auxiliary_snapshot() returns trigger language plpgsql security invoker set search_path=pg_catalog as $$
declare item jsonb; q numeric; cost numeric; market numeric;
begin
 perform pg_advisory_xact_lock(hashtextextended(new.user_id::text||':atlas-auxiliary:'||new.module,0));
 if new.module not in ('asset_positions','card_payment_links') or jsonb_typeof(new.payload)<>'array' or octet_length(new.payload::text)>5242880 then
  raise exception 'Invalid auxiliary snapshot' using errcode='22023';
 end if;
 if new.module='asset_positions' then
  if jsonb_array_length(new.payload)>1000 then raise exception 'Asset snapshot too large' using errcode='22023';end if;
  for item in select value from jsonb_array_elements(new.payload) loop
   if jsonb_typeof(item)<>'object' or jsonb_object_length(item)<>7 or not(item ?& array['id','accountId','symbol','quantityMicros','costPriceMicros','marketPriceMicros','quoteDate'])
    or jsonb_typeof(item->'id')<>'string' or item->>'id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    or jsonb_typeof(item->'accountId')<>'string' or item->>'accountId' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    or jsonb_typeof(item->'symbol')<>'string' or length(btrim(item->>'symbol')) not between 1 and 60
    or jsonb_typeof(item->'quantityMicros')<>'string' or item->>'quantityMicros' !~ '^[1-9][0-9]{0,14}$'
    or jsonb_typeof(item->'costPriceMicros')<>'string' or item->>'costPriceMicros' !~ '^[1-9][0-9]{0,14}$'
    or jsonb_typeof(item->'marketPriceMicros')<>'string' or item->>'marketPriceMicros' !~ '^(0|[1-9][0-9]{0,14})$'
    or jsonb_typeof(item->'quoteDate')<>'string' or item->>'quoteDate' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    raise exception 'Invalid asset position fields' using errcode='22023';
   end if;
   begin perform (item->>'quoteDate')::date; exception when others then raise exception 'Invalid asset quote date' using errcode='22023';end;
   q:=(item->>'quantityMicros')::numeric;cost:=(item->>'costPriceMicros')::numeric;market:=(item->>'marketPriceMicros')::numeric;
   if round(q*cost/10000000000,0)<1 or round(q*cost/10000000000,0)>99999999999 or round(q*market/10000000000,0)>99999999999 then raise exception 'Asset position value out of range' using errcode='22023';end if;
   if not exists(select 1 from atlas_private.accounts a where a.user_id=new.user_id and a.id=(item->>'accountId')::uuid and a.kind='investment') then raise exception 'Investment account not found' using errcode='23503';end if;
  end loop;
  if exists(select 1 from (select value->>'id' id from jsonb_array_elements(new.payload)) x group by id having count(*)>1)
   or exists(select 1 from (select value->>'accountId' account_id,upper(value->>'symbol') symbol from jsonb_array_elements(new.payload)) x group by account_id,symbol having count(*)>1) then
   raise exception 'Duplicate asset position' using errcode='23505';
  end if;
 else
  if jsonb_array_length(new.payload)>10000 then raise exception 'Payment link snapshot too large' using errcode='22023';end if;
  for item in select value from jsonb_array_elements(new.payload) loop
   if jsonb_typeof(item)<>'object' or jsonb_object_length(item)<>5 or not(item ?& array['cardId','paymentId','eventId','date','amountCents'])
    or jsonb_typeof(item->'cardId')<>'string' or length(btrim(item->>'cardId')) not between 1 and 200
    or jsonb_typeof(item->'paymentId')<>'string' or length(btrim(item->>'paymentId')) not between 1 and 200
    or jsonb_typeof(item->'eventId')<>'string' or item->>'eventId' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    or jsonb_typeof(item->'date')<>'string' or item->>'date' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    or jsonb_typeof(item->'amountCents')<>'string' or item->>'amountCents' !~ '^[1-9][0-9]{0,10}$' then
    raise exception 'Invalid card payment link fields' using errcode='22023';
   end if;
   begin perform (item->>'date')::date; exception when others then raise exception 'Invalid payment link date' using errcode='22023';end;
   if not exists(
    select 1 from atlas_private.financial_events e
    where e.user_id=new.user_id and e.id=(item->>'eventId')::uuid and e.kind='expense' and e.status='confirmed'
     and e.reverses_event_id is null and e.recurrence_json is null
     and not exists(select 1 from atlas_private.financial_events x where x.user_id=e.user_id and (x.reverses_event_id=e.id or x.replaces_event_id=e.id))
     and e.amount_cents=(item->>'amountCents')::bigint
     and exists(select 1 from atlas_private.settlements s where s.user_id=e.user_id and s.event_id=e.id and s.amount_cents=(item->>'amountCents')::bigint and (s.payment_date=(item->>'date')::date or s.settlement_date=(item->>'date')::date))
   ) then raise exception 'Payment link does not match a settled expense' using errcode='23503';end if;
  end loop;
  if exists(select 1 from (select value->>'cardId' card_id,value->>'paymentId' payment_id from jsonb_array_elements(new.payload)) x group by card_id,payment_id having count(*)>1)
   or exists(select 1 from (select value->>'eventId' event_id from jsonb_array_elements(new.payload)) x group by event_id having count(*)>1) then
   raise exception 'Duplicate card payment link' using errcode='23505';
  end if;
 end if;
 return new;
end $$;
revoke all on function atlas_private.guard_auxiliary_snapshot() from public,anon,authenticated;
create trigger auxiliary_snapshot_guard before insert on atlas_private.auxiliary_snapshots for each row execute function atlas_private.guard_auxiliary_snapshot();
create function api.auxiliary_snapshot_list(p_module text) returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare result jsonb;
begin
 perform api.i3_readiness();
 if p_module not in ('asset_positions','card_payment_links') then raise exception 'Invalid auxiliary module' using errcode='22023';end if;
 select jsonb_build_object('revision',revision::text,'operationId',operation_id::text,'payload',payload,'recordedAt',recorded_at)
 into result from atlas_private.auxiliary_snapshots where user_id=auth.uid() and module=p_module order by revision desc limit 1;
 return result;
end $$;
create function api.auxiliary_snapshot_append(p_module text,p_expected_revision bigint,p_operation_id uuid,p_payload jsonb) returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare uid uuid:=auth.uid(); existing atlas_private.auxiliary_snapshots%rowtype; current_revision bigint;
begin
 if uid is null or p_module not in ('asset_positions','card_payment_links') or p_expected_revision is null or p_expected_revision<0 or p_operation_id is null or p_payload is null or jsonb_typeof(p_payload)<>'array' or octet_length(p_payload::text)>5242880 then
  raise exception 'Invalid auxiliary snapshot request' using errcode='22023';
 end if;
 if not coalesce((api.i3_readiness()->>'financialWritesEnabled')::boolean,false) then raise exception 'Write disabled' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text||':atlas-auxiliary:'||p_module,0));
 select * into existing from atlas_private.auxiliary_snapshots where user_id=uid and module=p_module and operation_id=p_operation_id;
 if found then
  if existing.payload is distinct from p_payload then raise exception 'AUXILIARY_OPERATION_REUSED' using errcode='22023';end if;
  return jsonb_build_object('revision',existing.revision::text,'operationId',existing.operation_id::text,'payload',existing.payload,'recordedAt',existing.recorded_at);
 end if;
 select coalesce(max(revision),0) into current_revision from atlas_private.auxiliary_snapshots where user_id=uid and module=p_module;
 if current_revision<>p_expected_revision then raise exception 'AUXILIARY_REVISION_CONFLICT' using errcode='23505';end if;
 insert into atlas_private.auxiliary_snapshots(user_id,module,revision,operation_id,payload) values(uid,p_module,current_revision+1,p_operation_id,p_payload);
 select * into existing from atlas_private.auxiliary_snapshots where user_id=uid and module=p_module and operation_id=p_operation_id;
 return jsonb_build_object('revision',existing.revision::text,'operationId',existing.operation_id::text,'payload',existing.payload,'recordedAt',existing.recorded_at);
end $$;
revoke all on function api.auxiliary_snapshot_list(text) from public,anon,authenticated;
revoke all on function api.auxiliary_snapshot_append(text,bigint,uuid,jsonb) from public,anon,authenticated;
grant execute on function api.auxiliary_snapshot_list(text) to authenticated;
grant execute on function api.auxiliary_snapshot_append(text,bigint,uuid,jsonb) to authenticated;