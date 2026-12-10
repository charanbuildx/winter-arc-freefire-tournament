# WINTER ARC — Free Fire Esports Tournament Platform

Production-ready full-stack esports tournament management web application built with **Next.js (App Router, TypeScript)**, **Tailwind CSS**, **Framer Motion**, **GSAP**, **Three.js / React Three Fiber**, and **Supabase** (PostgreSQL, Auth, Storage, Row-Level Security).

> **Affiliation Notice:** WINTER ARC is an independent community esports tournament platform and is not officially affiliated with or endorsed by Garena.

---

## Key Features

- **Cinematic 3D Esports Design:** Deep black, charcoal glass, metallic silver, icy white, and neon frost-blue UI with React Three Fiber 3D crystalline emblem & snow particles plus automatic `prefers-reduced-motion` and **Lite Mode** Android fallback.
- **Registration Engine:**
  - Individual Player (`₹25`) & Squad of Four (`₹100`)
  - Unlimited capacity by default (configurable limit & deadline by Admin)
  - Atomic Postgres RPC (`WA-2026-0001` sequential code generator)
  - Tournament-wide duplicate Free Fire UID lock across both individuals and all 4 squad members
- **Version 1 UPI QR Payment System (Modular for V2):**
  - Displays organizer UPI QR code, UPI ID, and mobile `upi://pay` deep link
  - Private screenshot upload (`payment-screenshots` bucket, signed URL access only) + unique UTR validation
  - Manual Organizer verification queue (`Approve`, `Reject`, `Under Verification`, `Refunded`) + immutable `payment_events` audit log
- **Three Role-Based Portals:**
  - **Player Dashboard (`/dashboard`):** Registration & payment tracking, squad roster, announcements, notifications, and **payment-gated Room ID & Password**
  - **Organizer Admin Dashboard (`/admin/organizer`):** Live revenue breakdown (`Approved Individual × ₹25 + Approved Squads × ₹100`), search/filter table, CSV & Excel (`.xlsx`) exports, payment verification, tournament/UPI QR/match/leaderboard management
  - **Developer Super Admin Dashboard (`/admin/super`):** CMS & hero editor, theme & 3D controls, banner upload, registration form controls, organizer account creation/deactivation, database stats, activity logs, and maintenance mode

---

## Required Credentials (`.env.local`)

Copy `.env.example` to `.env.local` and fill in your Supabase credentials:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

> **Security:** Never expose `SUPABASE_SERVICE_ROLE_KEY` in client code or commit `.env.local`.

---

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Apply Supabase SQL Migrations (in order):**
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_functions_and_triggers.sql`
   - `supabase/migrations/003_rls_and_storage.sql`
   - `supabase/migrations/004_upgrade_iqooxlucky_features.sql`
   - `supabase/bootstrap_production.sql` (initializes the WINTER ARC — IQOOXLUCKY ESPORTS ARENA tournament shell, 14 initial rules, ₹1,000 prize pool, 12 slots, and default settings)
   - *(Optional local dev only)* `supabase/seed_demo.sql` (adds `[DEMO]` labeled sample rules & FAQ)
3. **Create your initial Developer Super Admin:**
   Sign up via `/login`, then promote your user in Supabase SQL Editor:
   ```sql
   UPDATE public.profiles
   SET role = 'super_admin'
   WHERE email = 'your-developer-email@example.com';
   ```
4. **Run locally:**
   ```bash
   npm run dev
   ```
5. **Run checks:**
   ```bash
   npm run typecheck
   npm run test
   npm run build
   ```
