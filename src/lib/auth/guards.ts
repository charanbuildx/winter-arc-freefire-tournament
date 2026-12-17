import { createAdminSupabaseClient, createServerSupabaseClient } from "@/lib/supabase/server";
import type { Profile, UserRole } from "@/types/database";

export interface AuthContext {
  userId: string;
  profile: Profile;
}

export async function getCurrentProfile(): Promise<AuthContext | null> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return null;

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) return null;

  const adminDb = createAdminSupabaseClient();
  const db = adminDb ?? supabase;

  const { data: existingProfile, error: profError } = await db
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  let profile = existingProfile;

  // Auto-provision missing player profile if Auth user existed prior to trigger setup
  if (!profile && !profError && adminDb && user.email) {
    const meta = (user.user_metadata ?? {}) as Record<string, string | undefined>;
    const { data: inserted } = await adminDb
      .from("profiles")
      .upsert(
        {
          id: user.id,
          email: user.email.toLowerCase(),
          full_name: meta.full_name ?? "",
          phone: meta.phone ?? null,
          role: "player",
          is_active: true,
        },
        { onConflict: "id" }
      )
      .select("*")
      .single();
    profile = inserted;
  }

  if (!profile || !profile.is_active) {
    return null;
  }

  const appMeta = (user.app_metadata ?? {}) as Record<string, unknown>;
  const mergedProfile: Profile = {
    ...(profile as Profile),
    username:
      (profile as Profile).username ??
      (typeof appMeta.username === "string" ? appMeta.username : null),
    must_change_password: Boolean(
      (profile as Profile).must_change_password || appMeta.must_change_password === true
    ),
  };

  return {
    userId: user.id,
    profile: mergedProfile,
  };
}

export async function requireRole(allowedRoles: UserRole[]): Promise<AuthContext> {
  const ctx = await getCurrentProfile();
  if (!ctx) {
    throw new AuthGuardError("Authentication required", 401);
  }
  if (!allowedRoles.includes(ctx.profile.role)) {
    throw new AuthGuardError("Insufficient permissions for this action", 403);
  }
  return ctx;
}

export class AuthGuardError extends Error {
  readonly statusCode: number;
  constructor(message: string, statusCode: number) {
    super(message);
    this.statusCode = statusCode;
  }
}

export async function logActivity(params: {
  userId: string;
  action: string;
  entityType: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
}) {
  const adminDb = createAdminSupabaseClient();
  if (!adminDb) return;
  await adminDb.from("activity_logs").insert({
    user_id: params.userId,
    action: params.action,
    entity_type: params.entityType,
    entity_id: params.entityId ?? null,
    metadata: params.metadata ?? {},
  });
}
