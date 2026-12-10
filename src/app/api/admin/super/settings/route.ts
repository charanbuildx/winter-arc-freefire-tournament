import { NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { AuthGuardError, logActivity, requireRole } from "@/lib/auth/guards";

const PROTECTED_KEYS = new Set([
  "theme_config",
  "site_content",
  "visual_sections",
  "assets_3d",
  "media_gallery_config",
  "registration_form_config",
  "maintenance_mode",
  "integrations",
]);

export async function PATCH(request: Request) {
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  try {
    const auth = await requireRole(["super_admin"]);
    const body = await request.json().catch(() => null);
    if (!body || typeof body.settings !== "object") {
      return NextResponse.json({ error: "Invalid settings payload" }, { status: 400 });
    }

    const adminDb = createAdminSupabaseClient()!;
    for (const [key, value] of Object.entries(body.settings)) {
      const { error } = await adminDb
        .from("site_settings")
        .upsert(
          {
            setting_key: key,
            setting_value: value,
            is_protected: PROTECTED_KEYS.has(key),
          },
          { onConflict: "setting_key" }
        );
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
    }

    await logActivity({
      userId: auth.userId,
      action: "super_admin_settings_updated",
      entityType: "site_settings",
      metadata: { keys: Object.keys(body.settings) },
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    if (err instanceof AuthGuardError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Failed to save super admin settings" }, { status: 500 });
  }
}
