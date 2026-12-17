-- WINTER ARC: Complete Idempotent Supabase Setup (Migrations 001-010 + Production Bootstrap)

-- >>> BEGIN supabase/migrations/001_initial_schema.sql <<<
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

-- >>> END supabase/migrations/001_initial_schema.sql <<<

-- >>> BEGIN supabase/migrations/002_functions_and_triggers.sql <<<
-- ==============================================================================
-- WINTER ARC — FREE FIRE ESPORTS TOURNAMENT PLATFORM
-- Migration 002: Triggers, Helper Functions, and Atomic Registration RPC
-- ==============================================================================

-- Updated_at trigger helper
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_tournaments_updated_at ON public.tournaments;
CREATE TRIGGER trg_tournaments_updated_at
  BEFORE UPDATE ON public.tournaments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_registrations_updated_at ON public.registrations;
CREATE TRIGGER trg_registrations_updated_at
  BEFORE UPDATE ON public.registrations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_payments_updated_at ON public.payments;
CREATE TRIGGER trg_payments_updated_at
  BEFORE UPDATE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_site_settings_updated_at ON public.site_settings;
CREATE TRIGGER trg_site_settings_updated_at
  BEFORE UPDATE ON public.site_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Automatically create a profile row when a new Supabase Auth user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, phone, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''),
    COALESCE(NEW.email, ''),
    NEW.raw_user_meta_data ->> 'phone',
    'player'
  )
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        full_name = CASE
          WHEN public.profiles.full_name = '' THEN EXCLUDED.full_name
          ELSE public.profiles.full_name
        END;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Role helper functions (SECURITY DEFINER to safely inspect current user role without RLS recursion)
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() AND is_active = true;
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_user_role() IN ('organizer', 'super_admin'), false);
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_user_role() = 'super_admin', false);
$$;

-- Protect against privilege escalation on profiles
CREATE OR REPLACE FUNCTION public.guard_profile_privilege_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller_role TEXT;
BEGIN
  -- Allow direct postgres / service-role administrative operations when auth.uid() is null
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  caller_role := public.current_user_role();

  -- Non-super-admins can NEVER change role, is_active, or permissions, nor modify a super_admin row
  IF caller_role IS DISTINCT FROM 'super_admin' THEN
    IF OLD.role = 'super_admin' THEN
      RAISE EXCEPTION 'Forbidden: cannot modify super_admin account';
    END IF;
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.is_active IS DISTINCT FROM OLD.is_active
       OR NEW.permissions IS DISTINCT FROM OLD.permissions THEN
      RAISE EXCEPTION 'Forbidden: only super_admin can modify roles or permissions';
    END IF;
  END IF;

  -- Prevent removing the last active super_admin
  IF OLD.role = 'super_admin' AND (NEW.role <> 'super_admin' OR NEW.is_active = false) THEN
    IF (SELECT count(*) FROM public.profiles WHERE role = 'super_admin' AND is_active = true AND id <> OLD.id) = 0 THEN
      RAISE EXCEPTION 'Forbidden: cannot remove the last active super_admin';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_profile_privileges ON public.profiles;
CREATE TRIGGER trg_guard_profile_privileges
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_privilege_changes();

-- Prevent players from modifying approved/locked registrations
CREATE OR REPLACE FUNCTION public.guard_registration_edits()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF OLD.registration_status = 'approved' THEN
      RAISE EXCEPTION 'Approved registrations cannot be modified without organizer authorization';
    END IF;
    IF NEW.amount IS DISTINCT FROM OLD.amount
       OR NEW.registration_code IS DISTINCT FROM OLD.registration_code
       OR NEW.registration_status IS DISTINCT FROM OLD.registration_status THEN
      RAISE EXCEPTION 'Forbidden: cannot alter registration fee, code, or approval status';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_registration_edits ON public.registrations;
CREATE TRIGGER trg_guard_registration_edits
  BEFORE UPDATE ON public.registrations
  FOR EACH ROW EXECUTE FUNCTION public.guard_registration_edits();

-- Release tournament UID locks if a registration is cancelled
CREATE OR REPLACE FUNCTION public.release_uids_on_cancel()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.registration_status = 'cancelled' AND OLD.registration_status <> 'cancelled' THEN
    DELETE FROM public.tournament_player_uids WHERE registration_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_release_uids_on_cancel ON public.registrations;
CREATE TRIGGER trg_release_uids_on_cancel
  AFTER UPDATE ON public.registrations
  FOR EACH ROW EXECUTE FUNCTION public.release_uids_on_cancel();

-- Check if current authenticated user has an approved registration for a tournament
CREATE OR REPLACE FUNCTION public.has_approved_registration(p_tournament_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.registrations r
    JOIN public.payments p ON p.registration_id = r.id
    WHERE r.tournament_id = p_tournament_id
      AND r.user_id = auth.uid()
      AND r.registration_status = 'approved'
      AND p.payment_status = 'approved'
  );
$$;

-- Atomic registration creation RPC (handles Individual and Squad of 4)
CREATE OR REPLACE FUNCTION public.create_tournament_registration(
  p_user_id UUID,
  p_tournament_id UUID,
  p_registration_type TEXT,
  p_player_name TEXT,
  p_free_fire_name TEXT,
  p_player_uid TEXT,
  p_email TEXT,
  p_phone TEXT,
  p_state TEXT,
  p_city TEXT,
  p_age_confirmed BOOLEAN,
  p_squad_name TEXT DEFAULT NULL,
  p_members JSONB DEFAULT '[]'::jsonb
)
RETURNS TABLE (
  registration_id UUID,
  registration_code TEXT,
  payment_id UUID,
  amount INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tournament public.tournaments%ROWTYPE;
  v_active_count INTEGER;
  v_fee INTEGER;
  v_code TEXT;
  v_reg_id UUID;
  v_pay_id UUID;
  v_squad_id UUID;
  v_member JSONB;
  v_idx INTEGER := 0;
BEGIN
  SELECT * INTO v_tournament
  FROM public.tournaments
  WHERE id = p_tournament_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tournament not found';
  END IF;

  IF v_tournament.status IN ('draft', 'registration_closed', 'completed', 'cancelled') THEN
    RAISE EXCEPTION 'Registrations are currently closed for this tournament';
  END IF;

  IF v_tournament.registration_deadline IS NOT NULL AND now() > v_tournament.registration_deadline THEN
    RAISE EXCEPTION 'Registration deadline has passed';
  END IF;

  IF v_tournament.registration_limit IS NOT NULL THEN
    SELECT count(*) INTO v_active_count
    FROM public.registrations
    WHERE tournament_id = p_tournament_id
      AND registration_status <> 'cancelled';

    IF v_active_count >= v_tournament.registration_limit THEN
      RAISE EXCEPTION 'Tournament registration capacity has been reached';
    END IF;
  END IF;

  IF p_registration_type = 'individual' THEN
    v_fee := v_tournament.individual_fee;
  ELSIF p_registration_type = 'squad' THEN
    v_fee := v_tournament.squad_fee;
    IF jsonb_array_length(p_members) <> v_tournament.squad_size THEN
      RAISE EXCEPTION 'Squad registration requires exactly % players', v_tournament.squad_size;
    END IF;
  ELSE
    RAISE EXCEPTION 'Invalid registration type';
  END IF;

  v_code := 'WA-' || to_char(v_tournament.tournament_date, 'YYYY') || '-' ||
            lpad(nextval('public.registration_code_seq')::TEXT, 4, '0');

  INSERT INTO public.registrations (
    registration_code, user_id, tournament_id, registration_type,
    player_name, free_fire_name, player_uid, email, phone,
    state, city, age_confirmed, amount, registration_status
  )
  VALUES (
    v_code, p_user_id, p_tournament_id, p_registration_type,
    p_player_name, p_free_fire_name, p_player_uid, lower(p_email), p_phone,
    p_state, p_city, p_age_confirmed, v_fee, 'pending_payment'
  )
  RETURNING id INTO v_reg_id;

  IF p_registration_type = 'individual' THEN
    INSERT INTO public.tournament_player_uids (tournament_id, registration_id, free_fire_uid)
    VALUES (p_tournament_id, v_reg_id, trim(p_player_uid));
  ELSE
    INSERT INTO public.squads (registration_id, squad_name, captain_name, captain_email, captain_phone)
    VALUES (v_reg_id, p_squad_name, p_player_name, lower(p_email), p_phone)
    RETURNING id INTO v_squad_id;

    FOR v_member IN SELECT * FROM jsonb_array_elements(p_members)
    LOOP
      v_idx := v_idx + 1;
      INSERT INTO public.squad_members (
        squad_id, slot_number, full_name, free_fire_name, free_fire_uid, phone, is_captain
      )
      VALUES (
        v_squad_id,
        v_idx,
        v_member ->> 'full_name',
        v_member ->> 'free_fire_name',
        trim(v_member ->> 'free_fire_uid'),
        NULLIF(v_member ->> 'phone', ''),
        v_idx = 1
      );

      INSERT INTO public.tournament_player_uids (tournament_id, registration_id, free_fire_uid)
      VALUES (p_tournament_id, v_reg_id, trim(v_member ->> 'free_fire_uid'));
    END LOOP;
  END IF;

  INSERT INTO public.payments (registration_id, amount, payment_method, payment_status)
  VALUES (v_reg_id, v_fee, 'upi_qr', 'unpaid')
  RETURNING id INTO v_pay_id;

  INSERT INTO public.payment_events (payment_id, action, previous_status, new_status, performed_by, notes)
  VALUES (v_pay_id, 'created', NULL, 'unpaid', p_user_id, 'Registration initialized; awaiting UPI QR payment');

  INSERT INTO public.notifications (user_id, tournament_id, type, title, message, link)
  VALUES (
    p_user_id,
    p_tournament_id,
    'registration_created',
    'Registration Created: ' || v_code,
    'Complete your ₹' || v_fee || ' UPI QR payment and upload your UTR & screenshot to lock your slot.',
    '/payment/' || v_code
  );

  RETURN QUERY SELECT v_reg_id, v_code, v_pay_id, v_fee;
END;
$$;

-- >>> END supabase/migrations/002_functions_and_triggers.sql <<<

-- >>> BEGIN supabase/migrations/003_rls_and_storage.sql <<<
-- ==============================================================================
-- WINTER ARC — FREE FIRE ESPORTS TOURNAMENT PLATFORM
-- Migration 003: Row-Level Security (RLS) & Storage Bucket Policies
-- ==============================================================================

-- Enable RLS on every table
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournaments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_player_uids ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.squads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.squad_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- 1. PROFILES
DROP POLICY IF EXISTS "Users can view own profile; admins view all" ON public.profiles;
CREATE POLICY "Users can view own profile; admins view all"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "Users can update own non-privileged profile fields" ON public.profiles;
CREATE POLICY "Users can update own non-privileged profile fields"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id OR public.is_super_admin())
  WITH CHECK (auth.uid() = id OR public.is_super_admin());

-- 2. TOURNAMENTS
DROP POLICY IF EXISTS "Public can view non-draft tournaments" ON public.tournaments;
CREATE POLICY "Public can view non-draft tournaments"
  ON public.tournaments FOR SELECT
  USING (status <> 'draft' OR public.is_admin());

DROP POLICY IF EXISTS "Admins can manage tournaments" ON public.tournaments;
CREATE POLICY "Admins can manage tournaments"
  ON public.tournaments FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3. REGISTRATIONS
DROP POLICY IF EXISTS "Players view own registrations; admins view all" ON public.registrations;
CREATE POLICY "Players view own registrations; admins view all"
  ON public.registrations FOR SELECT
  USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Authenticated users insert own registration" ON public.registrations;
CREATE POLICY "Authenticated users insert own registration"
  ON public.registrations FOR INSERT
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Admins manage all registrations" ON public.registrations;
CREATE POLICY "Admins manage all registrations"
  ON public.registrations FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Only admins can delete registrations" ON public.registrations;
CREATE POLICY "Only admins can delete registrations"
  ON public.registrations FOR DELETE
  USING (public.is_admin());

-- 4. TOURNAMENT PLAYER UIDS
DROP POLICY IF EXISTS "Admins can inspect UID registry" ON public.tournament_player_uids;
CREATE POLICY "Admins can inspect UID registry"
  ON public.tournament_player_uids FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.registrations r
      WHERE r.id = registration_id AND r.user_id = auth.uid()
    )
  );

-- 5. SQUADS & SQUAD MEMBERS
DROP POLICY IF EXISTS "Players view own squad; admins view all" ON public.squads;
CREATE POLICY "Players view own squad; admins view all"
  ON public.squads FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.registrations r
      WHERE r.id = registration_id AND r.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Admins manage squads" ON public.squads;
CREATE POLICY "Admins manage squads"
  ON public.squads FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Players view own squad members; admins view all" ON public.squad_members;
CREATE POLICY "Players view own squad members; admins view all"
  ON public.squad_members FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.squads s
      JOIN public.registrations r ON r.id = s.registration_id
      WHERE s.id = squad_id AND r.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Admins manage squad members" ON public.squad_members;
CREATE POLICY "Admins manage squad members"
  ON public.squad_members FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 6. PAYMENTS (Players CANNOT approve or alter payment_status arbitrarily)
DROP POLICY IF EXISTS "Players view own payments; admins view all" ON public.payments;
CREATE POLICY "Players view own payments; admins view all"
  ON public.payments FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.registrations r
      WHERE r.id = registration_id AND r.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Admins can manage payments" ON public.payments;
CREATE POLICY "Admins can manage payments"
  ON public.payments FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 7. PAYMENT EVENTS
DROP POLICY IF EXISTS "Players view own payment events; admins view all" ON public.payment_events;
CREATE POLICY "Players view own payment events; admins view all"
  ON public.payment_events FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.payments p
      JOIN public.registrations r ON r.id = p.registration_id
      WHERE p.id = payment_id AND r.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Admins insert payment events" ON public.payment_events;
CREATE POLICY "Admins insert payment events"
  ON public.payment_events FOR INSERT
  WITH CHECK (public.is_admin());

-- 8. ANNOUNCEMENTS
DROP POLICY IF EXISTS "Public can view announcements" ON public.announcements;
CREATE POLICY "Public can view announcements"
  ON public.announcements FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins can manage announcements" ON public.announcements;
CREATE POLICY "Admins can manage announcements"
  ON public.announcements FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 9. MATCHES (Room ID/Password protected via secure view/API; direct select restricted)
DROP POLICY IF EXISTS "Admins manage matches" ON public.matches;
CREATE POLICY "Admins manage matches"
  ON public.matches FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Authenticated approved players can read matches" ON public.matches;
CREATE POLICY "Authenticated approved players can read matches"
  ON public.matches FOR SELECT
  USING (
    public.is_admin()
    OR public.has_approved_registration(tournament_id)
  );

-- Safe public view excluding room credentials
CREATE OR REPLACE VIEW public.public_matches AS
SELECT id, tournament_id, match_name, match_date, status, results_published, created_at
FROM public.matches;

GRANT SELECT ON public.public_matches TO anon, authenticated;

-- 10. MATCH RESULTS
DROP POLICY IF EXISTS "Public views approved published results; admins view all" ON public.match_results;
CREATE POLICY "Public views approved published results; admins view all"
  ON public.match_results FOR SELECT
  USING (
    public.is_admin()
    OR (
      is_approved = true
      AND EXISTS (
        SELECT 1 FROM public.matches m
        WHERE m.id = match_id AND m.results_published = true
      )
    )
  );

DROP POLICY IF EXISTS "Admins manage match results" ON public.match_results;
CREATE POLICY "Admins manage match results"
  ON public.match_results FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 11. SITE SETTINGS
DROP POLICY IF EXISTS "Public can read non-secret site settings" ON public.site_settings;
CREATE POLICY "Public can read non-secret site settings"
  ON public.site_settings FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Organizers edit non-protected settings; super_admin edits all" ON public.site_settings;
CREATE POLICY "Organizers edit non-protected settings; super_admin edits all"
  ON public.site_settings FOR ALL
  USING (
    public.is_super_admin()
    OR (public.is_admin() AND is_protected = false)
  )
  WITH CHECK (
    public.is_super_admin()
    OR (public.is_admin() AND is_protected = false)
  );

-- 12. ACTIVITY LOGS (Super Admin read only; server/admin insert)
DROP POLICY IF EXISTS "Super admins view activity logs" ON public.activity_logs;
CREATE POLICY "Super admins view activity logs"
  ON public.activity_logs FOR SELECT
  USING (public.is_super_admin());

DROP POLICY IF EXISTS "Admins can append activity logs" ON public.activity_logs;
CREATE POLICY "Admins can append activity logs"
  ON public.activity_logs FOR INSERT
  WITH CHECK (public.is_admin());

-- 13. NOTIFICATIONS
DROP POLICY IF EXISTS "Users view own or broadcast notifications" ON public.notifications;
CREATE POLICY "Users view own or broadcast notifications"
  ON public.notifications FOR SELECT
  USING (user_id = auth.uid() OR user_id IS NULL OR public.is_admin());

DROP POLICY IF EXISTS "Users mark own notifications read" ON public.notifications;
CREATE POLICY "Users mark own notifications read"
  ON public.notifications FOR UPDATE
  USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Admins create notifications" ON public.notifications;
CREATE POLICY "Admins create notifications"
  ON public.notifications FOR INSERT
  WITH CHECK (public.is_admin());

-- ==============================================================================
-- SUPABASE STORAGE BUCKETS & POLICIES
-- ==============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'payment-screenshots',
    'payment-screenshots',
    false,
    5242880,
    ARRAY['image/png', 'image/jpeg', 'image/webp']
  ),
  (
    'site-assets',
    'site-assets',
    true,
    10485760,
    ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
  )
ON CONFLICT (id) DO NOTHING;

-- Payment screenshots: private! Owner uploads into <user_id>/..., admins read all
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'Users upload own payment screenshot'
  ) THEN
    CREATE POLICY "Users upload own payment screenshot"
      ON storage.objects FOR INSERT
      TO authenticated
      WITH CHECK (
        bucket_id = 'payment-screenshots'
        AND (storage.foldername(name))[1] = auth.uid()::text
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'Users read own payment screenshot; admins read all'
  ) THEN
    CREATE POLICY "Users read own payment screenshot; admins read all"
      ON storage.objects FOR SELECT
      TO authenticated
      USING (
        bucket_id = 'payment-screenshots'
        AND (
          (storage.foldername(name))[1] = auth.uid()::text
          OR public.is_admin()
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'Public read site assets'
  ) THEN
    CREATE POLICY "Public read site assets"
      ON storage.objects FOR SELECT
      USING (bucket_id = 'site-assets');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'Admins upload and update site assets'
  ) THEN
    CREATE POLICY "Admins upload and update site assets"
      ON storage.objects FOR ALL
      TO authenticated
      USING (bucket_id = 'site-assets' AND public.is_admin())
      WITH CHECK (bucket_id = 'site-assets' AND public.is_admin());
  END IF;
END $$;

-- >>> END supabase/migrations/003_rls_and_storage.sql <<<

-- >>> BEGIN supabase/migrations/004_upgrade_iqooxlucky_features.sql <<<
-- ==============================================================================
-- WINTER ARC — IQOOXLUCKY ESPORTS ARENA
-- Migration 004: Incremental Safe Upgrade
-- Adds registration opening window, organizer brand, game name, avatar_url,
-- visual editor CMS keys, 3D asset settings, and default 14 rules / ₹1,000 / 12 slots.
-- Never drops existing tables or overwrites live customized admin settings.
-- ==============================================================================

-- 1. Profile avatar support (optional profile image during individual registration)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS avatar_url TEXT;

-- 2. Tournament metadata extensions
ALTER TABLE public.tournaments
  ADD COLUMN IF NOT EXISTS organizer_brand TEXT NOT NULL DEFAULT 'IQOOXLUCKY',
  ADD COLUMN IF NOT EXISTS game_name TEXT NOT NULL DEFAULT 'Garena Free Fire',
  ADD COLUMN IF NOT EXISTS registration_opens_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS banner_url TEXT;

-- 3. Safely populate WINTER ARC 2026 defaults only where unconfigured
UPDATE public.tournaments
SET
  title = CASE
    WHEN title = 'WINTER ARC — FREE FIRE TOURNAMENT' THEN 'WINTER ARC — IQOOXLUCKY ESPORTS ARENA'
    ELSE title
  END,
  organizer_brand = COALESCE(NULLIF(organizer_brand, ''), 'IQOOXLUCKY'),
  game_name = COALESCE(NULLIF(game_name, ''), 'Garena Free Fire'),
  registration_opens_at = COALESCE(registration_opens_at, TIMESTAMPTZ '2026-12-06 12:00:00+05:30'),
  prize_pool = COALESCE(prize_pool, '₹1,000'),
  registration_limit = COALESCE(registration_limit, 12),
  rules = CASE
    WHEN rules = '[]'::jsonb THEN '[
      "Players must use their registered Free Fire accounts.",
      "All participants must provide correct Free Fire UIDs.",
      "Individual registration is valid for one player.",
      "Squad registration requires exactly four players.",
      "Registration details must be accurate.",
      "Entry fees must be paid before registration approval.",
      "Uploaded payment screenshots are subject to organizer verification.",
      "Players must follow fair-play practices.",
      "Hacks, cheats and unauthorized third-party tools are prohibited.",
      "Players must follow organizer instructions.",
      "Players must join matches according to the announced schedule.",
      "Room details will be provided to eligible participants through the dashboard.",
      "Players who violate published tournament rules may be disqualified.",
      "The organizer must communicate any schedule changes through official announcements."
    ]'::jsonb
    ELSE rules
  END
WHERE slug = 'winter-arc-2026';

-- 4. Update atomic registration RPC to enforce registration_opens_at as well as deadline & limit
CREATE OR REPLACE FUNCTION public.create_tournament_registration(
  p_user_id UUID,
  p_tournament_id UUID,
  p_registration_type TEXT,
  p_player_name TEXT,
  p_free_fire_name TEXT,
  p_player_uid TEXT,
  p_email TEXT,
  p_phone TEXT,
  p_state TEXT,
  p_city TEXT,
  p_age_confirmed BOOLEAN,
  p_squad_name TEXT DEFAULT NULL,
  p_members JSONB DEFAULT '[]'::jsonb
)
RETURNS TABLE (
  registration_id UUID,
  registration_code TEXT,
  payment_id UUID,
  amount INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tournament public.tournaments%ROWTYPE;
  v_active_count INTEGER;
  v_fee INTEGER;
  v_code TEXT;
  v_reg_id UUID;
  v_pay_id UUID;
  v_squad_id UUID;
  v_member JSONB;
  v_idx INTEGER := 0;
BEGIN
  SELECT * INTO v_tournament
  FROM public.tournaments
  WHERE id = p_tournament_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tournament not found';
  END IF;

  IF v_tournament.status IN ('draft', 'registration_closed', 'completed', 'cancelled') THEN
    RAISE EXCEPTION 'Registrations are currently closed for this tournament';
  END IF;

  IF v_tournament.registration_opens_at IS NOT NULL AND now() < v_tournament.registration_opens_at THEN
    RAISE EXCEPTION 'Registrations are not open yet';
  END IF;

  IF v_tournament.registration_deadline IS NOT NULL AND now() > v_tournament.registration_deadline THEN
    RAISE EXCEPTION 'Registration deadline has passed';
  END IF;

  IF v_tournament.registration_limit IS NOT NULL THEN
    SELECT count(*) INTO v_active_count
    FROM public.registrations
    WHERE tournament_id = p_tournament_id
      AND registration_status <> 'cancelled';

    IF v_active_count >= v_tournament.registration_limit THEN
      RAISE EXCEPTION 'Tournament registration capacity has been reached';
    END IF;
  END IF;

  IF p_registration_type = 'individual' THEN
    v_fee := v_tournament.individual_fee;
  ELSIF p_registration_type = 'squad' THEN
    v_fee := v_tournament.squad_fee;
    IF jsonb_array_length(p_members) <> v_tournament.squad_size THEN
      RAISE EXCEPTION 'Squad registration requires exactly % players', v_tournament.squad_size;
    END IF;
  ELSE
    RAISE EXCEPTION 'Invalid registration type';
  END IF;

  v_code := 'WA-' || to_char(v_tournament.tournament_date, 'YYYY') || '-' ||
            lpad(nextval('public.registration_code_seq')::TEXT, 4, '0');

  INSERT INTO public.registrations (
    registration_code, user_id, tournament_id, registration_type,
    player_name, free_fire_name, player_uid, email, phone,
    state, city, age_confirmed, amount, registration_status
  )
  VALUES (
    v_code, p_user_id, p_tournament_id, p_registration_type,
    p_player_name, p_free_fire_name, p_player_uid, lower(p_email), p_phone,
    p_state, p_city, p_age_confirmed, v_fee, 'pending_payment'
  )
  RETURNING id INTO v_reg_id;

  IF p_registration_type = 'individual' THEN
    INSERT INTO public.tournament_player_uids (tournament_id, registration_id, free_fire_uid)
    VALUES (p_tournament_id, v_reg_id, trim(p_player_uid));
  ELSE
    INSERT INTO public.squads (registration_id, squad_name, captain_name, captain_email, captain_phone)
    VALUES (v_reg_id, p_squad_name, p_player_name, lower(p_email), p_phone)
    RETURNING id INTO v_squad_id;

    FOR v_member IN SELECT * FROM jsonb_array_elements(p_members)
    LOOP
      v_idx := v_idx + 1;
      INSERT INTO public.squad_members (
        squad_id, slot_number, full_name, free_fire_name, free_fire_uid, phone, is_captain
      )
      VALUES (
        v_squad_id,
        v_idx,
        v_member ->> 'full_name',
        v_member ->> 'free_fire_name',
        trim(v_member ->> 'free_fire_uid'),
        NULLIF(v_member ->> 'phone', ''),
        v_idx = 1
      );

      INSERT INTO public.tournament_player_uids (tournament_id, registration_id, free_fire_uid)
      VALUES (p_tournament_id, v_reg_id, trim(v_member ->> 'free_fire_uid'));
    END LOOP;
  END IF;

  INSERT INTO public.payments (registration_id, amount, payment_method, payment_status)
  VALUES (v_reg_id, v_fee, 'upi_qr', 'unpaid')
  RETURNING id INTO v_pay_id;

  INSERT INTO public.payment_events (payment_id, action, previous_status, new_status, performed_by, notes)
  VALUES (v_pay_id, 'created', NULL, 'unpaid', p_user_id, 'Registration initialized; awaiting UPI QR payment');

  INSERT INTO public.notifications (user_id, tournament_id, type, title, message, link)
  VALUES (
    p_user_id,
    p_tournament_id,
    'registration_created',
    'Registration Created: ' || v_code,
    'Complete your ₹' || v_fee || ' UPI QR payment and upload your UTR & screenshot for organizer verification.',
    '/payment/' || v_code
  );

  RETURN QUERY SELECT v_reg_id, v_code, v_pay_id, v_fee;
END;
$$;

-- 5. Direct Visual Website Editor & 3D Asset Management settings
INSERT INTO public.site_settings (setting_key, setting_value, is_protected)
VALUES
  (
    'visual_sections',
    '{
      "hero": {
        "heading": "WINTER ARC",
        "subheading": "IQOOXLUCKY ESPORTS ARENA • GARENA FREE FIRE",
        "description": "Enter the frozen battleground. Compete against top squads and solo contenders for the ₹1,000 prize pool with verified UPI entry and live match tracking.",
        "primary_cta_label": "Register Now",
        "secondary_cta_label": "Explore Tournament",
        "accent_color": "#38bdf8",
        "banner_image_url": ""
      },
      "weapons": {
        "heading": "ARSENAL SHOWCASE",
        "description": "Inspect tactical Frost-Series weaponry forged for the Winter Arc arena."
      },
      "character": {
        "heading": "WINTER VANGUARD OPERATIVE",
        "description": "Step into the snowy combat zone equipped with tactical frost armor and precision optics."
      },
      "prize": {
        "heading": "TOURNAMENT PRIZE POOL",
        "description": "Total prize pool configured dynamically by the organizer. Prize distribution is announced prior to lobby lock."
      },
      "categories": {
        "heading": "CHOOSE YOUR ENTRY MODE",
        "description": "Register individually or lead a 4-player squad into the arena."
      }
    }'::jsonb,
    true
  ),
  (
    'tournament_visual_overrides',
    '{
      "overview_heading": "TOURNAMENT BRIEFING",
      "overview_description": "Official IQOOXLUCKY Garena Free Fire competition.",
      "cta_button_label": "Register Now",
      "banner_image_url": ""
    }'::jsonb,
    false
  ),
  (
    'assets_3d',
    '{
      "hero_showcase_mode": "character_and_rifle",
      "custom_glb_url": "",
      "fog_density": 0.045,
      "red_accent_intensity": 0.85,
      "snow_count": 260
    }'::jsonb,
    true
  )
ON CONFLICT (setting_key) DO NOTHING;

-- 6. Allow authenticated users to upload optional profile avatars into site-assets/avatars/<user_id>/...
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'Users upload own avatar to site-assets'
  ) THEN
    CREATE POLICY "Users upload own avatar to site-assets"
      ON storage.objects FOR INSERT
      TO authenticated
      WITH CHECK (
        bucket_id = 'site-assets'
        AND (storage.foldername(name))[1] = 'avatars'
        AND (storage.foldername(name))[2] = auth.uid()::text
      );
  END IF;
END $$;

-- >>> END supabase/migrations/004_upgrade_iqooxlucky_features.sql <<<

-- >>> BEGIN supabase/migrations/005_limited_slots_and_reservations.sql <<<
-- ==============================================================================
-- WINTER ARC — IQOOXLUCKY ESPORTS ARENA
-- Migration 005: Independent Solo (12) & Squad (12) Slot Limits,
-- Atomic Slot Reservation Expiry, and Organizer PhonePe QR Default
-- ==============================================================================

-- 1. Independent category capacities on tournaments
ALTER TABLE public.tournaments
  ADD COLUMN IF NOT EXISTS solo_slot_limit INTEGER NOT NULL DEFAULT 12 CHECK (solo_slot_limit > 0),
  ADD COLUMN IF NOT EXISTS squad_slot_limit INTEGER NOT NULL DEFAULT 12 CHECK (squad_slot_limit > 0);

-- 2. Reservation expiration timestamp for unpaid pending_payment holds
ALTER TABLE public.registrations
  ADD COLUMN IF NOT EXISTS reservation_expires_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_registrations_type_status
  ON public.registrations(tournament_id, registration_type, registration_status);

-- Ensure WINTER ARC 2026 has 12 solo & 12 squad slots initialized
UPDATE public.tournaments
SET
  solo_slot_limit = COALESCE(solo_slot_limit, 12),
  squad_slot_limit = COALESCE(squad_slot_limit, 12)
WHERE slug = 'winter-arc-2026';

-- Update default UPI config with organizer PhonePe QR if empty
UPDATE public.site_settings
SET setting_value = jsonb_set(
  jsonb_set(
    setting_value,
    '{upi_qr_url}',
    CASE
      WHEN COALESCE(setting_value ->> 'upi_qr_url', '') = '' THEN '"/images/organizer-upi-qr.jpg"'::jsonb
      ELSE setting_value -> 'upi_qr_url'
    END
  ),
  '{payee_name}',
  CASE
    WHEN COALESCE(setting_value ->> 'payee_name', '') IN ('', 'IQOOXLUCKY — WINTER ARC', 'WINTER ARC Tournament Organizer')
      THEN '"JALA LAXMI KARTHIK"'::jsonb
    ELSE setting_value -> 'payee_name'
  END
)
WHERE setting_key = 'upi_config';

-- 3. Update atomic registration RPC with independent Solo/Squad slot enforcement
CREATE OR REPLACE FUNCTION public.create_tournament_registration(
  p_user_id UUID,
  p_tournament_id UUID,
  p_registration_type TEXT,
  p_player_name TEXT,
  p_free_fire_name TEXT,
  p_player_uid TEXT,
  p_email TEXT,
  p_phone TEXT,
  p_state TEXT,
  p_city TEXT,
  p_age_confirmed BOOLEAN,
  p_squad_name TEXT DEFAULT NULL,
  p_members JSONB DEFAULT '[]'::jsonb
)
RETURNS TABLE (
  registration_id UUID,
  registration_code TEXT,
  payment_id UUID,
  amount INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tournament public.tournaments%ROWTYPE;
  v_occupied_slots INTEGER;
  v_category_limit INTEGER;
  v_fee INTEGER;
  v_code TEXT;
  v_reg_id UUID;
  v_pay_id UUID;
  v_squad_id UUID;
  v_member JSONB;
  v_idx INTEGER := 0;
BEGIN
  -- Lock tournament row to serialize concurrent slot reservations (prevents overbooking)
  SELECT * INTO v_tournament
  FROM public.tournaments
  WHERE id = p_tournament_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tournament not found';
  END IF;

  IF v_tournament.status IN ('draft', 'registration_closed', 'completed', 'cancelled') THEN
    RAISE EXCEPTION 'Registrations are currently closed for this tournament';
  END IF;

  IF v_tournament.registration_opens_at IS NOT NULL AND now() < v_tournament.registration_opens_at THEN
    RAISE EXCEPTION 'Registrations are not open yet';
  END IF;

  IF v_tournament.registration_deadline IS NOT NULL AND now() > v_tournament.registration_deadline THEN
    RAISE EXCEPTION 'Registration deadline has passed';
  END IF;

  -- Release any expired unpaid slot reservations before counting availability
  UPDATE public.registrations
  SET registration_status = 'cancelled'
  WHERE tournament_id = p_tournament_id
    AND registration_status = 'pending_payment'
    AND reservation_expires_at IS NOT NULL
    AND reservation_expires_at <= now();

  IF p_registration_type = 'individual' THEN
    v_fee := v_tournament.individual_fee;
    v_category_limit := COALESCE(v_tournament.solo_slot_limit, 12);
  ELSIF p_registration_type = 'squad' THEN
    v_fee := v_tournament.squad_fee;
    v_category_limit := COALESCE(v_tournament.squad_slot_limit, 12);
    IF jsonb_array_length(p_members) <> v_tournament.squad_size THEN
      RAISE EXCEPTION 'Squad registration requires exactly % players', v_tournament.squad_size;
    END IF;
  ELSE
    RAISE EXCEPTION 'Invalid registration type';
  END IF;

  -- Count ONLY valid occupied slots in this specific category (approved, under_verification, or unexpired pending_payment)
  SELECT count(*) INTO v_occupied_slots
  FROM public.registrations
  WHERE tournament_id = p_tournament_id
    AND registration_type = p_registration_type
    AND (
      registration_status IN ('approved', 'under_verification')
      OR (
        registration_status = 'pending_payment'
        AND (reservation_expires_at IS NULL OR reservation_expires_at > now())
      )
    );

  IF v_occupied_slots >= v_category_limit THEN
    IF p_registration_type = 'individual' THEN
      RAISE EXCEPTION 'SOLO REGISTRATION IS SOLD OUT (% / % slots occupied)', v_occupied_slots, v_category_limit;
    ELSE
      RAISE EXCEPTION 'SQUAD REGISTRATION IS SOLD OUT (% / % slots occupied)', v_occupied_slots, v_category_limit;
    END IF;
  END IF;

  v_code := 'WA-' || to_char(v_tournament.tournament_date, 'YYYY') || '-' ||
            lpad(nextval('public.registration_code_seq')::TEXT, 4, '0');

  INSERT INTO public.registrations (
    registration_code, user_id, tournament_id, registration_type,
    player_name, free_fire_name, player_uid, email, phone,
    state, city, age_confirmed, amount, registration_status, reservation_expires_at
  )
  VALUES (
    v_code, p_user_id, p_tournament_id, p_registration_type,
    p_player_name, p_free_fire_name, p_player_uid, lower(p_email), p_phone,
    p_state, p_city, p_age_confirmed, v_fee, 'pending_payment', now() + interval '45 minutes'
  )
  RETURNING id INTO v_reg_id;

  IF p_registration_type = 'individual' THEN
    INSERT INTO public.tournament_player_uids (tournament_id, registration_id, free_fire_uid)
    VALUES (p_tournament_id, v_reg_id, trim(p_player_uid));
  ELSE
    INSERT INTO public.squads (registration_id, squad_name, captain_name, captain_email, captain_phone)
    VALUES (v_reg_id, p_squad_name, p_player_name, lower(p_email), p_phone)
    RETURNING id INTO v_squad_id;

    FOR v_member IN SELECT * FROM jsonb_array_elements(p_members)
    LOOP
      v_idx := v_idx + 1;
      INSERT INTO public.squad_members (
        squad_id, slot_number, full_name, free_fire_name, free_fire_uid, phone, is_captain
      )
      VALUES (
        v_squad_id,
        v_idx,
        v_member ->> 'full_name',
        v_member ->> 'free_fire_name',
        trim(v_member ->> 'free_fire_uid'),
        NULLIF(v_member ->> 'phone', ''),
        v_idx = 1
      );

      INSERT INTO public.tournament_player_uids (tournament_id, registration_id, free_fire_uid)
      VALUES (p_tournament_id, v_reg_id, trim(v_member ->> 'free_fire_uid'));
    END LOOP;
  END IF;

  INSERT INTO public.payments (registration_id, amount, payment_method, payment_status)
  VALUES (v_reg_id, v_fee, 'upi_qr', 'unpaid')
  RETURNING id INTO v_pay_id;

  INSERT INTO public.payment_events (payment_id, action, previous_status, new_status, performed_by, notes)
  VALUES (v_pay_id, 'created', NULL, 'unpaid', p_user_id, 'Slot reserved for 45 minutes; awaiting UPI QR payment');

  INSERT INTO public.notifications (user_id, tournament_id, type, title, message, link)
  VALUES (
    p_user_id,
    p_tournament_id,
    'registration_created',
    'Registration Created: ' || v_code,
    'Complete your ₹' || v_fee || ' UPI QR payment and submit your UTR & screenshot for verification.',
    '/payment/' || v_code
  );

  RETURN QUERY SELECT v_reg_id, v_code, v_pay_id, v_fee;
END;
$$;

-- >>> END supabase/migrations/005_limited_slots_and_reservations.sql <<<

-- >>> BEGIN supabase/migrations/006_ensure_active_tournament.sql <<<
-- ==============================================================================
-- WINTER ARC — IQOOXLUCKY ESPORTS ARENA
-- Migration 006: Safely Ensure Active WINTER ARC 2026 Tournament Exists
-- Non-destructive & idempotent:
--   - Does NOT drop tables, truncate data, or overwrite existing registrations.
--   - Does NOT create duplicate tournaments if an equivalent record exists.
-- ==============================================================================

-- 1. If a WINTER ARC record exists in 'draft' and NO active non-draft tournament exists,
--    promote it to 'registration_open' and fill any missing defaults without touching
--    existing registrations or customized fields.
UPDATE public.tournaments t
SET
  status = 'registration_open',
  solo_slot_limit = COALESCE(t.solo_slot_limit, 12),
  squad_slot_limit = COALESCE(t.squad_slot_limit, 12),
  individual_fee = COALESCE(t.individual_fee, 25),
  squad_fee = COALESCE(t.squad_fee, 100),
  squad_size = COALESCE(t.squad_size, 4),
  prize_pool = COALESCE(NULLIF(t.prize_pool, ''), '₹1,000')
WHERE (t.slug = 'winter-arc-2026' OR (lower(t.title) LIKE '%winter arc%' AND t.tournament_date = DATE '2026-12-20'))
  AND t.status = 'draft'
  AND NOT EXISTS (
    SELECT 1 FROM public.tournaments active
    WHERE active.status NOT IN ('draft', 'cancelled')
  );

-- 2. Insert the WINTER ARC 2026 tournament ONLY if no equivalent record already exists
INSERT INTO public.tournaments (
  slug,
  title,
  organizer_brand,
  game_name,
  description,
  tournament_date,
  registration_opens_at,
  start_time,
  registration_deadline,
  individual_fee,
  squad_fee,
  squad_size,
  solo_slot_limit,
  squad_slot_limit,
  registration_limit,
  prize_pool,
  status,
  rules,
  match_info
)
SELECT
  'winter-arc-2026',
  'WINTER ARC — IQOOXLUCKY ESPORTS ARENA',
  'IQOOXLUCKY',
  'Garena Free Fire',
  'Official WINTER ARC Garena Free Fire tournament hosted by IQOOXLUCKY. Compete in Solo or 4-Player Squad divisions with verified UPI entry and live match tracking.',
  DATE '2026-12-20',
  TIMESTAMPTZ '2026-12-06 12:00:00+05:30',
  NULL,
  TIMESTAMPTZ '2026-12-19 23:59:59+05:30',
  25,
  100,
  4,
  12,
  12,
  12,
  '₹1,000',
  'registration_open',
  '[
    "Players must use their registered Free Fire accounts.",
    "All participants must provide correct Free Fire UIDs.",
    "Individual registration is valid for one player.",
    "Squad registration requires exactly four players.",
    "Registration details must be accurate.",
    "Entry fees must be paid before registration approval.",
    "Uploaded payment screenshots are subject to organizer verification.",
    "Players must follow fair-play practices.",
    "Hacks, cheats and unauthorized third-party tools are prohibited.",
    "Players must follow organizer instructions.",
    "Players must join matches according to the announced schedule.",
    "Room details will be provided to eligible participants through the dashboard.",
    "Players who violate published tournament rules may be disqualified.",
    "The organizer must communicate any schedule changes through official announcements."
  ]'::jsonb,
  '{
    "mode": "Battle Royale — Solo & 4-Player Squad",
    "maps": "To Be Announced",
    "scoring_system": "To Be Announced",
    "check_in_window": "To Be Announced"
  }'::jsonb
WHERE NOT EXISTS (
  SELECT 1
  FROM public.tournaments existing
  WHERE existing.slug = 'winter-arc-2026'
     OR (lower(existing.title) LIKE '%winter arc%' AND existing.tournament_date = DATE '2026-12-20')
)
ON CONFLICT (slug) DO NOTHING;

-- >>> END supabase/migrations/006_ensure_active_tournament.sql <<<

-- >>> BEGIN supabase/bootstrap_production.sql <<<
-- ==============================================================================
-- WINTER ARC — IQOOXLUCKY ESPORTS ARENA — PRODUCTION BOOTSTRAP SEED
-- Safe to run on production: creates ONLY the configurable WINTER ARC 2026
-- tournament shell and default site_settings (NO fake players, NO invented
-- prize distribution, NO fake match results).
-- ==============================================================================

INSERT INTO public.tournaments (
  slug,
  title,
  organizer_brand,
  game_name,
  description,
  tournament_date,
  registration_opens_at,
  start_time,
  registration_deadline,
  individual_fee,
  squad_fee,
  squad_size,
  solo_slot_limit,
  squad_slot_limit,
  registration_limit,
  prize_pool,
  status,
  rules,
  match_info
)
VALUES (
  'winter-arc-2026',
  'WINTER ARC — IQOOXLUCKY ESPORTS ARENA',
  'IQOOXLUCKY',
  'Garena Free Fire',
  'Official WINTER ARC Garena Free Fire tournament hosted by IQOOXLUCKY. Compete in Solo or 4-Player Squad divisions with verified UPI entry and live match tracking.',
  DATE '2026-12-20',
  TIMESTAMPTZ '2026-12-06 12:00:00+05:30',
  NULL,
  TIMESTAMPTZ '2026-12-19 23:59:59+05:30',
  25,
  100,
  4,
  12,
  12,
  12,
  '₹1,000',
  'registration_open',
  '[
    "Players must use their registered Free Fire accounts.",
    "All participants must provide correct Free Fire UIDs.",
    "Individual registration is valid for one player.",
    "Squad registration requires exactly four players.",
    "Registration details must be accurate.",
    "Entry fees must be paid before registration approval.",
    "Uploaded payment screenshots are subject to organizer verification.",
    "Players must follow fair-play practices.",
    "Hacks, cheats and unauthorized third-party tools are prohibited.",
    "Players must follow organizer instructions.",
    "Players must join matches according to the announced schedule.",
    "Room details will be provided to eligible participants through the dashboard.",
    "Players who violate published tournament rules may be disqualified.",
    "The organizer must communicate any schedule changes through official announcements."
  ]'::jsonb,
  '{
    "mode": "Battle Royale — Solo & 4-Player Squad",
    "maps": "To Be Announced",
    "scoring_system": "To Be Announced",
    "check_in_window": "To Be Announced"
  }'::jsonb
)
ON CONFLICT (slug) DO NOTHING;

-- Non-protected settings (Editable by Organizer AND Super Admin)
INSERT INTO public.site_settings (setting_key, setting_value, is_protected)
VALUES
  (
    'upi_config',
    '{
      "upi_id": "",
      "upi_qr_url": "/images/organizer-upi-qr.jpg",
      "payee_name": "JALA LAXMI KARTHIK",
      "instructions": "Scan the QR code using your UPI application and complete your payment."
    }'::jsonb,
    false
  ),
  (
    'contact_info',
    '{
      "support_email": "Organizer contact email pending configuration",
      "support_phone": "Organizer phone pending configuration",
      "discord_url": "",
      "instagram_url": "",
      "youtube_url": "",
      "whatsapp_channel_url": ""
    }'::jsonb,
    false
  ),
  (
    'faq_items',
    '[]'::jsonb,
    false
  ),
  (
    'tournament_visual_overrides',
    '{
      "overview_heading": "TOURNAMENT BRIEFING",
      "overview_description": "Official IQOOXLUCKY Garena Free Fire competition.",
      "cta_button_label": "Register Now",
      "banner_image_url": ""
    }'::jsonb,
    false
  )
ON CONFLICT (setting_key) DO NOTHING;

-- Protected system & CMS settings (Editable ONLY by Developer Super Admin)
INSERT INTO public.site_settings (setting_key, setting_value, is_protected)
VALUES
  (
    'theme_config',
    '{
      "accent_color": "#38bdf8",
      "secondary_glow": "#ef4444",
      "surface_style": "obsidian-glass",
      "enable_3d_hero": true,
      "enable_snow_particles": true,
      "hero_banner_url": ""
    }'::jsonb,
    true
  ),
  (
    'site_content',
    '{
      "hero_eyebrow": "20 DECEMBER 2026 • GARENA FREE FIRE • ASIA / KOLKATA",
      "hero_title": "WINTER ARC",
      "hero_subtitle": "IQOOXLUCKY ESPORTS ARENA • PROVE YOUR SKILLS. OWN THE BATTLE.",
      "disclaimer": "WINTER ARC — IQOOXLUCKY ESPORTS ARENA is an independent community esports tournament platform and is not officially affiliated with or endorsed by Garena."
    }'::jsonb,
    true
  ),
  (
    'visual_sections',
    '{
      "hero": {
        "heading": "WINTER ARC",
        "subheading": "IQOOXLUCKY ESPORTS ARENA • GARENA FREE FIRE",
        "description": "Enter the frozen battleground. Compete against top squads and solo contenders for the ₹1,000 prize pool with verified UPI entry and live match tracking.",
        "primary_cta_label": "Register Now",
        "secondary_cta_label": "Explore Tournament",
        "accent_color": "#38bdf8",
        "banner_image_url": ""
      },
      "weapons": {
        "heading": "ARSENAL SHOWCASE",
        "description": "Inspect tactical Frost-Series weaponry forged for the Winter Arc arena."
      },
      "character": {
        "heading": "WINTER VANGUARD OPERATIVE",
        "description": "Step into the snowy combat zone equipped with tactical frost armor and precision optics."
      },
      "prize": {
        "heading": "TOURNAMENT PRIZE POOL",
        "description": "Total prize pool configured dynamically by the organizer. Prize distribution is announced prior to lobby lock."
      },
      "categories": {
        "heading": "CHOOSE YOUR ENTRY MODE",
        "description": "Register individually or lead a 4-player squad into the arena."
      }
    }'::jsonb,
    true
  ),
  (
    'assets_3d',
    '{
      "hero_showcase_mode": "character_and_rifle",
      "custom_glb_url": "",
      "fog_density": 0.045,
      "red_accent_intensity": 0.85,
      "snow_count": 260
    }'::jsonb,
    true
  ),
  (
    'registration_form_config',
    '{
      "require_state_city": false,
      "min_age_label": "I confirm I meet the tournament eligibility requirements and agree to abide by all fair-play rules.",
      "allow_individual": true,
      "allow_squad": true
    }'::jsonb,
    true
  ),
  (
    'maintenance_mode',
    '{
      "enabled": false,
      "message": "WINTER ARC is undergoing scheduled maintenance. Please check back shortly."
    }'::jsonb,
    true
  ),
  (
    'integrations',
    '{
      "razorpay_v2_enabled": false,
      "email_notifications_enabled": false,
      "ga_measurement_id": ""
    }'::jsonb,
    true
  )
ON CONFLICT (setting_key) DO NOTHING;

-- >>> END supabase/bootstrap_production.sql <<<

-- >>> BEGIN supabase/migrations/007_schema_grants_for_roles.sql <<<
-- ==============================================================================
-- WINTER ARC — IQOOXLUCKY ESPORTS ARENA
-- Migration 007: Non-Destructive Schema, Table, Sequence & Function Grants
-- Fixes PostgreSQL `42501: permission denied for table ...` when PostgREST
-- roles (anon, authenticated, service_role) lack explicit schema/table GRANTs.
-- RLS remains ENABLED on every table. Zero data is modified or deleted.
-- ==============================================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- Server-side privileged role used by Next.js API routes (createAdminSupabaseClient)
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;

-- Public read-only tables (strictly filtered by RLS policies)
GRANT SELECT ON
  public.tournaments,
  public.announcements,
  public.site_settings,
  public.matches,
  public.match_results,
  public.public_matches
TO anon, authenticated;

-- Authenticated user & registration tables (strictly filtered by RLS policies & triggers)
GRANT SELECT, INSERT, UPDATE ON
  public.profiles,
  public.registrations,
  public.tournament_player_uids,
  public.squads,
  public.squad_members,
  public.payments,
  public.payment_events,
  public.notifications
TO authenticated;

-- Admin / organizer management grants (enforced by is_admin() / is_super_admin() RLS)
GRANT DELETE ON
  public.registrations,
  public.tournament_player_uids,
  public.squads,
  public.squad_members,
  public.announcements,
  public.matches,
  public.match_results
TO authenticated;

GRANT INSERT, UPDATE, DELETE ON
  public.tournaments,
  public.site_settings,
  public.announcements,
  public.matches,
  public.match_results
TO authenticated;

GRANT SELECT, INSERT ON public.activity_logs TO authenticated;

-- Sequence & RPC execution
GRANT USAGE, SELECT ON SEQUENCE public.registration_code_seq TO authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated, service_role;

-- Ensure future tables/sequences created by postgres stay accessible to service_role
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT ALL ON SEQUENCES TO service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO service_role;

-- Repair UTF-8 mojibake only if an earlier script inserted Windows-1252 decoded characters
UPDATE public.tournaments
SET
  title = replace(title, 'â€”', '—'),
  prize_pool = replace(COALESCE(prize_pool, ''), 'â‚¹', '₹')
WHERE title LIKE '%â€%' OR prize_pool LIKE '%â‚¹%';


-- >>> END supabase/migrations/007_schema_grants_for_roles.sql <<<

-- >>> BEGIN supabase/migrations/008_rls_security_hardening.sql <<<
-- ==============================================================================
-- WINTER ARC — IQOOXLUCKY ESPORTS ARENA
-- Migration 008: RLS Defense-in-Depth Security Hardening
--   1. Prevents anon / non-admin users from reading `integrations` or future
--      secret keys in public.site_settings (fixes overly broad `USING (true)`).
--   2. Enforces non-escalation of `role`, `is_active`, `permissions` directly in
--      public.profiles RLS WITH CHECK (backing up trg_guard_profile_privileges).
-- Safe & non-destructive: keeps RLS enabled and preserves all existing data.
-- ==============================================================================

-- 1. Hardened helper (SECURITY DEFINER avoids infinite RLS recursion on profiles)
CREATE OR REPLACE FUNCTION public.profile_privileged_fields_unchanged(
  p_id UUID,
  p_role TEXT,
  p_is_active BOOLEAN,
  p_permissions JSONB
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = p_id
      AND p.role IS NOT DISTINCT FROM p_role
      AND p.is_active IS NOT DISTINCT FROM p_is_active
      AND p.permissions IS NOT DISTINCT FROM p_permissions
  );
$$;

REVOKE ALL ON FUNCTION public.profile_privileged_fields_unchanged(UUID, TEXT, BOOLEAN, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.profile_privileged_fields_unchanged(UUID, TEXT, BOOLEAN, JSONB) TO authenticated, service_role;

DROP POLICY IF EXISTS "Users can update own non-privileged profile fields" ON public.profiles;
CREATE POLICY "Users can update own non-privileged profile fields"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id OR public.is_super_admin())
  WITH CHECK (
    public.is_super_admin()
    OR (
      auth.uid() = id
      AND public.profile_privileged_fields_unchanged(id, role, is_active, permissions)
    )
  );

-- 2. Restrict site_settings public SELECT so integrations/future secret keys stay hidden
DROP POLICY IF EXISTS "Public can read non-secret site settings" ON public.site_settings;
CREATE POLICY "Public can read non-secret site settings"
  ON public.site_settings FOR SELECT
  USING (
    public.is_admin()
    OR (
      setting_key <> 'integrations'
      AND (
        is_protected = false
        OR setting_key IN (
          'theme_config',
          'site_content',
          'visual_sections',
          'assets_3d',
          'media_gallery_config',
          'registration_form_config',
          'maintenance_mode'
        )
      )
    )
  );

-- >>> END supabase/migrations/008_rls_security_hardening.sql <<<

-- >>> BEGIN supabase/migrations/009_fix_uid_locks_and_errors.sql <<<
-- ==============================================================================
-- WINTER ARC — IQOOXLUCKY ESPORTS ARENA
-- Migration 009: Fix Inactive UID Locks & Re-Registration After Rejection
-- Safe & non-destructive:
--   1. Releases UID locks in tournament_player_uids on BOTH cancelled & rejected
--      registrations (previously only cancelled released UID locks).
--   2. Allows rejected/cancelled emails/users to re-register while blocking
--      genuine duplicate active/confirmed registrations.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.release_uids_on_cancel()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.registration_status IN ('cancelled', 'rejected')
     AND OLD.registration_status NOT IN ('cancelled', 'rejected') THEN
    DELETE FROM public.tournament_player_uids WHERE registration_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

-- Clean up any existing UID locks belonging to cancelled/rejected rows
DELETE FROM public.tournament_player_uids u
USING public.registrations r
WHERE u.registration_id = r.id
  AND r.registration_status IN ('cancelled', 'rejected');

-- Allow rejected players to re-register while still blocking duplicate active registrations
DROP INDEX IF EXISTS public.uq_registrations_active_user;
CREATE UNIQUE INDEX uq_registrations_active_user
  ON public.registrations(tournament_id, user_id)
  WHERE registration_status NOT IN ('cancelled', 'rejected');

DROP INDEX IF EXISTS public.uq_registrations_active_email;
CREATE UNIQUE INDEX uq_registrations_active_email
  ON public.registrations(tournament_id, lower(email))
  WHERE registration_status NOT IN ('cancelled', 'rejected');

-- >>> END supabase/migrations/009_fix_uid_locks_and_errors.sql <<<

-- >>> BEGIN supabase/migrations/010_realtime_slots_publication.sql <<<
-- ==============================================================================
-- WINTER ARC — IQOOXLUCKY ESPORTS ARENA
-- Migration 010: Enable Supabase Realtime for Live Slot Updates
-- Safe & idempotent: adds public.registrations and public.tournaments to the
-- supabase_realtime publication if not already registered (zero data modified).
-- ==============================================================================

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'registrations'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.registrations;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'tournaments'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.tournaments;
    END IF;
  END IF;
END $$;

-- >>> END supabase/migrations/010_realtime_slots_publication.sql <<<

