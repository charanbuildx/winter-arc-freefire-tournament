import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { AuthGuardError, logActivity, requireRole } from "@/lib/auth/guards";

const editRegistrationSchema = z.object({
  registration_id: z.string().uuid(),
  player_name: z.string().trim().min(2).max(80).optional(),
  free_fire_name: z.string().trim().min(2).max(40).optional(),
  phone: z.string().trim().min(10).max(20).optional(),
  email: z.string().trim().email().optional(),
  state: z.string().trim().max(60).nullable().optional(),
  city: z.string().trim().max(60).nullable().optional(),
  registration_status: z
    .enum(["pending_payment", "under_verification", "approved", "rejected", "cancelled"])
    .optional(),
});

export async function PATCH(request: Request) {
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  try {
    const auth = await requireRole(["organizer", "super_admin"]);
    const body = await request.json().catch(() => null);
    const parsed = editRegistrationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid registration update data" }, { status: 400 });
    }

    const { registration_id, ...updates } = parsed.data;
    const adminDb = createAdminSupabaseClient()!;

    const { error } = await adminDb
      .from("registrations")
      .update(updates)
      .eq("id", registration_id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await logActivity({
      userId: auth.userId,
      action:
        updates.registration_status === "cancelled"
          ? "registration_cancelled"
          : "registration_edited",
      entityType: "registration",
      entityId: registration_id,
      metadata: updates,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    if (err instanceof AuthGuardError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Update failed" }, { status: 500 });
  }
}
