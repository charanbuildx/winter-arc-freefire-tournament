import { NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { getCurrentProfile, logActivity } from "@/lib/auth/guards";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { upiPaymentProofSchema } from "@/lib/validators/registration";
import { getPaymentProvider } from "@/lib/payments/provider";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`pay-submit:${ip}`, 12, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many payment submission attempts. Please wait a minute." },
      { status: 429 }
    );
  }

  if (!isServiceRoleConfigured()) {
    return NextResponse.json(
      { error: "Supabase credentials are not configured yet." },
      { status: 503 }
    );
  }

  const auth = await getCurrentProfile();
  if (!auth) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = upiPaymentProofSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid payment proof details" },
      { status: 400 }
    );
  }

  // Enforce private storage folder isolation: screenshot_path must begin with user's own UUID
  if (!parsed.data.screenshot_path.startsWith(`${auth.userId}/`)) {
    return NextResponse.json(
      { error: "Invalid screenshot storage path ownership." },
      { status: 403 }
    );
  }

  try {
    const adminDb = createAdminSupabaseClient()!;
    const provider = getPaymentProvider("upi_qr");
    const result = await provider.submitProof(adminDb, {
      registrationCode: parsed.data.registration_code.toUpperCase(),
      userId: auth.userId,
      utrNumber: parsed.data.utr_number,
      screenshotPath: parsed.data.screenshot_path,
    });

    await logActivity({
      userId: auth.userId,
      action: "upi_proof_submitted",
      entityType: "payment",
      entityId: parsed.data.registration_code.toUpperCase(),
      metadata: { utr_number: parsed.data.utr_number.toUpperCase() },
    });

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to submit payment proof" },
      { status: 400 }
    );
  }
}
