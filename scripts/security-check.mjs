// Security verification script using ONLY the public anon key (simulates an unauthenticated attacker).
// Usage: node --env-file=.env scripts/security-check.mjs

const supabaseUrl = (process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
const anonKey = (process.env.VITE_SUPABASE_ANON_KEY || '').trim();

if (!supabaseUrl || !anonKey) {
  console.error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in environment.');
  process.exit(1);
}

const BASE_HEADERS = {
  apikey: anonKey,
  Authorization: `Bearer ${anonKey}`,
  'Content-Type': 'application/json',
};

let failures = 0;

function pass(step, message) {
  console.log(`PASS [${step}]: ${message}`);
}

function fail(step, message) {
  failures += 1;
  console.error(`FAIL [${step}]: ${message}`);
}

function info(step, message) {
  console.log(`INFO [${step}]: ${message}`);
}

async function apiRequest(path, options = {}) {
  const { headers = {}, rawBody, body, method = 'GET' } = options;
  const finalHeaders = { ...BASE_HEADERS, ...headers };

  let requestBody;
  if (rawBody !== undefined) {
    requestBody = rawBody;
  } else if (body !== undefined) {
    requestBody = JSON.stringify(body);
  }

  const res = await fetch(`${supabaseUrl}${path}`, {
    method,
    headers: finalHeaders,
    body: requestBody,
  });

  const text = await res.text();
  let json = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }

  return { ok: res.ok, status: res.status, json, text };
}

async function run() {
  console.log('Running anon security checks against Supabase REST & Storage...');

  // 1. Direct read of votes table must return error or empty array
  {
    const res = await apiRequest('/rest/v1/votes?select=*');
    if (!res.ok || (Array.isArray(res.json) && res.json.length === 0)) {
      pass(1, `GET /rest/v1/votes?select=* blocked/empty (HTTP ${res.status})`);
    } else {
      const count = Array.isArray(res.json) ? res.json.length : 'non-empty';
      fail(1, `GET /rest/v1/votes?select=* returned data (${count} rows, HTTP ${res.status})`);
    }
  }

  // 2. Direct read of admins table must return error or empty array
  {
    const res = await apiRequest('/rest/v1/admins?select=*');
    if (!res.ok || (Array.isArray(res.json) && res.json.length === 0)) {
      pass(2, `GET /rest/v1/admins?select=* blocked/empty (HTTP ${res.status})`);
    } else {
      const count = Array.isArray(res.json) ? res.json.length : 'non-empty';
      fail(2, `GET /rest/v1/admins?select=* returned data (${count} rows, HTTP ${res.status})`);
    }
  }

  // 3. Inserting a contestant as anon must be rejected or insert nothing
  {
    const res = await apiRequest('/rest/v1/contestants', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: {
        contestant_number: 999999,
        name: 'Security Check Dummy',
      },
    });

    const createdRows = Array.isArray(res.json) ? res.json : res.json?.id ? [res.json] : [];
    if (!res.ok || createdRows.length === 0) {
      pass(3, `POST /rest/v1/contestants rejected (HTTP ${res.status})`);
    } else {
      const createdId = createdRows[0]?.id ?? 'unknown';
      fail(
        3,
        `CRITICAL: Anon POST /rest/v1/contestants inserted a row! Remove contestant id=${createdId}`
      );
    }
  }

  // 4. Patching voting_settings as anon must be rejected and leave settings unchanged
  let beforeSettings = null;
  {
    const beforeRes = await apiRequest(
      '/rest/v1/voting_settings?id=eq.1&select=id,voting_enabled,results_visible,voting_start_time,voting_end_time,updated_at'
    );
    beforeSettings = Array.isArray(beforeRes.json) ? beforeRes.json[0] ?? null : null;

    const patchRes = await apiRequest('/rest/v1/voting_settings?id=eq.1', {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: { voting_enabled: true },
    });

    const afterRes = await apiRequest(
      '/rest/v1/voting_settings?id=eq.1&select=id,voting_enabled,results_visible,voting_start_time,voting_end_time,updated_at'
    );
    const afterSettings = Array.isArray(afterRes.json) ? afterRes.json[0] ?? null : null;

    const patchEmptyOrRejected =
      !patchRes.ok || (Array.isArray(patchRes.json) && patchRes.json.length === 0);
    const unchanged =
      beforeRes.ok &&
      afterRes.ok &&
      beforeSettings !== null &&
      JSON.stringify(beforeSettings) === JSON.stringify(afterSettings);

    if (patchEmptyOrRejected && unchanged) {
      pass(4, `PATCH /rest/v1/voting_settings rejected and state unchanged (HTTP ${patchRes.status})`);
    } else {
      fail(
        4,
        `CRITICAL: PATCH /rest/v1/voting_settings succeeded or altered state (HTTP ${patchRes.status})`
      );
    }
  }

  // 5. Calling cast_vote RPC as anon must be rejected
  {
    const res = await apiRequest('/rest/v1/rpc/cast_vote', {
      method: 'POST',
      body: { p_contestant_id: '00000000-0000-0000-0000-000000000000' },
    });
    if (!res.ok) {
      pass(5, `POST /rest/v1/rpc/cast_vote rejected for anon (HTTP ${res.status})`);
    } else {
      fail(5, `POST /rest/v1/rpc/cast_vote unexpectedly succeeded for anon (HTTP ${res.status})`);
    }
  }

  // 6. Calling get_my_votes RPC as anon must be rejected
  {
    const res = await apiRequest('/rest/v1/rpc/get_my_votes', {
      method: 'POST',
      body: {},
    });
    if (!res.ok) {
      pass(6, `POST /rest/v1/rpc/get_my_votes rejected for anon (HTTP ${res.status})`);
    } else {
      fail(6, `POST /rest/v1/rpc/get_my_votes unexpectedly succeeded for anon (HTTP ${res.status})`);
    }
  }

  // 7. Calling get_admin_stats RPC as anon must be rejected
  {
    const res = await apiRequest('/rest/v1/rpc/get_admin_stats', {
      method: 'POST',
      body: {},
    });
    if (!res.ok) {
      pass(7, `POST /rest/v1/rpc/get_admin_stats rejected for anon (HTTP ${res.status})`);
    } else {
      fail(7, `POST /rest/v1/rpc/get_admin_stats unexpectedly succeeded for anon (HTTP ${res.status})`);
    }
  }

  // 8. Calling reset_votes RPC as anon must be rejected.
  // CRITICAL: This is the most dangerous call. It is safe ONLY because the database
  // revokes EXECUTE from public/anon and checks public.is_admin() inside the function.
  {
    const res = await apiRequest('/rest/v1/rpc/reset_votes', {
      method: 'POST',
      body: { p_confirmation: 'RESET' },
    });
    if (!res.ok) {
      pass(8, `POST /rest/v1/rpc/reset_votes rejected for anon (HTTP ${res.status})`);
    } else {
      fail(8, `CRITICAL: POST /rest/v1/rpc/reset_votes succeeded for anon (HTTP ${res.status})!`);
    }
  }

  // 9. Calling get_results RPC as anon depends on voting_settings.results_visible
  {
    const resultsVisible = Boolean(beforeSettings?.results_visible);
    const res = await apiRequest('/rest/v1/rpc/get_results', {
      method: 'POST',
      body: {},
    });

    if (!resultsVisible) {
      if (!res.ok) {
        pass(
          9,
          `POST /rest/v1/rpc/get_results rejected while results_visible=false (HTTP ${res.status})`
        );
      } else {
        fail(
          9,
          `POST /rest/v1/rpc/get_results returned data while results_visible=false (HTTP ${res.status})`
        );
      }
    } else if (res.ok) {
      const count = Array.isArray(res.json) ? res.json.length : 0;
      info(
        9,
        `POST /rest/v1/rpc/get_results allowed because results_visible=true (${count} rows)`
      );
    } else {
      fail(
        9,
        `POST /rest/v1/rpc/get_results failed unexpectedly while results_visible=true (HTTP ${res.status})`
      );
    }
  }

  // 10. Uploading to contestant-photos bucket as anon must be rejected
  {
    const res = await apiRequest('/storage/v1/object/contestant-photos/security-check.txt', {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain',
      },
      rawBody: 'security-check',
    });
    if (!res.ok) {
      pass(
        10,
        `POST /storage/v1/object/contestant-photos/security-check.txt rejected (HTTP ${res.status})`
      );
    } else {
      fail(10, `Anon storage upload succeeded unexpectedly (HTTP ${res.status})`);
    }
  }

  // 11. Public reads for contestants and voting_settings must succeed and expose no secret fields
  {
    const ALLOWED_CONTESTANT_KEYS = new Set([
      'id',
      'category',
      'contestant_number',
      'name',
      'description',
      'profile_image',
      'created_at',
    ]);
    const ALLOWED_SETTINGS_KEYS = new Set([
      'id',
      'voting_enabled',
      'results_visible',
      'voting_start_time',
      'voting_end_time',
      'updated_at',
    ]);

    const [contestantsRes, settingsRes] = await Promise.all([
      apiRequest('/rest/v1/contestants?select=*'),
      apiRequest('/rest/v1/voting_settings?select=*'),
    ]);

    if (!contestantsRes.ok || !Array.isArray(contestantsRes.json)) {
      fail(11, `GET /rest/v1/contestants failed (HTTP ${contestantsRes.status})`);
    } else if (!settingsRes.ok || !Array.isArray(settingsRes.json)) {
      fail(11, `GET /rest/v1/voting_settings failed (HTTP ${settingsRes.status})`);
    } else {
      const extraContestantKeys = new Set();
      for (const row of contestantsRes.json) {
        for (const key of Object.keys(row || {})) {
          if (!ALLOWED_CONTESTANT_KEYS.has(key)) extraContestantKeys.add(key);
        }
      }
      const extraSettingsKeys = new Set();
      for (const row of settingsRes.json) {
        for (const key of Object.keys(row || {})) {
          if (!ALLOWED_SETTINGS_KEYS.has(key)) extraSettingsKeys.add(key);
        }
      }

      if (extraContestantKeys.size > 0 || extraSettingsKeys.size > 0) {
        fail(
          11,
          `Unexpected columns exposed: contestants=[${[...extraContestantKeys].join(',')}] settings=[${[...extraSettingsKeys].join(',')}]`
        );
      } else {
        pass(
          11,
          `Public reads succeeded with safe columns only (${contestantsRes.json.length} contestants, ${settingsRes.json.length} settings row)`
        );
      }
    }
  }

  console.log('');
  if (failures === 0) {
    console.log('ALL SECURITY CHECKS PASSED');
    process.exit(0);
  } else {
    console.error(`SECURITY CHECKS FAILED: ${failures}`);
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Security check crashed:', err?.message || 'Unexpected error');
  process.exit(1);
});
