import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { AuthGuardError, logActivity, requireRole } from "@/lib/auth/guards";

const togglePlayerSchema = z.object({
  user_id: z.string().uuid(),
  is_active: z.boolean(),
});

export async function PATCH(request: Request) {
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  try {
    const auth = await requireRole(["super_admin"]);
    const body = await request.json().catch(() => null);
    const parsed = togglePlayerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid player status update" }, { status: 400 });
    }

    const adminDb = createAdminSupabaseClient()!;
    const { data: target } = await adminDb
      .from("profiles")
      .select("id, role")
      .eq("id", parsed.data.user_id)
      .single();

    if (!target) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    if (target.role === "super_admin") {
      return NextResponse.json({ error: "Protected super_admin account" }, { status: 403 });
    }

    await adminDb
      .from("profiles")
      .update({ is_active: parsed.data.is_active })
      .eq("id", parsed.data.user_id);

    await logActivity({
      userId: auth.userId,
      action: parsed.data.is_active ? "player_reactivated" : "player_suspended",
      entityType: "profile",
      entityId: parsed.data.user_id,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    if (err instanceof AuthGuardError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Failed to update user" }, { status: 500 });
  }
}
