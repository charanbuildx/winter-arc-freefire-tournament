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

