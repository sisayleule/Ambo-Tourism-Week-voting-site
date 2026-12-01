// Gentle public page-load simulation (reads contestants and voting_settings with anon key).
// Usage: node --env-file=.env scripts/read-load-test.mjs
// Optional overrides: LOAD_USERS=300 LOAD_CONCURRENCY=50 npm run test:reads

console.warn('WARNING: Do not run this against the production project during the live event.\n');

const supabaseUrl = (process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
const anonKey = (process.env.VITE_SUPABASE_ANON_KEY || '').trim();

if (!supabaseUrl || !anonKey) {
  console.error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in environment.');
  process.exit(1);
}

function parseCappedInt(raw, fallback, max) {
  const parsed = Number.parseInt(raw || '', 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(parsed, max);
}

const totalUsers = parseCappedInt(process.env.LOAD_USERS, 300, 1000);
const concurrency = Math.min(totalUsers, parseCappedInt(process.env.LOAD_CONCURRENCY, 50, 100));

const CONTESTANTS_PATH =
  '/rest/v1/contestants?select=id,contestant_number,name,description,profile_image&order=contestant_number.asc';
const SETTINGS_PATH =
  '/rest/v1/voting_settings?select=voting_enabled,results_visible,voting_start_time,voting_end_time&id=eq.1';

async function timedGet(path, extraHeaders = {}) {
  const startedAt = performance.now();
  try {
    const res = await fetch(`${supabaseUrl}${path}`, {
      method: 'GET',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        ...extraHeaders,
      },
    });
    await res.arrayBuffer();
    return {
      ok: res.ok,
      status: res.status,
      durationMs: performance.now() - startedAt,
    };
  } catch {
    return {
      ok: false,
      status: 'NETWORK_ERROR',
      durationMs: performance.now() - startedAt,
    };
  }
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

async function run() {
  console.log(
    `Simulating ${totalUsers} voter page loads (${totalUsers * 2} HTTP requests) with concurrency ${concurrency}...`
  );

  let nextIndex = 0;
  const latencies = [];
  const statusCounts = {};
  let failures = 0;

  const suiteStartedAt = performance.now();

  async function worker() {
    while (true) {
      const current = nextIndex;
      nextIndex += 1;
      if (current >= totalUsers) return;

      const [r1, r2] = await Promise.all([
        timedGet(CONTESTANTS_PATH),
        timedGet(SETTINGS_PATH, { Accept: 'application/vnd.pgrst.object+json' }),
      ]);

      for (const r of [r1, r2]) {
        latencies.push(r.durationMs);
        const key = String(r.status);
        statusCounts[key] = (statusCounts[key] || 0) + 1;
        if (!r.ok) failures += 1;
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  const totalElapsedSec = Math.max(0.001, (performance.now() - suiteStartedAt) / 1000);
  const stats = computeStats(latencies);
  const rps = latencies.length / totalElapsedSec;

  console.log('\nRead load test results:');
  console.log(`  Total requests   : ${latencies.length}`);
  console.log(`  Failures         : ${failures}`);
  console.log('  HTTP statuses    :', statusCounts);
  console.log(`  Min latency      : ${stats.min.toFixed(1)} ms`);
  console.log(`  Median latency   : ${stats.median.toFixed(1)} ms`);
  console.log(`  p95 latency      : ${stats.p95.toFixed(1)} ms`);
  console.log(`  Max latency      : ${stats.max.toFixed(1)} ms`);
  console.log(`  Throughput       : ${rps.toFixed(1)} req/s`);

  console.log('');
  if (failures === 0 && stats.p95 < 2000) {
    console.log('PASS: 0 failures and p95 latency < 2000 ms.');
    process.exit(0);
  } else {
    const reasons = [];
    if (failures > 0) reasons.push(`${failures} failed request(s)`);
    if (stats.p95 >= 2000) reasons.push(`p95 latency ${stats.p95.toFixed(1)} ms >= 2000 ms`);
    console.error(`FAIL: ${reasons.join('; ')}.`);
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Read load test crashed:', err?.message || 'Unexpected error');
  process.exit(1);
});
