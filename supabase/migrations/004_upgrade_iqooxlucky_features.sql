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
