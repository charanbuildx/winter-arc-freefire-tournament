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
