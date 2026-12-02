-- ============================================================================
-- Ambo University Tourism Week Beauty Pageant Voting
-- Phase 6a: Categories Preview — READ-ONLY
--
-- PURPOSE: Preview how existing contestants will be classified and renumbered
-- before you run 06b_categories_apply.sql. No data is changed.
--
-- HOW TO USE:
--   1. Adjust women_numbers below so it lists EVERY contestant_number that is
--      a woman competitor. Everyone not in the list becomes a MAN.
--   2. Run this script and verify every row looks correct.
--   3. Only after you are satisfied, open 06b_categories_apply.sql, set
--      i_checked_the_preview to true, and run that script.
-- ============================================================================

do $$
declare
  -- !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
  -- VERIFY THIS LIST.
  -- Current numbers 5 and 7 are UNDECIDED and must be placed by the owner.
  -- Numbers NOT in this list will become MEN.
  -- !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
  women_numbers integer[] := array[8,9,10,11,12,13,14];
begin
  raise notice 'women_numbers = %', women_numbers;
  raise notice 'Adjust the list above, then read the SELECT output below.';
end $$;

-- Preview: shows new_category, new per-category number, old number, and name.
-- No rows are modified.
with classified as (
  select
    id,
    contestant_number,
    name,
    created_at,
    case
      when contestant_number = any(array[8,9,10,11,12,13,14]) then 'female'
      else 'male'
    end as new_category
  from public.contestants
),
renumbered as (
  select
    new_category,
    row_number() over (
      partition by new_category
      order by contestant_number, created_at
    )::integer as new_number,
    contestant_number as old_number,
    name
  from classified
)
select
  new_category,
  new_number,
  old_number,
  name
from renumbered
order by new_category, new_number;
