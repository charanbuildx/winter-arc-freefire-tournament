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
