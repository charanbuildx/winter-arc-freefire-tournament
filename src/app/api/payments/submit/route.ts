import { NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { getCurrentProfile, logActivity } from "@/lib/auth/guards";
import { getVerifiedCheckoutCookie } from "@/lib/auth/checkout-token";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { upiPaymentProofSchema } from "@/lib/validators/registration";
import { getPaymentProvider } from "@/lib/payments/provider";

const ALLOWED_MIME_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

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
    console.error("[payments/submit] Service role key is not configured.");
    return NextResponse.json(
      { error: "Payment service is temporarily unavailable. Please try again shortly." },
      { status: 503 }
    );
  }

  const contentType = request.headers.get("content-type") || "";
  const adminDb = createAdminSupabaseClient()!;

  let registrationCode = "";
  let utrNumber = "";
  let screenshotPath = "";
  let uploadedFile: File | null = null;

  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    registrationCode = String(formData.get("registration_code") || "").trim().toUpperCase();
    utrNumber = String(formData.get("utr_number") || "").trim().toUpperCase();
    const rawFile = formData.get("screenshot");
    if (rawFile instanceof File && rawFile.size > 0) {
      uploadedFile = rawFile;
    }
  } else {
    const body = await request.json().catch(() => null);
    registrationCode = String(body?.registration_code || "").trim().toUpperCase();
    utrNumber = String(body?.utr_number || "").trim().toUpperCase();
    screenshotPath = String(body?.screenshot_path || "").trim();
  }

  // Authorize via authenticated session OR signed HttpOnly checkout cookie for this exact registration
  const auth = await getCurrentProfile();
  const checkout = await getVerifiedCheckoutCookie(registrationCode);
  const actingUserId = auth?.userId ?? checkout?.userId ?? null;

  if (!actingUserId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  if (uploadedFile) {
    const ext = ALLOWED_MIME_EXT[uploadedFile.type];
    if (!ext) {
      return NextResponse.json(
        { error: "Only PNG, JPEG, or WEBP payment screenshots are allowed." },
        { status: 400 }
      );
    }
    if (uploadedFile.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Screenshot must be 5 MB or smaller." },
        { status: 400 }
      );
    }

    const storagePath = `${actingUserId}/${registrationCode}-${Date.now()}.${ext}`;
    const bytes = new Uint8Array(await uploadedFile.arrayBuffer());
    const { error: uploadErr } = await adminDb.storage
      .from("payment-screenshots")
      .upload(storagePath, bytes, {
        contentType: uploadedFile.type,
        upsert: false,
      });

    if (uploadErr) {
      console.error("[payments/submit] Storage upload failed:", uploadErr.message);
      return NextResponse.json(
        { error: "Could not upload payment screenshot. Please try a PNG, JPG, or WebP file under 5 MB." },
        { status: 400 }
      );
    }
    screenshotPath = storagePath;
  } else if (!screenshotPath.startsWith(`${actingUserId}/`)) {
    return NextResponse.json(
      { error: "Invalid screenshot storage path ownership." },
      { status: 403 }
    );
  }

  const parsed = upiPaymentProofSchema.safeParse({
    registration_code: registrationCode,
    utr_number: utrNumber,
    screenshot_path: screenshotPath,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid payment proof details" },
      { status: 400 }
    );
  }

  try {
    const provider = getPaymentProvider("upi_qr");
    const result = await provider.submitProof(adminDb, {
      registrationCode: parsed.data.registration_code.toUpperCase(),
      userId: actingUserId,
      utrNumber: parsed.data.utr_number,
      screenshotPath: parsed.data.screenshot_path,
    });

    await logActivity({
      userId: actingUserId,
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
