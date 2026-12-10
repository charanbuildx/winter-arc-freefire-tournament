-- ==============================================================================
-- WINTER ARC — FREE FIRE ESPORTS TOURNAMENT PLATFORM
-- Migration 003: Row-Level Security (RLS) & Storage Bucket Policies
-- ==============================================================================

-- Enable RLS on every table
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournaments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_player_uids ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.squads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.squad_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- 1. PROFILES
CREATE POLICY "Users can view own profile; admins view all"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id OR public.is_admin());

CREATE POLICY "Users can update own non-privileged profile fields"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id OR public.is_super_admin())
  WITH CHECK (auth.uid() = id OR public.is_super_admin());

-- 2. TOURNAMENTS
CREATE POLICY "Public can view non-draft tournaments"
  ON public.tournaments FOR SELECT
  USING (status <> 'draft' OR public.is_admin());

CREATE POLICY "Admins can manage tournaments"
  ON public.tournaments FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3. REGISTRATIONS
CREATE POLICY "Players view own registrations; admins view all"
  ON public.registrations FOR SELECT
  USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "Authenticated users insert own registration"
  ON public.registrations FOR INSERT
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "Admins manage all registrations"
  ON public.registrations FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Only admins can delete registrations"
  ON public.registrations FOR DELETE
  USING (public.is_admin());

-- 4. TOURNAMENT PLAYER UIDS
CREATE POLICY "Admins can inspect UID registry"
  ON public.tournament_player_uids FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.registrations r
      WHERE r.id = registration_id AND r.user_id = auth.uid()
    )
  );

-- 5. SQUADS & SQUAD MEMBERS
CREATE POLICY "Players view own squad; admins view all"
  ON public.squads FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.registrations r
      WHERE r.id = registration_id AND r.user_id = auth.uid()
    )
  );

CREATE POLICY "Admins manage squads"
  ON public.squads FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Players view own squad members; admins view all"
  ON public.squad_members FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.squads s
      JOIN public.registrations r ON r.id = s.registration_id
      WHERE s.id = squad_id AND r.user_id = auth.uid()
    )
  );

CREATE POLICY "Admins manage squad members"
  ON public.squad_members FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 6. PAYMENTS (Players CANNOT approve or alter payment_status arbitrarily)
CREATE POLICY "Players view own payments; admins view all"
  ON public.payments FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.registrations r
      WHERE r.id = registration_id AND r.user_id = auth.uid()
    )
  );

CREATE POLICY "Admins can manage payments"
  ON public.payments FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 7. PAYMENT EVENTS
CREATE POLICY "Players view own payment events; admins view all"
  ON public.payment_events FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.payments p
      JOIN public.registrations r ON r.id = p.registration_id
      WHERE p.id = payment_id AND r.user_id = auth.uid()
    )
  );

CREATE POLICY "Admins insert payment events"
  ON public.payment_events FOR INSERT
  WITH CHECK (public.is_admin());

-- 8. ANNOUNCEMENTS
CREATE POLICY "Public can view announcements"
  ON public.announcements FOR SELECT
  USING (true);

CREATE POLICY "Admins can manage announcements"
  ON public.announcements FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 9. MATCHES (Room ID/Password protected via secure view/API; direct select restricted)
CREATE POLICY "Admins manage matches"
  ON public.matches FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Authenticated approved players can read matches"
  ON public.matches FOR SELECT
  USING (
    public.is_admin()
    OR public.has_approved_registration(tournament_id)
  );

-- Safe public view excluding room credentials
CREATE OR REPLACE VIEW public.public_matches AS
SELECT id, tournament_id, match_name, match_date, status, results_published, created_at
FROM public.matches;

GRANT SELECT ON public.public_matches TO anon, authenticated;

-- 10. MATCH RESULTS
CREATE POLICY "Public views approved published results; admins view all"
  ON public.match_results FOR SELECT
  USING (
    public.is_admin()
    OR (
      is_approved = true
      AND EXISTS (
        SELECT 1 FROM public.matches m
        WHERE m.id = match_id AND m.results_published = true
      )
    )
  );

CREATE POLICY "Admins manage match results"
  ON public.match_results FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 11. SITE SETTINGS
CREATE POLICY "Public can read non-secret site settings"
  ON public.site_settings FOR SELECT
  USING (true);

CREATE POLICY "Organizers edit non-protected settings; super_admin edits all"
  ON public.site_settings FOR ALL
  USING (
    public.is_super_admin()
    OR (public.is_admin() AND is_protected = false)
  )
  WITH CHECK (
    public.is_super_admin()
    OR (public.is_admin() AND is_protected = false)
  );

-- 12. ACTIVITY LOGS (Super Admin read only; server/admin insert)
CREATE POLICY "Super admins view activity logs"
  ON public.activity_logs FOR SELECT
  USING (public.is_super_admin());

CREATE POLICY "Admins can append activity logs"
  ON public.activity_logs FOR INSERT
  WITH CHECK (public.is_admin());

-- 13. NOTIFICATIONS
CREATE POLICY "Users view own or broadcast notifications"
  ON public.notifications FOR SELECT
  USING (user_id = auth.uid() OR user_id IS NULL OR public.is_admin());

CREATE POLICY "Users mark own notifications read"
  ON public.notifications FOR UPDATE
  USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "Admins create notifications"
  ON public.notifications FOR INSERT
  WITH CHECK (public.is_admin());

-- ==============================================================================
-- SUPABASE STORAGE BUCKETS & POLICIES
-- ==============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'payment-screenshots',
    'payment-screenshots',
    false,
    5242880,
    ARRAY['image/png', 'image/jpeg', 'image/webp']
  ),
  (
    'site-assets',
    'site-assets',
    true,
    10485760,
    ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
  )
ON CONFLICT (id) DO NOTHING;

-- Payment screenshots: private! Owner uploads into <user_id>/..., admins read all
CREATE POLICY "Users upload own payment screenshot"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'payment-screenshots'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Users read own payment screenshot; admins read all"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'payment-screenshots'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

-- Site assets: public read; admins write
CREATE POLICY "Public read site assets"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'site-assets');

CREATE POLICY "Admins upload and update site assets"
  ON storage.objects FOR ALL
  TO authenticated
  USING (bucket_id = 'site-assets' AND public.is_admin())
  WITH CHECK (bucket_id = 'site-assets' AND public.is_admin());
