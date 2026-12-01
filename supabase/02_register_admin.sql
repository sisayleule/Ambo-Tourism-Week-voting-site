-- ============================================================================
-- Ambo University Tourism Week Beauty Pageant Voting
-- Phase 2: Register an Admin User by Email
--
-- IMPORTANT:
-- 1. The user MUST already exist under Authentication -> Users in Supabase
--    (either invited/created there or signed in at least once).
-- 2. Replace 'PUT_ADMIN_EMAIL_HERE' below with the admin's exact email address.
-- 3. To add another admin later, replace the email and run this script again.
-- ============================================================================

insert into public.admins (user_id, email)
select
  u.id,
  u.email
from auth.users u
where lower(u.email) = lower('PUT_ADMIN_EMAIL_HERE')
on conflict (user_id) do nothing;

-- Verification: lists all currently registered admins
select
  user_id,
  email,
  created_at
from public.admins
order by created_at asc;
