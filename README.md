# ambo-pageant-voting

Online voting web application for the **Ambo University (Woliso Campus) Tourism Week Beauty Pageant**, organized by the Tourism and Hotel Management Department.

## Local Development

1. Install dependencies:
   ```bash
   npm install
   ```
2. Start the development server:
   ```bash
   npm run dev
   ```
3. Build for production:
   ```bash
   npm run build
   ```
4. Preview the production build locally:
   ```bash
   npm run preview
   ```

## Testing

All verification scripts use Node 20+ built-in `fetch` and read `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from `.env` via `--env-file=.env`. Never run load tests against the live event while voters are actively voting.

### 1. Security Check (`scripts/security-check.mjs`)
Simulates an unauthenticated caller using only the anon key to verify RLS policies, RPC restrictions (`cast_vote`, `get_my_votes`, `get_admin_stats`, `reset_votes`, `get_results`), storage upload denial, and safe public reads.

- **When to run**: After running or editing database setup, before opening voting, and after any security/config change.
- **Command**:
  ```bash
  npm run check:security
  ```

### 2. Concurrency / Duplicate-Vote Test (`scripts/concurrency-test.mjs`)
Fires 50 simultaneous `cast_vote` requests against the first contestant and 20 simultaneous requests per remaining contestant using a **throwaway** Google voter's `access_token`, verifying that exactly 1 vote per contestant is recorded and no duplicates exist.

- **How to get `TEST_ACCESS_TOKEN`**:
  1. Sign in on the public voting page using a throwaway Google test account.
  2. Open browser **DevTools -> Application -> Local Storage -> your site origin**.
  3. Find the key starting with `sb-` and ending with `-auth-token`.
  4. Copy the `access_token` string from that JSON object. It expires in about 1 hour. **Never commit, save to a file, or share this token.**
- **When to run**: Pre-event staging verification while voting is open, followed by resetting test votes from the Admin Danger Zone (`/admin/voting`).
- **Command**:
  ```bash
  TEST_ACCESS_TOKEN="paste-token-here" npm run test:concurrency
  ```
  (If the test account already has votes and you intentionally want to re-run without resetting first, pass `ALLOW_EXISTING_VOTES=1`.)

### 3. Read Load Test (`scripts/read-load-test.mjs`)
Simulates public first-load traffic (anon reads for `contestants` and `voting_settings`). Defaults to `300` page loads (`600` requests) at concurrency `50` (capped at `1000` loads and `100` concurrency). Passes when there are `0` failures and `p95` latency is under `2000 ms`.

- **When to run**: Before the event opens to verify read latency and connection capacity. **Do not run during the live event.**
- **Command**:
  ```bash
  npm run test:reads
  ```
  Optional overrides:
  ```bash
  LOAD_USERS=500 LOAD_CONCURRENCY=75 npm run test:reads
  ```

### 4. Read-Only Database Audit (`supabase/04_audit.sql`)
Run `supabase/04_audit.sql` in the Supabase SQL Editor before the event to inspect RLS flags, policies, table/function privileges, storage bucket rules, realtime publications, row counts, and duplicate/orphan integrity checks.

---

## Deployment

### Pre-deployment checklist

Before pushing, run the predeploy check. It builds the project and scans for secret leaks, verifies `.env.example` has empty values, and validates `vercel.json`:

```bash
npm run predeploy
```

All checks must show `✅ PASS` before continuing.

---

### 1. Push to GitHub

```bash
git init                        # skip if the repo already exists
git add .
git commit -m "chore: phase 7 deployment preparation"
git remote add origin https://github.com/<your-username>/<repo-name>.git
git push -u origin main
```

> **Never commit `.env`**. It is excluded by `.gitignore`. Environment variables are set directly in Vercel (see step 3).

---

### 2. Import into Vercel

1. Go to [vercel.com/new](https://vercel.com/new) and click **Import Git Repository**.
2. Select your GitHub repo.
3. Set the following build settings:

   | Setting | Value |
   |---|---|
   | Framework Preset | **Vite** |
   | Build Command | `npm run build` |
   | Output Directory | `dist` |
   | Install Command | `npm install` (default) |

4. Click **Deploy**. The first deploy will fail on the env-var check if variables are not yet set — that is fine; set them in step 3 and redeploy.

---

### 3. Set environment variables in Vercel

In your Vercel project, go to **Settings → Environment Variables** and add:

| Variable | Required | Description |
|---|---|---|
| `VITE_SUPABASE_URL` | ✅ Yes | Your Supabase project URL, e.g. `https://xxxx.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | ✅ Yes | The `anon` / `publishable` key from Supabase → Project Settings → API |
| `VITE_SITE_URL` | Optional | Your production domain, e.g. `https://my-site.vercel.app`. When set, `og:url`, `og:image`, and `twitter:image` are injected into the built HTML. |

Apply to **Production**, **Preview**, and **Development** environments as appropriate, then trigger a redeploy.

> `VITE_SUPABASE_ANON_KEY` is the **anon/publishable** key only. Never add the `service_role` secret key to Vercel or any client-accessible config.

---

### 4. Update Supabase URL configuration

After your production domain is known, update Supabase so OAuth redirects and magic links reach the right URL.

**Supabase Dashboard → Authentication → URL Configuration:**

| Field | Value |
|---|---|
| Site URL | `https://<your-domain>` |
| Redirect URLs (add) | `https://<your-domain>/**` |

**Google Cloud Console → APIs & Services → Credentials → your OAuth 2.0 Client:**

| Field | Value |
|---|---|
| Authorised JavaScript origins | `https://<your-domain>` |
| Authorised redirect URIs | `https://<your-supabase-project>.supabase.co/auth/v1/callback` |

After saving Google credentials, allow up to 5 minutes for the change to propagate.

---

### 5. og:image asset

Place a `1200 × 630 px` PNG at `public/og-image.png`. This file is served as `/og-image.png` in production and referenced by the `og:image` / `twitter:image` tags when `VITE_SITE_URL` is set.

A suitable image: the project logo centred on a cream/royal-blue background (`#F5F0E8` / `#172554`) with the text **"Ambo University — Tourism Week Beauty Pageant"**. Any image editor or Canva will work. The file is not auto-generated by this project.

---

### 6. Switch CSP from report-only to enforcing

Currently `vercel.json` sends `Content-Security-Policy-Report-Only`, which lets the browser log violations without blocking anything. To move to full enforcement:

1. In `vercel.json`, find the header with key `"Content-Security-Policy-Report-Only"`.
2. Rename the key to `"Content-Security-Policy"`.
3. Commit and redeploy.

**Before enforcing**, open the site in Chrome, open DevTools → **Console**, and filter for `Content-Security-Policy`. Resolve every violation shown. Common causes:
- Inline scripts added by browser extensions (not your code — ignore these).
- A new external origin in a future dependency update — add it to the policy.

---

### Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `redirect_uri_mismatch` after Google sign-in | The Authorised JavaScript origin or redirect URI in Google Cloud Console does not match the production domain | Add the exact production URL to both fields in Google Cloud Console. Wait ~5 minutes. |
| "Configuration missing" banner on the live site | `VITE_SUPABASE_URL` or `VITE_SUPABASE_ANON_KEY` not set in Vercel | Add both env variables in Vercel → Settings → Environment Variables, then redeploy. |
| Blank page on hard refresh (e.g. `/admin`) | Vercel is not rewriting unknown paths to `index.html` | Confirm `vercel.json` has the rewrite `{ "source": "/(.*)", "destination": "/index.html" }`. |
| "Sign-in does not work inside this app" banner | User opened the link inside the Telegram, Instagram, or Facebook in-app browser | The app detects this and shows instructions. Users must open the link in Chrome or Safari. Google OAuth is blocked by in-app WebViews by design. |
