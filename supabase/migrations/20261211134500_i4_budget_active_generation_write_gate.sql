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
