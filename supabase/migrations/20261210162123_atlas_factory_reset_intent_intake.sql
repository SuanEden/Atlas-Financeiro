-- Non-destructive intake only. No freeze, bank action or ledger mutation is called here.
create table atlas_security.factory_reset_intents(
 user_id uuid primary key references auth.users(id) on delete restrict,
 request_id uuid not null unique,
 backup_digest text not null check(backup_digest ~ '^[0-9a-f]{64}$'),
 expected_revision bigint not null check(expected_revision>=0),
 requested_at timestamptz not null default clock_timestamp()
);
alter table atlas_security.factory_reset_intents enable row level security;
revoke all on atlas_security.factory_reset_intents from public,anon,authenticated;
CREATE OR REPLACE FUNCTION atlas_private.reset_intent_status()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare owner uuid:=auth.uid(); result jsonb;
begin
 if owner is null or not exists(select 1 from atlas_security.app_access a where a.user_id=owner and a.active) then raise exception 'Access denied' using errcode='42501';end if;
 select jsonb_build_object('requestId',r.request_id,'backupDigest',r.backup_digest,'revision',r.expected_revision::text,'requestedAt',r.requested_at,'status','pending_review') into result from atlas_security.factory_reset_intents r where r.user_id=owner;
 return jsonb_build_object('request',result,'executionEnabled',false);
end $function$;

CREATE OR REPLACE FUNCTION atlas_private.request_reset_intent(p_request_id uuid, p_backup_digest text, p_expected_revision text, p_confirmation text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare owner uuid:=auth.uid(); revision bigint; current_revision bigint; prior atlas_security.factory_reset_intents%rowtype;
begin
 if owner is null or not exists(select 1 from atlas_security.app_access a where a.user_id=owner and a.active) then raise exception 'Access denied' using errcode='42501';end if;
 if p_request_id is null or p_backup_digest is null or p_backup_digest !~ '^[0-9a-f]{64}$' or p_expected_revision is null or p_expected_revision !~ '^(0|[1-9][0-9]{0,17})$' or p_confirmation is distinct from 'RESTAURAR NEXO BANK' then raise exception 'RESET_INTENT_INVALID' using errcode='22023';end if;
 revision:=p_expected_revision::bigint;
 if coalesce((api.i3_readiness()->>'recoveryFrozen')::boolean,false) then raise exception 'RESET_ALREADY_FROZEN' using errcode='42501';end if;
 select coalesce((select h.revision from atlas_private.sync_heads h where h.user_id=owner),0) into current_revision;
 if current_revision<>revision then raise exception 'RESET_BACKUP_REVISION_CHANGED' using errcode='22023';end if;
 insert into atlas_security.factory_reset_intents(user_id,request_id,backup_digest,expected_revision) values(owner,p_request_id,p_backup_digest,revision) on conflict(user_id) do nothing;
 select * into prior from atlas_security.factory_reset_intents where user_id=owner for update;
 if prior.request_id<>p_request_id or prior.backup_digest<>p_backup_digest or prior.expected_revision<>revision then raise exception 'RESET_INTENT_ALREADY_PENDING' using errcode='23505';end if;
 return atlas_private.reset_intent_status();
end $function$;

CREATE OR REPLACE FUNCTION atlas_private.cancel_reset_intent(p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare owner uuid:=auth.uid();
begin
 if owner is null or not exists(select 1 from atlas_security.app_access a where a.user_id=owner and a.active) then raise exception 'Access denied' using errcode='42501';end if;
 delete from atlas_security.factory_reset_intents where user_id=owner and request_id=p_request_id;
 return atlas_private.reset_intent_status();
end $function$;

CREATE OR REPLACE FUNCTION api.factory_reset_intent_status()
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO 'pg_catalog'
AS $function$ select atlas_private.reset_intent_status() $function$;

CREATE OR REPLACE FUNCTION api.factory_reset_request_intent(p_request_id uuid, p_backup_digest text, p_expected_revision text, p_confirmation text)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO 'pg_catalog'
AS $function$ select atlas_private.request_reset_intent(p_request_id,p_backup_digest,p_expected_revision,p_confirmation) $function$;

CREATE OR REPLACE FUNCTION api.factory_reset_cancel_intent(p_request_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO 'pg_catalog'
AS $function$ select atlas_private.cancel_reset_intent(p_request_id) $function$;

revoke all on function atlas_private.reset_intent_status(),atlas_private.request_reset_intent(uuid,text,text,text),atlas_private.cancel_reset_intent(uuid) from public,anon,authenticated;
grant execute on function atlas_private.reset_intent_status(),atlas_private.request_reset_intent(uuid,text,text,text),atlas_private.cancel_reset_intent(uuid) to authenticated;
revoke all on function api.factory_reset_intent_status(),api.factory_reset_request_intent(uuid,text,text,text),api.factory_reset_cancel_intent(uuid) from public,anon,authenticated;
grant execute on function api.factory_reset_intent_status(),api.factory_reset_request_intent(uuid,text,text,text),api.factory_reset_cancel_intent(uuid) to authenticated;
