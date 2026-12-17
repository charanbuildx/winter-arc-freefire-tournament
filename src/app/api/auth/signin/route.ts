import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminSupabaseClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { isServiceRoleConfigured, isSupabaseConfigured } from "@/lib/supabase/config";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { logActivity } from "@/lib/auth/guards";
import type { UserRole } from "@/types/database";

const signInSchema = z.object({
  identifier: z.string().trim().min(2, "Enter your email address or username").max(160),
  password: z.string().min(6, "Password is required").max(200),
});

async function resolveEmailFromIdentifier(
  adminDb: ReturnType<typeof createAdminSupabaseClient>,
  identifier: string
): Promise<string | null> {
  const clean = identifier.trim().toLowerCase();
  if (clean.includes("@")) {
    return clean;
  }
  if (!adminDb) return null;

  // 1. Check profiles.username (available once migration 012 is applied)
  const { data: byUsername, error: colErr } = await adminDb
    .from("profiles")
    .select("email")
    .ilike("username", clean)
    .maybeSingle();

  if (!colErr && byUsername?.email) {
    return String(byUsername.email).toLowerCase();
  }

  // 2. Fallback: server-controlled auth.users.app_metadata.username (works pre-012)
  let page = 1;
  while (page <= 5) {
    const { data, error } = await adminDb.auth.admin.listUsers({ page, perPage: 100 });
    if (error || !data?.users?.length) break;
    const match = data.users.find((u) => {
      const appMeta = (u.app_metadata ?? {}) as Record<string, unknown>;
      return typeof appMeta.username === "string" && appMeta.username.toLowerCase() === clean;
    });
    if (match?.email) return match.email.toLowerCase();
    if (data.users.length < 100) break;
    page += 1;
  }

  return null;
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`signin:${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many login attempts. Please wait a minute and try again." },
      { status: 429 }
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase credentials are not configured yet." },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = signInSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid login credentials." },
      { status: 400 }
    );
  }

  const adminDb = isServiceRoleConfigured() ? createAdminSupabaseClient() : null;
  const resolvedEmail = await resolveEmailFromIdentifier(adminDb, parsed.data.identifier);

  if (!resolvedEmail) {
    return NextResponse.json(
      { error: "Invalid email/username or password." },
      { status: 401 }
    );
  }

  const serverSupabase = await createServerSupabaseClient();
  if (!serverSupabase) {
    return NextResponse.json(
      { error: "Authentication service unavailable." },
      { status: 503 }
    );
  }

  const { data: authData, error: signInErr } = await serverSupabase.auth.signInWithPassword({
    email: resolvedEmail,
    password: parsed.data.password,
  });

  if (signInErr || !authData.user) {
    return NextResponse.json(
      { error: "Invalid email/username or password." },
      { status: 401 }
    );
  }

  const db = adminDb ?? serverSupabase;
  const { data: profile } = await db
    .from("profiles")
    .select("*")
    .eq("id", authData.user.id)
    .maybeSingle();

  if (profile && profile.is_active === false) {
    await serverSupabase.auth.signOut();
    return NextResponse.json(
      { error: "This account has been deactivated by an administrator." },
      { status: 403 }
    );
  }

  const role = ((profile?.role as UserRole | undefined) ?? "player") as UserRole;
  const appMeta = (authData.user.app_metadata ?? {}) as Record<string, unknown>;
  const mustChangePassword = Boolean(
    profile?.must_change_password === true || appMeta.must_change_password === true
  );

  await logActivity({
    userId: authData.user.id,
    action: "user_signed_in",
    entityType: "profile",
    entityId: authData.user.id,
    metadata: { role, method: parsed.data.identifier.includes("@") ? "email" : "username" },
  });

  return NextResponse.json({
    ok: true,
    role,
    mustChangePassword,
  });
}
