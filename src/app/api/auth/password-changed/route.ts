import { NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { getCurrentProfile, logActivity } from "@/lib/auth/guards";

export async function POST() {
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const auth = await getCurrentProfile();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const adminDb = createAdminSupabaseClient()!;

  // Clear server-enforced app_metadata flag
  const { data: userRes } = await adminDb.auth.admin.getUserById(auth.userId);
  const currentAppMeta = (userRes?.user?.app_metadata ?? {}) as Record<string, unknown>;
  await adminDb.auth.admin.updateUserById(auth.userId, {
    app_metadata: {
      ...currentAppMeta,
      must_change_password: false,
      password_updated_at: new Date().toISOString(),
    },
  });

  // Also clear profiles.must_change_password when migration 012 column exists
  const { error: profErr } = await adminDb
    .from("profiles")
    .update({ must_change_password: false })
    .eq("id", auth.userId);

  const isMissingCol =
    profErr &&
    (profErr.code === "42703" ||
      profErr.code === "PGRST204" ||
      String(profErr.message || "").includes("schema cache"));

  if (profErr && !isMissingCol) {
    return NextResponse.json({ error: profErr.message }, { status: 400 });
  }

  await logActivity({
    userId: auth.userId,
    action: "password_changed",
    entityType: "profile",
    entityId: auth.userId,
  });

  return NextResponse.json({ ok: true, role: auth.profile.role });
}
