import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { getCurrentProfile, logActivity } from "@/lib/auth/guards";
import { CHECKOUT_COOKIE_NAME, createCheckoutToken } from "@/lib/auth/checkout-token";
import { fetchActiveTournament } from "@/lib/data/tournaments";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  individualRegistrationSchema,
  normalizePhone,
  squadRegistrationSchema,
} from "@/lib/validators/registration";

async function findAuthUserIdByEmail(
  adminDb: NonNullable<ReturnType<typeof createAdminSupabaseClient>>,
  normalizedEmail: string
): Promise<string | null> {
  const { data: profile } = await adminDb
    .from("profiles")
    .select("id")
    .ilike("email", normalizedEmail)
    .maybeSingle();

  if (profile?.id) return profile.id as string;

  // Fallback for pre-existing Auth users created before profile provisioning
  let page = 1;
  while (page <= 5) {
    const { data, error } = await adminDb.auth.admin.listUsers({ page, perPage: 100 });
    if (error || !data?.users?.length) break;
    const matched = data.users.find((u) => (u.email || "").toLowerCase() === normalizedEmail);
    if (matched?.id) return matched.id;
    if (data.users.length < 100) break;
    page += 1;
  }

  return null;
}

async function ensurePlayerProfile(
  adminDb: NonNullable<ReturnType<typeof createAdminSupabaseClient>>,
  userId: string,
  email: string,
  fullName: string,
  phone: string
) {
  const { data: existing } = await adminDb
    .from("profiles")
    .select("id")
    .eq("id", userId)
    .maybeSingle();

  if (!existing) {
    await adminDb.from("profiles").insert({
      id: userId,
      email,
      full_name: fullName,
      phone,
      role: "player",
      is_active: true,
    });
  }
}

/**
 * Resolves the owning player profile without requiring a prior signup/login screen.
 * Logged-in users retain their session userId; direct registrants receive a server-managed
 * confirmed player record scoped strictly to their payment checkout cookie.
 */
async function resolveDirectPlayerUser(
  adminDb: NonNullable<ReturnType<typeof createAdminSupabaseClient>>,
  params: {
    email: string;
    fullName: string;
    phone: string;
  }
): Promise<{ userId: string } | NextResponse> {
  const existingAuth = await getCurrentProfile();
  if (existingAuth) {
    return { userId: existingAuth.userId };
  }

  const normalizedEmail = params.email.trim().toLowerCase();
  const existingId = await findAuthUserIdByEmail(adminDb, normalizedEmail);
  if (existingId) {
    await ensurePlayerProfile(adminDb, existingId, normalizedEmail, params.fullName, params.phone);
    return { userId: existingId };
  }

  const { data: created, error: createErr } = await adminDb.auth.admin.createUser({
    email: normalizedEmail,
    password: randomBytes(24).toString("base64url"),
    email_confirm: true,
    user_metadata: {
      full_name: params.fullName,
      phone: params.phone,
    },
  });

  if (createErr || !created.user) {
    const retryId = await findAuthUserIdByEmail(adminDb, normalizedEmail);
    if (retryId) {
      await ensurePlayerProfile(adminDb, retryId, normalizedEmail, params.fullName, params.phone);
      return { userId: retryId };
    }
    console.error("[registrations] Failed to provision player user:", createErr?.message);
    return NextResponse.json(
      { error: "Unable to start your registration right now. Please try again." },
      { status: 400 }
    );
  }

  await ensurePlayerProfile(
    adminDb,
    created.user.id,
    normalizedEmail,
    params.fullName,
    params.phone
  );

  return { userId: created.user.id };
}

/**
 * Frees expired pending_payment reservations and releases UID locks for cancelled/rejected
 * registrations so genuine players and UIDs are never falsely blocked.
 */
async function cleanupInactiveReservations(
  adminDb: NonNullable<ReturnType<typeof createAdminSupabaseClient>>,
  tournamentId: string
) {
  const nowIso = new Date().toISOString();

  await adminDb
    .from("registrations")
    .update({ registration_status: "cancelled" })
    .eq("tournament_id", tournamentId)
    .eq("registration_status", "pending_payment")
    .not("reservation_expires_at", "is", null)
    .lte("reservation_expires_at", nowIso);

  const { data: inactiveRegs } = await adminDb
    .from("registrations")
    .select("id")
    .eq("tournament_id", tournamentId)
    .in("registration_status", ["cancelled", "rejected"]);

  const inactiveIds = (inactiveRegs ?? []).map((r) => r.id as string);
  if (inactiveIds.length > 0) {
    await adminDb
      .from("tournament_player_uids")
      .delete()
      .in("registration_id", inactiveIds);
  }
}

/**
 * Checks whether this user/email already has an active registration in the tournament:
 * - If an unexpired `pending_payment` of the same category exists, resumes checkout cleanly.
 * - If an `approved` or `under_verification` registration exists, blocks duplicate entry.
 */
async function findReusableOrBlockingRegistration(
  adminDb: NonNullable<ReturnType<typeof createAdminSupabaseClient>>,
  params: {
    tournamentId: string;
    userId: string;
    email: string;
    registrationType: "individual" | "squad";
  }
): Promise<
  | { action: "proceed" }
  | {
      action: "resume";
      row: {
        registration_id: string;
        registration_code: string;
        payment_id: string | null;
        amount: number;
      };
    }
  | { action: "block"; message: string }
> {
  const { data: existingRows } = await adminDb
    .from("registrations")
    .select("id, registration_code, registration_type, registration_status, amount, reservation_expires_at, payments(id)")
    .eq("tournament_id", params.tournamentId)
    .or(`user_id.eq.${params.userId},email.ilike.${params.email.toLowerCase()}`)
    .not("registration_status", "in", "(cancelled,rejected)")
    .order("created_at", { ascending: false })
    .limit(5);

  const active = (existingRows ?? [])[0];
  if (!active) return { action: "proceed" };

  if (active.registration_status === "approved") {
    return {
      action: "block",
      message: "This email already has a confirmed registration in WINTER ARC.",
    };
  }

  if (active.registration_status === "under_verification") {
    return {
      action: "block",
      message:
        "Payment proof for this email is already pending organizer verification. Check Track Registration for updates.",
    };
  }

  if (
    active.registration_status === "pending_payment" &&
    active.registration_type === params.registrationType
  ) {
    const payObj = Array.isArray(active.payments) ? active.payments[0] : active.payments;
    return {
      action: "resume",
      row: {
        registration_id: active.id as string,
        registration_code: active.registration_code as string,
        payment_id: (payObj?.id as string | undefined) ?? null,
        amount: active.amount as number,
      },
    };
  }

  return {
    action: "block",
    message:
      "You already have an active unpaid registration for the other category. Complete or cancel it before starting a new one.",
  };
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`register:${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many registration attempts. Please wait a minute and try again." },
      { status: 429 }
    );
  }

  if (!isServiceRoleConfigured()) {
    console.error("[registrations] Service role key is not configured.");
    return NextResponse.json(
      { error: "Registration service is temporarily unavailable. Please try again shortly." },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => null);
  if (!body || (body.type !== "individual" && body.type !== "squad")) {
    return NextResponse.json({ error: "Please choose Solo or Squad registration." }, { status: 400 });
  }

  const adminDb = createAdminSupabaseClient()!;
  const tourLookup = await fetchActiveTournament(adminDb);

  if (tourLookup.reason !== "ok" || !tourLookup.tournament) {
    console.error("[registrations] Active tournament lookup failed:", tourLookup.reason, tourLookup.errorMessage);
    return NextResponse.json(
      { error: "Registration is currently unavailable. Please contact the organizer." },
      { status: tourLookup.reason === "not_found" ? 404 : 503 }
    );
  }

  const tournament = tourLookup.tournament;
  await cleanupInactiveReservations(adminDb, tournament.id);

  if (body.type === "individual") {
    const parsed = individualRegistrationSchema.safeParse(body.payload);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Please fill all required fields accurately." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const normalizedPhone = normalizePhone(d.phone);
    const userRes = await resolveDirectPlayerUser(adminDb, {
      email: d.email,
      fullName: d.full_name,
      phone: normalizedPhone,
    });
    if (userRes instanceof NextResponse) return userRes;

    const existingCheck = await findReusableOrBlockingRegistration(adminDb, {
      tournamentId: tournament.id,
      userId: userRes.userId,
      email: d.email,
      registrationType: "individual",
    });

    if (existingCheck.action === "block") {
      return NextResponse.json({ error: existingCheck.message }, { status: 409 });
    }
    if (existingCheck.action === "resume") {
      return attachCheckoutCookie(
        NextResponse.json(existingCheck.row, { status: 200 }),
        userRes.userId,
        existingCheck.row.registration_code
      );
    }

    const { data, error } = await adminDb.rpc("create_tournament_registration", {
      p_user_id: userRes.userId,
      p_tournament_id: tournament.id,
      p_registration_type: "individual",
      p_player_name: d.full_name,
      p_free_fire_name: d.free_fire_name,
      p_player_uid: d.free_fire_uid.trim(),
      p_email: d.email,
      p_phone: normalizedPhone,
      p_state: d.state || null,
      p_city: d.city || null,
      p_age_confirmed: d.age_confirmed,
      p_squad_name: null,
      p_members: [],
    });

    if (error) {
      console.error("[registrations] Solo RPC error:", error.message);
      return NextResponse.json({ error: mapPgRegistrationError(error.message) }, { status: 400 });
    }

    const row = Array.isArray(data) ? data[0] : data;
    await logActivity({
      userId: userRes.userId,
      action: "registration_created",
      entityType: "registration",
      entityId: row?.registration_code,
      metadata: { type: "individual", amount: row?.amount },
    });

    return attachCheckoutCookie(
      NextResponse.json(row, { status: 201 }),
      userRes.userId,
      row?.registration_code
    );
  }

  // Squad of 4 registration
  const parsed = squadRegistrationSchema.safeParse(body.payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Please complete all 4 squad member entries." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const captainPhone = normalizePhone(d.captain_phone);

  const userRes = await resolveDirectPlayerUser(adminDb, {
    email: d.captain_email,
    fullName: d.captain_name,
    phone: captainPhone,
  });
  if (userRes instanceof NextResponse) return userRes;

  const existingCheck = await findReusableOrBlockingRegistration(adminDb, {
    tournamentId: tournament.id,
    userId: userRes.userId,
    email: d.captain_email,
    registrationType: "squad",
  });

  if (existingCheck.action === "block") {
    return NextResponse.json({ error: existingCheck.message }, { status: 409 });
  }
  if (existingCheck.action === "resume") {
    return attachCheckoutCookie(
      NextResponse.json(existingCheck.row, { status: 200 }),
      userRes.userId,
      existingCheck.row.registration_code
    );
  }

  const members = [
    {
      full_name: d.player1.full_name?.trim() || d.captain_name,
      free_fire_name: d.player1.free_fire_name,
      free_fire_uid: d.player1.free_fire_uid.trim(),
      phone: d.player1.phone ? normalizePhone(d.player1.phone) : captainPhone,
    },
    {
      full_name: d.player2.full_name?.trim() || d.player2.free_fire_name,
      free_fire_name: d.player2.free_fire_name,
      free_fire_uid: d.player2.free_fire_uid.trim(),
      phone: "",
    },
    {
      full_name: d.player3.full_name?.trim() || d.player3.free_fire_name,
      free_fire_name: d.player3.free_fire_name,
      free_fire_uid: d.player3.free_fire_uid.trim(),
      phone: "",
    },
    {
      full_name: d.player4.full_name?.trim() || d.player4.free_fire_name,
      free_fire_name: d.player4.free_fire_name,
      free_fire_uid: d.player4.free_fire_uid.trim(),
      phone: "",
    },
  ];

  const { data, error } = await adminDb.rpc("create_tournament_registration", {
    p_user_id: userRes.userId,
    p_tournament_id: tournament.id,
    p_registration_type: "squad",
    p_player_name: d.captain_name,
    p_free_fire_name: d.player1.free_fire_name,
    p_player_uid: d.player1.free_fire_uid.trim(),
    p_email: d.captain_email,
    p_phone: captainPhone,
    p_state: null,
    p_city: null,
    p_age_confirmed: d.age_confirmed,
    p_squad_name: d.squad_name,
    p_members: members,
  });

  if (error) {
    console.error("[registrations] Squad RPC error:", error.message);
    return NextResponse.json({ error: mapPgRegistrationError(error.message) }, { status: 400 });
  }

  const row = Array.isArray(data) ? data[0] : data;
  await logActivity({
    userId: userRes.userId,
    action: "registration_created",
    entityType: "registration",
    entityId: row?.registration_code,
    metadata: { type: "squad", squad_name: d.squad_name, amount: row?.amount },
  });

  return attachCheckoutCookie(
    NextResponse.json(row, { status: 201 }),
    userRes.userId,
    row?.registration_code
  );
}

function attachCheckoutCookie(
  response: NextResponse,
  userId: string,
  registrationCode: string | undefined
): NextResponse {
  if (!registrationCode) return response;
  const token = createCheckoutToken(userId, registrationCode);
  if (token) {
    response.cookies.set(CHECKOUT_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 2 * 60 * 60,
    });
  }
  return response;
}

function mapPgRegistrationError(message: string): string {
  const lower = message.toLowerCase();
  if (
    lower.includes("tournament_player_uids") ||
    lower.includes("free_fire_uid")
  ) {
    return "One or more Free Fire UIDs are already entered in an active registration for WINTER ARC.";
  }
  if (lower.includes("uq_registrations_active_user") || lower.includes("uq_registrations_active_email")) {
    return "This email address already has an active registration in WINTER ARC.";
  }
  if (lower.includes("sold out")) {
    return message;
  }
  if (lower.includes("deadline") || lower.includes("closed") || lower.includes("not open")) {
    return message;
  }
  return "Could not complete your registration. Please review your details and try again.";
}
