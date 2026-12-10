-- Candidate, requires recovery fence migration. Do not deploy independently.
-- Purge only after provider revocation is verified; no generation is activated here.
create table atlas_security.factory_reset_requests(
 user_id uuid primary key references auth.users(id) on delete restrict,
 fence_id uuid not null unique,
 backup_digest text not null check(backup_digest ~ '^[0-9a-f]{64}$'),
 bank_revocation_started_at timestamptz,
 bank_verified_at timestamptz,
 bank_item_count integer check(bank_item_count between 0 and 50),
 completed_at timestamptz,
 next_generation uuid unique,
 empty_initialization_started boolean not null default false,
 empty_initialized_at timestamptz,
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
create function atlas_private.factory_reset_begin_bank_revocation(p_owner uuid,p_fence uuid) returns void
language plpgsql security invoker set search_path=pg_catalog as $$
begin
 if current_user<>'postgres' or session_user<>'postgres' then raise exception 'ADMIN_REQUIRED' using errcode='42501';end if;
 perform 1 from atlas_security.recovery_fences where user_id=p_owner and fence_id=p_fence for update;
 if not found then raise exception 'RESET_REQUEST_MISMATCH';end if;
 update atlas_security.factory_reset_requests r set bank_revocation_started_at=coalesce(r.bank_revocation_started_at,clock_timestamp())
 where r.user_id=p_owner and r.fence_id=p_fence and r.completed_at is null;
 if not found then raise exception 'RESET_REQUEST_MISMATCH';end if;
end $$;
-- Administrative evidence boundary: only a trusted operator may record this,
-- after independently confirming all configured provider items are absent.
create function atlas_private.factory_reset_confirm_bank_revocation(p_owner uuid,p_fence uuid,p_verified integer,p_total integer) returns void
language plpgsql security invoker set search_path=pg_catalog as $$
begin
 if current_user<>'postgres' or session_user<>'postgres' or p_verified is null or p_total is null or p_verified<>p_total or p_total not between 0 and 50 then raise exception 'BANK_REVOCATION_UNCONFIRMED';end if;
 update atlas_security.factory_reset_requests r set bank_verified_at=clock_timestamp(),bank_item_count=p_total where r.user_id=p_owner and r.fence_id=p_fence and r.completed_at is null and r.bank_revocation_started_at is not null and exists(select 1 from atlas_security.recovery_fences f where f.user_id=p_owner and f.fence_id=p_fence and f.candidate_digest=r.backup_digest);
 if not found then raise exception 'RESET_REQUEST_MISMATCH';end if;
end $$;
create function atlas_private.factory_reset_purge(p_owner uuid,p_fence uuid) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
declare t text; col text; n bigint; result jsonb:='{}'; actual text[];
 order_tables constant text[]:=array['pluggy_refresh_claims','pluggy_refresh_allowed_items','bank_reconciliation_entries','auxiliary_snapshots','planning_documents','liability_entries','budget_revisions','entity_lifecycle','account_reconciliations','postings','settlements','financial_events','categories','accounts','incorporated_operations','sync_batches','operation_receipts','sync_heads'];
begin
 if current_user<>'postgres' or session_user<>'postgres' then raise exception 'ADMIN_REQUIRED' using errcode='42501';end if;
 perform 1 from atlas_security.recovery_fences f join atlas_security.factory_reset_requests r using(user_id)
 where f.user_id=p_owner and f.fence_id=p_fence and r.fence_id=p_fence and f.candidate_digest=r.backup_digest and r.bank_verified_at is not null and r.completed_at is null for update of f,r;
 if not found then raise exception 'RESET_REQUEST_NOT_READY';end if;
 select array_agg(c.relname::text order by c.relname) into actual from pg_class c join pg_namespace s on s.oid=c.relnamespace where s.nspname='atlas_private' and c.relkind='r';
 if actual is null or not(actual <@ order_tables and order_tables <@ actual) then raise exception 'RESET_TABLE_INVENTORY_CHANGED';end if;
 perform set_config('atlas.factory_reset_owner',p_owner::text,true);
 foreach t in array order_tables loop
  col:=case when t in ('pluggy_refresh_claims','pluggy_refresh_allowed_items') then 'owner_id' else 'user_id' end;
  execute format('delete from atlas_private.%I where %I=$1',t,col) using p_owner;
  get diagnostics n=row_count;result:=result||jsonb_build_object(t,n);
 end loop;
 -- Verify the postcondition; any failure rolls back the entire purge.
 foreach t in array order_tables loop
  col:=case when t in ('pluggy_refresh_claims','pluggy_refresh_allowed_items') then 'owner_id' else 'user_id' end;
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
revoke all on function atlas_private.factory_reset_prepare(uuid,uuid,text,bigint),atlas_private.factory_reset_begin_bank_revocation(uuid,uuid),atlas_private.factory_reset_confirm_bank_revocation(uuid,uuid,integer,integer),atlas_private.factory_reset_purge(uuid,uuid) from public,anon,authenticated;

-- Only own status, never backup digests or provider details, is visible to clients.
grant select(user_id,fence_id,bank_revocation_started_at,bank_verified_at,completed_at,next_generation,empty_initialized_at) on atlas_security.factory_reset_requests to authenticated;
create policy factory_reset_own_status on atlas_security.factory_reset_requests for select to authenticated
 using(user_id=(select auth.uid()) and exists(select 1 from atlas_security.app_access a where a.user_id=(select auth.uid()) and a.active));
create or replace function api.i3_readiness() returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
declare frozen boolean; pending boolean; bank_disabled boolean; bank_started boolean; staged_generation uuid; empty_initialized boolean;
begin
 if auth.uid() is null or not exists(select 1 from atlas_security.app_access a where a.user_id=auth.uid() and a.active) then raise exception 'Access denied' using errcode='42501';end if;
 select exists(select 1 from atlas_security.recovery_fences where user_id=auth.uid() and fence_id is not null) into frozen;
 select exists(select 1 from atlas_security.factory_reset_requests r join atlas_security.recovery_fences f using(user_id) where r.user_id=auth.uid() and r.fence_id=f.fence_id and r.completed_at is null) into pending;
 select exists(select 1 from atlas_security.factory_reset_requests where user_id=auth.uid() and bank_verified_at is not null) into bank_disabled;
 select exists(select 1 from atlas_security.factory_reset_requests r join atlas_security.recovery_fences f using(user_id) where r.user_id=auth.uid() and r.fence_id=f.fence_id and r.bank_revocation_started_at is not null and r.completed_at is null) into bank_started;
 select next_generation into staged_generation from atlas_security.factory_reset_requests where user_id=auth.uid() and completed_at is not null;
 select exists(select 1 from atlas_security.factory_reset_requests where user_id=auth.uid() and empty_initialized_at is not null) into empty_initialized;
 return jsonb_build_object('protocolVersion',1,'financialSchemaVersion',4,'financialWritesEnabled',not frozen and coalesce((select writes_enabled from atlas_security.integration_control where id),false),'localProtocolAvailable',true,'recoveryFrozen',frozen,'factoryResetPending',pending,'bankConnectionsDisabled',bank_disabled,'bankRevocationStarted',bank_started,'stagedFactoryGeneration',staged_generation,'factoryEmptyInitialized',empty_initialized);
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
