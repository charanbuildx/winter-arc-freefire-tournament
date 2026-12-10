import { NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { getMissingEnvReport, isServiceRoleConfigured } from "@/lib/supabase/config";
import { getCurrentProfile, logActivity } from "@/lib/auth/guards";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  individualRegistrationSchema,
  normalizePhone,
  squadRegistrationSchema,
} from "@/lib/validators/registration";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`register:${ip}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many registration attempts. Please try again in a minute." },
      { status: 429 }
    );
  }

  if (!isServiceRoleConfigured()) {
    const missing = getMissingEnvReport();
    return NextResponse.json(
      {
        error: `Supabase server credentials are not configured yet (missing: ${missing.join(", ")}). Add them to .env.local and restart the server.`,
      },
      { status: 503 }
    );
  }

  const auth = await getCurrentProfile();
  if (!auth) {
    return NextResponse.json(
      { error: "Please sign in or create an account to submit your tournament registration." },
      { status: 401 }
    );
  }

  const body = await request.json().catch(() => null);
  if (!body || (body.type !== "individual" && body.type !== "squad")) {
    return NextResponse.json({ error: "Invalid registration category." }, { status: 400 });
  }

  const adminDb = createAdminSupabaseClient()!;

  const { data: tournament, error: tourErr } = await adminDb
    .from("tournaments")
    .select("*")
    .neq("status", "draft")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (tourErr || !tournament) {
    return NextResponse.json(
      { error: "Active tournament configuration was not found in database." },
      { status: 404 }
    );
  }

  if (body.type === "individual") {
    const parsed = individualRegistrationSchema.safeParse(body.payload);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid registration fields" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const normalizedPhone = normalizePhone(d.phone);

    // Sync profile details & optional avatar
    await adminDb
      .from("profiles")
      .update({
        full_name: d.full_name,
        phone: normalizedPhone,
        ...(d.avatar_url ? { avatar_url: d.avatar_url } : {}),
      })
      .eq("id", auth.userId);

    const { data, error } = await adminDb.rpc("create_tournament_registration", {
      p_user_id: auth.userId,
      p_tournament_id: tournament.id,
      p_registration_type: "individual",
      p_player_name: d.full_name,
      p_free_fire_name: d.free_fire_name,
      p_player_uid: d.free_fire_uid,
      p_email: d.email,
      p_phone: normalizedPhone,
      p_state: d.state || null,
      p_city: d.city || null,
      p_age_confirmed: d.age_confirmed,
      p_squad_name: null,
      p_members: [],
    });

    if (error) {
      return NextResponse.json({ error: mapPgRegistrationError(error.message) }, { status: 400 });
    }

    const row = Array.isArray(data) ? data[0] : data;
    await logActivity({
      userId: auth.userId,
      action: "registration_created",
      entityType: "registration",
      entityId: row?.registration_code,
      metadata: { type: "individual", amount: row?.amount },
    });

    return NextResponse.json(row, { status: 201 });
  }

  // Squad registration
  const parsed = squadRegistrationSchema.safeParse(body.payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid squad registration fields" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const captainPhone = normalizePhone(d.captain_phone);

  const members = [
    {
      full_name: d.player1.full_name?.trim() || d.captain_name,
      free_fire_name: d.player1.free_fire_name,
      free_fire_uid: d.player1.free_fire_uid,
      phone: d.player1.phone ? normalizePhone(d.player1.phone) : captainPhone,
    },
    {
      full_name: d.player2.full_name?.trim() || d.player2.free_fire_name,
      free_fire_name: d.player2.free_fire_name,
      free_fire_uid: d.player2.free_fire_uid,
      phone: "",
    },
    {
      full_name: d.player3.full_name?.trim() || d.player3.free_fire_name,
      free_fire_name: d.player3.free_fire_name,
      free_fire_uid: d.player3.free_fire_uid,
      phone: "",
    },
    {
      full_name: d.player4.full_name?.trim() || d.player4.free_fire_name,
      free_fire_name: d.player4.free_fire_name,
      free_fire_uid: d.player4.free_fire_uid,
      phone: "",
    },
  ];

  const { data, error } = await adminDb.rpc("create_tournament_registration", {
    p_user_id: auth.userId,
    p_tournament_id: tournament.id,
    p_registration_type: "squad",
    p_player_name: d.captain_name,
    p_free_fire_name: d.player1.free_fire_name,
    p_player_uid: d.player1.free_fire_uid,
    p_email: d.captain_email,
    p_phone: captainPhone,
    p_state: null,
    p_city: null,
    p_age_confirmed: d.age_confirmed,
    p_squad_name: d.squad_name,
    p_members: members,
  });

  if (error) {
    return NextResponse.json({ error: mapPgRegistrationError(error.message) }, { status: 400 });
  }

  const row = Array.isArray(data) ? data[0] : data;
  await logActivity({
    userId: auth.userId,
    action: "registration_created",
    entityType: "registration",
    entityId: row?.registration_code,
    metadata: { type: "squad", squad_name: d.squad_name, amount: row?.amount },
  });

  return NextResponse.json(row, { status: 201 });
}

function mapPgRegistrationError(message: string): string {
  if (message.includes("tournament_player_uids_tournament_id_free_fire_uid_key")) {
    return "One or more Free Fire UIDs are already registered in this tournament.";
  }
  if (message.includes("uq_registrations_active_user")) {
    return "Your account already has an active registration in this tournament.";
  }
  if (message.includes("uq_registrations_active_email")) {
    return "This email address is already associated with an active registration.";
  }
  return message;
}
