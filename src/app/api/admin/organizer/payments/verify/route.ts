import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { AuthGuardError, logActivity, requireRole } from "@/lib/auth/guards";
import { getPaymentProvider } from "@/lib/payments/provider";

const verifySchema = z.object({
  payment_id: z.string().uuid(),
  action: z.enum([
    "approve",
    "reject",
    "manual_paid",
    "mark_under_verification",
    "request_refund",
    "mark_refunded",
  ]),
  notes: z.string().max(500).optional(),
  confirmed_received: z.boolean().optional(),
  manual_method: z.enum(["cash", "manual_upi", "manual_transfer"]).optional(),
});

export async function POST(request: Request) {
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  try {
    const auth = await requireRole(["organizer", "super_admin"]);
    const body = await request.json().catch(() => null);
    const parsed = verifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid payment verification payload" }, { status: 400 });
    }

    const adminDb = createAdminSupabaseClient()!;
    const provider = getPaymentProvider("upi_qr");
    const result = await provider.verifyPayment(adminDb, {
      paymentId: parsed.data.payment_id,
      action: parsed.data.action,
      adminUserId: auth.userId,
      notes: parsed.data.notes,
      confirmedReceived: parsed.data.confirmed_received,
      manualMethod: parsed.data.manual_method,
    });

    await logActivity({
      userId: auth.userId,
      action:
        parsed.data.action === "manual_paid"
          ? "payment_manual_paid"
          : `payment_${parsed.data.action}`,
      entityType: "payment",
      entityId: parsed.data.payment_id,
      metadata: {
        notes: parsed.data.notes ?? null,
        manual_method: parsed.data.manual_method ?? null,
        new_status: result.newStatus,
      },
    });

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof AuthGuardError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to verify payment" },
      { status: 400 }
    );
  }
}
