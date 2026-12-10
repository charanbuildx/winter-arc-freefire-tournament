import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const trackSchema = z.object({
  registration_code: z.string().trim().min(5).max(32),
  verifier: z.string().trim().min(3).max(120),
});

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`track:${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many tracking requests. Please wait a minute and retry." },
      { status: 429 }
    );
  }

  if (!isServiceRoleConfigured()) {
    return NextResponse.json(
      { error: "Backend database credentials are not configured yet." },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = trackSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Provide a valid Registration ID and matching Email or Free Fire UID." },
      { status: 400 }
    );
  }

  const adminDb = createAdminSupabaseClient()!;
  const code = parsed.data.registration_code.toUpperCase();
  const verifier = parsed.data.verifier.toLowerCase();

  const { data: reg, error } = await adminDb
    .from("registrations")
    .select(
      "registration_code, registration_type, free_fire_name, player_uid, email, amount, registration_status, created_at, tournaments(title, tournament_date), payments(payment_status, verification_notes), squads(squad_name)"
    )
    .eq("registration_code", code)
    .maybeSingle();

  if (error || !reg) {
    return NextResponse.json({ error: "Registration record not found." }, { status: 404 });
  }

  const emailMatches = (reg.email as string).toLowerCase() === verifier;
  const uidMatches = (reg.player_uid as string).toLowerCase() === verifier;

  if (!emailMatches && !uidMatches) {
    return NextResponse.json(
      { error: "Verification failed: Email or Free Fire UID does not match this Registration ID." },
      { status: 403 }
    );
  }

  const payObj = Array.isArray(reg.payments) ? reg.payments[0] : reg.payments;
  const tourObj = Array.isArray(reg.tournaments) ? reg.tournaments[0] : reg.tournaments;
  const squadObj = Array.isArray(reg.squads) ? reg.squads[0] : reg.squads;

  return NextResponse.json({
    registration_code: reg.registration_code,
    registration_type: reg.registration_type,
    display_name:
      reg.registration_type === "squad" && squadObj?.squad_name
        ? squadObj.squad_name
        : reg.free_fire_name,
    amount: reg.amount,
    registration_status: reg.registration_status,
    payment_status: payObj?.payment_status ?? "unpaid",
    verification_notes: payObj?.verification_notes ?? null,
    tournament_title: tourObj?.title ?? "WINTER ARC",
    tournament_date: tourObj?.tournament_date ?? "2026-12-20",
    created_at: reg.created_at,
  });
}
