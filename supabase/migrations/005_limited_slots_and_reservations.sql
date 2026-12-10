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
