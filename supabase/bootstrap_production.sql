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
      "upi_qr_url": "",
      "payee_name": "IQOOXLUCKY — WINTER ARC",
      "instructions": "Scan the official UPI QR code using any UPI app (GPay, PhonePe, Paytm, BHIM). Pay the exact entry fee (₹25 Individual / ₹100 Squad), enter your UTR / Transaction Reference number, and upload your payment screenshot."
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
