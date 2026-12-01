# Supabase Database Setup (Phase 2)

Run these scripts **in order** inside your Supabase project's **SQL Editor** (`Dashboard -> SQL Editor -> New query`).

## Execution Order

### 1. `01_schema.sql`
Creates all tables (`contestants`, `votes`, `voting_settings`, `admins`), security functions (`is_admin`, `is_voting_open`, `cast_vote`, `get_my_votes`, `get_results`, `get_admin_stats`, `reset_votes`), Row Level Security policies, least-privilege grants, and the `contestant-photos` storage bucket + policies.

- **What to expect:** Completes with `Success. No rows returned`.
- **Idempotency:** Safe to run more than once without failing or duplicating data.
- **Storage policy fallback:** If the final `storage.objects` section returns a permissions error (`must be owner of table objects`), skip those 4 `CREATE POLICY` statements and create them in **Storage -> Policies -> `contestant-photos`** using the expressions documented at the bottom of `01_schema.sql`.

### 2. `02_register_admin.sql`
Registers an admin account in `public.admins` using an existing Supabase Auth user's email.

- **Before running:** Make sure the user already exists in **Authentication -> Users**, and replace `'PUT_ADMIN_EMAIL_HERE'` with that user's email address.
- **What to expect:** Returns a table listing all registered admins, including the newly added row.
- **Adding more admins:** Repeat with another email address and run again.

### 3. `03_tests.sql`
Runs 18 automated security, RLS, role/provider, visibility, and duplicate-vote checks inside a `BEGIN; ... ROLLBACK;` transaction so **no test data is left behind**.

- **What to expect:**
  - Results table showing `PASS` for tests `1` through `18`.
  - Summary row (and `NOTICE` output) reading **`ALL TESTS PASSED`**.
- **Note on concurrency:** Test 18 verifies repeated rapid calls in a single database session; true multi-connection parallel concurrency testing is covered in Phase 6.
