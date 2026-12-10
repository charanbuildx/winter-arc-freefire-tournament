import { NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { getCurrentProfile } from "@/lib/auth/guards";

export async function PATCH(request: Request) {
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Not configured" }, { status: 503 });
  }
  const auth = await getCurrentProfile();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const notificationId = typeof body?.id === "string" ? body.id : null;

  const adminDb = createAdminSupabaseClient()!;
  if (notificationId) {
    await adminDb
      .from("notifications")
      .update({ is_read: true })
      .eq("id", notificationId)
      .eq("user_id", auth.userId);
  } else {
    await adminDb
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", auth.userId);
  }

  return NextResponse.json({ success: true });
}
