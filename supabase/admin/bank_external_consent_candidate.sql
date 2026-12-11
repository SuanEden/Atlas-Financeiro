-- Administrator-reviewed consent for a pre-existing provider item.
create table atlas_security.bank_external_consent_requests (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete restrict,
 generation uuid not null,
 item_id uuid not null,
 requested_at timestamptz not null default clock_timestamp(),
 expires_at timestamptz not null default (clock_timestamp()+interval '1 day'),
 registered_at timestamptz,
 provider_created_at timestamptz,
 consent_digest text,
 unique(user_id,generation,item_id),
 check(consent_digest is null or consent_digest ~ '^[0-9a-f]{64}$'),
 check((registered_at is null)=(consent_digest is null) and (registered_at is null)=(provider_created_at is null))
);
alter table atlas_security.bank_external_consent_requests enable row level security;
revoke all on atlas_security.bank_external_consent_requests from public,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION atlas_private.bank_external_consent_pending(p_owner uuid, p_generation uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare t atlas_security.bank_external_consent_requests%rowtype;
begin
 perform atlas_private.bank_connect_gate(p_owner,p_generation);
 select * into t from atlas_security.bank_external_consent_requests
 where user_id=p_owner and generation=p_generation and registered_at is null and expires_at>clock_timestamp()
 order by requested_at,id limit 1;
 if not found then return null;end if;
 return jsonb_build_object('ticketId',t.id,'itemId',t.item_id);
end $function$
;
CREATE OR REPLACE FUNCTION atlas_private.bank_external_consent_register(p_owner uuid, p_generation uuid, p_ticket uuid, p_item uuid, p_created_at timestamp with time zone, p_digest text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare t atlas_security.bank_external_consent_requests%rowtype; activated timestamptz;
begin
 perform atlas_private.bank_connect_gate(p_owner,p_generation);
 select * into t from atlas_security.bank_external_consent_requests where id=p_ticket and user_id=p_owner and generation=p_generation and item_id=p_item for update;
 if not found or p_created_at is null or p_digest is null or p_digest !~ '^[0-9a-f]{64}$' then raise exception 'BANK_EXTERNAL_INVALID_TICKET' using errcode='22023';end if;
 if t.registered_at is not null then
  return t.consent_digest=p_digest and t.provider_created_at=p_created_at and exists(select 1 from atlas_security.factory_bank_connections where user_id=p_owner and generation=p_generation and item_id=p_item and consent_digest=p_digest);
 end if;
 select active_generation_at into activated from atlas_security.factory_reset_requests where user_id=p_owner and next_generation=p_generation;
 if t.expires_at<clock_timestamp() or activated is null or p_created_at<activated or p_created_at>clock_timestamp()+interval '10 seconds' then raise exception 'BANK_EXTERNAL_INVALID_AGE' using errcode='22023';end if;
 if exists(select 1 from atlas_security.factory_reset_requests where user_id=p_owner and p_item=any(bank_revocation_items)) then raise exception 'BANK_EXTERNAL_REVOKED_ITEM' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended('bank-connect:'||p_item::text,0));
 if exists(select 1 from atlas_security.factory_bank_connections where item_id=p_item) then raise exception 'BANK_EXTERNAL_ALREADY_REGISTERED' using errcode='22023';end if;
 if (select count(*) from atlas_security.factory_bank_connections where user_id=p_owner and generation=p_generation)>=50 then raise exception 'BANK_CONNECTION_LIMIT' using errcode='22023';end if;
 insert into atlas_security.factory_bank_connections(user_id,generation,item_id,consent_digest) values(p_owner,p_generation,p_item,p_digest);
 update atlas_security.bank_external_consent_requests set registered_at=clock_timestamp(),provider_created_at=p_created_at,consent_digest=p_digest where id=t.id;
 return true;
end $function$
;
CREATE OR REPLACE FUNCTION api.bank_external_consent_pending(p_owner uuid, p_generation uuid)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO 'pg_catalog'
AS $function$select atlas_private.bank_external_consent_pending(p_owner,p_generation)$function$
;
CREATE OR REPLACE FUNCTION api.bank_external_consent_register(p_owner uuid, p_generation uuid, p_ticket uuid, p_item uuid, p_created_at timestamp with time zone, p_digest text)
 RETURNS boolean
 LANGUAGE sql
 SET search_path TO 'pg_catalog'
AS $function$select atlas_private.bank_external_consent_register(p_owner,p_generation,p_ticket,p_item,p_created_at,p_digest)$function$
;

revoke all on function atlas_private.bank_external_consent_pending(uuid,uuid),atlas_private.bank_external_consent_register(uuid,uuid,uuid,uuid,timestamptz,text) from public,anon,authenticated,service_role;
revoke all on function api.bank_external_consent_pending(uuid,uuid),api.bank_external_consent_register(uuid,uuid,uuid,uuid,timestamptz,text) from public,anon,authenticated,service_role;
grant execute on function atlas_private.bank_external_consent_pending(uuid,uuid),atlas_private.bank_external_consent_register(uuid,uuid,uuid,uuid,timestamptz,text),api.bank_external_consent_pending(uuid,uuid),api.bank_external_consent_register(uuid,uuid,uuid,uuid,timestamptz,text) to service_role;
