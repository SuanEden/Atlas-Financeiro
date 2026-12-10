-- Candidate: bind administrative preparation to the registered request and
-- to the independently verified backup digest. No invocation is included.
create function atlas_private.factory_reset_prepare_from_intent(p_request_id uuid,p_verified_backup_digest text,p_confirmation text) returns void
language plpgsql security invoker set search_path=pg_catalog as $$
declare intent atlas_security.factory_reset_intents%rowtype;
begin
 if current_user<>'postgres' or session_user<>'postgres' then raise exception 'ADMIN_REQUIRED' using errcode='42501';end if;
 if p_request_id is null or p_confirmation is distinct from 'BACKUP CONFERIDO E PREPARACAO AUTORIZADA' then raise exception 'RESET_PREPARATION_CONFIRMATION_REQUIRED' using errcode='22023';end if;
 select * into intent from atlas_security.factory_reset_intents where request_id=p_request_id for update;
 if not found or intent.backup_digest is distinct from p_verified_backup_digest then raise exception 'RESET_INTENT_OR_BACKUP_MISMATCH' using errcode='22023';end if;
 perform atlas_private.factory_reset_prepare(intent.user_id,intent.request_id,intent.backup_digest,intent.expected_revision);
end $$;
revoke all on function atlas_private.factory_reset_prepare_from_intent(uuid,text,text) from public,anon,authenticated;
-- Once preparation begins the pending request cannot be cancelled by the intake
-- endpoint. Only administrative abort before bank revocation can unlock it.
create or replace function atlas_private.cancel_reset_intent(p_request_id uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare owner uuid:=auth.uid();
begin
 if owner is null or not exists(select 1 from atlas_security.app_access a where a.user_id=owner and a.active) then raise exception 'Access denied' using errcode='42501';end if;
 perform 1 from atlas_security.factory_reset_intents where user_id=owner and request_id=p_request_id for update;
 if found then
  if exists(select 1 from atlas_security.recovery_fences f where f.user_id=owner and f.fence_id is not null) then raise exception 'RESET_PREPARATION_ALREADY_STARTED' using errcode='42501';end if;
  delete from atlas_security.factory_reset_intents where user_id=owner and request_id=p_request_id;
 end if;
 return atlas_private.reset_intent_status();
end $$;
revoke all on function atlas_private.cancel_reset_intent(uuid) from public,anon,authenticated;
grant execute on function atlas_private.cancel_reset_intent(uuid) to authenticated;
