-- Candidate, requires recovery fence migration. Do not deploy independently.
-- Purge only after provider revocation is verified; no generation is activated here.
create table atlas_security.factory_reset_requests(
 user_id uuid primary key references auth.users(id) on delete restrict,
 fence_id uuid not null unique,
 backup_digest text not null check(backup_digest ~ '^[0-9a-f]{64}$'),
 bank_revocation_started_at timestamptz,
 bank_revocation_items uuid[],
 check ((bank_revocation_started_at is null)=(bank_revocation_items is null)),
 bank_verified_at timestamptz,
 bank_item_count integer check(bank_item_count between 0 and 50),
 completed_at timestamptz,
 next_generation uuid unique,
 empty_initialization_started boolean not null default false,
 empty_initialized_at timestamptz,
 active_generation_at timestamptz,
 check (active_generation_at is null or empty_initialized_at is not null),
 check (not empty_initialization_started or completed_at is not null),
 check (empty_initialized_at is null or (completed_at is not null and not empty_initialization_started)),
 check ((completed_at is null)=(next_generation is null)),
 check (next_generation is null or next_generation<>fence_id),
 check (bank_verified_at is null or bank_revocation_started_at is not null),
 check ((bank_verified_at is null)=(bank_item_count is null)),
 check (completed_at is null or bank_verified_at is not null)
);
alter table atlas_security.factory_reset_requests enable row level security;
revoke all on atlas_security.factory_reset_requests from public,anon,authenticated;
create function atlas_private.factory_reset_delete_permitted(p_owner uuid) returns boolean
language sql stable security definer set search_path=pg_catalog as $$
 select session_user='postgres' and current_setting('role',true) in ('none','postgres')
 and current_setting('atlas.factory_reset_owner',true)=p_owner::text
 and exists(select 1 from atlas_security.factory_reset_requests r join atlas_security.recovery_fences f using(user_id)
 where r.user_id=p_owner and r.fence_id=f.fence_id and r.backup_digest=f.candidate_digest
 and r.bank_verified_at is not null and r.completed_at is null)
$$;
revoke all on function atlas_private.factory_reset_delete_permitted(uuid) from public,anon,authenticated;
create or replace function atlas_private.reject_ledger_mutation() returns trigger
language plpgsql set search_path=pg_catalog as $$
begin
 if tg_op='DELETE' and current_user='postgres' and atlas_private.factory_reset_delete_permitted(old.user_id) then return old;end if;
 raise exception 'Financial history is append-only' using errcode='23514';
end $$;
create or replace function atlas_private.guard_recovery_fence() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare owner uuid; old_owner uuid; active_fence uuid; initializing_generation uuid;
begin
 if tg_op='DELETE' then owner:=(to_jsonb(old)->>tg_argv[0])::uuid;
 else owner:=(to_jsonb(new)->>tg_argv[0])::uuid;end if;
 if owner is null then raise exception 'RECOVERY_OWNER_REQUIRED' using errcode='42501';end if;
 if tg_op='UPDATE' then old_owner:=(to_jsonb(old)->>tg_argv[0])::uuid;
 if owner is distinct from old_owner then raise exception 'RECOVERY_OWNER_IMMUTABLE' using errcode='42501';end if;end if;
 insert into atlas_security.recovery_fences(user_id) values(owner) on conflict(user_id) do nothing;
 select fence_id into active_fence from atlas_security.recovery_fences where user_id=owner for update;
 if not found then raise exception 'RECOVERY_WRITE_FROZEN' using errcode='42501';end if;
 if active_fence is not null then
  if tg_op='DELETE' and atlas_private.factory_reset_delete_permitted(owner) then return old;end if;
  -- The dedicated empty initializer may write only protocol metadata.
  -- Its marker is set and cleared in one transaction under the fence lock.
  select next_generation into initializing_generation from atlas_security.factory_reset_requests
  where user_id=owner and fence_id=active_fence and completed_at is not null
    and empty_initialization_started and empty_initialized_at is null;
  if initializing_generation is not null and tg_op<>'DELETE' then
   if tg_table_name='sync_heads' and ((tg_op='INSERT' and (to_jsonb(new)->>'revision')='0')
     or (tg_op='UPDATE' and (to_jsonb(old)->>'revision')='0' and (to_jsonb(new)->>'revision')='1')) then return new;end if;
   if tg_table_name in ('operation_receipts','sync_batches') and tg_op='INSERT'
     and (to_jsonb(new)->>'operation_id')=initializing_generation::text
     and (to_jsonb(new)->>'revision')='1' then return new;end if;
  end if;
  -- Only a generation-aware RPC can establish this transaction-local context.
  -- The recovery fence is retained permanently for legacy API clients.
  if tg_op<>'DELETE' and owner=auth.uid() and exists(
   select 1 from atlas_security.factory_reset_requests r
   where r.user_id=owner and r.fence_id=active_fence and r.active_generation_at is not null
    and r.next_generation::text=current_setting('atlas.factory_generation',true)
    and coalesce((select writes_enabled from atlas_security.integration_control where id),false)
  ) then return new;end if;
  raise exception 'RECOVERY_WRITE_FROZEN' using errcode='42501';
 end if;
 if tg_op='DELETE' then return old;end if;return new;
end $$;
create function atlas_private.factory_reset_prepare(p_owner uuid,p_fence uuid,p_digest text,p_expected_revision bigint) returns void
language plpgsql security invoker set search_path=pg_catalog as $$
begin
 if current_user<>'postgres' or session_user<>'postgres' then raise exception 'ADMIN_REQUIRED' using errcode='42501';end if;
 perform atlas_private.begin_recovery_preparation(p_owner,p_fence,p_digest);
 if coalesce((select revision from atlas_private.sync_heads where user_id=p_owner),0) is distinct from p_expected_revision then raise exception 'RESET_BACKUP_REVISION_CHANGED';end if;
 insert into atlas_security.factory_reset_requests(user_id,fence_id,backup_digest) values(p_owner,p_fence,p_digest);
end $$;
-- Once revocation may have started, an abort must never reopen the old workspace.
-- Serialize with abort and purge on the owner's fence before the first external DELETE.
create function atlas_private.factory_reset_begin_bank_revocation(p_owner uuid,p_fence uuid,p_items uuid[]) returns void
language plpgsql security invoker set search_path=pg_catalog as $$
begin
 if current_user<>'postgres' or session_user<>'postgres' then raise exception 'ADMIN_REQUIRED' using errcode='42501';end if;
 perform 1 from atlas_security.recovery_fences where user_id=p_owner and fence_id=p_fence for update;
 if not found then raise exception 'RESET_REQUEST_MISMATCH';end if;
 if p_items is null or cardinality(p_items)>50 or array_position(p_items,null::uuid) is not null or (select count(distinct item) from unnest(p_items) item)<>cardinality(p_items) then raise exception 'RESET_BANK_INVENTORY_INVALID';end if;
 select coalesce(array_agg(item order by item),'{}'::uuid[]) into p_items from unnest(p_items) item;
 update atlas_security.factory_reset_requests r set bank_revocation_started_at=coalesce(r.bank_revocation_started_at,clock_timestamp()),bank_revocation_items=p_items
 where r.user_id=p_owner and r.fence_id=p_fence and r.completed_at is null and (r.bank_revocation_items is null or r.bank_revocation_items=p_items);
 if not found then raise exception 'RESET_REQUEST_MISMATCH';end if;
end $$;
-- Administrative evidence boundary: only a trusted operator may record this,
-- after independently confirming all configured provider items are absent.
create function atlas_private.factory_reset_confirm_bank_revocation(p_owner uuid,p_fence uuid,p_verified integer,p_total integer) returns void
language plpgsql security invoker set search_path=pg_catalog as $$
begin
 if current_user<>'postgres' or session_user<>'postgres' or p_verified is null or p_total is null or p_verified<>p_total or p_total not between 0 and 50 then raise exception 'BANK_REVOCATION_UNCONFIRMED';end if;
 update atlas_security.factory_reset_requests r set bank_verified_at=clock_timestamp(),bank_item_count=p_total where r.user_id=p_owner and r.fence_id=p_fence and r.completed_at is null and r.bank_revocation_started_at is not null and cardinality(r.bank_revocation_items)=p_total and exists(select 1 from atlas_security.recovery_fences f where f.user_id=p_owner and f.fence_id=p_fence and f.candidate_digest=r.backup_digest);
 if not found then raise exception 'RESET_REQUEST_MISMATCH';end if;
end $$;
create function atlas_private.factory_reset_purge(p_owner uuid,p_fence uuid) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
declare t text; col text; n bigint; result jsonb:='{}'; actual text[];
 order_tables constant text[]:=array['push_devices','pluggy_refresh_claims','pluggy_refresh_allowed_items','bank_reconciliation_entries','auxiliary_snapshots','planning_documents','liability_entries','budget_revisions','entity_lifecycle','account_reconciliations','postings','settlements','financial_events','categories','accounts','incorporated_operations','sync_batches','operation_receipts','sync_heads'];
begin
 if current_user<>'postgres' or session_user<>'postgres' then raise exception 'ADMIN_REQUIRED' using errcode='42501';end if;
 perform 1 from atlas_security.recovery_fences f join atlas_security.factory_reset_requests r using(user_id)
 where f.user_id=p_owner and f.fence_id=p_fence and r.fence_id=p_fence and f.candidate_digest=r.backup_digest and r.bank_verified_at is not null and r.completed_at is null for update of f,r;
 if not found then raise exception 'RESET_REQUEST_NOT_READY';end if;
 select array_agg(c.relname::text order by c.relname) into actual from pg_class c join pg_namespace s on s.oid=c.relnamespace where s.nspname='atlas_private' and c.relkind='r';
 if actual is null or not(actual <@ order_tables and order_tables <@ actual) then raise exception 'RESET_TABLE_INVENTORY_CHANGED';end if;
 perform set_config('atlas.factory_reset_owner',p_owner::text,true);
 foreach t in array order_tables loop
  col:=case when t in ('push_devices','pluggy_refresh_claims','pluggy_refresh_allowed_items') then 'owner_id' else 'user_id' end;
  execute format('delete from atlas_private.%I where %I=$1',t,col) using p_owner;
  get diagnostics n=row_count;result:=result||jsonb_build_object(t,n);
 end loop;
 -- Verify the postcondition; any failure rolls back the entire purge.
 foreach t in array order_tables loop
  col:=case when t in ('push_devices','pluggy_refresh_claims','pluggy_refresh_allowed_items') then 'owner_id' else 'user_id' end;
  execute format('select count(*) from atlas_private.%I where %I=$1',t,col) into n using p_owner;
  if n<>0 then raise exception 'RESET_NONEMPTY_TABLE: %',t;end if;
 end loop;
 perform set_config('atlas.factory_reset_owner','',true);
 update atlas_security.factory_reset_requests set completed_at=clock_timestamp(),next_generation=gen_random_uuid() where user_id=p_owner and fence_id=p_fence;
 -- Deliberately retain freeze. A separate generation-aware protocol must activate
 -- a new workspace; legacy clients must never be unfrozen after a purge.
 return result;
end $$;
create or replace function atlas_private.abort_recovery_preparation(p_owner uuid,p_fence uuid) returns void
language plpgsql security invoker set search_path=pg_catalog as $$
begin
 if current_user<>'postgres' or session_user<>'postgres' then raise exception 'ADMIN_REQUIRED' using errcode='42501';end if;
 perform 1 from atlas_security.recovery_fences where user_id=p_owner and fence_id=p_fence for update;
 if not found then raise exception 'RECOVERY_FENCE_MISMATCH' using errcode='22023';end if;
 if exists(select 1 from atlas_security.factory_reset_requests where user_id=p_owner and fence_id=p_fence and bank_revocation_started_at is not null) then raise exception 'RESET_CANNOT_ABORT_AFTER_BANK_REVOCATION';end if;
 delete from atlas_security.factory_reset_requests where user_id=p_owner and fence_id=p_fence;
 update atlas_security.recovery_fences set fence_id=null,candidate_digest=null,started_at=null where user_id=p_owner and fence_id=p_fence;
 if not found then raise exception 'RECOVERY_FENCE_MISMATCH' using errcode='22023';end if;
end $$;
revoke all on function atlas_private.factory_reset_prepare(uuid,uuid,text,bigint),atlas_private.factory_reset_begin_bank_revocation(uuid,uuid,uuid[]),atlas_private.factory_reset_confirm_bank_revocation(uuid,uuid,integer,integer),atlas_private.factory_reset_purge(uuid,uuid) from public,anon,authenticated;

-- Only own status, never backup digests or provider details, is visible to clients.
grant select(user_id,fence_id,bank_revocation_started_at,bank_revocation_items,bank_verified_at,completed_at,next_generation,empty_initialized_at,active_generation_at) on atlas_security.factory_reset_requests to authenticated;
create policy factory_reset_own_status on atlas_security.factory_reset_requests for select to authenticated
 using(user_id=(select auth.uid()) and exists(select 1 from atlas_security.app_access a where a.user_id=(select auth.uid()) and a.active));
create or replace function api.i3_readiness() returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
declare frozen boolean; pending boolean; bank_disabled boolean; bank_started boolean; staged_generation uuid; empty_initialized boolean; revocation_items uuid[];
begin
 if auth.uid() is null or not exists(select 1 from atlas_security.app_access a where a.user_id=auth.uid() and a.active) then raise exception 'Access denied' using errcode='42501';end if;
 select exists(select 1 from atlas_security.recovery_fences where user_id=auth.uid() and fence_id is not null) into frozen;
 select exists(select 1 from atlas_security.factory_reset_requests r join atlas_security.recovery_fences f using(user_id) where r.user_id=auth.uid() and r.fence_id=f.fence_id and r.completed_at is null) into pending;
 select exists(select 1 from atlas_security.factory_reset_requests where user_id=auth.uid() and bank_verified_at is not null) into bank_disabled;
 select exists(select 1 from atlas_security.factory_reset_requests r join atlas_security.recovery_fences f using(user_id) where r.user_id=auth.uid() and r.fence_id=f.fence_id and r.bank_revocation_started_at is not null and r.completed_at is null) into bank_started;
 select bank_revocation_items into revocation_items from atlas_security.factory_reset_requests where user_id=auth.uid() and completed_at is null;
 select next_generation into staged_generation from atlas_security.factory_reset_requests where user_id=auth.uid() and completed_at is not null;
 select exists(select 1 from atlas_security.factory_reset_requests where user_id=auth.uid() and empty_initialized_at is not null) into empty_initialized;
 return jsonb_build_object('protocolVersion',1,'financialSchemaVersion',4,'financialWritesEnabled',not frozen and coalesce((select writes_enabled from atlas_security.integration_control where id),false),'localProtocolAvailable',true,'recoveryFrozen',frozen,'factoryResetPending',pending,'bankConnectionsDisabled',bank_disabled,'bankRevocationStarted',bank_started,'bankRevocationItems',revocation_items,'stagedFactoryGeneration',staged_generation,'factoryEmptyInitialized',empty_initialized);
end $$;

-- Candidate endpoint: creates exactly one empty bootstrap; no client dataset or
-- old backup is accepted. This is NOT activation/unfreeze of the workspace.
create function api.i4_initialize_empty(p_generation uuid,p_confirmation text) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare owner uuid:=auth.uid(); reset_row atlas_security.factory_reset_requests%rowtype; d jsonb; envelope jsonb; result jsonb;
begin
 if owner is null or not exists(select 1 from atlas_security.app_access a where a.user_id=owner and a.active) then raise exception 'Access denied' using errcode='42501';end if;
 if p_confirmation is distinct from 'INICIAR UMA BASE VAZIA' or p_generation is null then raise exception 'RESET_EMPTY_CONFIRMATION_REQUIRED' using errcode='22023';end if;
 perform 1 from atlas_security.recovery_fences f where f.user_id=owner and f.fence_id is not null for update;
 if not found then raise exception 'RESET_GENERATION_NOT_READY' using errcode='42501';end if;
 select r.* into reset_row from atlas_security.factory_reset_requests r join atlas_security.recovery_fences f using(user_id)
 where r.user_id=owner and r.fence_id=f.fence_id and r.next_generation=p_generation and r.completed_at is not null for update of r;
 if not found then raise exception 'RESET_GENERATION_NOT_READY' using errcode='42501';end if;
 if reset_row.empty_initialized_at is not null then
  select receipts.result into result from atlas_private.operation_receipts receipts where receipts.user_id=owner and receipts.operation_id=p_generation and receipts.revision=1;
  if result is null then raise exception 'RESET_EMPTY_RECEIPT_MISSING';end if;
  return result;
 end if;
 if reset_row.empty_initialization_started or exists(select 1 from atlas_private.sync_heads h where h.user_id=owner) then raise exception 'RESET_EMPTY_DESTINATION_REQUIRED';end if;
 d:=jsonb_build_object('schemaVersion',4,'userId',owner::text,'accounts','[]'::jsonb,'categories','[]'::jsonb,'events','[]'::jsonb,'settlements','[]'::jsonb,'postings','[]'::jsonb,'accountReconciliations','[]'::jsonb,'entityLifecycles','[]'::jsonb);
 envelope:=jsonb_build_object('protocolVersion',1,'operationId',p_generation::text,'userId',owner::text,'baseRevision','0','kind','bootstrap','source',jsonb_build_object('ownerId',p_generation::text,'digest',atlas_private.json_digest(d)),'data',d,'coveredOperations','[]'::jsonb);
 update atlas_security.factory_reset_requests set empty_initialization_started=true where user_id=owner;
 result:=api.i3_apply(envelope);
 update atlas_security.factory_reset_requests set empty_initialization_started=false,empty_initialized_at=clock_timestamp() where user_id=owner;
 -- Keep the fence: generation-aware writes and local isolation are required.
 return result;
end $$;
revoke all on function api.i4_initialize_empty(uuid,text) from public,anon,authenticated;
grant execute on function api.i4_initialize_empty(uuid,text) to authenticated;

-- Candidate activation is administrative and never removes the legacy fence.
-- The caller must first independently homologate every client storage boundary.
create function atlas_private.factory_activate_generation(p_owner uuid,p_generation uuid,p_confirmation text) returns void
language plpgsql security invoker set search_path=pg_catalog as $$
begin
 if current_user<>'postgres' or session_user<>'postgres' then raise exception 'ADMIN_REQUIRED' using errcode='42501';end if;
 if p_confirmation is distinct from 'CLIENTES ISOLADOS E BASE VAZIA HOMOLOGADOS' then raise exception 'RESET_ACTIVATION_CONFIRMATION_REQUIRED';end if;
 perform 1 from atlas_security.recovery_fences f where f.user_id=p_owner and f.fence_id is not null for update;
 if not found then raise exception 'RESET_GENERATION_NOT_READY';end if;
 update atlas_security.factory_reset_requests r set active_generation_at=coalesce(active_generation_at,clock_timestamp())
 where r.user_id=p_owner and r.next_generation=p_generation and r.empty_initialized_at is not null
 and exists(select 1 from atlas_security.recovery_fences f where f.user_id=r.user_id and f.fence_id=r.fence_id)
 and exists(select 1 from atlas_private.operation_receipts q where q.user_id=r.user_id and q.operation_id=p_generation and q.revision=1)
 and (r.active_generation_at is not null or (select revision from atlas_private.sync_heads h where h.user_id=r.user_id)=1);
 if not found then raise exception 'RESET_GENERATION_NOT_READY';end if;
end $$;
revoke all on function atlas_private.factory_activate_generation(uuid,uuid,text) from public,anon,authenticated;

-- Validate the generation and serialize against recovery/activation. The private
-- schema is not exposed in the Data API. RPCs keep their legacy invoker/RLS checks.
create function atlas_private.require_factory_generation(p_generation uuid,p_write boolean) returns void
language plpgsql security definer set search_path=pg_catalog as $$
declare owner uuid:=auth.uid();
begin
 if owner is null or p_generation is null or not exists(select 1 from atlas_security.app_access a where a.user_id=owner and a.active) then raise exception 'Access denied' using errcode='42501';end if;
 perform 1 from atlas_security.recovery_fences f join atlas_security.factory_reset_requests r using(user_id)
 where f.user_id=owner and f.fence_id=r.fence_id and r.next_generation=p_generation and r.active_generation_at is not null for update of f;
 if not found then raise exception 'RESET_GENERATION_NOT_ACTIVE' using errcode='42501';end if;
 if p_write and not coalesce((select writes_enabled from atlas_security.integration_control where id),false) then raise exception 'REMOTE_WRITES_DISABLED' using errcode='42501';end if;
end $$;
revoke all on function atlas_private.require_factory_generation(uuid,boolean) from public,anon,authenticated;
grant execute on function atlas_private.require_factory_generation(uuid,boolean) to authenticated;

create function api.i4_generation_status() returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
declare g uuid; activated boolean;
begin
 if auth.uid() is null or not exists(select 1 from atlas_security.app_access a where a.user_id=auth.uid() and a.active) then raise exception 'Access denied' using errcode='42501';end if;
 select next_generation,active_generation_at is not null into g,activated from atlas_security.factory_reset_requests where user_id=auth.uid() and empty_initialized_at is not null;
 return jsonb_build_object('generation',g,'active',coalesce(activated,false),'writesEnabled',coalesce(activated,false) and coalesce((select writes_enabled from atlas_security.integration_control where id),false));
end $$;
revoke all on function api.i4_generation_status() from public,anon,authenticated;
grant execute on function api.i4_generation_status() to authenticated;

create function api.i4_apply(p_generation uuid,p_envelope jsonb) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
declare result jsonb;
begin
 perform atlas_private.require_factory_generation(p_generation,true);
 if p_envelope->>'kind'='bootstrap' then raise exception 'RESET_BOOTSTRAP_FORBIDDEN' using errcode='22023';end if;
 perform set_config('atlas.factory_generation',p_generation::text,true);
 result:=api.i3_apply(p_envelope);
 perform set_config('atlas.factory_generation','',true);
 return result;
end $$;
revoke all on function api.i4_apply(uuid,jsonb) from public,anon,authenticated;
grant execute on function api.i4_apply(uuid,jsonb) to authenticated;

create function api.i4_pull(p_generation uuid,p_after text,p_through text,p_limit integer) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
declare result jsonb;
begin
 perform atlas_private.require_factory_generation(p_generation,false);
 
 
 result:=api.i3_pull(p_after,p_through,p_limit);
 
 return result;
end $$;
revoke all on function api.i4_pull(uuid,text,text,integer) from public,anon,authenticated;
grant execute on function api.i4_pull(uuid,text,text,integer) to authenticated;

create function api.i4_planning_read(p_generation uuid) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
declare result jsonb;
begin
 perform atlas_private.require_factory_generation(p_generation,false);
 
 
 result:=api.planning_read();
 
 return result;
end $$;
revoke all on function api.i4_planning_read(uuid) from public,anon,authenticated;
grant execute on function api.i4_planning_read(uuid) to authenticated;

create function api.i4_planning_compare_swap(p_generation uuid,p_expected_revision bigint,p_document jsonb) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
declare result jsonb;
begin
 perform atlas_private.require_factory_generation(p_generation,true);
 
 perform set_config('atlas.factory_generation',p_generation::text,true);
 result:=api.planning_compare_swap(p_expected_revision,p_document);
 perform set_config('atlas.factory_generation','',true);
 return result;
end $$;
revoke all on function api.i4_planning_compare_swap(uuid,bigint,jsonb) from public,anon,authenticated;
grant execute on function api.i4_planning_compare_swap(uuid,bigint,jsonb) to authenticated;

create function api.i4_budget_list(p_generation uuid) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
declare result jsonb;
begin
 perform atlas_private.require_factory_generation(p_generation,false);
 
 
 result:=api.budget_list();
 
 return result;
end $$;
revoke all on function api.i4_budget_list(uuid) from public,anon,authenticated;
grant execute on function api.i4_budget_list(uuid) to authenticated;

CREATE OR REPLACE FUNCTION api.i4_budget_append(p_generation uuid, p_id uuid, p_category_id uuid, p_month date, p_limit_cents bigint, p_previous_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
declare uid uuid:=auth.uid(); prior uuid; existing atlas_private.budget_revisions%rowtype; result jsonb;
begin
 perform atlas_private.require_factory_generation(p_generation,true);
 perform set_config('atlas.factory_generation',p_generation::text,true);
 perform pg_advisory_xact_lock(hashtextextended(uid::text||':'||p_category_id::text||':'||p_month::text,0));
 select * into existing from atlas_private.budget_revisions where user_id=uid and id=p_id;
 if found then
  if existing.category_id<>p_category_id or existing.month<>p_month or existing.limit_cents is distinct from p_limit_cents then raise exception 'Operation reused' using errcode='22023';end if;
  result:=api.budget_list();
  perform set_config('atlas.factory_generation','',true);
  return result;
 end if;
 select id into prior from atlas_private.budget_revisions where user_id=uid and category_id=p_category_id and month=p_month order by recorded_at desc,id desc limit 1;
 if prior is distinct from p_previous_id then raise exception 'Budget changed in another device' using errcode='23505';end if;
 insert into atlas_private.budget_revisions(user_id,id,category_id,month,limit_cents) values(uid,p_id,p_category_id,p_month,p_limit_cents);
 result:=api.budget_list();
  perform set_config('atlas.factory_generation','',true);
  return result;
end $function$
;

revoke all on function api.i4_budget_append(uuid,uuid,uuid,date,bigint,uuid) from public,anon,authenticated;
grant execute on function api.i4_budget_append(uuid,uuid,uuid,date,bigint,uuid) to authenticated;

create function api.i4_liability_list(p_generation uuid) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
declare result jsonb;
begin
 perform atlas_private.require_factory_generation(p_generation,false);
 
 
 result:=api.liability_list_v2();
 
 return result;
end $$;
revoke all on function api.i4_liability_list(uuid) from public,anon,authenticated;
grant execute on function api.i4_liability_list(uuid) to authenticated;

create function api.i4_liability_append(p_generation uuid,p_history jsonb) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
declare result jsonb;
begin
 perform atlas_private.require_factory_generation(p_generation,true);
 
 perform set_config('atlas.factory_generation',p_generation::text,true);
 result:=api.liability_append_v2(p_history);
 perform set_config('atlas.factory_generation','',true);
 return result;
end $$;
revoke all on function api.i4_liability_append(uuid,jsonb) from public,anon,authenticated;
grant execute on function api.i4_liability_append(uuid,jsonb) to authenticated;

create function api.i4_bank_reconciliation_list(p_generation uuid) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
declare result jsonb;
begin
 perform atlas_private.require_factory_generation(p_generation,false);
 
 
 result:=api.bank_reconciliation_list();
 
 return result;
end $$;
revoke all on function api.i4_bank_reconciliation_list(uuid) from public,anon,authenticated;
grant execute on function api.i4_bank_reconciliation_list(uuid) to authenticated;

create function api.i4_bank_reconciliation_append(p_generation uuid,p_row jsonb) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
declare result jsonb;
begin
 perform atlas_private.require_factory_generation(p_generation,true);
 
 perform set_config('atlas.factory_generation',p_generation::text,true);
 result:=api.bank_reconciliation_append(p_row);
 perform set_config('atlas.factory_generation','',true);
 return result;
end $$;
revoke all on function api.i4_bank_reconciliation_append(uuid,jsonb) from public,anon,authenticated;
grant execute on function api.i4_bank_reconciliation_append(uuid,jsonb) to authenticated;

create function api.i4_auxiliary_snapshot_list(p_generation uuid,p_module text) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
declare result jsonb;
begin
 perform atlas_private.require_factory_generation(p_generation,false);
 
 
 result:=api.auxiliary_snapshot_list(p_module);
 
 return result;
end $$;
revoke all on function api.i4_auxiliary_snapshot_list(uuid,text) from public,anon,authenticated;
grant execute on function api.i4_auxiliary_snapshot_list(uuid,text) to authenticated;

create function api.i4_auxiliary_snapshot_append(p_generation uuid,p_module text,p_expected_revision bigint,p_operation_id uuid,p_payload jsonb) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
declare result jsonb;
begin
 perform atlas_private.require_factory_generation(p_generation,true);
 
 perform set_config('atlas.factory_generation',p_generation::text,true);
 result:=api.auxiliary_snapshot_append(p_module,p_expected_revision,p_operation_id,p_payload);
 perform set_config('atlas.factory_generation','',true);
 return result;
end $$;
revoke all on function api.i4_auxiliary_snapshot_append(uuid,text,bigint,uuid,jsonb) from public,anon,authenticated;
grant execute on function api.i4_auxiliary_snapshot_append(uuid,text,bigint,uuid,jsonb) to authenticated;

-- New authorizations are independent of the revoked provider inventory.
-- A trusted administrator must verify fresh consent directly with the provider.
create table atlas_security.factory_bank_connections(
 user_id uuid not null references auth.users(id) on delete restrict,
 generation uuid not null,
 item_id uuid not null,
 consent_digest text not null check(consent_digest ~ '^[0-9a-f]{64}$'),
 approved_at timestamptz not null default clock_timestamp(),
 primary key(user_id,generation,item_id)
);
alter table atlas_security.factory_bank_connections enable row level security;
revoke all on atlas_security.factory_bank_connections from public,anon,authenticated;
create function atlas_private.factory_approve_new_bank(p_owner uuid,p_generation uuid,p_item uuid,p_consent_digest text,p_confirmation text) returns void
language plpgsql security invoker set search_path=pg_catalog as $$
begin
 if current_user<>'postgres' or session_user<>'postgres' then raise exception 'ADMIN_REQUIRED' using errcode='42501';end if;
 if p_item is null or p_consent_digest is null or p_consent_digest !~ '^[0-9a-f]{64}$' or p_confirmation is distinct from 'NOVO CONSENTIMENTO VERIFICADO NO PROVEDOR' then raise exception 'BANK_NEW_CONSENT_REQUIRED';end if;
 perform 1 from atlas_security.recovery_fences f join atlas_security.factory_reset_requests r using(user_id)
 where f.user_id=p_owner and f.fence_id=r.fence_id and r.next_generation=p_generation and r.active_generation_at is not null and r.bank_verified_at is not null and r.bank_revocation_items is not null and not (p_item=any(r.bank_revocation_items)) for update of f;
 if not found then raise exception 'BANK_GENERATION_OR_ITEM_NOT_ALLOWED';end if;
 if (select count(*) from atlas_security.factory_bank_connections where user_id=p_owner and generation=p_generation)>=50 and not exists(select 1 from atlas_security.factory_bank_connections where user_id=p_owner and generation=p_generation and item_id=p_item) then raise exception 'BANK_CONNECTION_LIMIT';end if;
 insert into atlas_security.factory_bank_connections(user_id,generation,item_id,consent_digest) values(p_owner,p_generation,p_item,p_consent_digest)
 on conflict(user_id,generation,item_id) do nothing;
 if not exists(select 1 from atlas_security.factory_bank_connections where user_id=p_owner and generation=p_generation and item_id=p_item and consent_digest=p_consent_digest) then raise exception 'BANK_CONSENT_MISMATCH';end if;
end $$;
revoke all on function atlas_private.factory_approve_new_bank(uuid,uuid,uuid,text,text) from public,anon,authenticated;

create function api.i4_bank_connections(p_generation uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
begin
 perform atlas_private.require_factory_generation(p_generation,false);
 return coalesce((select jsonb_agg(item_id order by item_id) from atlas_security.factory_bank_connections where user_id=auth.uid() and generation=p_generation),'[]'::jsonb);
end $$;
revoke all on function api.i4_bank_connections(uuid) from public,anon,authenticated;
grant execute on function api.i4_bank_connections(uuid) to authenticated;

create function api.i4_bank_claim_refresh(p_generation uuid,p_item_id uuid) returns boolean
language plpgsql security definer set search_path=pg_catalog as $$
declare owner uuid:=auth.uid(); claimed integer;
begin
 perform atlas_private.require_factory_generation(p_generation,true);
 if not exists(select 1 from atlas_security.factory_bank_connections where user_id=owner and generation=p_generation and item_id=p_item_id) then return false;end if;
 perform set_config('atlas.factory_generation',p_generation::text,true);
 insert into atlas_private.pluggy_refresh_claims(owner_id,item_id,next_allowed_at) values(owner,p_item_id,now()+interval '1 hour')
 on conflict(owner_id,item_id) do update set next_allowed_at=excluded.next_allowed_at where atlas_private.pluggy_refresh_claims.next_allowed_at<=now();
 get diagnostics claimed=row_count;
 perform set_config('atlas.factory_generation','',true);
 return claimed=1;
end $$;
revoke all on function api.i4_bank_claim_refresh(uuid,uuid) from public,anon,authenticated;
grant execute on function api.i4_bank_claim_refresh(uuid,uuid) to authenticated;

-- Restrict privileged implementation to the unexposed schema; keep RPC contracts unchanged.
alter function api.i4_initialize_empty(uuid,text) set schema atlas_private;
revoke all on function atlas_private.i4_initialize_empty(uuid,text) from public,anon,authenticated;
grant execute on function atlas_private.i4_initialize_empty(uuid,text) to authenticated;
create function api.i4_initialize_empty(p_generation uuid,p_confirmation text) returns jsonb
language sql security invoker set search_path=pg_catalog as $$
 select atlas_private.i4_initialize_empty(p_generation,p_confirmation)
$$;
revoke all on function api.i4_initialize_empty(uuid,text) from public,anon,authenticated;
grant execute on function api.i4_initialize_empty(uuid,text) to authenticated;
alter function api.i4_bank_connections(uuid) set schema atlas_private;
revoke all on function atlas_private.i4_bank_connections(uuid) from public,anon,authenticated;
grant execute on function atlas_private.i4_bank_connections(uuid) to authenticated;
create function api.i4_bank_connections(p_generation uuid) returns jsonb
language sql security invoker set search_path=pg_catalog as $$
 select atlas_private.i4_bank_connections(p_generation)
$$;
revoke all on function api.i4_bank_connections(uuid) from public,anon,authenticated;
grant execute on function api.i4_bank_connections(uuid) to authenticated;
alter function api.i4_bank_claim_refresh(uuid,uuid) set schema atlas_private;
revoke all on function atlas_private.i4_bank_claim_refresh(uuid,uuid) from public,anon,authenticated;
grant execute on function atlas_private.i4_bank_claim_refresh(uuid,uuid) to authenticated;
create function api.i4_bank_claim_refresh(p_generation uuid,p_item_id uuid) returns boolean
language sql security invoker set search_path=pg_catalog as $$
 select atlas_private.i4_bank_claim_refresh(p_generation,p_item_id)
$$;
revoke all on function api.i4_bank_claim_refresh(uuid,uuid) from public,anon,authenticated;
grant execute on function api.i4_bank_claim_refresh(uuid,uuid) to authenticated;
