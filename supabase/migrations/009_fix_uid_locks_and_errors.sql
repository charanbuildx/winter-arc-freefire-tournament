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
