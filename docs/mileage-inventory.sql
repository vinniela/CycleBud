-- Read-only catalog inspection. Run against the backend identified for the candidate.
-- No rider records or coordinates are read. No migrations are applied.
select current_database() as database_name,
       to_regclass('public.bike_activity_metrics') as expected_summary;
select schemaname, viewname, definition from pg_views
where schemaname='public' and viewname='bike_activity_metrics';
select schemaname, matviewname, definition from pg_matviews
where schemaname='public' and matviewname='bike_activity_metrics';
select n.nspname, c.relname, t.tgname, pg_get_triggerdef(t.oid) as definition,
       t.tgfoid::regprocedure as handler
from pg_trigger t join pg_class c on c.oid=t.tgrelid
join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relname in ('rides','bikes') and not t.tgisinternal;
select indexname,indexdef from pg_indexes
where schemaname='public' and tablename='rides';
