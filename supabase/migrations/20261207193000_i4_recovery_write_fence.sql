-- I4 preparation only. No data replacement or generation activation is allowed by this migration.
-- Every protected mutation serializes with the owner-specific fence row.
-- The administrator can freeze and abort a recovery preparation; authenticated clients cannot.
begin;
create table atlas_security.recovery_fences(
 user_id uuid primary key references auth.users(id) on delete restrict,
 fence_id uuid,
 candidate_digest text,
 started_at timestamptz,
 check ((fence_id is null and candidate_digest is null and started_at is null) or
 (fence_id is not null and candidate_digest is not null and candidate_digest ~ '^[0-9a-f]{64}$' and started_at is not null))
);
alter table atlas_security.recovery_fences enable row level security;
revoke all on atlas_security.recovery_fences from public,anon,authenticated;
grant select(user_id,fence_id) on atlas_security.recovery_fences to authenticated;
create policy recovery_fence_own_status on atlas_security.recovery_fences for select to authenticated
 using(user_id=(select auth.uid()) and exists(select 1 from atlas_security.app_access a where a.user_id=(select auth.uid()) and a.active));
create function atlas_private.guard_recovery_fence() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare owner uuid; old_owner uuid; active_fence uuid;
begin
 if tg_op='DELETE' then owner:=(to_jsonb(old)->>tg_argv[0])::uuid;
 else owner:=(to_jsonb(new)->>tg_argv[0])::uuid; end if;
 if owner is null then raise exception 'RECOVERY_OWNER_REQUIRED' using errcode='42501';end if;
 if tg_op='UPDATE' then
  old_owner:=(to_jsonb(old)->>tg_argv[0])::uuid;
  if owner is distinct from old_owner then raise exception 'RECOVERY_OWNER_IMMUTABLE' using errcode='42501';end if;
 end if;
 insert into atlas_security.recovery_fences(user_id) values(owner) on conflict(user_id) do nothing;
 select fence_id into active_fence from atlas_security.recovery_fences where user_id=owner for update;
 if not found or active_fence is not null then raise exception 'RECOVERY_WRITE_FROZEN' using errcode='42501';end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
revoke all on function atlas_private.guard_recovery_fence() from public,anon,authenticated;
-- All owner-scoped private tables, including direct RLS-authorized DML and SECURITY DEFINER writes.
do $atlas$
declare t record;
begin
 for t in select c.relname as table_name,a.attname as owner_column from pg_class c
 join pg_namespace n on n.oid=c.relnamespace
 join pg_attribute a on a.attrelid=c.oid and a.attname in ('user_id','owner_id') and a.attnum>0 and not a.attisdropped
 where n.nspname='atlas_private' and c.relkind='r'
 loop
  execute format('create trigger a00_recovery_write_fence before insert or update or delete on atlas_private.%I for each row execute function atlas_private.guard_recovery_fence(%L)',t.table_name,t.owner_column);
 end loop;
end $atlas$;
create function atlas_private.begin_recovery_preparation(p_owner uuid,p_fence uuid,p_digest text) returns void
language plpgsql security invoker set search_path=pg_catalog as $$
declare current_fence uuid;
begin
 if p_owner is null or p_fence is null or p_digest is null or p_digest !~ '^[0-9a-f]{64}$' or
 not exists(select 1 from atlas_security.app_access a where a.user_id=p_owner and a.active) then
  raise exception 'INVALID_RECOVERY_PREPARATION' using errcode='22023';
 end if;
 insert into atlas_security.recovery_fences(user_id) values(p_owner) on conflict(user_id) do nothing;
 select fence_id into current_fence from atlas_security.recovery_fences where user_id=p_owner for update;
 if current_fence is not null then raise exception 'RECOVERY_ALREADY_PREPARED' using errcode='23505';end if;
 update atlas_security.recovery_fences set fence_id=p_fence,candidate_digest=p_digest,started_at=clock_timestamp() where user_id=p_owner;
end $$;
create function atlas_private.abort_recovery_preparation(p_owner uuid,p_fence uuid) returns void
language plpgsql security invoker set search_path=pg_catalog as $$
begin
 -- Abort is ONLY for preparation that never activated a replacement. No activation endpoint exists.
 update atlas_security.recovery_fences set fence_id=null,candidate_digest=null,started_at=null where user_id=p_owner and fence_id=p_fence;
 if not found then raise exception 'RECOVERY_FENCE_MISMATCH' using errcode='22023';end if;
end $$;
revoke all on function atlas_private.begin_recovery_preparation(uuid,uuid,text),atlas_private.abort_recovery_preparation(uuid,uuid) from public,anon,authenticated;
create or replace function api.i3_readiness() returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
declare frozen boolean;
begin
 if auth.uid() is null or not exists(select 1 from atlas_security.app_access a where a.user_id=auth.uid() and a.active) then raise exception 'Access denied' using errcode='42501';end if;
 select exists(select 1 from atlas_security.recovery_fences where user_id=auth.uid() and fence_id is not null) into frozen;
 return jsonb_build_object('protocolVersion',1,'financialSchemaVersion',4,'financialWritesEnabled',not frozen and coalesce((select writes_enabled from atlas_security.integration_control where id),false),'localProtocolAvailable',true,'recoveryFrozen',frozen);
end $$;
commit;
