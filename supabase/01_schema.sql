-- ============================================================================
-- Ambo University Tourism Week Beauty Pageant Voting
-- Phase 2: Database Schema, Security Functions, RLS, Privileges, and Storage
--
-- Idempotent script: safe to run multiple times in Supabase SQL Editor.
-- Does NOT modify auth schema or require service_role keys.
-- ============================================================================

-- ============================================================================
-- 1. TABLES
-- ============================================================================

-- Contestants eligible for public voting
create table if not exists public.contestants (
  id uuid primary key default gen_random_uuid(),
  -- category: 'male' or 'female'. Contestant numbers restart from 1 within each category.
  category text not null default 'male',
  contestant_number integer not null,
  name text not null,
  description text,
  profile_image text,
  created_at timestamptz not null default now(),
  constraint contestants_number_positive check (contestant_number > 0),
  constraint contestants_category_check check (category in ('male', 'female')),
  constraint contestants_category_number_key unique (category, contestant_number),
  constraint contestants_name_length check (char_length(trim(name)) between 1 and 100),
  constraint contestants_description_length check (description is null or char_length(description) <= 500)
);

-- Individual cast votes (never directly readable/writable by client roles)
create table if not exists public.votes (
  id bigint generated always as identity primary key,
  voter_id uuid not null references auth.users(id) on delete cascade,
  contestant_id uuid not null references public.contestants(id) on delete cascade,
  created_at timestamptz not null default now(),
  -- Core security invariant: at most one vote per (voter, contestant) pair
  constraint votes_one_per_contestant unique (voter_id, contestant_id)
);

create index if not exists idx_votes_contestant_id
  on public.votes (contestant_id);

-- Singleton configuration table (exactly one row with id = 1)
create table if not exists public.voting_settings (
  id smallint primary key default 1,
  voting_enabled boolean not null default false,
  results_visible boolean not null default false,
  voting_start_time timestamptz null,
  voting_end_time timestamptz null,
  updated_at timestamptz not null default now(),
  constraint voting_settings_singleton check (id = 1),
  constraint voting_settings_valid_window check (
    voting_start_time is null
    or voting_end_time is null
    or voting_end_time > voting_start_time
  )
);

-- Seed the singleton row safely (voting closed, results hidden)
insert into public.voting_settings (id)
values (1)
on conflict (id) do nothing;

-- Trigger function to automatically maintain updated_at on voting_settings
create or replace function public.handle_voting_settings_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

drop trigger if exists set_voting_settings_updated_at on public.voting_settings;
create trigger set_voting_settings_updated_at
  before update on public.voting_settings
  for each row
  execute function public.handle_voting_settings_updated_at();

-- Authorized event administrators (managed via SQL Editor, never by client roles)
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 2. HELPER FUNCTIONS
-- ============================================================================

-- Checks whether the current authenticated user is listed in public.admins.
-- SECURITY DEFINER allows reading public.admins while keeping the table locked
-- down from direct client queries.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and exists (
      select 1
      from public.admins a
      where a.user_id = auth.uid()
    );
$$;

-- Checks whether public voting is currently open based on the enabled flag and
-- optional [voting_start_time, voting_end_time) window.
create or replace function public.is_voting_open()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.voting_settings vs
    where vs.id = 1
      and vs.voting_enabled = true
      and (vs.voting_start_time is null or pg_catalog.now() >= vs.voting_start_time)
      and (vs.voting_end_time is null or pg_catalog.now() < vs.voting_end_time)
  );
$$;

-- ============================================================================
-- 3. VOTING FUNCTIONS (THE ONLY WAY TO CREATE OR READ USER VOTES)
-- ============================================================================

-- Casts a single vote for the given contestant on behalf of the signed-in user.
-- Returns {"status": "..."} and never throws for expected business outcomes:
--   not_authenticated | not_allowed | voting_closed | contestant_not_found |
--   voted | already_voted
create or replace function public.cast_vote(p_contestant_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_jwt jsonb;
  v_inserted_count integer := 0;
begin
  -- 1. Must be signed in
  v_user_id := auth.uid();
  if v_user_id is null then
    return jsonb_build_object('status', 'not_authenticated');
  end if;

  -- 2. Must be a non-anonymous Google OAuth user
  v_jwt := auth.jwt();
  if v_jwt is null
     or (v_jwt ->> 'is_anonymous') = 'true'
     or (v_jwt -> 'app_metadata' ->> 'provider') is distinct from 'google' then
    return jsonb_build_object('status', 'not_allowed');
  end if;

  -- 3. Voting must be enabled and inside any configured time window
  if not public.is_voting_open() then
    return jsonb_build_object('status', 'voting_closed');
  end if;

  -- 4. Contestant must exist
  if p_contestant_id is null
     or not exists (
       select 1
       from public.contestants c
       where c.id = p_contestant_id
     ) then
    return jsonb_build_object('status', 'contestant_not_found');
  end if;

  -- 5. Insert vote atomically using ON CONFLICT DO NOTHING.
  -- A failed insert caused by a duplicate (voter_id, contestant_id) pair must NOT
  -- throw an exception so simultaneous double-taps or concurrent requests resolve
  -- cleanly to {"status": "already_voted"} without aborting or leaking DB errors.
  begin
    insert into public.votes (voter_id, contestant_id)
    values (v_user_id, p_contestant_id)
    on conflict (voter_id, contestant_id) do nothing;

    get diagnostics v_inserted_count = row_count;
  exception
    when foreign_key_violation then
      -- Handles the rare race where an admin deletes the contestant mid-request
      return jsonb_build_object('status', 'contestant_not_found');
  end;

  if v_inserted_count = 1 then
    return jsonb_build_object('status', 'voted');
  end if;

  return jsonb_build_object('status', 'already_voted');
end;
$$;

-- Returns an array of contestant UUIDs that the current user has voted for.
-- Never returns votes belonging to any other user.
create or replace function public.get_my_votes()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select array_agg(v.contestant_id order by v.created_at asc)
      from public.votes v
      where auth.uid() is not null
        and v.voter_id = auth.uid()
    ),
    '{}'::uuid[]
  );
$$;

-- ============================================================================
-- 4. RESULTS AND ADMIN FUNCTIONS
-- ============================================================================

-- Returns aggregated vote counts and rankings for all contestants without
-- exposing voter identities. Public callers may read results only when
-- voting_settings.results_visible is true; admins may always read results.
-- Rank is computed PER CATEGORY so Men No. 1 and Women No. 1 each have rank 1.
--
-- DROP FUNCTION first: required when upgrading from the old return type
-- (which lacked the category column). CREATE OR REPLACE cannot change
-- the return type of an existing function (Postgres error 42P13).
drop function if exists public.get_results();
create or replace function public.get_results()
returns table (
  contestant_id     uuid,
  category          text,
  contestant_number integer,
  name              text,
  profile_image     text,
  vote_count        bigint,
  rank              bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_results_visible boolean;
begin
  select vs.results_visible
  into v_results_visible
  from public.voting_settings vs
  where vs.id = 1;

  if not public.is_admin() and coalesce(v_results_visible, false) = false then
    raise exception 'RESULTS_HIDDEN'
      using errcode = 'P0001',
            detail = 'Results are currently hidden by the administrator.';
  end if;

  return query
  with vote_totals as (
    select
      c.id                as c_id,
      c.category          as c_category,
      c.contestant_number as c_number,
      c.name              as c_name,
      c.profile_image     as c_image,
      count(v.id)::bigint as total_votes
    from public.contestants c
    left join public.votes v on v.contestant_id = c.id
    group by c.id, c.category, c.contestant_number, c.name, c.profile_image
  )
  select
    vt.c_id,
    vt.c_category,
    vt.c_number,
    vt.c_name,
    vt.c_image,
    vt.total_votes,
    rank() over (
      partition by vt.c_category
      order by vt.total_votes desc
    ) as rnk
  from vote_totals vt
  order by vt.c_category, rnk, vt.c_number;
end;
$$;

-- Returns summary counts for the admin dashboard. Admin-only.
create or replace function public.get_admin_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_total_votes bigint;
  v_unique_voters bigint;
  v_contestants bigint;
begin
  if not public.is_admin() then
    raise exception 'NOT_ADMIN' using errcode = 'P0001';
  end if;

  select count(*)::bigint, count(distinct voter_id)::bigint
  into v_total_votes, v_unique_voters
  from public.votes;

  select count(*)::bigint
  into v_contestants
  from public.contestants;

  return jsonb_build_object(
    'total_votes', v_total_votes,
    'unique_voters', v_unique_voters,
    'contestants', v_contestants
  );
end;
$$;

-- Clears all votes while preserving contestants and settings. Admin-only and
-- requires exact confirmation string 'RESET'.
create or replace function public.reset_votes(p_confirmation text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted_count bigint;
begin
  if not public.is_admin() then
    raise exception 'NOT_ADMIN' using errcode = 'P0001';
  end if;

  if p_confirmation is distinct from 'RESET' then
    raise exception 'CONFIRMATION_REQUIRED' using errcode = 'P0001';
  end if;

  delete from public.votes where true;
  get diagnostics v_deleted_count = row_count;

  return v_deleted_count;
end;
$$;

-- ============================================================================
-- 5. ROW LEVEL SECURITY AND PRIVILEGES
-- ============================================================================

-- Enable RLS on all four tables
alter table public.contestants enable row level security;
alter table public.votes enable row level security;
alter table public.voting_settings enable row level security;
alter table public.admins enable row level security;

-- Reset and apply explicit table privileges
revoke all on public.contestants from public, anon, authenticated;
grant select on public.contestants to anon, authenticated;
grant insert, update, delete on public.contestants to authenticated;

revoke all on public.voting_settings from public, anon, authenticated;
grant select on public.voting_settings to anon, authenticated;
grant update on public.voting_settings to authenticated;

-- Votes and admins are completely inaccessible to client roles directly
revoke all on public.votes from public, anon, authenticated;
revoke all on public.admins from public, anon, authenticated;

-- Contestants policies: public read, admin write
drop policy if exists "contestants_select_public" on public.contestants;
create policy "contestants_select_public"
  on public.contestants
  for select
  to anon, authenticated
  using (true);

drop policy if exists "contestants_insert_admin" on public.contestants;
create policy "contestants_insert_admin"
  on public.contestants
  for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "contestants_update_admin" on public.contestants;
create policy "contestants_update_admin"
  on public.contestants
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "contestants_delete_admin" on public.contestants;
create policy "contestants_delete_admin"
  on public.contestants
  for delete
  to authenticated
  using (public.is_admin());

-- Voting settings policies: public read, admin update only (no insert/delete)
drop policy if exists "voting_settings_select_public" on public.voting_settings;
create policy "voting_settings_select_public"
  on public.voting_settings
  for select
  to anon, authenticated
  using (true);

drop policy if exists "voting_settings_update_admin" on public.voting_settings;
create policy "voting_settings_update_admin"
  on public.voting_settings
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- No policies on public.votes (default-deny + revoked privileges)
-- No policies on public.admins (default-deny + revoked privileges)

-- Function execution privileges (revoke default PUBLIC grant first)
revoke all on function public.handle_voting_settings_updated_at() from public, anon, authenticated;

revoke all on function public.is_admin() from public, anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;

revoke all on function public.is_voting_open() from public, anon, authenticated;
grant execute on function public.is_voting_open() to anon, authenticated;

revoke all on function public.cast_vote(uuid) from public, anon, authenticated;
grant execute on function public.cast_vote(uuid) to authenticated;

revoke all on function public.get_my_votes() from public, anon, authenticated;
grant execute on function public.get_my_votes() to authenticated;

revoke all on function public.get_results() from public, anon, authenticated;
grant execute on function public.get_results() to anon, authenticated;

revoke all on function public.get_admin_stats() from public, anon, authenticated;
grant execute on function public.get_admin_stats() to authenticated;

revoke all on function public.reset_votes(text) from public, anon, authenticated;
grant execute on function public.reset_votes(text) to authenticated;

-- ============================================================================
-- 6. STORAGE BUCKET AND OBJECT POLICIES (CONTESTANT PHOTOS)
-- ============================================================================

-- Public bucket capped at 2 MB per file, restricted to JPEG, PNG, and WebP
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'contestant-photos',
  'contestant-photos',
  true,
  2097152,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- NOTE FOR SUPABASE DASHBOARD FALLBACK:
-- If running the storage.objects policies below returns "must be owner of table objects",
-- create the exact same 4 policies in the Supabase Dashboard under:
--   Storage -> Policies -> contestant-photos -> New policy -> For full customization:
--   1. SELECT (anon, authenticated): bucket_id = 'contestant-photos'
--   2. INSERT (authenticated):       bucket_id = 'contestant-photos' AND public.is_admin()
--   3. UPDATE (authenticated):       bucket_id = 'contestant-photos' AND public.is_admin()
--   4. DELETE (authenticated):       bucket_id = 'contestant-photos' AND public.is_admin()

drop policy if exists "contestant_photos_select_public" on storage.objects;
create policy "contestant_photos_select_public"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'contestant-photos');

drop policy if exists "contestant_photos_insert_admin" on storage.objects;
create policy "contestant_photos_insert_admin"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'contestant-photos' and public.is_admin());

drop policy if exists "contestant_photos_update_admin" on storage.objects;
create policy "contestant_photos_update_admin"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'contestant-photos' and public.is_admin())
  with check (bucket_id = 'contestant-photos' and public.is_admin());

drop policy if exists "contestant_photos_delete_admin" on storage.objects;
create policy "contestant_photos_delete_admin"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'contestant-photos' and public.is_admin());
