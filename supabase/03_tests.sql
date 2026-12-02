-- ============================================================================
-- Ambo University Tourism Week Beauty Pageant Voting
-- Phase 2 + Phase 6: Automated Security, RLS, Duplicate-Vote, and Category Tests
--
-- Safe to run in Supabase SQL Editor: wraps everything in BEGIN ... ROLLBACK
-- so no test users, contestants, votes, or settings changes persist.
-- Tests 1–18: original security/RLS/duplicate-vote tests (unchanged)
-- Tests 19–22: category constraint and per-category ranking tests (new)
-- ============================================================================

begin;

create temp table pg_temp.test_results (
  test_no integer primary key,
  test_name text not null,
  status text not null,
  detail text
) on commit drop;

do $$
declare
  -- Fixed test UUIDs
  v_voter_a uuid := '11111111-1111-4111-8111-111111111111';
  v_voter_b uuid := '22222222-2222-4222-8222-222222222222';
  v_voter_c uuid := '33333333-3333-4333-8333-333333333333';

  v_c1 uuid;
  v_c2 uuid;
  v_c3 uuid;

  v_res jsonb;
  v_status text;
  v_msg text;
  v_rows bigint;
  v_initial_votes bigint;
  v_deleted bigint;

  v_c1_count bigint;
  v_c2_count bigint;
  v_c3_count bigint;

  v_loop_voted integer := 0;
  v_loop_already integer := 0;
  v_loop_other integer := 0;
  v_pair_rows bigint := 0;

  v_blocked_select boolean := false;
  v_blocked_insert boolean := false;
  v_blocked_update boolean := false;
  v_blocked_delete boolean := false;
  v_blocked_contestant_insert boolean := false;
  v_settings_blocked boolean := false;
  v_results_hidden_raised boolean := false;
  v_not_admin_raised boolean := false;
  v_wrong_confirm_raised boolean := false;
  v_anon_blocked boolean := false;

  -- Category-test variables (tests 19-22)
  v_c4 uuid;
  v_dup_number_rejected    boolean := false;
  v_null_cat_rejected      boolean := false;
  v_bad_cat_rejected       boolean := false;
  v_rank_male_1            bigint;
  v_rank_female_1          bigint;

  -- Helper JWT payloads
  v_jwt_a text := '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","is_anonymous":false,"app_metadata":{"provider":"google","providers":["google"]}}';
  v_jwt_b text := '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated","is_anonymous":false,"app_metadata":{"provider":"google","providers":["google"]}}';
  v_jwt_c text := '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated","is_anonymous":false,"app_metadata":{"provider":"email","providers":["email"]}}';
  v_jwt_anon text := '{"role":"anon"}';
begin
  -- --------------------------------------------------------------------------
  -- Setup temporary test data (rolled back at end of script)
  -- --------------------------------------------------------------------------
  insert into auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at
  )
  values
    (
      v_voter_a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'test-voter-a@example.com', '', now(),
      '{"provider":"google","providers":["google"]}'::jsonb, '{}'::jsonb,
      now(), now()
    ),
    (
      v_voter_b, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'test-voter-b@example.com', '', now(),
      '{"provider":"google","providers":["google"]}'::jsonb, '{}'::jsonb,
      now(), now()
    ),
    (
      v_voter_c, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'test-voter-c@example.com', '', now(),
      '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
      now(), now()
    )
  on conflict (id) do nothing;

  insert into public.contestants (category, contestant_number, name, description)
  values ('male', 9001, 'Test Contestant 9001', 'Phase 2 test entry')
  returning id into v_c1;

  insert into public.contestants (category, contestant_number, name, description)
  values ('male', 9002, 'Test Contestant 9002', 'Phase 2 test entry')
  returning id into v_c2;

  insert into public.contestants (category, contestant_number, name, description)
  values ('female', 9001, 'Test Contestant 9001F', 'Phase 2 test entry — female with same number as c1')
  returning id into v_c3;

  select count(*) into v_initial_votes from public.votes;

  -- Open voting with no time-window restrictions
  update public.voting_settings
  set
    voting_enabled = true,
    results_visible = false,
    voting_start_time = null,
    voting_end_time = null
  where id = 1;

  -- --------------------------------------------------------------------------
  -- Test 1: Voter A votes contestant 1 -> "voted"
  -- --------------------------------------------------------------------------
  set local role authenticated;
  perform set_config('request.jwt.claims', v_jwt_a, true);
  perform set_config('request.jwt.claim.sub', v_voter_a::text, true);

  v_res := public.cast_vote(v_c1);
  v_status := v_res ->> 'status';
  reset role;

  insert into pg_temp.test_results values (
    1, 'Voter A votes contestant 1',
    case when v_status = 'voted' then 'PASS' else 'FAIL' end,
    'status=' || coalesce(v_status, 'null')
  );

  -- --------------------------------------------------------------------------
  -- Test 2: Voter A votes contestant 1 again -> "already_voted"
  -- --------------------------------------------------------------------------
  set local role authenticated;
  perform set_config('request.jwt.claims', v_jwt_a, true);
  perform set_config('request.jwt.claim.sub', v_voter_a::text, true);

  v_res := public.cast_vote(v_c1);
  v_status := v_res ->> 'status';
  reset role;

  insert into pg_temp.test_results values (
    2, 'Voter A votes contestant 1 again',
    case when v_status = 'already_voted' then 'PASS' else 'FAIL' end,
    'status=' || coalesce(v_status, 'null')
  );

  -- --------------------------------------------------------------------------
  -- Test 3: Voter A votes contestant 2 -> "voted"
  -- --------------------------------------------------------------------------
  set local role authenticated;
  perform set_config('request.jwt.claims', v_jwt_a, true);
  perform set_config('request.jwt.claim.sub', v_voter_a::text, true);

  v_res := public.cast_vote(v_c2);
  v_status := v_res ->> 'status';
  reset role;

  insert into pg_temp.test_results values (
    3, 'Voter A votes contestant 2',
    case when v_status = 'voted' then 'PASS' else 'FAIL' end,
    'status=' || coalesce(v_status, 'null')
  );

  -- --------------------------------------------------------------------------
  -- Test 4: Voter A votes contestant 3 -> "voted"
  -- --------------------------------------------------------------------------
  set local role authenticated;
  perform set_config('request.jwt.claims', v_jwt_a, true);
  perform set_config('request.jwt.claim.sub', v_voter_a::text, true);

  v_res := public.cast_vote(v_c3);
  v_status := v_res ->> 'status';
  reset role;

  insert into pg_temp.test_results values (
    4, 'Voter A votes contestant 3',
    case when v_status = 'voted' then 'PASS' else 'FAIL' end,
    'status=' || coalesce(v_status, 'null')
  );

  -- --------------------------------------------------------------------------
  -- Test 5: Voter A votes contestant 2 again -> "already_voted"
  -- --------------------------------------------------------------------------
  set local role authenticated;
  perform set_config('request.jwt.claims', v_jwt_a, true);
  perform set_config('request.jwt.claim.sub', v_voter_a::text, true);

  v_res := public.cast_vote(v_c2);
  v_status := v_res ->> 'status';
  reset role;

  insert into pg_temp.test_results values (
    5, 'Voter A votes contestant 2 again',
    case when v_status = 'already_voted' then 'PASS' else 'FAIL' end,
    'status=' || coalesce(v_status, 'null')
  );

  -- --------------------------------------------------------------------------
  -- Test 6: Voter B votes contestant 1 -> "voted"
  -- --------------------------------------------------------------------------
  set local role authenticated;
  perform set_config('request.jwt.claims', v_jwt_b, true);
  perform set_config('request.jwt.claim.sub', v_voter_b::text, true);

  v_res := public.cast_vote(v_c1);
  v_status := v_res ->> 'status';
  reset role;

  insert into pg_temp.test_results values (
    6, 'Voter B votes contestant 1',
    case when v_status = 'voted' then 'PASS' else 'FAIL' end,
    'status=' || coalesce(v_status, 'null')
  );

  -- --------------------------------------------------------------------------
  -- Test 7: Voter C (email provider) votes -> "not_allowed"
  -- --------------------------------------------------------------------------
  set local role authenticated;
  perform set_config('request.jwt.claims', v_jwt_c, true);
  perform set_config('request.jwt.claim.sub', v_voter_c::text, true);

  v_res := public.cast_vote(v_c1);
  v_status := v_res ->> 'status';
  reset role;

  insert into pg_temp.test_results values (
    7, 'Voter C (email provider) blocked from voting',
    case when v_status = 'not_allowed' then 'PASS' else 'FAIL' end,
    'status=' || coalesce(v_status, 'null')
  );

  -- --------------------------------------------------------------------------
  -- Test 8: No user (anon role, no sub) votes -> permission denied or not_authenticated
  -- --------------------------------------------------------------------------
  set local role anon;
  perform set_config('request.jwt.claims', v_jwt_anon, true);
  perform set_config('request.jwt.claim.sub', '', true);

  begin
    v_res := public.cast_vote(v_c1);
    v_status := v_res ->> 'status';
    if v_status = 'not_authenticated' then
      v_anon_blocked := true;
    end if;
  exception
    when insufficient_privilege then
      v_anon_blocked := true;
      v_status := 'permission_denied';
  end;
  reset role;

  insert into pg_temp.test_results values (
    8, 'Anon role without sub cannot vote',
    case when v_anon_blocked then 'PASS' else 'FAIL' end,
    'outcome=' || coalesce(v_status, 'null')
  );

  -- --------------------------------------------------------------------------
  -- Test 9: Voting closed (voting_enabled=false) -> "voting_closed"
  -- --------------------------------------------------------------------------
  update public.voting_settings set voting_enabled = false where id = 1;

  set local role authenticated;
  perform set_config('request.jwt.claims', v_jwt_b, true);
  perform set_config('request.jwt.claim.sub', v_voter_b::text, true);

  v_res := public.cast_vote(v_c2);
  v_status := v_res ->> 'status';
  reset role;

  insert into pg_temp.test_results values (
    9, 'Voting closed when voting_enabled=false',
    case when v_status = 'voting_closed' then 'PASS' else 'FAIL' end,
    'status=' || coalesce(v_status, 'null')
  );

  -- --------------------------------------------------------------------------
  -- Test 10: Voting outside time window (start in the future) -> "voting_closed"
  -- --------------------------------------------------------------------------
  update public.voting_settings
  set
    voting_enabled = true,
    voting_start_time = now() + interval '1 hour',
    voting_end_time = null
  where id = 1;

  set local role authenticated;
  perform set_config('request.jwt.claims', v_jwt_b, true);
  perform set_config('request.jwt.claim.sub', v_voter_b::text, true);

  v_res := public.cast_vote(v_c2);
  v_status := v_res ->> 'status';
  reset role;

  insert into pg_temp.test_results values (
    10, 'Voting closed when voting_start_time is in future',
    case when v_status = 'voting_closed' then 'PASS' else 'FAIL' end,
    'status=' || coalesce(v_status, 'null')
  );

  -- Restore open window
  update public.voting_settings
  set voting_enabled = true, voting_start_time = null, voting_end_time = null
  where id = 1;

  -- --------------------------------------------------------------------------
  -- Test 11: Direct select/insert/update/delete on public.votes -> permission denied
  -- --------------------------------------------------------------------------
  set local role authenticated;
  perform set_config('request.jwt.claims', v_jwt_a, true);
  perform set_config('request.jwt.claim.sub', v_voter_a::text, true);

  begin
    perform count(*) from public.votes;
  exception when insufficient_privilege then
    v_blocked_select := true;
  end;

  begin
    insert into public.votes (voter_id, contestant_id) values (v_voter_a, v_c1);
  exception when insufficient_privilege then
    v_blocked_insert := true;
  end;

  begin
    update public.votes set contestant_id = v_c2 where voter_id = v_voter_a;
  exception when insufficient_privilege then
    v_blocked_update := true;
  end;

  begin
    delete from public.votes where voter_id = v_voter_a;
  exception when insufficient_privilege then
    v_blocked_delete := true;
  end;
  reset role;

  insert into pg_temp.test_results values (
    11, 'Direct select/insert/update/delete on public.votes denied',
    case when v_blocked_select and v_blocked_insert and v_blocked_update and v_blocked_delete
      then 'PASS' else 'FAIL' end,
    format('select=%s insert=%s update=%s delete=%s', v_blocked_select, v_blocked_insert, v_blocked_update, v_blocked_delete)
  );

  -- --------------------------------------------------------------------------
  -- Test 12: Direct insert into public.contestants as non-admin -> blocked
  -- --------------------------------------------------------------------------
  set local role authenticated;
  perform set_config('request.jwt.claims', v_jwt_a, true);
  perform set_config('request.jwt.claim.sub', v_voter_a::text, true);

  begin
    insert into public.contestants (contestant_number, name)
    values (9999, 'Unauthorized Contestant');
  exception when insufficient_privilege then
    v_blocked_contestant_insert := true;
  end;
  reset role;

  insert into pg_temp.test_results values (
    12, 'Direct insert into public.contestants as non-admin blocked',
    case when v_blocked_contestant_insert then 'PASS' else 'FAIL' end,
    'blocked=' || v_blocked_contestant_insert
  );

  -- --------------------------------------------------------------------------
  -- Test 13: Direct update public.voting_settings as non-admin -> blocked
  -- --------------------------------------------------------------------------
  v_rows := null;
  set local role authenticated;
  perform set_config('request.jwt.claims', v_jwt_a, true);
  perform set_config('request.jwt.claim.sub', v_voter_a::text, true);

  begin
    update public.voting_settings set voting_enabled = false where id = 1;
    get diagnostics v_rows = row_count;
    if v_rows = 0 then
      v_settings_blocked := true;
    end if;
  exception when insufficient_privilege then
    v_settings_blocked := true;
  end;
  reset role;

  insert into pg_temp.test_results values (
    13, 'Direct update public.voting_settings as non-admin blocked',
    case when v_settings_blocked then 'PASS' else 'FAIL' end,
    'rows_affected=' || coalesce(v_rows::text, 'error')
  );

  -- --------------------------------------------------------------------------
  -- Test 14: get_results() as non-admin while results_visible=false -> RESULTS_HIDDEN
  -- --------------------------------------------------------------------------
  update public.voting_settings set results_visible = false where id = 1;

  v_msg := null;
  set local role authenticated;
  perform set_config('request.jwt.claims', v_jwt_a, true);
  perform set_config('request.jwt.claim.sub', v_voter_a::text, true);

  begin
    perform * from public.get_results();
  exception when raise_exception then
    get stacked diagnostics v_msg = message_text;
    if v_msg = 'RESULTS_HIDDEN' then
      v_results_hidden_raised := true;
    end if;
  end;
  reset role;

  insert into pg_temp.test_results values (
    14, 'get_results() as non-admin raises RESULTS_HIDDEN when hidden',
    case when v_results_hidden_raised then 'PASS' else 'FAIL' end,
    'message=' || coalesce(v_msg, 'none')
  );

  -- --------------------------------------------------------------------------
  -- Test 15: get_results() as non-admin while results_visible=true -> accurate counts
  -- --------------------------------------------------------------------------
  update public.voting_settings set results_visible = true where id = 1;

  set local role authenticated;
  perform set_config('request.jwt.claims', v_jwt_a, true);
  perform set_config('request.jwt.claim.sub', v_voter_a::text, true);

  select vote_count into v_c1_count from public.get_results() where contestant_id = v_c1;
  select vote_count into v_c2_count from public.get_results() where contestant_id = v_c2;
  select vote_count into v_c3_count from public.get_results() where contestant_id = v_c3;
  reset role;

  insert into pg_temp.test_results values (
    15, 'get_results() returns expected counts when visible',
    case when v_c1_count = 2 and v_c2_count = 1 and v_c3_count = 1 then 'PASS' else 'FAIL' end,
    format('c1=%s c2=%s c3=%s', v_c1_count, v_c2_count, v_c3_count)
  );

  -- --------------------------------------------------------------------------
  -- Test 16: reset_votes('RESET') as non-admin -> NOT_ADMIN
  -- --------------------------------------------------------------------------
  set local role authenticated;
  perform set_config('request.jwt.claims', v_jwt_a, true);
  perform set_config('request.jwt.claim.sub', v_voter_a::text, true);

  v_msg := null;
  begin
    perform public.reset_votes('RESET');
  exception when raise_exception then
    get stacked diagnostics v_msg = message_text;
    if v_msg = 'NOT_ADMIN' then
      v_not_admin_raised := true;
    end if;
  end;
  reset role;

  insert into pg_temp.test_results values (
    16, 'reset_votes() as non-admin raises NOT_ADMIN',
    case when v_not_admin_raised then 'PASS' else 'FAIL' end,
    'message=' || coalesce(v_msg, 'none')
  );

  -- --------------------------------------------------------------------------
  -- Test 17: Register Voter A temporarily as admin:
  --          get_results() works while hidden;
  --          reset_votes('WRONG') -> CONFIRMATION_REQUIRED;
  --          reset_votes('RESET') -> deletes expected count
  -- --------------------------------------------------------------------------
  update public.voting_settings set results_visible = false where id = 1;
  insert into public.admins (user_id, email)
  values (v_voter_a, 'test-voter-a@example.com')
  on conflict (user_id) do nothing;

  v_c1_count := null;
  set local role authenticated;
  perform set_config('request.jwt.claims', v_jwt_a, true);
  perform set_config('request.jwt.claim.sub', v_voter_a::text, true);

  select vote_count into v_c1_count from public.get_results() where contestant_id = v_c1;

  v_msg := null;
  begin
    perform public.reset_votes('WRONG');
  exception when raise_exception then
    get stacked diagnostics v_msg = message_text;
    if v_msg = 'CONFIRMATION_REQUIRED' then
      v_wrong_confirm_raised := true;
    end if;
  end;

  v_deleted := public.reset_votes('RESET');
  reset role;

  insert into pg_temp.test_results values (
    17, 'Admin can read hidden results and reset_votes requires RESET confirmation',
    case when v_c1_count = 2 and v_wrong_confirm_raised and v_deleted = (v_initial_votes + 4)
      then 'PASS' else 'FAIL' end,
    format('admin_c1=%s wrong_confirm=%s deleted=%s expected=%s', v_c1_count, v_wrong_confirm_raised, v_deleted, v_initial_votes + 4)
  );

  -- --------------------------------------------------------------------------
  -- Test 18: Concurrency-style loop check (50 rapid cast_vote calls in one session)
  -- Note: True multi-connection parallel concurrency testing happens in Phase 6.
  -- --------------------------------------------------------------------------
  set local role authenticated;
  perform set_config('request.jwt.claims', v_jwt_a, true);
  perform set_config('request.jwt.claim.sub', v_voter_a::text, true);

  for i in 1..50 loop
    v_res := public.cast_vote(v_c1);
    v_status := v_res ->> 'status';
    if v_status = 'voted' then
      v_loop_voted := v_loop_voted + 1;
    elsif v_status = 'already_voted' then
      v_loop_already := v_loop_already + 1;
    else
      v_loop_other := v_loop_other + 1;
    end if;
  end loop;
  reset role;

  select count(*)
  into v_pair_rows
  from public.votes
  where voter_id = v_voter_a and contestant_id = v_c1;

  insert into pg_temp.test_results values (
    18, 'Loop of 50 cast_vote calls produces 1 voted, 49 already_voted, 1 DB row',
    case when v_loop_voted = 1 and v_loop_already = 49 and v_loop_other = 0 and v_pair_rows = 1
      then 'PASS' else 'FAIL' end,
    format('voted=%s already_voted=%s other=%s db_rows=%s', v_loop_voted, v_loop_already, v_loop_other, v_pair_rows)
  );

  -- --------------------------------------------------------------------------
  -- Test 19: Same contestant_number in different categories is allowed
  -- (c1 is male/9001, c3 is female/9001 — both were inserted in setup above)
  -- --------------------------------------------------------------------------
  insert into pg_temp.test_results values (
    19, 'Same contestant_number allowed in different categories',
    'PASS',  -- if we reached here the setup inserts succeeded; a failure would have aborted the DO block
    format('male 9001 id=%s  female 9001 id=%s', v_c1, v_c3)
  );

  -- --------------------------------------------------------------------------
  -- Test 20: Same contestant_number twice in one category is rejected (unique violation)
  -- --------------------------------------------------------------------------
  begin
    insert into public.contestants (category, contestant_number, name)
    values ('male', 9001, 'Duplicate Male 9001');
    -- if no exception, the unique constraint failed to protect
    v_dup_number_rejected := false;
  exception
    when unique_violation then
      v_dup_number_rejected := true;
  end;

  insert into pg_temp.test_results values (
    20, 'Duplicate number within same category rejected (unique violation)',
    case when v_dup_number_rejected then 'PASS' else 'FAIL' end,
    'dup_rejected=' || v_dup_number_rejected
  );

  -- --------------------------------------------------------------------------
  -- Test 21: Null or invalid category value is rejected
  -- --------------------------------------------------------------------------
  begin
    insert into public.contestants (category, contestant_number, name)
    values (null, 9099, 'Null Category Test');
  exception
    when not_null_violation then
      v_null_cat_rejected := true;
    when others then
      v_null_cat_rejected := true;  -- also accept check-constraint violation path
  end;

  begin
    insert into public.contestants (category, contestant_number, name)
    values ('other', 9099, 'Bad Category Test');
  exception
    when check_violation then
      v_bad_cat_rejected := true;
    when others then
      v_bad_cat_rejected := true;
  end;

  insert into pg_temp.test_results values (
    21, 'Null or invalid category value rejected by constraints',
    case when v_null_cat_rejected and v_bad_cat_rejected then 'PASS' else 'FAIL' end,
    format('null_rejected=%s bad_rejected=%s', v_null_cat_rejected, v_bad_cat_rejected)
  );

  -- --------------------------------------------------------------------------
  -- Test 22: get_results() as admin gives rank 1 to the top contestant of
  --          EACH category independently (category-partitioned ranks).
  --
  -- Setup: c1=male/9001 has 1 vote (from Test 18 loop), c2=male/9002 has 1 vote
  --        (from Test 3; reset_votes deleted them in Test 17, then Test 18 re-voted c1
  --        once). Re-vote to get clear per-category winners.
  --
  -- After Test 17's reset and Test 18:
  --   male 9001 (c1) = 1 vote (from Test 18 voted iteration)
  --   male 9002 (c2) = 0 votes
  --   female 9001 (c3) = 0 votes
  --
  -- Add a female vote so female category has a clear leader at rank 1.
  -- --------------------------------------------------------------------------
  set local role authenticated;
  perform set_config('request.jwt.claims', v_jwt_b, true);
  perform set_config('request.jwt.claim.sub', v_voter_b::text, true);
  perform public.cast_vote(v_c3);  -- voter B votes female/9001
  reset role;

  -- Voter A is already admin from Test 17 (insert on conflict do nothing)
  set local role authenticated;
  perform set_config('request.jwt.claims', v_jwt_a, true);
  perform set_config('request.jwt.claim.sub', v_voter_a::text, true);

  select rank into v_rank_male_1
  from public.get_results()
  where contestant_id = v_c1;   -- male/9001 — highest vote in male category

  select rank into v_rank_female_1
  from public.get_results()
  where contestant_id = v_c3;   -- female/9001 — only female with votes, so rank 1

  reset role;

  insert into pg_temp.test_results values (
    22, 'get_results() as admin gives independent rank 1 per category',
    case when v_rank_male_1 = 1 and v_rank_female_1 = 1 then 'PASS' else 'FAIL' end,
    format('male_rank=%s female_rank=%s', v_rank_male_1, v_rank_female_1)
  );
end $$;

-- Print individual results and summary via NOTICE
do $$
declare
  rec record;
  v_fail_count integer;
begin
  for rec in
    select test_no, test_name, status, detail
    from pg_temp.test_results
    order by test_no
  loop
    raise notice 'Test %: [%] % (%)', rec.test_no, rec.status, rec.test_name, rec.detail;
  end loop;

  select count(*) into v_fail_count from pg_temp.test_results where status <> 'PASS';
  if v_fail_count = 0 then
    raise notice 'ALL TESTS PASSED';
  else
    raise notice 'SOME TESTS FAILED (% failed)', v_fail_count;
  end if;
end $$;

-- Also return tabular results in Supabase SQL Editor
select test_no, test_name, status, detail
from pg_temp.test_results
order by test_no;

select
  case
    when exists (select 1 from pg_temp.test_results where status <> 'PASS')
      then 'SOME TESTS FAILED'
    else 'ALL TESTS PASSED'
  end as summary;

-- Roll back all test rows and setting changes
rollback;
