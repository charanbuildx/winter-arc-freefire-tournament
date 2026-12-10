import { NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { AuthGuardError, logActivity, requireRole } from "@/lib/auth/guards";

const ALLOWED_NON_PROTECTED_SETTINGS = new Set([
  "upi_config",
  "contact_info",
  "faq_items",
  "tournament_visual_overrides",
]);

export async function PATCH(request: Request) {
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  try {
    const auth = await requireRole(["organizer", "super_admin"]);
    const body = await request.json().catch(() => null);
    if (!body) {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }

    const adminDb = createAdminSupabaseClient()!;

    if (body.tournament && body.tournament_id) {
      const t = body.tournament;
      const updatePayload: Record<string, unknown> = {};
      const allowedFields = [
        "title",
        "organizer_brand",
        "game_name",
        "description",
        "tournament_date",
        "registration_opens_at",
        "start_time",
        "registration_deadline",
        "individual_fee",
        "squad_fee",
        "squad_size",
        "solo_slot_limit",
        "squad_slot_limit",
        "registration_limit",
        "prize_pool",
        "banner_url",
        "status",
        "rules",
        "match_info",
      ];
      for (const field of allowedFields) {
        if (field in t) {
          updatePayload[field] = t[field];
        }
      }

      const { error } = await adminDb
        .from("tournaments")
        .update(updatePayload)
        .eq("id", body.tournament_id);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
    }

    if (body.settings && typeof body.settings === "object") {
      for (const [key, value] of Object.entries(body.settings)) {
        if (!ALLOWED_NON_PROTECTED_SETTINGS.has(key)) {
          return NextResponse.json(
            { error: `Setting '${key}' is protected and requires Super Admin privileges.` },
            { status: 403 }
          );
        }
        const { error } = await adminDb
          .from("site_settings")
          .upsert(
            { setting_key: key, setting_value: value, is_protected: false },
            { onConflict: "setting_key" }
          );
        if (error) {
          return NextResponse.json({ error: error.message }, { status: 400 });
        }
      }
    }

    await logActivity({
      userId: auth.userId,
      action: "organizer_config_updated",
      entityType: "tournament",
      entityId: body.tournament_id ?? "settings",
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    if (err instanceof AuthGuardError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Failed to save configuration" }, { status: 500 });
  }
}
