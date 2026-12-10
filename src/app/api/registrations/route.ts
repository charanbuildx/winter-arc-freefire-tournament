import { NextResponse } from "next/server";
import { createAdminSupabaseClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { getMissingEnvReport, isServiceRoleConfigured } from "@/lib/supabase/config";
import { getCurrentProfile, logActivity } from "@/lib/auth/guards";
import { CHECKOUT_COOKIE_NAME, createCheckoutToken } from "@/lib/auth/checkout-token";
import { fetchActiveTournament } from "@/lib/data/tournaments";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  individualRegistrationSchema,
  normalizePhone,
  squadRegistrationSchema,
} from "@/lib/validators/registration";

interface InlineAuthPayload {
  mode: "signup" | "signin";
  password?: string;
}

async function resolveOrProvisionUser(params: {
  email: string;
  fullName: string;
  phone: string;
  origin: string;
  inlineAuth?: InlineAuthPayload;
}): Promise<{ userId: string } | NextResponse> {
  const existingAuth = await getCurrentProfile();
  if (existingAuth) {
    return { userId: existingAuth.userId };
  }

  const supabase = await createServerSupabaseClient();
  const adminDb = createAdminSupabaseClient();
  if (!supabase || !adminDb) {
    return NextResponse.json(
      { error: "Supabase authentication client is not configured." },
      { status: 503 }
    );
  }

  const password = params.inlineAuth?.password?.trim() || "";
  if (password.length < 8) {
    return NextResponse.json(
      { error: "Please enter an account password (minimum 8 characters) to continue." },
      { status: 400 }
    );
  }

  const normalizedEmail = params.email.trim().toLowerCase();
  const mode = params.inlineAuth?.mode ?? "signup";

  if (mode === "signin") {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: normalizedEmail,
      password,
    });
    if (error || !data.user) {
      return NextResponse.json(
        { error: error?.message || "Invalid email or password." },
        { status: 401 }
      );
    }
    await ensurePlayerProfile(adminDb, data.user.id, normalizedEmail, params.fullName, params.phone);
    return { userId: data.user.id };
  }

  // New user signup path: preserves Supabase email confirmation without interrupting redirect to payment
  const { data: signUpData, error: signUpErr } = await supabase.auth.signUp({
    email: normalizedEmail,
    password,
    options: {
      data: {
        full_name: params.fullName,
        phone: params.phone,
      },
      emailRedirectTo: `${params.origin}/auth/callback`,
    },
  });

  // Detect existing account (either error or Supabase obfuscated response with empty identities)
  const isDuplicateUser =
    Boolean(signUpErr?.message.toLowerCase().includes("already registered")) ||
    (Boolean(signUpData?.user) &&
      Array.isArray(signUpData.user?.identities) &&
      signUpData.user!.identities!.length === 0);

  if (isDuplicateUser) {
    // Allow seamless continuation ONLY if the user's password matches their existing account
    const { data: signInData, error: signInErr } = await supabase.auth.signInWithPassword({
      email: normalizedEmail,
      password,
    });
    if (!signInErr && signInData.user) {
      await ensurePlayerProfile(
        adminDb,
        signInData.user.id,
        normalizedEmail,
        params.fullName,
        params.phone
      );
      return { userId: signInData.user.id };
    }
    return NextResponse.json(
      {
        error:
          "An account with this email already exists. Switch to Existing Login and enter your account password.",
        code: "EMAIL_EXISTS",
      },
      { status: 409 }
    );
  }

  if (signUpErr || !signUpData.user) {
    return NextResponse.json(
      { error: signUpErr?.message || "Unable to create player account." },
      { status: 400 }
    );
  }

  await ensurePlayerProfile(
    adminDb,
    signUpData.user.id,
    normalizedEmail,
    params.fullName,
    params.phone
  );

  return { userId: signUpData.user.id };
}

async function ensurePlayerProfile(
  adminDb: NonNullable<ReturnType<typeof createAdminSupabaseClient>>,
  userId: string,
  email: string,
  fullName: string,
  phone: string
) {
  await adminDb.from("profiles").upsert(
    {
      id: userId,
      email,
      full_name: fullName,
      phone,
      role: "player",
      is_active: true,
    },
    { onConflict: "id", ignoreDuplicates: false }
  );
}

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

  const body = await request.json().catch(() => null);
  if (!body || (body.type !== "individual" && body.type !== "squad")) {
    return NextResponse.json({ error: "Invalid registration category." }, { status: 400 });
  }

  const adminDb = createAdminSupabaseClient()!;
  const origin = new URL(request.url).origin;

  const tourLookup = await fetchActiveTournament(adminDb);

  if (tourLookup.reason === "schema_missing") {
    return NextResponse.json(
      {
        error:
          "Supabase database tables are not initialized yet (missing public.tournaments). Run supabase/setup_complete.sql in Supabase SQL Editor, then try again.",
        code: "SCHEMA_NOT_INITIALIZED",
      },
      { status: 503 }
    );
  }

  if (tourLookup.reason === "permission_denied") {
    return NextResponse.json(
      {
        error:
          "Database role permissions are missing on public tables (42501: permission denied). Run supabase/migrations/007_schema_grants_for_roles.sql in Supabase SQL Editor, then try again.",
        code: "DB_PERMISSION_DENIED",
      },
      { status: 503 }
    );
  }

  if (tourLookup.reason === "query_error") {
    return NextResponse.json(
      {
        error: `Failed to load tournament configuration from Supabase: ${tourLookup.errorMessage ?? "Unknown database error"}`,
      },
      { status: 500 }
    );
  }

  const tournament = tourLookup.tournament;
  if (!tournament) {
    return NextResponse.json(
      {
        error:
          "Active tournament configuration was not found in database. Seed WINTER ARC 2026 via supabase/migrations/006_ensure_active_tournament.sql or publish a tournament from Admin Dashboard.",
      },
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
    const userRes = await resolveOrProvisionUser({
      email: d.email,
      fullName: d.full_name,
      phone: normalizedPhone,
      origin,
      inlineAuth: body.auth,
    });
    if (userRes instanceof NextResponse) return userRes;

    if (d.avatar_url) {
      await adminDb
        .from("profiles")
        .update({ avatar_url: d.avatar_url })
        .eq("id", userRes.userId);
    }

    const { data, error } = await adminDb.rpc("create_tournament_registration", {
      p_user_id: userRes.userId,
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

  const userRes = await resolveOrProvisionUser({
    email: d.captain_email,
    fullName: d.captain_name,
    phone: captainPhone,
    origin,
    inlineAuth: body.auth,
  });
  if (userRes instanceof NextResponse) return userRes;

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
    p_user_id: userRes.userId,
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
