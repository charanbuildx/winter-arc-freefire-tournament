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
