-- ==============================================================================
-- WINTER ARC — IQOOXLUCKY ESPORTS ARENA
-- Migration 011: Persistent Slot Occupation Upon Registration
-- Business Rule:
--   Slot availability must NOT depend on payment verification, approval,
--   UTR/screenshot submission, or 45-minute auto-expiration. Once saved in
--   Supabase, a registration immediately occupies 1 category slot (Solo or Squad)
--   until explicitly cancelled or rejected through the organizer workflow.
--
-- Safety:
--   - Does NOT drop tables, truncate rows, reset the database, or alter RLS.
--   - Does NOT delete or alter existing registrations or payments.
--   - Replaces create_tournament_registration() atomically via CREATE OR REPLACE.
-- ==============================================================================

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

  -- Count ALL active registrations in this category regardless of payment verification
  -- or reservation expiry; slots remain occupied unless explicitly cancelled/rejected.
  SELECT count(*) INTO v_occupied_slots
  FROM public.registrations
  WHERE tournament_id = p_tournament_id
    AND registration_type = p_registration_type
    AND registration_status IN ('pending_payment', 'under_verification', 'approved');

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
    p_state, p_city, p_age_confirmed, v_fee, 'pending_payment', NULL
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
  VALUES (v_pay_id, 'created', NULL, 'unpaid', p_user_id, 'Slot reserved upon registration; awaiting UPI QR payment');

  INSERT INTO public.notifications (user_id, tournament_id, type, title, message, link)
  VALUES (
    p_user_id,
    p_tournament_id,
    'registration_created',
    'Registration Created: ' || v_code,
    'Your slot is reserved. Complete your ₹' || v_fee || ' UPI QR payment and submit your UTR & screenshot for verification.',
    '/payment/' || v_code
  );

  RETURN QUERY SELECT v_reg_id, v_code, v_pay_id, v_fee;
END;
$$;
