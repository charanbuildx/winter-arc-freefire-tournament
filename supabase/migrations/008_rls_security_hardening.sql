-- ==============================================================================
-- WINTER ARC — IQOOXLUCKY ESPORTS ARENA
-- Migration 008: RLS Defense-in-Depth Security Hardening
--   1. Prevents anon / non-admin users from reading `integrations` or future
--      secret keys in public.site_settings (fixes overly broad `USING (true)`).
--   2. Enforces non-escalation of `role`, `is_active`, `permissions` directly in
--      public.profiles RLS WITH CHECK (backing up trg_guard_profile_privileges).
-- Safe & non-destructive: keeps RLS enabled and preserves all existing data.
-- ==============================================================================

-- 1. Hardened helper (SECURITY DEFINER avoids infinite RLS recursion on profiles)
CREATE OR REPLACE FUNCTION public.profile_privileged_fields_unchanged(
  p_id UUID,
  p_role TEXT,
  p_is_active BOOLEAN,
  p_permissions JSONB
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = p_id
      AND p.role IS NOT DISTINCT FROM p_role
      AND p.is_active IS NOT DISTINCT FROM p_is_active
      AND p.permissions IS NOT DISTINCT FROM p_permissions
  );
$$;

REVOKE ALL ON FUNCTION public.profile_privileged_fields_unchanged(UUID, TEXT, BOOLEAN, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.profile_privileged_fields_unchanged(UUID, TEXT, BOOLEAN, JSONB) TO authenticated, service_role;

DROP POLICY IF EXISTS "Users can update own non-privileged profile fields" ON public.profiles;
CREATE POLICY "Users can update own non-privileged profile fields"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id OR public.is_super_admin())
  WITH CHECK (
    public.is_super_admin()
    OR (
      auth.uid() = id
      AND public.profile_privileged_fields_unchanged(id, role, is_active, permissions)
    )
  );

-- 2. Restrict site_settings public SELECT so integrations/future secret keys stay hidden
DROP POLICY IF EXISTS "Public can read non-secret site settings" ON public.site_settings;
CREATE POLICY "Public can read non-secret site settings"
  ON public.site_settings FOR SELECT
  USING (
    public.is_admin()
    OR (
      setting_key <> 'integrations'
      AND (
        is_protected = false
        OR setting_key IN (
          'theme_config',
          'site_content',
          'visual_sections',
          'assets_3d',
          'media_gallery_config',
          'registration_form_config',
          'maintenance_mode'
        )
      )
    )
  );
