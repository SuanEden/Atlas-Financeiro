-- Avisos de vencimento com o app fechado. Guarda só o endereço de envio do aparelho e datas:
-- nenhum nome, valor, banco ou alteração em tabelas financeiras.
-- NÃO aplicar no Supabase sem autorização específica.
begin;

create table atlas_private.push_devices (
  endpoint text primary key check (length(endpoint) <= 1000 and endpoint ~
    '^https://(fcm\.googleapis\.com|[a-z0-9.-]+\.push\.services\.mozilla\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/'),
  owner_id uuid not null references auth.users(id) on delete cascade,
  dates date[] not null check (cardinality(dates) <= 120),
  last_sent date,
  updated_at timestamptz not null default now()
);
alter table atlas_private.push_devices enable row level security;
revoke all on atlas_private.push_devices from public, anon, authenticated;
-- mesma trava de recuperação das demais tabelas com dono
create trigger a00_recovery_write_fence before insert or update or delete on atlas_private.push_devices
  for each row execute function atlas_private.guard_recovery_fence('owner_id');

create function api.atlas_push_save(p_endpoint text, p_dates date[])
returns void language plpgsql security definer set search_path=pg_catalog as $$
declare v_owner uuid := auth.uid();
begin
  if v_owner is null or not exists (select 1 from atlas_security.app_access a where a.user_id=v_owner and a.active)
    then raise exception 'Access denied'; end if;
  insert into atlas_private.push_devices(endpoint,owner_id,dates) values (p_endpoint,v_owner,p_dates)
    on conflict (endpoint) do update set owner_id=v_owner, dates=excluded.dates, updated_at=now();
  if (select count(*) from atlas_private.push_devices where owner_id=v_owner) > 10
    then raise exception 'Too many devices'; end if;
end $$;

create function api.atlas_push_remove(p_endpoint text)
returns void language sql security definer set search_path=pg_catalog as $$
  delete from atlas_private.push_devices where endpoint=p_endpoint and owner_id=auth.uid();
$$;

-- Somente a função agendada (service_role): aparelhos com vencimento hoje ou amanhã, ainda não avisados hoje.
create function api.atlas_push_due(p_today date)
returns setof text language sql security definer set search_path=pg_catalog as $$
  select d.endpoint from atlas_private.push_devices d
  join atlas_security.app_access a on a.user_id=d.owner_id and a.active
  where d.dates && array[p_today, p_today+1] and d.last_sent is distinct from p_today;
$$;

create function api.atlas_push_mark(p_endpoint text, p_today date, p_gone boolean)
returns void language plpgsql security definer set search_path=pg_catalog as $$
begin
  if p_gone then delete from atlas_private.push_devices where endpoint=p_endpoint;
  else update atlas_private.push_devices set last_sent=p_today where endpoint=p_endpoint; end if;
end $$;

revoke all on function api.atlas_push_save(text,date[]), api.atlas_push_remove(text),
  api.atlas_push_due(date), api.atlas_push_mark(text,date,boolean) from public, anon, authenticated;
grant execute on function api.atlas_push_save(text,date[]), api.atlas_push_remove(text) to authenticated;
grant usage on schema api to service_role;
grant execute on function api.atlas_push_due(date), api.atlas_push_mark(text,date,boolean) to service_role;
commit;
