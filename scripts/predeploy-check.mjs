#!/usr/bin/env node
/**
 * scripts/predeploy-check.mjs
 * Pre-deployment safety checks for the Ambo Pageant Voting app.
 * Node 20+, zero external dependencies.
 *
 * Checks performed:
 *  1. Scan project source files for dangerous secret patterns
 *  2. Scan dist/ for the same patterns (run after `npm run build`)
 *  3. Verify .env.example exists and has only empty values
 *  4. Verify vercel.json is valid JSON, contains the SPA rewrite,
 *     and contains the CSP-Report-Only header
 *
 * Never prints matched secret values — only file path and line number.
 * Exits with code 1 if any check fails.
 */

import fs from 'fs';
import path from 'path';

// ─── Configuration ────────────────────────────────────────────────────────────

const ROOT = path.resolve(import.meta.dirname, '..');

/** Directories to exclude when scanning the project source. */
const SOURCE_EXCLUDES = new Set([
  'node_modules',
  'dist',
  '.git',
  '.vercel',
  'coverage',
]);

/**
 * File extensions to scan for secrets in source.
 * Excludes .md — documentation files legitimately mention secret key
 * prefixes as reference text (e.g. README, this script's own comments).
 */
const SOURCE_SCAN_EXTENSIONS = new Set([
  '.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs',
  '.json', '.env', '.html', '.css', '.yaml', '.yml',
]);

/** Extensions to scan inside dist/. */
const DIST_SCAN_EXTENSIONS = new Set(['.js', '.html', '.css', '.json']);

/**
 * Source files to skip entirely — the predeploy script itself contains
 * the pattern strings as regex literals, not actual secrets.
 */
const SOURCE_FILE_EXCLUDES = new Set([
  path.resolve(ROOT, 'scripts', 'predeploy-check.mjs'),
]);

/**
 * Dangerous patterns for source files.
 * Each entry: { label, regex, distSafePattern? }
 *
 * distSafePattern: if set, a line in dist/ that ALSO matches this regex
 * is considered a known-safe vendor occurrence and is not flagged.
 * Use this for strings that legitimately appear in bundled dependencies
 * (e.g. Supabase's own key-type classifier).
 */
const DANGEROUS_PATTERNS = [
  {
    label: 'service_role key',
    // "service_role" appears in Supabase JWT payloads and service-role keys.
    // Safe vendor pattern: appears as a quoted string value in key-type logic.
    regex: /service_role/,
    // In vendor bundles it appears as a string literal in comparisons like
    // === "service_role" or startsWith("service_role") — flag only raw
    // values that look like they could be an actual JWT or key assignment.
    distSafePattern: /[=(`'"]\s*["'`]service_role["'`]/,
  },
  {
    label: 'Supabase secret key prefix (sb_secret_)',
    // Real secret keys start with sb_secret_. The Supabase JS bundle
    // contains .startsWith(`sb_secret_`) as a key-type classifier — that
    // is vendor code, not a leaked secret.
    regex: /sb_secret_/,
    distSafePattern: /startsWith\([`'"]sb_secret_/,
  },
  {
    label: 'Google OAuth client secret prefix (GOCSPX-)',
    regex: /GOCSPX-/,
    // No known safe vendor pattern — any occurrence is a real leak.
    distSafePattern: null,
  },
  {
    label: 'Long JWT token (eyJ... > 100 chars)',
    // Matches eyJ followed by enough base64url chars to form a JWT.
    // We detect but do NOT print the value.
    regex: /eyJ[A-Za-z0-9\-_]{98,}/,
    distSafePattern: null,
  },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

let passed = 0;
let failed = 0;

function pass(label) {
  console.log(`  ✅ PASS  ${label}`);
  passed++;
}

function fail(label, detail = '') {
  console.error(`  ❌ FAIL  ${label}${detail ? `\n         ${detail}` : ''}`);
  failed++;
}

function info(msg) {
  console.log(`         ${msg}`);
}

/** Recursively collect files under dir, skipping excluded directory names. */
function collectFiles(dir, excludeDirs = new Set()) {
  const results = [];
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return results;
  }
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (!excludeDirs.has(entry.name)) {
        results.push(...collectFiles(path.join(dir, entry.name), excludeDirs));
      }
    } else if (entry.isFile()) {
      results.push(path.join(dir, entry.name));
    }
  }
  return results;
}

/**
 * Scan files for dangerous patterns.
 * @param {string} dir - Root directory to scan.
 * @param {Set<string>} excludeDirs - Directory names to skip.
 * @param {Set<string>} extensions - File extensions to include.
 * @param {Set<string>} fileExcludes - Absolute file paths to skip.
 * @param {boolean} applyDistSafe - When true, skip lines that match a
 *   pattern's distSafePattern (vendor-bundle false-positive suppression).
 * @returns {number} Number of violations found.
 */
function scanForSecrets(dir, excludeDirs, extensions, fileExcludes, applyDistSafe) {
  const files = collectFiles(dir, excludeDirs).filter(
    (f) =>
      extensions.has(path.extname(f).toLowerCase()) &&
      !fileExcludes.has(f)
  );

  let violations = 0;

  for (const filePath of files) {
    let content;
    try {
      content = fs.readFileSync(filePath, 'utf8');
    } catch {
      continue;
    }
    const lines = content.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      for (const { label, regex, distSafePattern } of DANGEROUS_PATTERNS) {
        if (!regex.test(line)) continue;

        // Suppress known-safe vendor patterns in dist when requested
        if (applyDistSafe && distSafePattern && distSafePattern.test(line)) {
          continue;
        }

        const rel = path.relative(ROOT, filePath).replace(/\\/g, '/');
        // Print location only — never the matched value
        info(`Found "${label}" at ${rel}:${i + 1}`);
        violations++;
      }
    }
  }

  return violations;
}

// ─── Check 1: Scan project source files ───────────────────────────────────────

console.log('\n── Check 1: Scan project source files for secret patterns ──');

const srcViolations = scanForSecrets(
  ROOT,
  SOURCE_EXCLUDES,
  SOURCE_SCAN_EXTENSIONS,
  SOURCE_FILE_EXCLUDES,
  false // source files: do not apply distSafePattern suppression
);

if (srcViolations === 0) {
  pass('No dangerous patterns found in source files');
} else {
  fail(
    `Found ${srcViolations} dangerous pattern(s) in source files`,
    'Remove or rotate the secret, then re-run this check.'
  );
}

// ─── Check 2: Scan dist/ ──────────────────────────────────────────────────────

console.log('\n── Check 2: Scan dist/ for secret patterns ──');

const distDir = path.join(ROOT, 'dist');
if (!fs.existsSync(distDir)) {
  fail('dist/ directory not found', 'Run `npm run build` before `npm run predeploy`.');
} else {
  const distViolations = scanForSecrets(
    distDir,
    new Set(),
    DIST_SCAN_EXTENSIONS,
    new Set(),
    true // dist: suppress known-safe vendor-bundle occurrences
  );
  if (distViolations === 0) {
    pass('No dangerous patterns found in dist/');
  } else {
    fail(
      `Found ${distViolations} dangerous pattern(s) in dist/`,
      'A secret may have leaked into the production bundle. Check vite.config.ts for a `define:` block exposing env values.'
    );
  }
}

// ─── Check 3: .env.example exists with empty values ───────────────────────────

console.log('\n── Check 3: .env.example exists with only empty values ──');

const envExamplePath = path.join(ROOT, '.env.example');
if (!fs.existsSync(envExamplePath)) {
  fail('.env.example does not exist');
} else {
  const lines = fs.readFileSync(envExamplePath, 'utf8').split('\n');
  const nonEmptyValues = lines.filter((line) => {
    const trimmed = line.trim();
    // Skip blank lines and comments
    if (!trimmed || trimmed.startsWith('#')) return false;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) return false;
    const value = trimmed.slice(eqIdx + 1).trim();
    return value.length > 0;
  });

  if (nonEmptyValues.length === 0) {
    pass('.env.example exists and all values are empty');
  } else {
    fail(
      `.env.example has ${nonEmptyValues.length} non-empty value(s)`,
      'All values in .env.example must be empty (e.g. VITE_SUPABASE_URL=). Remove the actual values.'
    );
    for (const line of nonEmptyValues) {
      // Print the key name only, never the value
      const key = line.split('=')[0].trim();
      info(`Non-empty key: ${key}`);
    }
  }
}

// ─── Check 4: vercel.json is valid JSON with rewrite + CSP header ─────────────

console.log('\n── Check 4: vercel.json structure ──');

const vercelJsonPath = path.join(ROOT, 'vercel.json');
if (!fs.existsSync(vercelJsonPath)) {
  fail('vercel.json does not exist');
} else {
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(vercelJsonPath, 'utf8'));
    pass('vercel.json is valid JSON');
  } catch (err) {
    fail('vercel.json is not valid JSON', err.message);
    parsed = null;
  }

  if (parsed !== null) {
    // SPA rewrite: rewrites array must contain destination: /index.html
    const hasRewrite =
      Array.isArray(parsed.rewrites) &&
      parsed.rewrites.some((r) => r.destination === '/index.html');
    if (hasRewrite) {
      pass('vercel.json contains the SPA rewrite to /index.html');
    } else {
      fail(
        'vercel.json is missing the SPA rewrite',
        'Add: { "source": "/(.*)", "destination": "/index.html" } to the rewrites array.'
      );
    }

    // CSP-Report-Only header present in at least one header rule
    const allHeaders = (parsed.headers ?? []).flatMap((rule) => rule.headers ?? []);
    const hasCspReportOnly = allHeaders.some(
      (h) =>
        typeof h.key === 'string' &&
        h.key.toLowerCase() === 'content-security-policy-report-only'
    );
    if (hasCspReportOnly) {
      pass('vercel.json contains Content-Security-Policy-Report-Only header');
    } else {
      fail(
        'vercel.json is missing Content-Security-Policy-Report-Only header',
        'Add the CSP-Report-Only header to the headers array in vercel.json.'
      );
    }
  }
}

// ─── Summary ──────────────────────────────────────────────────────────────────

const total = passed + failed;
console.log(`\n${'─'.repeat(52)}`);
console.log(`Predeploy checks: ${passed}/${total} passed`);

if (failed > 0) {
  console.error(`\n🚫  ${failed} check(s) failed. Fix the issues above before deploying.\n`);
  process.exit(1);
} else {
  console.log(`\n🚀  All checks passed. Safe to deploy.\n`);
}
