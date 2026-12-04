-- Preserve older clients until they understand the new card_settings record kind.
-- Legacy RPCs fail closed once the first new record exists; v2 RPCs serve updated clients.
create or replace function api.liability_list_v2() returns jsonb
 language plpgsql security invoker set search_path=pg_catalog as $$
begin
 perform api.i3_readiness();
 return coalesce((select jsonb_agg(record order by ordinal)
   from atlas_private.liability_entries where user_id=auth.uid()),'[]'::jsonb);
end $$;

create or replace function api.liability_append_v2(p_history jsonb) returns jsonb
 language plpgsql security invoker set search_path=pg_catalog as $$
declare uid uuid:=auth.uid(); current_history jsonb; n integer; i integer;
begin
 if not coalesce((api.i3_readiness()->>'financialWritesEnabled')::boolean,false) then
  raise exception 'Write disabled' using errcode='42501';
 end if;
 if uid is null or p_history is null or jsonb_typeof(p_history)<>'array' or octet_length(p_history::text)>5242880 then
  raise exception 'Invalid liability history' using errcode='22023';
 end if;
 n:=jsonb_array_length(p_history);
 if n>10000 then raise exception 'History too large' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text||':atlas-liabilities',0));
 current_history:=api.liability_list_v2();
 for i in 0..least(n,jsonb_array_length(current_history))-1 loop
  if p_history->i is distinct from current_history->i then
   raise exception 'Conflicting liability histories' using errcode='23505';
  end if;
 end loop;
 for i in jsonb_array_length(current_history)..n-1 loop
  insert into atlas_private.liability_entries(user_id,ordinal,record)
  values(uid,i+1,p_history->i);
 end loop;
 return api.liability_list_v2();
end $$;

create or replace function api.liability_list() returns jsonb
 language plpgsql security invoker set search_path=pg_catalog as $$
begin
 perform api.i3_readiness();
 if exists(select 1 from atlas_private.liability_entries
   where user_id=auth.uid() and record->>'kind'='card_settings') then
  raise exception 'CLIENT_UPDATE_REQUIRED' using errcode='55000';
 end if;
 return api.liability_list_v2();
end $$;

create or replace function api.liability_append(p_history jsonb) returns jsonb
 language plpgsql security invoker set search_path=pg_catalog as $$
begin
 perform api.i3_readiness();
 if exists(select 1 from atlas_private.liability_entries
   where user_id=auth.uid() and record->>'kind'='card_settings') then
  raise exception 'CLIENT_UPDATE_REQUIRED' using errcode='55000';
 end if;
 return api.liability_append_v2(p_history);
end $$;

revoke all on function api.liability_list_v2() from public,anon,authenticated;
revoke all on function api.liability_append_v2(jsonb) from public,anon,authenticated;
grant execute on function api.liability_list_v2() to authenticated;
grant execute on function api.liability_append_v2(jsonb) to authenticated;
