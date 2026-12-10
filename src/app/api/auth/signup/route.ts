import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { normalizePhone } from "@/lib/validators/registration";

const signupSchema = z.object({
  full_name: z.string().trim().min(2, "Full name must be at least 2 characters").max(80),
  phone: z.string().trim().min(10, "Enter a valid mobile number").max(20),
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
});

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`signup:${ip}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many signup attempts. Please try again in a minute." },
      { status: 429 }
    );
  }

  if (!isServiceRoleConfigured()) {
    return NextResponse.json(
      { error: "Supabase server credentials are not configured yet." },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = signupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid signup details." },
      { status: 400 }
    );
  }

  const adminDb = createAdminSupabaseClient()!;
  const email = parsed.data.email.toLowerCase();
  const phone = normalizePhone(parsed.data.phone);

  // Create player account immediately confirmed (no email verification / OTP wait)
  const { data: created, error: createErr } = await adminDb.auth.admin.createUser({
    email,
    password: parsed.data.password,
    email_confirm: true,
    user_metadata: {
      full_name: parsed.data.full_name,
      phone,
    },
  });

  if (createErr || !created.user) {
    const msg = (createErr?.message || "").toLowerCase();
    if (msg.includes("already") || msg.includes("exists") || msg.includes("registered")) {
      return NextResponse.json(
        {
          error: "An account with this email already exists. Please sign in with your password.",
          code: "EMAIL_EXISTS",
        },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: createErr?.message || "Unable to create player account." },
      { status: 400 }
    );
  }

  // Explicitly ensure player role in profiles (never accepts privileged roles from client)
  await adminDb.from("profiles").upsert(
    {
      id: created.user.id,
      email,
      full_name: parsed.data.full_name,
      phone,
      role: "player",
      is_active: true,
    },
    { onConflict: "id", ignoreDuplicates: false }
  );

  return NextResponse.json({ ok: true, userId: created.user.id }, { status: 201 });
}
