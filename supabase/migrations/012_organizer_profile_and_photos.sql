-- ==============================================================================
-- WINTER ARC — IQOOXLUCKY ESPORTS ARENA
-- Migration 012: Organizer Username/Password Policy & Private Player Photos
-- Safe & non-destructive: preserves all existing profiles, registrations,
-- squads, payments, match results, RLS policies, and storage buckets.
-- ==============================================================================

-- 1. Profile extensions for organizer login & initial password rotation
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS username TEXT,
  ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS uq_profiles_username
  ON public.profiles(lower(username))
  WHERE username IS NOT NULL;

-- 2. Optional player photo storage path on registrations (existing rows remain NULL)
ALTER TABLE public.registrations
  ADD COLUMN IF NOT EXISTS photo_path TEXT;

-- 3. Private storage bucket for player profile photos (strictly separate from payment-screenshots)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'player-photos',
  'player-photos',
  false,
  5242880,
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'Users upload own player photo'
  ) THEN
    CREATE POLICY "Users upload own player photo"
      ON storage.objects FOR INSERT
      TO authenticated
      WITH CHECK (
        bucket_id = 'player-photos'
        AND (storage.foldername(name))[1] = auth.uid()::text
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'Users update own player photo'
  ) THEN
    CREATE POLICY "Users update own player photo"
      ON storage.objects FOR UPDATE
      TO authenticated
      USING (
        bucket_id = 'player-photos'
        AND (storage.foldername(name))[1] = auth.uid()::text
      )
      WITH CHECK (
        bucket_id = 'player-photos'
        AND (storage.foldername(name))[1] = auth.uid()::text
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'Users read own player photo; admins read all'
  ) THEN
    CREATE POLICY "Users read own player photo; admins read all"
      ON storage.objects FOR SELECT
      TO authenticated
      USING (
        bucket_id = 'player-photos'
        AND (
          (storage.foldername(name))[1] = auth.uid()::text
          OR public.is_admin()
        )
      );
  END IF;
END $$;
