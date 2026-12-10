# Testing & Security Verification Guide

## 1. Automated Unit Tests (`node --test`)

Run:
```bash
npm run test
```

Covers:
- Collected revenue math (`Approved Individual × ₹25 + Approved Squads × ₹100`, strictly excluding pending/rejected/cancelled)
- Individual & Squad Zod validation schemas (Indian phone normalization, Free Fire UID 5-15 digit rules, intra-squad duplicate UID blocking)
- Version 1 payment provider lock (UPI QR enabled, Razorpay blocked in V1)
- CSV formula-injection escaping
- Sliding-window rate limiter

---

## 2. Typecheck, Lint & Production Build

```bash
npm run typecheck
npm run lint
npm run build
```

---

## 3. Database RLS & Security Verification Checklist

Verify these behaviors against a live Supabase instance:

1. **Privilege Escalation Prevention:**
   - Attempt `UPDATE profiles SET role = 'super_admin'` as a logged-in `player` or `organizer` via Supabase client -> **MUST FAIL** (`Forbidden: only super_admin can modify roles or permissions`).
   - Attempt to modify `site_settings` where `is_protected = true` as an `organizer` -> **MUST FAIL** (`403` / RLS violation).
2. **Payment Self-Approval Block:**
   - Attempt `UPDATE payments SET payment_status = 'approved'` using a `player` JWT -> **MUST FAIL** via RLS (`Admins can manage payments` only).
   - Submitting a screenshot via `/api/payments/submit` sets status to `submitted`, never `approved`.
3. **Private Screenshot Isolation:**
   - Access `payment-screenshots` bucket URL directly without signing -> **MUST FAIL** (bucket is private).
   - Call `POST /api/payments/screenshot` as Player B for Player A's path -> **MUST RETURN `403`**.
4. **Room Credential Gate:**
   - Unapproved player querying `public_matches` sees schedule without `room_id` / `room_password`.
   - Unapproved player querying `matches` directly via Supabase client returns 0 rows (`has_approved_registration` RLS check).
5. **Duplicate UID Protection:**
   - Register an Individual with UID `1234567890`, then attempt to register a Squad containing `1234567890` -> **MUST FAIL** at `tournament_player_uids` unique constraint.
