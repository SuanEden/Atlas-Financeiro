-- Execute within a transaction following draft SQL on staging only.

select set_config('nexo.owner1',gen_random_uuid()::text,true),set_config('nexo.owner2',gen_random_uuid()::text,true),set_config('nexo.category',gen_random_uuid()::text,true);
insert into auth.users(id) values(current_setting('nexo.owner1')::uuid),(current_setting('nexo.owner2')::uuid);
insert into atlas_security.app_access(user_id,active) values(current_setting('nexo.owner1')::uuid,true),(current_setting('nexo.owner2')::uuid,true);
update atlas_security.integration_control set writes_enabled=true where id;
select set_config('request.jwt.claim.sub',current_setting('nexo.owner1'),true);
set local role authenticated;
do $test$
declare owner uuid:=auth.uid(); cat uuid:=current_setting('nexo.category')::uuid; op uuid:=gen_random_uuid(); payload jsonb; res jsonb;
begin
 perform api.i3_apply(jsonb_build_object('protocolVersion',1,'operationId',op::text,'userId',owner::text,'baseRevision','0','kind','bootstrap','source',jsonb_build_object('ownerId',owner::text,'digest',repeat('a',64)),'data',jsonb_build_object('schemaVersion',4,'userId',owner::text,'accounts','[]'::jsonb,'categories',jsonb_build_array(jsonb_build_object('id',cat::text,'userId',owner::text,'name','Categoria sintetica','kind','expense')),'events','[]'::jsonb,'settlements','[]'::jsonb,'postings','[]'::jsonb,'accountReconciliations','[]'::jsonb,'entityLifecycles','[]'::jsonb),'coveredOperations','[]'::jsonb));
 payload:=jsonb_build_array(jsonb_build_object('description','pix para destinatario sintetico','categoryId',cat::text));
 op:=gen_random_uuid();res:=api.auxiliary_snapshot_append('category_patterns',0,op,payload);
 if res->>'revision'<>'1' or api.auxiliary_snapshot_list('category_patterns')->'payload' is distinct from payload then raise exception 'Read/write failure';end if;
 if api.auxiliary_snapshot_append('category_patterns',0,op,payload)->>'revision'<>'1' then raise exception 'Retry failure';end if;
 begin perform api.auxiliary_snapshot_append('category_patterns',0,gen_random_uuid(),payload);raise exception 'Stale revision accepted';exception when unique_violation then null;end;
 begin perform api.auxiliary_snapshot_append('category_patterns',1,gen_random_uuid(),payload||payload);raise exception 'Duplicate accepted';exception when unique_violation then null;end;
end $test$;
set constraints all immediate;
select set_config('request.jwt.claim.sub',current_setting('nexo.owner2'),true);
do $test$
declare payload jsonb:=jsonb_build_array(jsonb_build_object('description','pix para destinatario sintetico','categoryId',current_setting('nexo.category')));
begin
 if api.auxiliary_snapshot_list('category_patterns') is not null then raise exception 'Cross owner read';end if;
 begin perform api.auxiliary_snapshot_append('category_patterns',0,gen_random_uuid(),payload);raise exception 'Cross owner category accepted';exception when foreign_key_violation then null;end;
end $test$;
reset role;rollback;
select 'PASS: revision, read/write, retry, stale revision, duplicate key, owner isolation; rolled back' as result;
