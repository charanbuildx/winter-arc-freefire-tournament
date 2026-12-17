-- ==============================================================================
-- WINTER ARC — IQOOXLUCKY ESPORTS ARENA
-- Migration 013: Manual Payment Confirmation Audit & Match Fixture Scheduling
-- Safe & non-destructive:
--   - Preserves all existing tables, registrations, payments, matches & results.
--   - Expands payments.payment_method & adds manual confirmation audit columns.
--   - Adds fixture scheduling columns to matches + match_participants join table.
--   - Keeps RLS strictly enabled with organizer/super_admin enforcement.
-- ==============================================================================

-- 1. Payments: support manual confirmation alongside screenshot UPI verification
DO $$
DECLARE
  v_constraint_name TEXT;
BEGIN
  SELECT conname INTO v_constraint_name
  FROM pg_constraint
  WHERE conrelid = 'public.payments'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) ILIKE '%payment_method%';

  IF v_constraint_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.payments DROP CONSTRAINT %I', v_constraint_name);
  END IF;
END $$;

ALTER TABLE public.payments
  ADD CONSTRAINT payments_payment_method_check
    CHECK (payment_method IN ('upi_qr', 'razorpay', 'manual_upi', 'cash', 'manual_transfer'));

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS verification_mode TEXT NOT NULL DEFAULT 'screenshot_upi'
    CHECK (verification_mode IN ('screenshot_upi', 'manual_confirmation')),
  ADD COLUMN IF NOT EXISTS manual_confirmation_reason TEXT,
  ADD COLUMN IF NOT EXISTS manual_confirmed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS manual_confirmed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ;

-- 2. Matches: fixture scheduling metadata & draft/published state
ALTER TABLE public.matches
  ADD COLUMN IF NOT EXISTS round_number INTEGER NOT NULL DEFAULT 1 CHECK (round_number >= 1),
  ADD COLUMN IF NOT EXISTS match_number INTEGER NOT NULL DEFAULT 1 CHECK (match_number >= 1),
  ADD COLUMN IF NOT EXISTS lobby_name TEXT,
  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'squad' CHECK (category IN ('individual', 'squad')),
  ADD COLUMN IF NOT EXISTS max_participants INTEGER CHECK (max_participants IS NULL OR max_participants >= 2),
  ADD COLUMN IF NOT EXISTS match_notes TEXT,
  ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT false;

-- Refresh safe public_matches view (still strictly excludes room_id & room_password)
CREATE OR REPLACE VIEW public.public_matches AS
SELECT
  id,
  tournament_id,
  match_name,
  match_date,
  status,
  results_published,
  round_number,
  match_number,
  lobby_name,
  category,
  max_participants,
  match_notes,
  is_published,
  created_at
FROM public.matches;

GRANT SELECT ON public.public_matches TO anon, authenticated;

-- 3. Match Participants join table for round/lobby fixture assignments
CREATE TABLE IF NOT EXISTS public.match_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  registration_id UUID NOT NULL REFERENCES public.registrations(id) ON DELETE CASCADE,
  slot_index INTEGER NOT NULL DEFAULT 1 CHECK (slot_index >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (match_id, registration_id)
);

CREATE INDEX IF NOT EXISTS idx_match_participants_match ON public.match_participants(match_id);
CREATE INDEX IF NOT EXISTS idx_match_participants_reg ON public.match_participants(registration_id);

ALTER TABLE public.match_participants ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public views participants of published matches; admins view all" ON public.match_participants;
CREATE POLICY "Public views participants of published matches; admins view all"
  ON public.match_participants FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.matches m
      WHERE m.id = match_id
        AND (m.is_published = true OR m.results_published = true)
    )
  );

DROP POLICY IF EXISTS "Admins manage match participants" ON public.match_participants;
CREATE POLICY "Admins manage match participants"
  ON public.match_participants FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

REVOKE TRUNCATE, TRIGGER, REFERENCES ON TABLE public.match_participants FROM anon, authenticated;
