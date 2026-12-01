-- ============================================================================
-- Ambo University Tourism Week Beauty Pageant Voting
-- Phase 6: Read-Only Database Security & Integrity Audit
--
-- Contains SELECT statements ONLY. Safe to run at any time in Supabase SQL Editor.
-- ============================================================================

-- 1. Every table in schema public with RLS enabled and forced status
select
  n.nspname as schema_name,
  c.relname as table_name,
  c.relrowsecurity as rls_enabled,
  c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
order by c.relname;

-- 2. Every RLS policy in schema public and storage.objects
select
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
from pg_policies
where schemaname = 'public'
   or (schemaname = 'storage' and tablename = 'objects')
order by schemaname, tablename, policyname;

-- 3. Table privileges granted to anon and authenticated on public tables
select
  table_schema,
  table_name,
  grantee,
  string_agg(privilege_type, ', ' order by privilege_type) as privileges
from information_schema.role_table_grants
where table_schema = 'public'
  and grantee in ('anon', 'authenticated', 'PUBLIC')
group by table_schema, table_name, grantee
order by table_name, grantee;

-- 4. Function EXECUTE privileges (anon, authenticated, PUBLIC), SECURITY DEFINER, and search_path
select
  p.proname as function_name,
  pg_get_function_identity_arguments(p.oid) as args,
  p.prosecdef as security_definer,
  p.proconfig as proconfig,
  has_function_privilege('anon', p.oid, 'EXECUTE') as anon_execute,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_execute,
  has_function_privilege('public', p.oid, 'EXECUTE') as public_execute
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.prokind = 'f'
order by p.proname;

-- 5. Storage bucket settings
select
  id,
  public,
  file_size_limit,
  allowed_mime_types
from storage.buckets
order by id;

-- 6. Tables published to supabase_realtime (should be empty for our public tables)
select
  pubname,
  schemaname,
  tablename
from pg_publication_tables
where pubname = 'supabase_realtime'
order by schemaname, tablename;

-- 7. Row counts and current voting_settings row
select 'contestants' as table_name, count(*)::bigint as row_count from public.contestants
union all
select 'votes' as table_name, count(*)::bigint as row_count from public.votes
union all
select 'admins' as table_name, count(*)::bigint as row_count from public.admins;

select
  id,
  voting_enabled,
  results_visible,
  voting_start_time,
  voting_end_time,
  updated_at
from public.voting_settings
order by id;

-- 8. Integrity checks (both queries must return zero rows)
-- 8a. Duplicate (voter_id, contestant_id) pairs in votes
select
  voter_id,
  contestant_id,
  count(*)::bigint as duplicate_count
from public.votes
group by voter_id, contestant_id
having count(*) > 1;

-- 8b. Orphan votes whose contestant no longer exists
select
  v.id as vote_id,
  v.contestant_id
from public.votes v
left join public.contestants c on c.id = v.contestant_id
where c.id is null;
