create or replace function atlas_private.guard_auxiliary_snapshot() returns trigger language plpgsql security invoker set search_path=pg_catalog as $$
declare item jsonb; q numeric; cost numeric; market numeric; current_revision bigint; previous_payload jsonb; prior_item jsonb;
begin
 perform pg_advisory_xact_lock(hashtextextended(new.user_id::text||':atlas-auxiliary:'||new.module,0));
 select coalesce(max(revision),0) into current_revision from atlas_private.auxiliary_snapshots where user_id=new.user_id and module=new.module;
 if new.revision<>current_revision+1 then raise exception 'AUXILIARY_REVISION_CONFLICT' using errcode='23505';end if;
 if new.module not in ('asset_positions','card_payment_links') or jsonb_typeof(new.payload)<>'array' or octet_length(new.payload::text)>5242880 then
  raise exception 'Invalid auxiliary snapshot' using errcode='22023';
 end if;
 if new.module='asset_positions' then
  select payload into previous_payload from atlas_private.auxiliary_snapshots where user_id=new.user_id and module=new.module order by revision desc limit 1;
  if jsonb_array_length(new.payload)>1000 then raise exception 'Asset snapshot too large' using errcode='22023';end if;
  for item in select value from jsonb_array_elements(new.payload) loop
   if jsonb_typeof(item)<>'object' or (select count(*) from jsonb_object_keys(item))<>(case when item ? 'metadata' then 8 else 7 end) or not(item ?& array['id','accountId','symbol','quantityMicros','costPriceMicros','marketPriceMicros','quoteDate'])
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
   if item ? 'metadata' then
    if jsonb_typeof(item->'metadata') is distinct from 'object' or (select count(*) from jsonb_object_keys(item->'metadata'))<>3 or not((item->'metadata') ?& array['assetClass','liquidity','maturityDate'])
     or coalesce(item->'metadata'->>'assetClass','') not in ('unknown','fixed_income','equity','fund','reit','etf','crypto','other')
     or coalesce(item->'metadata'->>'liquidity','') not in ('unknown','immediate','term','restricted')
     or jsonb_typeof(item->'metadata'->'maturityDate') not in ('null','string') then raise exception 'Invalid asset metadata' using errcode='22023';end if;
    if jsonb_typeof(item->'metadata'->'maturityDate')='string' then
     if item->'metadata'->>'maturityDate' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}cost:=(item->>'costPriceMicros')::numeric;market:=(item->>'marketPriceMicros')::numeric;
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
   if jsonb_typeof(item)<>'object' or (select count(*) from jsonb_object_keys(item))<>5 or not(item ?& array['cardId','paymentId','eventId','date','amountCents'])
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
end $$; then raise exception 'Invalid asset maturity' using errcode='22023';end if;
     begin perform (item->'metadata'->>'maturityDate')::date; exception when others then raise exception 'Invalid asset maturity' using errcode='22023';end;
    end if;
   else
    select value into prior_item from jsonb_array_elements(coalesce(previous_payload,'[]'::jsonb)) where value->>'id'=item->>'id' limit 1;
    if prior_item ? 'metadata' then raise exception 'Asset metadata must be preserved by current client' using errcode='22023';end if;
   end if;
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
   if jsonb_typeof(item)<>'object' or (select count(*) from jsonb_object_keys(item))<>5 or not(item ?& array['cardId','paymentId','eventId','date','amountCents'])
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

-- Prevent old planning clients from silently deleting recorded net worth dates.
create function atlas_private.guard_planning_net_worth() returns trigger language plpgsql security invoker set search_path=pg_catalog as $$
declare item jsonb;
begin
 if new.document ? 'netWorthSnapshots' then
  if jsonb_typeof(new.document->'netWorthSnapshots') is distinct from 'array' or jsonb_array_length(new.document->'netWorthSnapshots')>1000 then raise exception 'Invalid net worth snapshots' using errcode='22023';end if;
  for item in select value from jsonb_array_elements(new.document->'netWorthSnapshots') loop
   if jsonb_typeof(item) is distinct from 'object' or not(item ?& array['date','accountBalanceCents','externalAssetsCents','externalLiabilitiesCents','accountCount']) or (select count(*) from jsonb_object_keys(item))<>5
    or jsonb_typeof(item->'date') is distinct from 'string' or item->>'date' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    or jsonb_typeof(item->'accountBalanceCents') is distinct from 'string' or item->>'accountBalanceCents' !~ '^(0|-?[1-9][0-9]{0,17})$'
    or jsonb_typeof(item->'externalAssetsCents') is distinct from 'string' or item->>'externalAssetsCents' !~ '^(0|[1-9][0-9]{0,17})$'
    or jsonb_typeof(item->'externalLiabilitiesCents') is distinct from 'string' or item->>'externalLiabilitiesCents' !~ '^(0|[1-9][0-9]{0,17})$'
    or jsonb_typeof(item->'accountCount') is distinct from 'number' or item->>'accountCount' !~ '^[1-9][0-9]{0,5}$' then raise exception 'Invalid net worth snapshot' using errcode='22023';end if;
   begin perform (item->>'date')::date; exception when others then raise exception 'Invalid net worth date' using errcode='22023';end;
  end loop;
  if exists(select 1 from jsonb_array_elements(new.document->'netWorthSnapshots') x group by x->>'date' having count(*)>1) then raise exception 'Duplicate net worth date' using errcode='22023';end if;
 end if;
 if tg_op='UPDATE' then
  if exists(select 1 from jsonb_array_elements(coalesce(old.document->'netWorthSnapshots','[]'::jsonb)) prior where not exists(select 1 from jsonb_array_elements(coalesce(new.document->'netWorthSnapshots','[]'::jsonb)) next where next->>'date'=prior->>'date')) then raise exception 'Net worth history must be preserved by current client' using errcode='22023';end if;
 end if;
 return new;
end $$;
revoke all on function atlas_private.guard_planning_net_worth() from public,anon,authenticated;
create trigger planning_net_worth_guard before insert or update on atlas_private.planning_documents for each row execute function atlas_private.guard_planning_net_worth();
