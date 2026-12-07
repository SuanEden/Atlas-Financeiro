-- STAGING ONLY. Do not apply this file to production or via a generic db push.
-- Dedicated existing Supabase publication must be empty or already match this exact scope.
-- No DELETE/TRUNCATE publication: hosted Realtime cannot apply RLS to DELETE.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
do $atlas$
declare publication_count integer; member_count integer; safe_existing boolean;
begin
 select count(*) into publication_count from pg_publication where pubname='supabase_realtime' and not puballtables;
 if publication_count<>1 then raise exception 'Unexpected realtime publication';end if;
 if not exists(select 1 from pg_class where oid='atlas_private.sync_heads'::regclass and relrowsecurity)
 or has_table_privilege('anon','atlas_private.sync_heads','SELECT')
 or not has_table_privilege('authenticated','atlas_private.sync_heads','SELECT')
 or (select count(*) from pg_attribute where attrelid='atlas_private.sync_heads'::regclass and attnum>0 and not attisdropped)<>2
 or not exists(select 1 from pg_attribute where attrelid='atlas_private.sync_heads'::regclass and attname='user_id' and atttypid='uuid'::regtype and not attisdropped)
 or not exists(select 1 from pg_attribute where attrelid='atlas_private.sync_heads'::regclass and attname='revision' and atttypid='bigint'::regtype and not attisdropped)
 or not exists(select 1 from pg_policies where schemaname='atlas_private' and tablename='sync_heads' and policyname='active_owner_read' and cmd='SELECT' and roles='{authenticated}' and qual like '%auth.uid()%')
 or exists(select 1 from pg_policies where schemaname='atlas_private' and tablename='sync_heads' and cmd in ('ALL','SELECT') and policyname<>'active_owner_read') then
  raise exception 'Unexpected sync head authorization';
 end if;
 select count(*) into member_count from pg_publication_tables where pubname='supabase_realtime';
 select exists(select 1 from pg_publication p where p.pubname='supabase_realtime' and p.pubinsert and p.pubupdate and not p.pubdelete and not p.pubtruncate)
 and exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='atlas_private' and tablename='sync_heads') into safe_existing;
 if member_count=1 and safe_existing then return;end if;
 if member_count<>0 then raise exception 'Publication has other members; refusing change';end if;
 execute 'alter publication supabase_realtime set (publish = ''insert, update'')';
 execute 'alter publication supabase_realtime add table atlas_private.sync_heads';
end $atlas$;
commit;
