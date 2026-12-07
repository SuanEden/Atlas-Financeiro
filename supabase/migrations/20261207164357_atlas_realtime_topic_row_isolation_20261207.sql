-- Reconcile the explicit staging migration 20261207164357.
-- Check the row's topic as well as the authorized subscription topic.
do $atlas$
begin
 if exists(select 1 from pg_catalog.pg_policies where schemaname='realtime' and tablename='messages' and policyname='atlas_private_revision_listener') then
  execute $policy$
   alter policy atlas_private_revision_listener on realtime.messages to authenticated using (
    extension='broadcast' and (select realtime.topic())='atlas:revision:'||(select auth.uid())::text
    and topic='atlas:revision:'||(select auth.uid())::text
   )
  $policy$;
 end if;
end;
$atlas$;
