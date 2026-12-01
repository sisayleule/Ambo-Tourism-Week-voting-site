// Parallel duplicate-vote concurrency test using a throwaway Google voter JWT.
//
// How to get TEST_ACCESS_TOKEN (for a throwaway test voter account ONLY):
// 1. Open the public voting page in your browser and sign in with a throwaway Google account.
// 2. Open DevTools -> Application -> Local Storage -> your site origin.
// 3. Find the key starting with "sb-" and ending with "-auth-token".
// 4. Copy the value of "access_token" inside that JSON object.
//    Note: access_token expires after ~1 hour and must NEVER be stored in a file or shared.
//
// Usage:
//   TEST_ACCESS_TOKEN="<paste-token>" node --env-file=.env scripts/concurrency-test.mjs
// Optional:
//   ALLOW_EXISTING_VOTES=1 TEST_ACCESS_TOKEN="<paste-token>" node --env-file=.env scripts/concurrency-test.mjs

const supabaseUrl = (process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
const anonKey = (process.env.VITE_SUPABASE_ANON_KEY || '').trim();
const accessToken = (process.env.TEST_ACCESS_TOKEN || '').trim();
const allowExistingVotes = process.env.ALLOW_EXISTING_VOTES === '1';

if (!supabaseUrl || !anonKey) {
  console.error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in environment.');
  process.exit(1);
}

if (!accessToken) {
  console.error('Missing TEST_ACCESS_TOKEN in environment.');
  console.error(
    'Pass a throwaway Google voter access_token inline: TEST_ACCESS_TOKEN="..." npm run test:concurrency'
  );
  process.exit(1);
}

function isVotingOpen(settings) {
  if (!settings || !settings.voting_enabled) return false;
  const now = Date.now();
  if (settings.voting_start_time && now < new Date(settings.voting_start_time).getTime()) {
    return false;
  }
  if (settings.voting_end_time && now >= new Date(settings.voting_end_time).getTime()) {
    return false;
  }
  return true;
}

async function fetchJson(path, { method = 'GET', token = anonKey, body } = {}) {
  const startedAt = performance.now();
  const res = await fetch(`${supabaseUrl}${path}`, {
    method,
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const durationMs = performance.now() - startedAt;
  const text = await res.text();
  let json = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }
  return { ok: res.ok, status: res.status, json, durationMs };
}

function computeStats(latencies) {
  const sorted = [...latencies].sort((a, b) => a - b);
  if (sorted.length === 0) {
    return { min: 0, median: 0, p95: 0, max: 0 };
  }
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  const mid = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  const p95Index = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1);
  const p95 = sorted[p95Index];
  return { min, median, p95, max };
}

function summarizeBatch(responses) {
  const statusCounts = {};
  let httpErrors = 0;

  for (const r of responses) {
    if (!r.ok) {
      httpErrors += 1;
      const key = `HTTP_${r.status}`;
      statusCounts[key] = (statusCounts[key] || 0) + 1;
      continue;
    }
    const voteStatus = r.json?.status || 'unknown';
    statusCounts[voteStatus] = (statusCounts[voteStatus] || 0) + 1;
  }

  return { statusCounts, httpErrors };
}

async function run() {
  // 1. Fetch contestants & existing votes
  const contestantsRes = await fetchJson(
    '/rest/v1/contestants?select=id,contestant_number,name&order=contestant_number.asc'
  );
  if (!contestantsRes.ok || !Array.isArray(contestantsRes.json)) {
    console.error(`Failed to load contestants (HTTP ${contestantsRes.status}).`);
    process.exit(1);
  }

  const contestants = contestantsRes.json;
  if (contestants.length === 0) {
    console.error('No contestants found. Add at least 1 contestant before running this test.');
    process.exit(1);
  }

  const existingRes = await fetchJson('/rest/v1/rpc/get_my_votes', {
    method: 'POST',
    token: accessToken,
    body: {},
  });
  if (!existingRes.ok || !Array.isArray(existingRes.json)) {
    console.error(
      `Failed to fetch voter's existing votes (HTTP ${existingRes.status}). Token may be expired or invalid.`
    );
    process.exit(1);
  }

  const existingVotes = new Set(existingRes.json);
  if (existingVotes.size > 0 && !allowExistingVotes) {
    console.warn(
      `This test account already has ${existingVotes.size} vote(s). Reset votes via the Admin Danger Zone first, or re-run with ALLOW_EXISTING_VOTES=1.`
    );
    process.exit(1);
  }

  // 2. Check voting is open
  const settingsRes = await fetchJson(
    '/rest/v1/voting_settings?id=eq.1&select=voting_enabled,voting_start_time,voting_end_time'
  );
  const settings = Array.isArray(settingsRes.json) ? settingsRes.json[0] : null;
  if (!settingsRes.ok || !isVotingOpen(settings)) {
    console.error('Voting is currently closed in voting_settings. Open voting in /admin/voting first.');
    process.exit(1);
  }

  let testFailed = false;
  const allLatencies = [];

  // 3. TEST 1: 50 simultaneous cast_vote requests for the FIRST contestant
  const firstContestant = contestants[0];
  console.log(
    `\nTEST 1: Firing 50 simultaneous cast_vote calls for No. ${firstContestant.contestant_number} (${firstContestant.name})...`
  );

  const test1Responses = await Promise.all(
    Array.from({ length: 50 }, () =>
      fetchJson('/rest/v1/rpc/cast_vote', {
        method: 'POST',
        token: accessToken,
        body: { p_contestant_id: firstContestant.id },
      })
    )
  );

  for (const r of test1Responses) allLatencies.push(r.durationMs);
  const test1Summary = summarizeBatch(test1Responses);
  console.log('TEST 1 statuses:', test1Summary.statusCounts);

  const expectedTest1Voted = existingVotes.has(firstContestant.id) ? 0 : 1;
  const expectedTest1Already = 50 - expectedTest1Voted;
  if (
    test1Summary.httpErrors > 0 ||
    (test1Summary.statusCounts.voted || 0) !== expectedTest1Voted ||
    (test1Summary.statusCounts.already_voted || 0) !== expectedTest1Already
  ) {
    console.error(
      `TEST 1 mismatch: expected voted=${expectedTest1Voted}, already_voted=${expectedTest1Already}, httpErrors=0`
    );
    testFailed = true;
  }

  // 4. TEST 2: 20 simultaneous calls for EACH remaining contestant, all in one Promise.all
  const remaining = contestants.slice(1);
  if (remaining.length === 0) {
    console.log('\nTEST 2: Skipped (only 1 contestant exists).');
  } else {
    console.log(
      `\nTEST 2: Firing ${remaining.length * 20} simultaneous cast_vote calls (20 each for ${remaining.length} remaining contestants)...`
    );

    const test2Calls = [];
    for (const c of remaining) {
      for (let i = 0; i < 20; i += 1) {
        test2Calls.push(
          fetchJson('/rest/v1/rpc/cast_vote', {
            method: 'POST',
            token: accessToken,
            body: { p_contestant_id: c.id },
          }).then((res) => ({ contestant: c, res }))
        );
      }
    }

    const test2Results = await Promise.all(test2Calls);
    for (const item of test2Results) allLatencies.push(item.res.durationMs);

    const byContestant = new Map();
    for (const item of test2Results) {
      const list = byContestant.get(item.contestant.id) || [];
      list.push(item.res);
      byContestant.set(item.contestant.id, list);
    }

    for (const c of remaining) {
      const summary = summarizeBatch(byContestant.get(c.id) || []);
      const expVoted = existingVotes.has(c.id) ? 0 : 1;
      const expAlready = 20 - expVoted;
      console.log(`  No. ${c.contestant_number} (${c.name}):`, summary.statusCounts);

      if (
        summary.httpErrors > 0 ||
        (summary.statusCounts.voted || 0) !== expVoted ||
        (summary.statusCounts.already_voted || 0) !== expAlready
      ) {
        console.error(
          `  Mismatch for ${c.name}: expected voted=${expVoted}, already_voted=${expAlready}, httpErrors=0`
        );
        testFailed = true;
      }
    }
  }

  // 5. Verify get_my_votes returns exactly one entry per contestant and no duplicates
  const verifyRes = await fetchJson('/rest/v1/rpc/get_my_votes', {
    method: 'POST',
    token: accessToken,
    body: {},
  });

  if (!verifyRes.ok || !Array.isArray(verifyRes.json)) {
    console.error(`Final get_my_votes check failed (HTTP ${verifyRes.status}).`);
    testFailed = true;
  } else {
    const returned = verifyRes.json;
    const uniqueReturned = new Set(returned);
    const missing = contestants.filter((c) => !uniqueReturned.has(c.id));

    if (returned.length !== uniqueReturned.size) {
      console.error(
        `Duplicate entries detected in get_my_votes: ${returned.length} total vs ${uniqueReturned.size} unique.`
      );
      testFailed = true;
    }
    if (missing.length > 0) {
      console.error(`Missing votes for ${missing.length} contestant(s).`);
      testFailed = true;
    }
    if (returned.length === uniqueReturned.size && missing.length === 0) {
      console.log(
        `\nVerified get_my_votes: ${uniqueReturned.size} unique contestant vote(s), 0 duplicates.`
      );
    }
  }

  // 6. Latency summary
  const stats = computeStats(allLatencies);
  console.log('\nLatency summary (ms):');
  console.log(`  Total cast_vote requests : ${allLatencies.length}`);
  console.log(`  Min                      : ${stats.min.toFixed(1)} ms`);
  console.log(`  Median                   : ${stats.median.toFixed(1)} ms`);
  console.log(`  p95                      : ${stats.p95.toFixed(1)} ms`);
  console.log(`  Max                      : ${stats.max.toFixed(1)} ms`);

  console.log('\nReminder: Reset test votes via the Admin Danger Zone before the live event.');
  if (testFailed) {
    console.error('CONCURRENCY TEST FAILED');
    process.exit(1);
  }
  console.log('CONCURRENCY TEST PASSED');
}

run().catch((err) => {
  console.error('Concurrency test crashed:', err?.message || 'Unexpected error');
  process.exit(1);
});
