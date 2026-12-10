# Deployment & Vercel Production Guide — WINTER ARC

## 1. Supabase Database Setup (Apply Before Live Registrations)

Run these scripts **in order** inside **Supabase Dashboard → SQL Editor** (`https://vfgrnmsvywqajnnaovdk.supabase.co`):

1. `supabase/migrations/001_initial_schema.sql` — 14 core tables, indexes, constraints, `WA-2026-XXXX` sequence
2. `supabase/migrations/002_functions_and_triggers.sql` — Auth profile trigger, privilege guards, atomic `create_tournament_registration` RPC
3. `supabase/migrations/003_rls_and_storage.sql` — Row-Level Security policies, `public_matches` view, and `payment-screenshots` / `site-assets` storage buckets
4. `supabase/migrations/004_upgrade_iqooxlucky_features.sql` — IQOOXLUCKY metadata, `registration_opens_at`, `₹1,000` prize pool, `12` slots, 14 initial rules, visual editor settings
5. `supabase/bootstrap_production.sql` — Production tournament shell & default settings *(do NOT run `seed_demo.sql` in production)*

---

## 2. Vercel Production Deployment

1. Open [vercel.com](https://vercel.com/) and sign in with your GitHub account.
2. Click **Add New → Project** and import `charanbuildx/winter-arc-freefire-tournament`.
3. Confirm:
   - **Framework Preset:** `Next.js`
   - **Root Directory:** `./`
4. Add **Environment Variables** in **Project Settings → Environment Variables** (Production, Preview, and Development):
   - `NEXT_PUBLIC_SUPABASE_URL` = `https://vfgrnmsvywqajnnaovdk.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = `<your sb_publishable_... key from Supabase API Keys>`
   - `SUPABASE_SERVICE_ROLE_KEY` = `<your sb_secret_... key from Supabase API Keys>` *(Server-only; never prefix with `NEXT_PUBLIC_`)*
   - `NEXT_PUBLIC_SITE_URL` = `https://<your-vercel-domain>.vercel.app`
5. Click **Deploy**.

---

## 3. Supabase Authentication & URL Configuration (After Vercel Deploy)

In **Supabase Dashboard → Authentication → URL Configuration**:
- **Site URL:** `https://<your-vercel-domain>.vercel.app`
- **Redirect URLs:** Add:
  - `https://<your-vercel-domain>.vercel.app/auth/callback`
  - `https://<your-vercel-domain>.vercel.app/auth/reset-password`
  - `https://*-<your-vercel-team>.vercel.app/**` *(optional, for Vercel Preview deployments)*
  - `http://localhost:3000/auth/callback`
  - `http://localhost:3000/auth/reset-password`

---

## 4. Production Smoke Checks

1. Visit `https://<your-vercel-domain>.vercel.app/api/health` and confirm:
   - `ok: true`, `supabaseConnected: true`, `schemaReady: true`
   - All 14 `tables` show `true`
   - Both `storageBuckets` (`payment-screenshots`, `site-assets`) show `true`
2. Verify `/register/individual` and `/register/squad` load with zero yellow env warnings.
3. Sign up via `/login`, promote your Developer Super Admin in Supabase SQL Editor (`UPDATE public.profiles SET role = 'super_admin' WHERE email = '...';`), and configure your Organizer account & UPI QR settings.

---

## 5. Free-Tier Limits & Upgrade Notes
- **Supabase Free Tier:** 500 MB DB, 50,000 MAUs, 1 GB storage, 2 GB bandwidth/month (projects pause after 7 days of inactivity; upgrade to Pro $25/mo before high-traffic live events).
- **Vercel Hobby Tier:** Generous bandwidth/serverless executions for personal/community sites; upgrade to Vercel Pro if commercial SLA/team seats are needed.
