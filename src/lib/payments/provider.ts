import type { SupabaseClient } from "@supabase/supabase-js";
import type { PaymentMethod, PaymentStatus } from "@/types/database";

export type ManualPaymentMethod = "cash" | "manual_upi" | "manual_transfer";

export interface PaymentVerificationInput {
  paymentId: string;
  action:
    | "approve"
    | "reject"
    | "manual_paid"
    | "mark_under_verification"
    | "request_refund"
    | "mark_refunded";
  adminUserId: string;
  notes?: string;
  confirmedReceived?: boolean;
  manualMethod?: ManualPaymentMethod;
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
  manual_paid: "approved",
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
    const nowIso = new Date().toISOString();

    const { error: updatePayErr } = await adminDb
      .from("payments")
      .update({
        utr_number: normalizedUtr,
        screenshot_path: input.screenshotPath,
        payment_status: newStatus,
        submitted_at: nowIso,
      })
      .eq("id", payment.id);

    if (updatePayErr) {
      const isMissingCol =
        updatePayErr.code === "42703" ||
        updatePayErr.code === "PGRST204" ||
        updatePayErr.message.includes("schema cache");
      if (!isMissingCol) throw new Error(updatePayErr.message);

      const { error: fallbackPayErr } = await adminDb
        .from("payments")
        .update({
          utr_number: normalizedUtr,
          screenshot_path: input.screenshotPath,
          payment_status: newStatus,
        })
        .eq("id", payment.id);
      if (fallbackPayErr) throw new Error(fallbackPayErr.message);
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
      .select("id, registration_id, amount, payment_method, payment_status, utr_number, screenshot_path")
      .eq("id", input.paymentId)
      .single();

    if (payError || !payment) {
      throw new Error("Payment record not found");
    }

    const cleanNote = (input.notes || "").trim();

    if (input.action === "reject" && cleanNote.length < 3) {
      throw new Error("Please enter a clear rejection reason before rejecting payment.");
    }

    if (input.action === "manual_paid") {
      if (!input.confirmedReceived) {
        throw new Error('Explicit confirmation required: check "Confirm payment received" first.');
      }
      if (cleanNote.length < 4) {
        throw new Error("Enter a short note or reference explaining this manual confirmation.");
      }
    }

    const { data: reg } = await adminDb
      .from("registrations")
      .select("id, user_id, tournament_id, registration_code")
      .eq("id", payment.registration_id)
      .single();

    const previousStatus = payment.payment_status as PaymentStatus;
    const newStatus = STATUS_MAP[input.action];
    const nowIso = new Date().toISOString();

    const manualMethod: ManualPaymentMethod = input.manualMethod ?? "manual_upi";
    const isManual = input.action === "manual_paid";
    const formattedNote = isManual
      ? `[MANUAL CONFIRMATION • ${manualMethod.toUpperCase()}] ${cleanNote}`
      : cleanNote || null;

    const fullPayload = isManual
      ? {
          payment_status: newStatus,
          payment_method: manualMethod,
          verification_mode: "manual_confirmation",
          manual_confirmation_reason: cleanNote,
          manual_confirmed_by: input.adminUserId,
          manual_confirmed_at: nowIso,
          verification_notes: formattedNote,
          verified_by: input.adminUserId,
          verified_at: nowIso,
        }
      : {
          payment_status: newStatus,
          verification_mode: "screenshot_upi",
          verification_notes: formattedNote,
          verified_by: input.adminUserId,
          verified_at: nowIso,
        };

    const { error: updateErr } = await adminDb
      .from("payments")
      .update(fullPayload)
      .eq("id", payment.id);

    if (updateErr) {
      const isSchemaPre013 =
        updateErr.code === "42703" ||
        updateErr.code === "PGRST204" ||
        updateErr.code === "23514" ||
        updateErr.message.includes("schema cache") ||
        updateErr.message.includes("payment_method");

      if (!isSchemaPre013) {
        throw new Error(updateErr.message);
      }

      // Safe fallback when migration 013 columns/check haven't been executed yet
      const { error: fallbackErr } = await adminDb
        .from("payments")
        .update({
          payment_status: newStatus,
          verification_notes: formattedNote,
          verified_by: input.adminUserId,
          verified_at: nowIso,
        })
        .eq("id", payment.id);
      if (fallbackErr) throw new Error(fallbackErr.message);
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

      const notifTitle = isManual
        ? `Manual Payment Confirmed (${reg.registration_code})`
        : newStatus === "approved"
          ? `Payment Approved (${reg.registration_code})`
          : newStatus === "rejected"
            ? `Payment Rejected (${reg.registration_code})`
            : `Payment Status Updated (${reg.registration_code})`;

      const notifMsg = isManual
        ? `Organizer confirmed receipt of ₹${payment.amount} (${manualMethod.replace("_", " ")}). Your slot is approved.`
        : newStatus === "approved"
          ? "Your entry fee is verified! Your slot is confirmed and Room ID/Password will appear here once published."
          : newStatus === "rejected"
            ? `Your payment verification was rejected: ${cleanNote}. Please review and resubmit valid proof.`
            : `Payment status changed to ${newStatus.replace("_", " ")}.`;

      await adminDb.from("notifications").insert({
        user_id: reg.user_id,
        tournament_id: reg.tournament_id,
        type: isManual ? "payment_manual_confirmed" : `payment_${newStatus}`,
        title: notifTitle,
        message: notifMsg,
        link: newStatus === "rejected" ? `/payment/${reg.registration_code}` : "/dashboard",
      });
    }

    await adminDb.from("payment_events").insert({
      payment_id: payment.id,
      action: isManual ? "manual_payment_confirmed" : input.action,
      previous_status: previousStatus,
      new_status: newStatus,
      performed_by: input.adminUserId,
      notes: isManual
        ? `Method: ${manualMethod} | Amount: ₹${payment.amount} | Reason: ${cleanNote}`
        : cleanNote || null,
    });

    return {
      success: true,
      newStatus,
      message: isManual
        ? `Manual payment (${manualMethod.replace("_", " ")}) confirmed & approved.`
        : `Payment updated to ${newStatus.replace("_", " ")}`,
    };
  }
}

export function getPaymentProvider(method: PaymentMethod = "upi_qr"): PaymentProvider {
  if (method === "upi_qr" || method === "manual_upi" || method === "cash" || method === "manual_transfer") {
    return new UpiQrManualProvider();
  }
  throw new Error("Online payment gateways (Razorpay) are disabled in Version 1. Use UPI QR.");
}
