-- ============================================================================
-- Ambo University Tourism Week Beauty Pageant Voting
-- Phase 6b: Categories Apply — ATOMIC MIGRATION
--
-- PURPOSE: Add the category column to public.contestants, renumber contestants
-- per category, and replace get_results() with a category-aware version.
--
-- HOW TO USE:
--   1. Run 06a_categories_preview.sql first and verify every row is correct.
--   2. Set i_checked_the_preview to TRUE below.
--   3. Run this entire script. It is one atomic transaction: it either fully
--      succeeds or rolls back with no changes.
--   4. The SELECT at the end (outside BEGIN/COMMIT) confirms the final state.
--
-- IDEMPOTENCY: If the migration was already applied (category column exists,
-- no NULL categories, unique constraint exists) this script prints a notice
-- and exits without making any changes.
-- ============================================================================

do $$
begin
  -- !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
  -- SAFETY FLAG — set to TRUE only after you have run 06a and verified the
  -- classification list matches reality.
  -- !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
  declare
    i_checked_the_preview boolean := true;

    -- !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
    -- VERIFY THIS LIST — same list as in 06a_categories_preview.sql.
    -- Numbers NOT in this array become MEN.
    -- Current numbers 5 and 7 are UNDECIDED and must be placed by the owner.
    -- !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
    women_numbers integer[] := array[8,9,10,11,12,13,14];
  begin
    if not i_checked_the_preview then
      raise exception
        'Run 06a first, verify the list, then set i_checked_the_preview to true'
        using errcode = 'P0001';
    end if;
  end;
end $$;

begin;

do $$
declare
  -- !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
  -- VERIFY THIS LIST — must match the list in the safety-flag block above.
  -- !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
  women_numbers integer[] := array[8,9,10,11,12,13,14];

  v_col_exists        boolean;
  v_null_cats         bigint;
  v_constraint_exists boolean;
  v_old_constraint    text;
begin

  -- -------------------------------------------------------------------------
  -- IDEMPOTENCY CHECK
  -- If category column exists AND no row has a null category AND the new
  -- unique constraint exists → migration already applied; do nothing.
  -- -------------------------------------------------------------------------
  select exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name   = 'contestants'
      and column_name  = 'category'
  ) into v_col_exists;

  if v_col_exists then
    select count(*) into v_null_cats
    from public.contestants
    where category is null;

    select exists (
      select 1
      from pg_constraint c
      join pg_class t on t.oid = c.conrelid
      join pg_namespace n on n.oid = t.relnamespace
      where n.nspname = 'public'
        and t.relname = 'contestants'
        and c.conname = 'contestants_category_number_key'
    ) into v_constraint_exists;

    if v_null_cats = 0 and v_constraint_exists then
      raise notice 'Migration already applied — column, data and constraint are in place. No changes made.';
      return;
    end if;
  end if;

  -- -------------------------------------------------------------------------
  -- STEP 1: Add category column (nullable for now so we can populate it)
  -- -------------------------------------------------------------------------
  if not v_col_exists then
    alter table public.contestants add column category text;
    raise notice 'Step 1: Added nullable category column.';
  else
    raise notice 'Step 1: category column already exists, skipping ADD COLUMN.';
  end if;

  -- -------------------------------------------------------------------------
  -- STEP 2: Drop the OLD unique constraint on contestant_number alone.
  -- We look it up dynamically so we do not assume its name.
  -- -------------------------------------------------------------------------
  select c.conname into v_old_constraint
  from pg_constraint c
  join pg_class t     on t.oid = c.conrelid
  join pg_namespace n on n.oid = t.relnamespace
  join pg_attribute a on a.attrelid = t.oid and a.attnum = any(c.conkey)
  where n.nspname = 'public'
    and t.relname = 'contestants'
    and c.contype = 'u'                     -- unique constraint
    and array_length(c.conkey, 1) = 1       -- exactly one column
    and a.attname = 'contestant_number'     -- that column is contestant_number
  limit 1;

  if v_old_constraint is not null then
    execute format('alter table public.contestants drop constraint %I', v_old_constraint);
    raise notice 'Step 2: Dropped old unique constraint "%".', v_old_constraint;
  else
    raise notice 'Step 2: No single-column unique constraint on contestant_number found — already dropped or never existed.';
  end if;

  -- -------------------------------------------------------------------------
  -- STEP 3: Classify each contestant into male/female from the women_numbers list
  -- -------------------------------------------------------------------------
  update public.contestants
  set category = case
    when contestant_number = any(women_numbers) then 'female'
    else 'male'
  end;

  raise notice 'Step 3: Classified contestants into male/female.';

  -- -------------------------------------------------------------------------
  -- STEP 4: Renumber per category with row_number() in a single UPDATE.
  -- (The old unique constraint was already dropped in Step 2 so there is no
  -- conflict during the intermediate state.)
  -- -------------------------------------------------------------------------
  update public.contestants c
  set contestant_number = sub.new_number
  from (
    select
      id,
      row_number() over (
        partition by category
        order by contestant_number, created_at
      )::integer as new_number
    from public.contestants
  ) sub
  where c.id = sub.id;

  raise notice 'Step 4: Renumbered contestants within each category.';

  -- -------------------------------------------------------------------------
  -- STEP 5: Finalise column constraints and add the new composite unique key
  -- -------------------------------------------------------------------------
  alter table public.contestants
    alter column category set not null;

  -- Add check only if it does not already exist
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.contestants'::regclass
      and conname  = 'contestants_category_check'
  ) then
    alter table public.contestants
      add constraint contestants_category_check
      check (category in ('male', 'female'));
    raise notice 'Step 5a: Added CHECK constraint for category values.';
  end if;

  -- Add composite unique key only if it does not already exist
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.contestants'::regclass
      and conname  = 'contestants_category_number_key'
  ) then
    alter table public.contestants
      add constraint contestants_category_number_key
      unique (category, contestant_number);
    raise notice 'Step 5b: Added UNIQUE (category, contestant_number) constraint.';
  end if;

  raise notice 'Step 5: Column constraints and new unique key applied.';

  -- -------------------------------------------------------------------------
  -- STEP 6: Replace get_results() with the category-aware version
  -- -------------------------------------------------------------------------
  drop function if exists public.get_results();

  create function public.get_results()
  returns table (
    contestant_id    uuid,
    category         text,
    contestant_number integer,
    name             text,
    profile_image    text,
    vote_count       bigint,
    rank             bigint
  )
  language plpgsql
  stable
  security definer
  set search_path = ''
  as $fn$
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
              detail  = 'Results are currently hidden by the administrator.';
    end if;

    return query
    with vote_totals as (
      select
        c.id              as c_id,
        c.category        as c_category,
        c.contestant_number as c_number,
        c.name            as c_name,
        c.profile_image   as c_image,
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
  $fn$;

  revoke all on function public.get_results() from public, anon, authenticated;
  grant execute on function public.get_results() to anon, authenticated;

  raise notice 'Step 6: get_results() replaced with category-aware version.';
  raise notice '=== Migration complete. ===';

end $$;

commit;

-- ============================================================================
-- POST-COMMIT VERIFICATION
-- Shows the final state so you can confirm the migration succeeded.
-- ============================================================================
select
  category,
  contestant_number,
  name
from public.contestants
order by category, contestant_number;
