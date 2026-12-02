create table atlas_private.budget_revisions (
 user_id uuid not null,
 id uuid not null,
 category_id uuid not null,
 month date not null check (extract(day from month)=1 and month between date '1900-01-01' and date '9999-12-01'),
 limit_cents bigint check (limit_cents between 1 and 99999999999),
 recorded_at timestamptz not null default clock_timestamp(),
 primary key(user_id,id),
 foreign key(user_id,category_id) references atlas_private.categories(user_id,id)
);
create index budget_revision_lookup on atlas_private.budget_revisions(user_id,category_id,month,recorded_at desc,id desc);
alter table atlas_private.budget_revisions enable row level security;
alter table atlas_private.budget_revisions force row level security;
revoke all on atlas_private.budget_revisions from public,anon,authenticated;
grant select on atlas_private.budget_revisions to authenticated;
grant insert(user_id,id,category_id,month,limit_cents) on atlas_private.budget_revisions to authenticated;
create policy budget_owner_read on atlas_private.budget_revisions for select to authenticated using (
 user_id=(select auth.uid()) and exists(select 1 from atlas_security.app_access a where a.user_id=(select auth.uid()) and a.active)
);
create policy budget_owner_insert on atlas_private.budget_revisions for insert to authenticated with check (
 user_id=(select auth.uid()) and exists(select 1 from atlas_security.app_access a where a.user_id=(select auth.uid()) and a.active)
 and exists(select 1 from atlas_security.integration_control c where c.id and c.writes_enabled)
 and exists(select 1 from atlas_private.categories c where c.user_id=(select auth.uid()) and c.id=category_id and c.kind in ('expense','both'))
);
create function api.budget_list() returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
begin
 perform api.i3_readiness();
 return coalesce((select jsonb_agg(jsonb_build_object('id',id,'categoryId',category_id,'month',to_char(month,'YYYY-MM'),'limitCents',limit_cents::text,'recordedAt',recorded_at) order by recorded_at,id) from atlas_private.budget_revisions where user_id=auth.uid()),'[]'::jsonb);
end $$;
create function api.budget_append(p_id uuid,p_category_id uuid,p_month date,p_limit_cents bigint,p_previous_id uuid) returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare uid uuid:=auth.uid(); prior uuid; existing atlas_private.budget_revisions%rowtype;
begin
 if not (api.i3_readiness()->>'financialWritesEnabled')::boolean then raise exception 'Write disabled' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text||':'||p_category_id::text||':'||p_month::text,0));
 select * into existing from atlas_private.budget_revisions where user_id=uid and id=p_id;
 if found then
  if existing.category_id<>p_category_id or existing.month<>p_month or existing.limit_cents is distinct from p_limit_cents then raise exception 'Operation reused' using errcode='22023';end if;
  return api.budget_list();
 end if;
 select id into prior from atlas_private.budget_revisions where user_id=uid and category_id=p_category_id and month=p_month order by recorded_at desc,id desc limit 1;
 if prior is distinct from p_previous_id then raise exception 'Budget changed in another device' using errcode='23505';end if;
 insert into atlas_private.budget_revisions(user_id,id,category_id,month,limit_cents) values(uid,p_id,p_category_id,p_month,p_limit_cents);
 return api.budget_list();
end $$;
revoke all on function api.budget_list() from public,anon,authenticated;
revoke all on function api.budget_append(uuid,uuid,date,bigint,uuid) from public,anon,authenticated;
grant execute on function api.budget_list() to authenticated;
grant execute on function api.budget_append(uuid,uuid,date,bigint,uuid) to authenticated;;
