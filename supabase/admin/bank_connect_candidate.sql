-- New consent is recorded only by the trusted gateway after provider verification.
create table atlas_security.bank_connect_attempts (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete restrict,
 generation uuid not null,
 created_at timestamptz not null default clock_timestamp(),
 expires_at timestamptz not null default (clock_timestamp()+interval '30 minutes'),
 item_id uuid,
 consent_digest text,
 check ((item_id is null)=(consent_digest is null)),
 check (consent_digest is null or consent_digest ~ '^[0-9a-f]{64}$')
);
alter table atlas_security.bank_connect_attempts enable row level security;
revoke all on atlas_security.bank_connect_attempts from public,anon,authenticated,service_role;
create index bank_connect_attempts_owner_generation on atlas_security.bank_connect_attempts(user_id,generation,created_at desc);
create function atlas_private.bank_connect_gate(p_owner uuid,p_generation uuid) returns void
language plpgsql security definer set search_path=pg_catalog as $$
begin
 if not exists(select 1 from atlas_security.app_access where user_id=p_owner and active) or not coalesce((select writes_enabled from atlas_security.integration_control where id),false) then raise exception 'BANK_CONNECT_NOT_AUTHORIZED' using errcode='42501';end if;
 perform 1 from atlas_security.recovery_fences f join atlas_security.factory_reset_requests r using(user_id)
 where f.user_id=p_owner and f.fence_id=r.fence_id and r.next_generation=p_generation and r.active_generation_at is not null and r.completed_at is not null and r.bank_verified_at is not null and r.bank_revocation_items is not null for update of f;
 if not found then raise exception 'BANK_CONNECT_WRONG_GENERATION' using errcode='42501';end if;
end $$;
create function atlas_private.bank_connect_begin(p_owner uuid,p_generation uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare attempt atlas_security.bank_connect_attempts%rowtype;
begin
 perform atlas_private.bank_connect_gate(p_owner,p_generation);
 if (select count(*) from atlas_security.factory_bank_connections where user_id=p_owner and generation=p_generation)>=50 then raise exception 'BANK_CONNECTION_LIMIT' using errcode='22023';end if;
 if exists(select 1 from atlas_security.bank_connect_attempts where user_id=p_owner and generation=p_generation and created_at>clock_timestamp()-interval '60 seconds') then raise exception 'BANK_CONNECT_RATE_LIMIT' using errcode='22023';end if;
 delete from atlas_security.bank_connect_attempts where user_id=p_owner and generation=p_generation and item_id is null and expires_at<clock_timestamp()-interval '1 day';
 insert into atlas_security.bank_connect_attempts(user_id,generation) values(p_owner,p_generation) returning * into attempt;
 return jsonb_build_object('attemptId',attempt.id,'expiresAt',attempt.expires_at);
end $$;
create function atlas_private.bank_connect_register(p_owner uuid,p_generation uuid,p_attempt uuid,p_item uuid,p_created_at timestamptz,p_digest text) returns boolean
language plpgsql security definer set search_path=pg_catalog as $$
declare a atlas_security.bank_connect_attempts%rowtype;
begin
 perform atlas_private.bank_connect_gate(p_owner,p_generation);
 select * into a from atlas_security.bank_connect_attempts where id=p_attempt and user_id=p_owner and generation=p_generation for update;
 if not found or p_item is null or p_created_at is null or p_digest is null or p_digest !~ '^[0-9a-f]{64}$' then raise exception 'BANK_CONNECT_INVALID_ATTEMPT' using errcode='22023';end if;
 if a.item_id is not null then
  if a.item_id=p_item and a.consent_digest=p_digest and exists(select 1 from atlas_security.factory_bank_connections where user_id=p_owner and generation=p_generation and item_id=p_item and consent_digest=p_digest) then return true;end if;
  raise exception 'BANK_CONNECT_ATTEMPT_USED' using errcode='22023';
 end if;
 if a.expires_at<clock_timestamp() or p_created_at<a.created_at-interval '10 seconds' or p_created_at>a.expires_at or p_created_at>clock_timestamp()+interval '10 seconds' then raise exception 'BANK_CONNECT_EXPIRED' using errcode='22023';end if;
 if exists(select 1 from atlas_security.factory_reset_requests where user_id=p_owner and p_item=any(bank_revocation_items)) then raise exception 'BANK_CONNECT_REVOKED_ITEM' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended('bank-connect:'||p_item::text,0));
 if exists(select 1 from atlas_security.factory_bank_connections where item_id=p_item) then raise exception 'BANK_CONNECT_ALREADY_REGISTERED' using errcode='22023';end if;
 if (select count(*) from atlas_security.factory_bank_connections where user_id=p_owner and generation=p_generation)>=50 then raise exception 'BANK_CONNECTION_LIMIT' using errcode='22023';end if;
 insert into atlas_security.factory_bank_connections(user_id,generation,item_id,consent_digest) values(p_owner,p_generation,p_item,p_digest);
 update atlas_security.bank_connect_attempts set item_id=p_item,consent_digest=p_digest where id=p_attempt;
 return true;
end $$;
revoke all on function atlas_private.bank_connect_gate(uuid,uuid) from public,anon,authenticated,service_role;
revoke all on function atlas_private.bank_connect_begin(uuid,uuid) from public,anon,authenticated,service_role;
revoke all on function atlas_private.bank_connect_register(uuid,uuid,uuid,uuid,timestamptz,text) from public,anon,authenticated,service_role;
create function api.bank_connect_begin(p_owner uuid,p_generation uuid) returns jsonb
language sql security invoker set search_path=pg_catalog as $$
 select atlas_private.bank_connect_begin(p_owner,p_generation)
$$;
create function api.bank_connect_register(p_owner uuid,p_generation uuid,p_attempt uuid,p_item uuid,p_created_at timestamptz,p_digest text) returns boolean
language sql security invoker set search_path=pg_catalog as $$
 select atlas_private.bank_connect_register(p_owner,p_generation,p_attempt,p_item,p_created_at,p_digest)
$$;
revoke all on function api.bank_connect_begin(uuid,uuid) from public,anon,authenticated,service_role;
revoke all on function api.bank_connect_register(uuid,uuid,uuid,uuid,timestamptz,text) from public,anon,authenticated,service_role;
grant usage on schema api,atlas_private to service_role;
grant execute on function atlas_private.bank_connect_begin(uuid,uuid),atlas_private.bank_connect_register(uuid,uuid,uuid,uuid,timestamptz,text),api.bank_connect_begin(uuid,uuid),api.bank_connect_register(uuid,uuid,uuid,uuid,timestamptz,text) to service_role;
