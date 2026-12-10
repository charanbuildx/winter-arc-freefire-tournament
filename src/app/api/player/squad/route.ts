import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { getCurrentProfile, logActivity } from "@/lib/auth/guards";
import { normalizePhone } from "@/lib/validators/registration";

const updateSquadSchema = z.object({
  squad_name: z.string().trim().min(2).max(50),
  captain_name: z.string().trim().min(2).max(80),
  captain_phone: z.string().trim().min(10).max(20),
  members: z
    .array(
      z.object({
        id: z.string().uuid(),
        free_fire_name: z.string().trim().min(2).max(40),
        full_name: z.string().trim().min(2).max(80),
      })
    )
    .length(4),
});

export async function PATCH(request: Request) {
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const auth = await getCurrentProfile();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = updateSquadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid squad details" },
      { status: 400 }
    );
  }

  const adminDb = createAdminSupabaseClient()!;
  const { data: reg } = await adminDb
    .from("registrations")
    .select("id, tournament_id, registration_status, tournaments(registration_deadline), squads(id)")
    .eq("user_id", auth.userId)
    .eq("registration_type", "squad")
    .neq("registration_status", "cancelled")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!reg) {
    return NextResponse.json({ error: "No active squad registration found" }, { status: 404 });
  }

  if (reg.registration_status === "approved") {
    return NextResponse.json(
      { error: "Approved squad registrations are locked and cannot be edited by players." },
      { status: 403 }
    );
  }

  const tourObj = Array.isArray(reg.tournaments) ? reg.tournaments[0] : reg.tournaments;
  if (
    tourObj?.registration_deadline &&
    Date.now() > new Date(tourObj.registration_deadline as string).getTime()
  ) {
    return NextResponse.json(
      { error: "Registration lock deadline has passed; squad edits are disabled." },
      { status: 403 }
    );
  }

  const squadObj = Array.isArray(reg.squads) ? reg.squads[0] : reg.squads;
  if (!squadObj?.id) {
    return NextResponse.json({ error: "Squad record missing" }, { status: 404 });
  }

  const phone = normalizePhone(parsed.data.captain_phone);

  await adminDb
    .from("squads")
    .update({
      squad_name: parsed.data.squad_name,
      captain_name: parsed.data.captain_name,
      captain_phone: phone,
    })
    .eq("id", squadObj.id);

  await adminDb
    .from("registrations")
    .update({
      player_name: parsed.data.captain_name,
      phone,
    })
    .eq("id", reg.id);

  for (const m of parsed.data.members) {
    await adminDb
      .from("squad_members")
      .update({
        free_fire_name: m.free_fire_name,
        full_name: m.full_name,
      })
      .eq("id", m.id)
      .eq("squad_id", squadObj.id);
  }

  await logActivity({
    userId: auth.userId,
    action: "captain_updated_squad",
    entityType: "squad",
    entityId: squadObj.id,
  });

  return NextResponse.json({ success: true });
}
