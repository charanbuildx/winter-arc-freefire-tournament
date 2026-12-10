import { createHmac, timingSafeEqual } from "node:crypto";
import { getSupabaseAdminConfig } from "@/lib/supabase/config";

export const CHECKOUT_COOKIE_NAME = "wa_checkout_token";

interface CheckoutTokenPayload {
  userId: string;
  registrationCode: string;
  exp: number;
}

function getSigningSecret(): string | null {
  const cfg = getSupabaseAdminConfig();
  if (!cfg?.serviceKey) return null;
  return createHmac("sha256", "winter-arc-checkout-v1").update(cfg.serviceKey).digest("hex");
}

export function createCheckoutToken(userId: string, registrationCode: string): string | null {
  const secret = getSigningSecret();
  if (!secret) return null;

  const payload: CheckoutTokenPayload = {
    userId,
    registrationCode: registrationCode.toUpperCase(),
    exp: Date.now() + 2 * 60 * 60 * 1000, // 2 hours
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = createHmac("sha256", secret).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyCheckoutToken(
  token: string | undefined,
  expectedRegistrationCode?: string
): CheckoutTokenPayload | null {
  if (!token) return null;
  const secret = getSigningSecret();
  if (!secret) return null;

  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = createHmac("sha256", secret).update(encoded).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as CheckoutTokenPayload;
    if (!parsed.userId || !parsed.registrationCode || Date.now() > parsed.exp) {
      return null;
    }
    if (
      expectedRegistrationCode &&
      parsed.registrationCode.toUpperCase() !== expectedRegistrationCode.toUpperCase()
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function getVerifiedCheckoutCookie(
  expectedRegistrationCode?: string
): Promise<CheckoutTokenPayload | null> {
  const { cookies } = await import("next/headers");
  const store = await cookies();
  const raw = store.get(CHECKOUT_COOKIE_NAME)?.value;
  return verifyCheckoutToken(raw, expectedRegistrationCode);
}
