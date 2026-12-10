import type { SupabaseClient } from "@supabase/supabase-js";
import type { PaymentMethod, PaymentStatus } from "@/types/database";

export interface PaymentVerificationInput {
  paymentId: string;
  action: "approve" | "reject" | "mark_under_verification" | "request_refund" | "mark_refunded";
  adminUserId: string;
  notes?: string;
}

export interface PaymentSubmitProofInput {
  registrationCode: string;
  userId: string;
  utrNumber: string;
  screenshotPath: string;
}

export interface PaymentActionResult {
  success: boolean;
  newStatus: PaymentStatus;
  message: string;
}

/**
 * Modular Payment Provider abstraction.
 * Version 1 implements UpiQrManualProvider.
 * Version 2 can plug in RazorpayProvider without altering registration tables or flows.
 */
export interface PaymentProvider {
  readonly method: PaymentMethod;
  submitProof(
    adminDb: SupabaseClient,
    input: PaymentSubmitProofInput
  ): Promise<PaymentActionResult>;
  verifyPayment(
    adminDb: SupabaseClient,
    input: PaymentVerificationInput
  ): Promise<PaymentActionResult>;
}

const STATUS_MAP: Record<PaymentVerificationInput["action"], PaymentStatus> = {
  approve: "approved",
  reject: "rejected",
  mark_under_verification: "under_verification",
  request_refund: "refund_requested",
  mark_refunded: "refunded",
};

export class UpiQrManualProvider implements PaymentProvider {
  readonly method = "upi_qr" as const;

  async submitProof(
    adminDb: SupabaseClient,
    input: PaymentSubmitProofInput
  ): Promise<PaymentActionResult> {
    const { data: reg, error: regError } = await adminDb
      .from("registrations")
      .select("id, user_id, tournament_id, registration_code, registration_status")
      .eq("registration_code", input.registrationCode)
      .single();

    if (regError || !reg) {
      throw new Error("Registration not found");
    }

    if (reg.user_id !== input.userId) {
      throw new Error("Forbidden: you can only submit payment proof for your own registration");
    }

    if (reg.registration_status === "cancelled") {
      throw new Error("Cannot submit payment for a cancelled registration");
    }

    const { data: payment, error: payError } = await adminDb
      .from("payments")
      .select("id, payment_status")
      .eq("registration_id", reg.id)
      .single();

    if (payError || !payment) {
      throw new Error("Payment record not found");
    }

    if (payment.payment_status === "approved") {
      throw new Error("Payment is already approved and locked");
    }

    const normalizedUtr = input.utrNumber.trim().toUpperCase();

    // Check duplicate active UTR across other payments
    const { data: dupUtr } = await adminDb
      .from("payments")
      .select("id")
      .eq("utr_number", normalizedUtr)
      .neq("id", payment.id)
      .not("payment_status", "in", '("rejected","refunded")')
      .maybeSingle();

    if (dupUtr) {
      throw new Error("This UTR / Transaction Reference number has already been submitted");
    }

    const previousStatus = payment.payment_status as PaymentStatus;
    const newStatus: PaymentStatus = "under_verification";

    const { error: updatePayErr } = await adminDb
      .from("payments")
      .update({
        utr_number: normalizedUtr,
        screenshot_path: input.screenshotPath,
        payment_status: newStatus,
      })
      .eq("id", payment.id);

    if (updatePayErr) {
      throw new Error(updatePayErr.message);
    }

    await adminDb
      .from("registrations")
      .update({
        registration_status: "under_verification",
        reservation_expires_at: null,
      })
      .eq("id", reg.id);

    await adminDb.from("payment_events").insert({
      payment_id: payment.id,
      action: "proof_submitted",
      previous_status: previousStatus,
      new_status: newStatus,
      performed_by: input.userId,
      notes: `UTR ${normalizedUtr} submitted with screenshot; queued Under Verification`,
    });

    await adminDb.from("notifications").insert({
      user_id: reg.user_id,
      tournament_id: reg.tournament_id,
      type: "payment_submitted",
      title: `Payment Under Verification (${reg.registration_code})`,
      message: `Your UTR ${normalizedUtr} and screenshot were received. Status is now Under Verification by the organizer.`,
      link: "/dashboard",
    });

    return {
      success: true,
      newStatus,
      message: "Payment proof submitted. Status is now Under Verification.",
    };
  }

  async verifyPayment(
    adminDb: SupabaseClient,
    input: PaymentVerificationInput
  ): Promise<PaymentActionResult> {
    const { data: payment, error: payError } = await adminDb
      .from("payments")
      .select("id, registration_id, payment_status, utr_number")
      .eq("id", input.paymentId)
      .single();

    if (payError || !payment) {
      throw new Error("Payment record not found");
    }

    const { data: reg } = await adminDb
      .from("registrations")
      .select("id, user_id, tournament_id, registration_code")
      .eq("id", payment.registration_id)
      .single();

    const previousStatus = payment.payment_status as PaymentStatus;
    const newStatus = STATUS_MAP[input.action];

    const { error: updateErr } = await adminDb
      .from("payments")
      .update({
        payment_status: newStatus,
        verification_notes: input.notes ?? null,
        verified_by: input.adminUserId,
        verified_at: new Date().toISOString(),
      })
      .eq("id", payment.id);

    if (updateErr) {
      throw new Error(updateErr.message);
    }

    if (reg) {
      const nextRegStatus =
        newStatus === "approved"
          ? "approved"
          : newStatus === "rejected"
            ? "rejected"
            : newStatus === "refunded"
              ? "cancelled"
              : "under_verification";

      await adminDb
        .from("registrations")
        .update({ registration_status: nextRegStatus })
        .eq("id", reg.id);

      const notifTitle =
        newStatus === "approved"
          ? `Payment Approved (${reg.registration_code})`
          : newStatus === "rejected"
            ? `Payment Rejected (${reg.registration_code})`
            : `Payment Status Updated (${reg.registration_code})`;

      const notifMsg =
        newStatus === "approved"
          ? "Your entry fee is verified! Your slot is confirmed and Room ID/Password will appear here once published."
          : newStatus === "rejected"
            ? `Your payment verification was rejected${input.notes ? `: ${input.notes}` : ". Please review and resubmit valid proof."}`
            : `Payment status changed to ${newStatus.replace("_", " ")}.`;

      await adminDb.from("notifications").insert({
        user_id: reg.user_id,
        tournament_id: reg.tournament_id,
        type: `payment_${newStatus}`,
        title: notifTitle,
        message: notifMsg,
        link: newStatus === "rejected" ? `/payment/${reg.registration_code}` : "/dashboard",
      });
    }

    await adminDb.from("payment_events").insert({
      payment_id: payment.id,
      action: input.action,
      previous_status: previousStatus,
      new_status: newStatus,
      performed_by: input.adminUserId,
      notes: input.notes ?? null,
    });

    return {
      success: true,
      newStatus,
      message: `Payment updated to ${newStatus}`,
    };
  }
}

export function getPaymentProvider(method: PaymentMethod = "upi_qr"): PaymentProvider {
  if (method === "upi_qr") {
    return new UpiQrManualProvider();
  }
  throw new Error("Online payment gateways (Razorpay) are disabled in Version 1. Use UPI QR.");
}
