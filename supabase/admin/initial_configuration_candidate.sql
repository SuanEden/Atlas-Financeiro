CREATE OR REPLACE FUNCTION api.i4_seed_initial(p_generation uuid, p_seed jsonb, p_confirmation text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
declare owner uuid:=auth.uid(); head bigint; a jsonb; c jsonb; g jsonb; r jsonb; op uuid; entity uuid;
 parent uuid; category_ids jsonb:='{}'; pending jsonb; remaining jsonb; plan jsonb; goals jsonb:='[]'; recurrences jsonb:='[]';
 payload jsonb; row_data jsonb; k text; kind text; stamp text:=to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
 n_accounts integer; n_categories integer; n_goals integer; n_recurrences integer; result jsonb; prior_count integer;
begin
 perform atlas_private.require_factory_generation(p_generation,true);
 if p_confirmation is distinct from 'APLICAR CONFIGURACAO INICIAL' or p_seed is null or octet_length(p_seed::text)>1048576 then raise exception 'SEED_CONFIRMATION_REQUIRED' using errcode='22023';end if;
 perform atlas_private.assert_object(p_seed,array['accounts','categories','goals','recurrences','draftRecurrences'],array['accounts','categories','goals','recurrences','draftRecurrences']);
 foreach k in array array['accounts','categories','goals','recurrences','draftRecurrences'] loop
  if jsonb_typeof(p_seed->k) is distinct from 'array' or jsonb_array_length(p_seed->k)>200 then raise exception 'SEED_INVALID_COLLECTION' using errcode='22023';end if;
  if exists(select 1 from jsonb_array_elements(p_seed->k) x where jsonb_typeof(x) is distinct from 'object' or coalesce(x->>'key','') !~ '^[a-z0-9][a-z0-9/-]{0,159}$' or jsonb_typeof(x->'name') is distinct from 'string' or length(btrim(x->>'name')) not between 1 and 120) then raise exception 'SEED_INVALID_ROW' using errcode='22023';end if;
  if (select count(distinct x->>'key') from jsonb_array_elements(p_seed->k) x)<>jsonb_array_length(p_seed->k) then raise exception 'SEED_DUPLICATE_KEY' using errcode='22023';end if;
 end loop;
 n_accounts:=jsonb_array_length(p_seed->'accounts');n_categories:=jsonb_array_length(p_seed->'categories');n_goals:=jsonb_array_length(p_seed->'goals');n_recurrences:=jsonb_array_length(p_seed->'recurrences')+jsonb_array_length(p_seed->'draftRecurrences');
 if n_accounts+n_categories=0 or n_accounts+n_categories>250 or n_recurrences>200 then raise exception 'SEED_SIZE_INVALID' using errcode='22023';end if;
 if (select count(distinct lower(btrim(x->>'name'))) from jsonb_array_elements(p_seed->'accounts') x)<>n_accounts or exists(select 1 from jsonb_array_elements(p_seed->'categories') x group by x->>'parentKey',lower(btrim(x->>'name')),x->>'kind' having count(*)>1) then raise exception 'SEED_DUPLICATE_NAME' using errcode='22023';end if;
 if (select count(distinct x->>'key') from jsonb_array_elements((p_seed->'recurrences')||(p_seed->'draftRecurrences')) x)<>n_recurrences then raise exception 'SEED_DUPLICATE_RECURRENCE' using errcode='22023';end if;
 select revision into head from atlas_private.sync_heads where user_id=owner for update;
 if head is distinct from 1::bigint or not exists(select 1 from atlas_private.operation_receipts where user_id=owner and operation_id=p_generation and revision=1)
 or exists(select 1 from atlas_private.accounts where user_id=owner) or exists(select 1 from atlas_private.categories where user_id=owner)
 or exists(select 1 from atlas_private.financial_events where user_id=owner) or exists(select 1 from atlas_private.account_reconciliations where user_id=owner)
 or exists(select 1 from atlas_private.liability_entries where user_id=owner) or exists(select 1 from atlas_private.budget_revisions where user_id=owner)
 or exists(select 1 from atlas_private.auxiliary_snapshots where user_id=owner) or exists(select 1 from atlas_private.bank_reconciliation_entries where user_id=owner)
 or (api.i4_planning_read(p_generation)->>'revision') is distinct from '0' or jsonb_array_length(api.i4_bank_connections(p_generation))<>0 then raise exception 'SEED_REQUIRES_UNUSED_GENERATION' using errcode='22023';end if;
 for a in select value from jsonb_array_elements(p_seed->'accounts') loop
  if a->'openingBalanceCents' is distinct from 'null'::jsonb or coalesce(a->>'kind','') not in ('checking','savings','cash','digital','transport','investment','other') or coalesce(a->>'availability','') not in ('free','reserved','restricted') or (a->>'kind'='transport' and a->>'availability'<>'restricted') then raise exception 'SEED_ACCOUNT_INVALID' using errcode='22023';end if;
  entity:=gen_random_uuid();op:=gen_random_uuid();
  row_data:=jsonb_build_object('id',entity,'userId',owner,'name',btrim(a->>'name'),'kind',a->>'kind','availability',a->>'availability');
  payload:=jsonb_build_object('schemaVersion',1,'userId',owner,'accounts',jsonb_build_array(row_data));
  perform api.i4_apply(p_generation,jsonb_build_object('protocolVersion',1,'operationId',op,'userId',owner,'baseRevision',head::text,'kind','create_account','operation',jsonb_build_object('id',op,'userId',owner,'kind','create_account','createdAt',stamp,'payload',payload)));
  head:=head+1;
 end loop;
 pending:=p_seed->'categories';
 while jsonb_array_length(pending)>0 loop
  prior_count:=jsonb_array_length(pending);remaining:='[]';
  for c in select value from jsonb_array_elements(pending) loop
   if coalesce(c->>'kind','') not in ('expense','income','both') or not c?'parentKey' or jsonb_typeof(c->'parentKey') not in ('null','string') then raise exception 'SEED_CATEGORY_INVALID' using errcode='22023';end if;
   if c->>'parentKey' is not null and not category_ids?(c->>'parentKey') then remaining:=remaining||jsonb_build_array(c);continue;end if;
   parent:=(category_ids->>(c->>'parentKey'))::uuid;
   if parent is not null and not exists(select 1 from atlas_private.categories x where x.user_id=owner and x.id=parent and x.kind in ('both',c->>'kind')) then raise exception 'SEED_CATEGORY_PARENT_INVALID' using errcode='22023';end if;
   entity:=gen_random_uuid();op:=gen_random_uuid();category_ids:=category_ids||jsonb_build_object(c->>'key',entity);
   row_data:=jsonb_strip_nulls(jsonb_build_object('id',entity,'userId',owner,'name',btrim(c->>'name'),'kind',c->>'kind','parentId',parent));
   payload:=jsonb_build_object('schemaVersion',1,'userId',owner,'categories',jsonb_build_array(row_data));
   perform api.i4_apply(p_generation,jsonb_build_object('protocolVersion',1,'operationId',op,'userId',owner,'baseRevision',head::text,'kind','create_category','operation',jsonb_build_object('id',op,'userId',owner,'kind','create_category','createdAt',stamp,'payload',payload)));
   head:=head+1;
  end loop;
  if jsonb_array_length(remaining)>=prior_count then raise exception 'SEED_CATEGORY_CYCLE_OR_MISSING_PARENT' using errcode='22023';end if;
  pending:=remaining;
 end loop;
 for g in select value from jsonb_array_elements(p_seed->'goals') loop
  if coalesce(g->>'status','') not in ('active','paused') or coalesce(g->>'priority','') not in ('high','medium','low','unset') or g->'deadline' is distinct from 'null'::jsonb or g->'accumulatedCents' is distinct from 'null'::jsonb or g->'allocations' is distinct from '[]'::jsonb or g->'automaticContributionCents' is distinct from '0'::jsonb or not g?'targetCents' or (g->'targetCents'<>'null'::jsonb and (jsonb_typeof(g->'targetCents') is distinct from 'number' or coalesce(g->>'targetCents','') !~ '^[1-9][0-9]{0,10}$')) then raise exception 'SEED_GOAL_INVALID' using errcode='22023';end if;
  goals:=goals||jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'name',btrim(g->>'name'),'targetCents',g->'targetCents','deadline',null,'priority',g->>'priority','status',g->>'status','allocations','[]'::jsonb));
 end loop;
 for r in select value from jsonb_array_elements((p_seed->'recurrences')||(p_seed->'draftRecurrences')) loop
  kind:=r->>'status';entity:=(category_ids->>(r->>'categoryKey'))::uuid;
  if coalesce(kind,'') not in ('active','draft') or coalesce(r->>'frequency','')<>'monthly' or r->'dueDay' is distinct from 'null'::jsonb or entity is null or not exists(select 1 from atlas_private.categories x where x.user_id=owner and x.id=entity and x.kind in ('expense','both')) or (r->>'necessity' is not null and r->>'necessity' not in ('essential','important','optional')) then raise exception 'SEED_RECURRENCE_INVALID' using errcode='22023';end if;
  if kind='active' and (r->>'direction' is distinct from 'expense' or r->'createLedgerEvents' is distinct from 'false'::jsonb or r->'accountKey' is distinct from 'null'::jsonb or r->'startMonth' is distinct from 'null'::jsonb or jsonb_typeof(r->'amountCents') is distinct from 'number' or coalesce(r->>'amountCents','') !~ '^[1-9][0-9]{0,10}$') then raise exception 'SEED_RECURRENCE_AMOUNT_INVALID' using errcode='22023';end if;
  if kind='draft' and r->'amountCents' is distinct from 'null'::jsonb then raise exception 'SEED_DRAFT_INVALID' using errcode='22023';end if;
  recurrences:=recurrences||jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'name',btrim(r->>'name'),'direction','expense','cents',r->'amountCents','frequency','monthly','customIntervalDays',null,'dueDay',null,'necessity',case when kind='active' then r->>'necessity' else null end,'status',kind,'categoryId',entity,'shared',false));
 end loop;
 plan:=jsonb_build_object('schemaVersion',1,'ownerId',owner,'revision',1,'goals',goals,'recurrences',recurrences,'obligations','[]'::jsonb,'shared','[]'::jsonb,'rules','[]'::jsonb,'accountPreferences','[]'::jsonb,'eventNecessities','[]'::jsonb);
 result:=api.i4_planning_compare_swap(p_generation,0,plan);
 if result->'applied' is distinct from 'true'::jsonb or result->'document' is distinct from plan then raise exception 'SEED_PLANNING_CONFLICT';end if;
 if (select count(*) from atlas_private.accounts where user_id=owner)<>n_accounts or (select count(*) from atlas_private.categories where user_id=owner)<>n_categories or exists(select 1 from atlas_private.financial_events where user_id=owner) or exists(select 1 from atlas_private.account_reconciliations where user_id=owner) then raise exception 'SEED_POSTCONDITION_FAILED';end if;
 return jsonb_build_object('accounts',n_accounts,'categories',n_categories,'goals',n_goals,'recurrences',n_recurrences,'events',0,'revision',head::text);
end $function$
;
revoke all on function api.i4_seed_initial(uuid,jsonb,text) from public,anon,authenticated;
grant execute on function api.i4_seed_initial(uuid,jsonb,text) to authenticated;
