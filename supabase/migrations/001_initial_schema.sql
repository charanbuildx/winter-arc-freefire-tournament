-- ==============================================================================
-- WINTER ARC — FREE FIRE ESPORTS TOURNAMENT PLATFORM
-- Migration 001: Core Database Schema, Constraints, and Indexes
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Sequence for human-readable registration codes: WA-2026-0001
CREATE SEQUENCE IF NOT EXISTS public.registration_code_seq START WITH 1 INCREMENT BY 1;

-- 1. PROFILES
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  email TEXT UNIQUE NOT NULL,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'player' CHECK (role IN ('player', 'organizer', 'super_admin')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(lower(email));

-- 2. TOURNAMENTS
CREATE TABLE IF NOT EXISTS public.tournaments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL DEFAULT 'winter-arc-2026',
  title TEXT NOT NULL DEFAULT 'WINTER ARC — FREE FIRE TOURNAMENT',
  description TEXT NOT NULL DEFAULT 'Official WINTER ARC tournament details will be updated by the organizer.',
  tournament_date DATE NOT NULL DEFAULT DATE '2026-12-20',
  start_time TEXT,
  registration_deadline TIMESTAMPTZ,
  individual_fee INTEGER NOT NULL DEFAULT 25 CHECK (individual_fee >= 0),
  squad_fee INTEGER NOT NULL DEFAULT 100 CHECK (squad_fee >= 0),
  squad_size INTEGER NOT NULL DEFAULT 4 CHECK (squad_size >= 1 AND squad_size <= 8),
  registration_limit INTEGER CHECK (registration_limit IS NULL OR registration_limit > 0),
  prize_pool TEXT,
  status TEXT NOT NULL DEFAULT 'registration_open' CHECK (
    status IN ('draft', 'upcoming', 'registration_open', 'registration_closed', 'live', 'completed', 'cancelled')
  ),
  rules JSONB NOT NULL DEFAULT '[]'::jsonb,
  match_info JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. REGISTRATIONS
CREATE TABLE IF NOT EXISTS public.registrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_code TEXT UNIQUE NOT NULL,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  tournament_id UUID NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  registration_type TEXT NOT NULL CHECK (registration_type IN ('individual', 'squad')),
  player_name TEXT NOT NULL,
  free_fire_name TEXT NOT NULL,
  player_uid TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  state TEXT,
  city TEXT,
  age_confirmed BOOLEAN NOT NULL DEFAULT false,
  amount INTEGER NOT NULL CHECK (amount >= 0),
  registration_status TEXT NOT NULL DEFAULT 'pending_payment' CHECK (
    registration_status IN ('pending_payment', 'under_verification', 'approved', 'rejected', 'cancelled')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_registrations_tournament ON public.registrations(tournament_id);
CREATE INDEX IF NOT EXISTS idx_registrations_user ON public.registrations(user_id);
CREATE INDEX IF NOT EXISTS idx_registrations_code ON public.registrations(registration_code);
CREATE INDEX IF NOT EXISTS idx_registrations_status ON public.registrations(registration_status);
CREATE INDEX IF NOT EXISTS idx_registrations_uid ON public.registrations(player_uid);

-- Prevent duplicate active registration by the same user/email/phone in a tournament
CREATE UNIQUE INDEX IF NOT EXISTS uq_registrations_active_user
  ON public.registrations(tournament_id, user_id)
  WHERE registration_status <> 'cancelled';

CREATE UNIQUE INDEX IF NOT EXISTS uq_registrations_active_email
  ON public.registrations(tournament_id, lower(email))
  WHERE registration_status <> 'cancelled';

-- Atomic tournament-wide Free Fire UID lock (covers individuals + all 4 squad members)
CREATE TABLE IF NOT EXISTS public.tournament_player_uids (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  registration_id UUID NOT NULL REFERENCES public.registrations(id) ON DELETE CASCADE,
  free_fire_uid TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tournament_id, free_fire_uid)
);

CREATE INDEX IF NOT EXISTS idx_tournament_uids_reg ON public.tournament_player_uids(registration_id);

-- 4. SQUADS
CREATE TABLE IF NOT EXISTS public.squads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id UUID UNIQUE NOT NULL REFERENCES public.registrations(id) ON DELETE CASCADE,
  squad_name TEXT NOT NULL,
  captain_name TEXT NOT NULL,
  captain_email TEXT NOT NULL,
  captain_phone TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. SQUAD MEMBERS
CREATE TABLE IF NOT EXISTS public.squad_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  squad_id UUID NOT NULL REFERENCES public.squads(id) ON DELETE CASCADE,
  slot_number INTEGER NOT NULL CHECK (slot_number BETWEEN 1 AND 4),
  full_name TEXT NOT NULL,
  free_fire_name TEXT NOT NULL,
  free_fire_uid TEXT NOT NULL,
  phone TEXT,
  is_captain BOOLEAN NOT NULL DEFAULT false,
  UNIQUE (squad_id, slot_number)
);

CREATE INDEX IF NOT EXISTS idx_squad_members_squad ON public.squad_members(squad_id);
CREATE INDEX IF NOT EXISTS idx_squad_members_uid ON public.squad_members(free_fire_uid);

-- 6. PAYMENTS
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id UUID UNIQUE NOT NULL REFERENCES public.registrations(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL CHECK (amount >= 0),
  payment_method TEXT NOT NULL DEFAULT 'upi_qr' CHECK (payment_method IN ('upi_qr', 'razorpay')),
  utr_number TEXT,
  screenshot_path TEXT,
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (
    payment_status IN (
      'unpaid',
      'submitted',
      'under_verification',
      'approved',
      'rejected',
      'refund_requested',
      'refunded'
    )
  ),
  verification_notes TEXT,
  verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payments_status ON public.payments(payment_status);
CREATE UNIQUE INDEX IF NOT EXISTS uq_payments_active_utr
  ON public.payments(upper(utr_number))
  WHERE utr_number IS NOT NULL AND payment_status NOT IN ('rejected', 'refunded');

-- 7. PAYMENT EVENTS (Immutable Audit Trail)
CREATE TABLE IF NOT EXISTS public.payment_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID NOT NULL REFERENCES public.payments(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  performed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_events_payment ON public.payment_events(payment_id);

-- 8. ANNOUNCEMENTS
CREATE TABLE IF NOT EXISTS public.announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  published_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_announcements_tournament ON public.announcements(tournament_id, published_at DESC);

-- 9. MATCHES
CREATE TABLE IF NOT EXISTS public.matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  match_name TEXT NOT NULL,
  match_date TIMESTAMPTZ,
  room_id TEXT,
  room_password TEXT,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'live', 'completed', 'cancelled')),
  results_published BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_matches_tournament ON public.matches(tournament_id);

-- 10. MATCH RESULTS
CREATE TABLE IF NOT EXISTS public.match_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  registration_id UUID NOT NULL REFERENCES public.registrations(id) ON DELETE CASCADE,
  placement INTEGER NOT NULL CHECK (placement >= 1),
  kills INTEGER NOT NULL DEFAULT 0 CHECK (kills >= 0),
  points INTEGER NOT NULL DEFAULT 0 CHECK (points >= 0),
  is_approved BOOLEAN NOT NULL DEFAULT false,
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  UNIQUE (match_id, registration_id)
);

CREATE INDEX IF NOT EXISTS idx_match_results_match ON public.match_results(match_id);
CREATE INDEX IF NOT EXISTS idx_match_results_reg ON public.match_results(registration_id);

-- 11. SITE SETTINGS
CREATE TABLE IF NOT EXISTS public.site_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  setting_key TEXT UNIQUE NOT NULL,
  setting_value JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_protected BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 12. ACTIVITY LOGS
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON public.activity_logs(created_at DESC);

-- 13. NOTIFICATIONS
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  tournament_id UUID REFERENCES public.tournaments(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT false,
  link TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications(user_id, created_at DESC);
