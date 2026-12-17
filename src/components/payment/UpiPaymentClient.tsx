"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  Copy,
  CreditCard,
  ExternalLink,
  FileCheck2,
  Loader2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { notifySlotChange } from "@/hooks/useLiveSlots";
import { formatINR } from "@/lib/utils";
import type { PaymentStatus, RegistrationType, UpiConfig } from "@/types/database";

interface UpiPaymentClientProps {
  registrationCode: string;
  registrationType: RegistrationType;
  registeredName: string;
  playerUid: string;
  amount: number;
  currentPaymentStatus: PaymentStatus;
  existingUtr: string | null;
  verificationNotes: string | null;
  upiConfig: UpiConfig;
  whatsappGroupUrl: string;
  isAuthenticatedSession: boolean;
}

const STATUS_META: Record<
  PaymentStatus,
  { label: string; description: string; badgeClass: string }
> = {
  unpaid: {
    label: "Awaiting Payment",
    description:
      "Scan the organizer QR code, pay the exact entry fee, upload your payment screenshot & UTR below, and also share a redacted confirmation in the official WhatsApp group.",
    badgeClass: "border-amber-400/35 bg-amber-500/10 text-amber-200",
  },
  submitted: {
    label: "Payment Pending Verification",
    description:
      "Your payment proof has been submitted and is pending manual verification by the IQOOXLUCKY organizer.",
    badgeClass: "border-sky-400/40 bg-sky-400/10 text-sky-200",
  },
  under_verification: {
    label: "Payment Pending Verification",
    description:
      "Your payment screenshot and UTR are pending manual verification by the IQOOXLUCKY organizer. Your registration will be confirmed once approved.",
    badgeClass: "border-sky-400/45 bg-sky-500/15 text-sky-100",
  },
  approved: {
    label: "Approved & Confirmed",
    description:
      "Payment manually verified by the organizer. Your WINTER ARC slot is confirmed.",
    badgeClass: "border-emerald-400/40 bg-emerald-500/15 text-emerald-200",
  },
  rejected: {
    label: "Payment Rejected",
    description:
      "Your previous submission could not be verified. Check the organizer notes below and submit a valid screenshot and UTR.",
    badgeClass: "border-rose-400/40 bg-rose-500/15 text-rose-200",
  },
  refund_requested: {
    label: "Refund Requested",
    description: "A refund request is logged with the organizer.",
    badgeClass: "border-slate-400/35 bg-slate-500/15 text-slate-200",
  },
  refunded: {
    label: "Refunded",
    description: "This payment has been marked refunded.",
    badgeClass: "border-slate-400/35 bg-slate-500/15 text-slate-300",
  },
};

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className ?? "h-5 w-5"}
    >
      <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.47 0 .1 5.37.1 11.96c0 2.11.55 4.17 1.6 5.98L0 24l6.23-1.63a11.9 11.9 0 0 0 5.83 1.5h.01c6.59 0 11.96-5.37 11.96-11.96 0-3.19-1.24-6.19-3.51-8.43Zm-8.46 18.37h-.01a9.9 9.9 0 0 1-5.05-1.38l-.36-.22-3.7.97.99-3.6-.24-.37a9.89 9.89 0 0 1-1.52-5.29c0-5.46 4.44-9.9 9.91-9.9 2.64 0 5.13 1.03 7 2.9a9.84 9.84 0 0 1 2.9 7c0 5.46-4.44 9.89-9.92 9.89Zm5.43-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.08-.8.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.21 5.08 4.5.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35Z" />
    </svg>
  );
}

function isValidWhatsAppInviteUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function WhatsAppConfirmationHighlightCard({
  whatsappUrl,
  registeredName,
  registrationCode,
  compact = false,
}: {
  whatsappUrl: string;
  registeredName: string;
  registrationCode: string;
  compact?: boolean;
}) {
  const hasUrl = isValidWhatsAppInviteUrl(whatsappUrl);

  return (
    <div
      className={`relative overflow-hidden rounded-3xl border border-sky-400/60 bg-gradient-to-br from-[#071a33] via-[#061326] to-[#040a16] shadow-[0_0_34px_rgba(56,189,248,0.22)] ring-1 ring-sky-300/30 ${
        compact ? "p-5 sm:p-6" : "p-6 sm:p-8"
      }`}
    >
      <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-sky-400/15 blur-3xl" />
      <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-2xl space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-sky-300/40 bg-sky-400/15 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-sky-200">
            <WhatsAppIcon className="h-4 w-4 text-[#25D366]" />
            <span>Official WINTER ARC Community Step</span>
          </div>

          <h2 className="font-display text-xl font-bold uppercase tracking-wide text-white sm:text-2xl">
            IMPORTANT — SHARE YOUR PAYMENT CONFIRMATION
          </h2>

          <p className="text-sm leading-relaxed text-white/95">
            After completing your UPI payment, upload your payment screenshot and UTR/reference
            number on this website. Also share your payment confirmation in the official WINTER
            ARC WhatsApp group so the organizer can identify your payment more easily.
          </p>

          <div className="rounded-2xl border border-sky-300/25 bg-black/45 p-3.5 text-xs leading-relaxed text-slate-200">
            <p className="flex items-start gap-2">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
              <span>
                <strong className="text-sky-200">Privacy &amp; Official Verification:</strong>{" "}
                Your private screenshot upload on this website is the official payment
                submission (WhatsApp messages alone never auto-approve a payment). Before
                sharing in the WhatsApp group,{" "}
                <strong className="text-white">
                  hide or crop sensitive bank/account numbers
                </strong>{" "}
                so only a redacted transaction confirmation, your registered name (
                <span className="font-semibold text-sky-200">{registeredName}</span>), and ID (
                <span className="font-mono font-semibold text-sky-200">{registrationCode}</span>)
                are shown.
              </span>
            </p>
          </div>
        </div>

        <div className="shrink-0 lg:max-w-xs">
          {hasUrl ? (
            <a
              href={whatsappUrl.trim()}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-full items-center justify-center gap-2.5 rounded-2xl border border-emerald-300/40 bg-[#25D366] px-6 py-4 text-center text-sm font-extrabold uppercase tracking-wider text-slate-950 shadow-[0_0_26px_rgba(37,211,102,0.4)] transition hover:bg-[#1ebe5d]"
            >
              <WhatsAppIcon className="h-5 w-5 shrink-0" />
              <span>OPEN WINTER ARC WHATSAPP GROUP</span>
              <ExternalLink className="h-4 w-4 shrink-0" />
            </a>
          ) : (
            <div className="rounded-2xl border border-amber-400/35 bg-amber-500/10 px-4 py-3.5 text-xs text-amber-200">
              <p className="font-bold uppercase tracking-wider text-amber-100">
                WhatsApp Group Link Pending
              </p>
              <p className="mt-1 leading-relaxed text-amber-200/90">
                The organizer has not set the WhatsApp invitation URL in Organizer Dashboard →
                Settings yet. Please submit your UTR &amp; screenshot below first.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function UpiPaymentClient({
  registrationCode,
  registrationType,
  registeredName,
  playerUid,
  amount,
  currentPaymentStatus,
  existingUtr,
  verificationNotes,
  upiConfig,
  whatsappGroupUrl,
  isAuthenticatedSession,
}: UpiPaymentClientProps) {
  const router = useRouter();
  const [status, setStatus] = useState<PaymentStatus>(currentPaymentStatus);
  const [utr, setUtr] = useState(existingUtr ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dynamicQrDataUrl, setDynamicQrDataUrl] = useState<string | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submissionSaved, setSubmissionSaved] = useState(false);

  const staticQrUrl = upiConfig.upi_qr_url || "/images/organizer-upi-qr.jpg";
  const hasUpiId = Boolean(upiConfig.upi_id && upiConfig.upi_id.trim().length > 0);
  const upiUri = hasUpiId
    ? `upi://pay?pa=${encodeURIComponent(upiConfig.upi_id.trim())}&pn=${encodeURIComponent(
        upiConfig.payee_name || "IQOOXLUCKY"
      )}&am=${amount}&cu=INR&tn=${encodeURIComponent(`WINTER ARC ${registrationCode}`)}`
    : null;

  useEffect(() => {
    if (!upiConfig.upi_qr_url && upiUri) {
      QRCode.toDataURL(upiUri, {
        width: 320,
        margin: 2,
        color: { dark: "#05070d", light: "#ffffff" },
      })
        .then(setDynamicQrDataUrl)
        .catch(() => setDynamicQrDataUrl(null));
    }
  }, [upiConfig.upi_qr_url, upiUri]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] ?? null;
    setError(null);
    if (!selected) {
      setFile(null);
      setPreviewUrl(null);
      return;
    }
    const allowed = ["image/png", "image/jpeg", "image/jpg", "image/webp"];
    if (!allowed.includes(selected.type)) {
      setError("Please upload a valid PNG, JPG, or WebP payment screenshot.");
      return;
    }
    if (selected.size > 5 * 1024 * 1024) {
      setError("Screenshot must be smaller than 5 MB.");
      return;
    }
    setFile(selected);
    setPreviewUrl(URL.createObjectURL(selected));
  };

  const handleCopyUpi = async () => {
    if (!hasUpiId) return;
    try {
      await navigator.clipboard.writeText(upiConfig.upi_id.trim());
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      // ignore clipboard block
    }
  };

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmissionSaved(false);

    const cleanedUtr = utr.trim().toUpperCase();
    if (!/^[A-Z0-9]{8,24}$/.test(cleanedUtr)) {
      setError("Enter a valid 8–24 character UTR / UPI Transaction Reference ID.");
      return;
    }
    if (!file) {
      setError("Upload your UPI payment screenshot before submitting.");
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("registration_code", registrationCode);
      formData.append("utr_number", cleanedUtr);
      formData.append("screenshot", file);

      const res = await fetch("/api/payments/submit", {
        method: "POST",
        body: formData,
      });

      const payload = (await res.json().catch(() => ({}))) as {
        error?: string;
        status?: PaymentStatus;
      };

      if (!res.ok) {
        setError(payload.error ?? "Unable to submit payment proof.");
        return;
      }

      setStatus(payload.status ?? "under_verification");
      setSubmissionSaved(true);
      notifySlotChange();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error while submitting payment.");
    } finally {
      setSubmitting(false);
    }
  };

  const meta = STATUS_META[status] ?? STATUS_META.unpaid;
  const isLockedSubmitted =
    status === "approved" || status === "under_verification" || status === "submitted";
  const isAwaitingVerification =
    status === "under_verification" || status === "submitted";

  return (
    <div className="space-y-8">
      {/* 1. WINTER ARC Branding & Payment Heading */}
      <section className="glass-card relative overflow-hidden rounded-3xl border border-ice-400/25 p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-ice-500/10 blur-3xl" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-ice-400/30 bg-ice-500/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.22em] text-ice-200">
              <span>WINTER ARC</span>
              <span className="text-slate-500">•</span>
              <span>IQOOXLUCKY</span>
            </div>
            <h1 className="mt-3 font-display text-2xl font-bold uppercase tracking-wide text-white sm:text-3xl">
              WINTER ARC PAYMENT
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Complete your entry fee via official UPI QR code — your slot reservation is held
              during manual verification.
            </p>
          </div>

          <div
            className={`inline-flex items-center gap-2 self-start rounded-full border px-4 py-2 text-xs font-semibold uppercase tracking-wider ${meta.badgeClass}`}
          >
            {status === "approved" ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <Clock3 className="h-4 w-4" />
            )}
            {meta.label}
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-white/10 bg-black/40 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Registration ID
            </p>
            <p className="mt-1 font-mono text-lg font-bold tracking-wider text-ice-200">
              {registrationCode}
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-black/40 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Category
            </p>
            <p className="mt-1 text-sm font-semibold uppercase tracking-wide text-white">
              {registrationType === "squad"
                ? "Squad of 4 Players"
                : "Solo — Individual Player"}
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-black/40 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {registrationType === "squad" ? "Squad / Captain" : "Registered Player"}
            </p>
            <p className="mt-1 truncate text-sm font-semibold text-white">
              {registeredName}
            </p>
            <p className="mt-0.5 font-mono text-xs text-slate-400">UID: {playerUid}</p>
          </div>

          <div className="rounded-2xl border border-ice-400/35 bg-gradient-to-br from-ice-500/15 to-black/60 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-ice-200">
              Exact Entry Fee
            </p>
            <p className="mt-1 font-display text-3xl font-extrabold text-white">
              {formatINR(amount)}
            </p>
          </div>
        </div>
      </section>

      {/* 2. Organizer QR Code & Scanning Instructions */}
      <section className="glass-card rounded-3xl border border-ice-400/20 p-6 sm:p-8">
        <div className="mx-auto max-w-xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-ice-300">
            Organizer UPI QR Code
          </p>
          <h2 className="mt-2 font-display text-2xl font-bold text-white">
            Pay {formatINR(amount)} via UPI
          </h2>
          <p className="mt-2 text-sm font-medium text-slate-200">
            Scan the QR code using any supported UPI payment application and pay the exact
            registration amount.
          </p>

          <div className="mt-6 flex flex-col items-center">
            <div className="rounded-3xl border border-ice-400/30 bg-black p-4 shadow-[0_0_40px_rgba(56,189,248,0.16)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={staticQrUrl || dynamicQrDataUrl || "/images/organizer-upi-qr.jpg"}
                alt="Organizer PhonePe UPI QR Code"
                className="h-72 w-72 rounded-2xl object-contain sm:h-80 sm:w-80"
              />
            </div>

            <div className="mt-4 space-y-2 text-center">
              <p className="text-sm font-semibold tracking-wide text-white">
                Payee Name:{" "}
                <span className="text-ice-200">
                  {upiConfig.payee_name || "JALA LAXMI KARTHIK"}
                </span>
              </p>

              {hasUpiId && (
                <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-xl border border-white/10 bg-black/50 px-3.5 py-2">
                  <span className="text-xs text-slate-400">UPI ID:</span>
                  <code className="font-mono text-xs font-semibold text-ice-200">
                    {upiConfig.upi_id}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyUpi}
                    className="inline-flex items-center gap-1 rounded-lg border border-ice-400/30 bg-ice-500/10 px-2.5 py-1 text-[11px] font-semibold text-ice-200 hover:bg-ice-500/20"
                  >
                    <Copy className="h-3 w-3" />
                    {copiedUpi ? "Copied" : "Copy"}
                  </button>
                </div>
              )}

              {upiUri && (
                <div className="pt-1">
                  <a
                    href={upiUri}
                    className="inline-flex items-center gap-2 rounded-xl border border-ice-400/30 bg-ice-500/10 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-ice-100 hover:bg-ice-500/20 sm:hidden"
                  >
                    <CreditCard className="h-4 w-4" />
                    Open UPI App
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 3. Highlighted WhatsApp Confirmation Reminder (Before Payment Submission) */}
      <WhatsAppConfirmationHighlightCard
        whatsappUrl={whatsappGroupUrl}
        registeredName={registeredName}
        registrationCode={registrationCode}
      />

      {/* 4. Official Private Screenshot & UTR Submission + Payment Status */}
      <section className="glass-card rounded-3xl border border-ice-400/20 p-6 sm:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-ice-300">
              Official Website Submission (Private Storage)
            </p>
            <h2 className="mt-1 font-display text-xl font-bold uppercase tracking-wide text-white">
              Submit UTR &amp; Payment Screenshot
            </h2>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 self-start rounded-full border px-3 py-1 text-xs font-semibold ${meta.badgeClass}`}
          >
            {meta.label}
          </span>
        </div>

        <p className="mt-3 text-sm text-slate-300">{meta.description}</p>

        {verificationNotes && (
          <div className="mt-4 flex items-start gap-3 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4 text-sm text-amber-100">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <div>
              <p className="font-semibold">Organizer Note:</p>
              <p className="text-xs text-amber-200/90">{verificationNotes}</p>
            </div>
          </div>
        )}

        {existingUtr && (
          <div className="mt-4 rounded-2xl border border-white/10 bg-black/40 px-4 py-3 text-xs text-slate-300">
            Submitted UTR Reference:{" "}
            <span className="font-mono font-semibold text-ice-200">{existingUtr}</span>
          </div>
        )}

        {error && (
          <div className="mt-5 rounded-2xl border border-rose-400/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        {submissionSaved && (
          <div className="mt-5 space-y-4 rounded-2xl border border-emerald-400/40 bg-emerald-500/10 p-4 sm:p-5">
            <div className="flex items-start gap-3 text-sm text-emerald-100">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
              <div>
                <p className="font-bold uppercase tracking-wide text-emerald-200">
                  Payment Pending Verification — Submission Saved
                </p>
                <p className="mt-1 text-xs leading-relaxed text-emerald-100/90">
                  Your original payment screenshot is stored privately on this website and your
                  UTR is queued for organizer approval.
                </p>
              </div>
            </div>
            <WhatsAppConfirmationHighlightCard
              whatsappUrl={whatsappGroupUrl}
              registeredName={registeredName}
              registrationCode={registrationCode}
              compact
            />
          </div>
        )}

        {!isLockedSubmitted ? (
          <form onSubmit={handleSubmitProof} className="mt-6 space-y-5">
            <div>
              <label
                htmlFor="utr-number"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
              >
                UTR / UPI Transaction Reference Number *
              </label>
              <input
                id="utr-number"
                type="text"
                required
                value={utr}
                onChange={(e) => setUtr(e.target.value)}
                placeholder="Enter your 12-digit UTR / reference number"
                className="w-full rounded-xl border border-white/15 bg-black/60 px-4 py-3 font-mono text-sm uppercase text-white placeholder:text-slate-500 focus:border-ice-400 focus:outline-none"
              />
              <p className="mt-1 text-xs text-slate-400">
                8–24 alphanumeric characters shown on your UPI receipt. Duplicate UTRs are rejected.
              </p>
            </div>

            <div>
              <label
                htmlFor="payment-screenshot"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
              >
                Payment Screenshot (PNG, JPG, WebP up to 5 MB) *
              </label>
              <label
                htmlFor="payment-screenshot"
                className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-ice-400/35 bg-black/40 px-4 py-6 text-center transition hover:border-ice-300/60 hover:bg-ice-500/5"
              >
                <Upload className="h-6 w-6 text-ice-300" />
                <span className="mt-2 text-sm font-medium text-white">
                  {file ? file.name : "Click to select your payment screenshot"}
                </span>
                <span className="mt-1 text-xs text-slate-400">
                  Stored securely in private Supabase Storage for organizer review only.
                </span>
                <input
                  id="payment-screenshot"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

              {previewUrl && (
                <div className="mt-4 flex items-center gap-4 rounded-2xl border border-white/10 bg-black/40 p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewUrl}
                    alt="Selected payment screenshot preview"
                    className="h-20 w-20 rounded-xl object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-white">{file?.name}</p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {file ? `${(file.size / 1024).toFixed(0)} KB ready to upload` : ""}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn-primary flex w-full items-center justify-center gap-2 rounded-xl px-6 py-4 text-sm font-bold uppercase tracking-wider disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Uploading Verification Proof...
                </>
              ) : (
                <>
                  <FileCheck2 className="h-4 w-4" />
                  Submit UTR &amp; Payment Screenshot
                </>
              )}
            </button>
          </form>
        ) : (
          <div className="mt-6 space-y-4">
            <div className="rounded-2xl border border-ice-400/25 bg-black/40 p-4 text-sm text-slate-200">
              {status === "approved"
                ? "Your payment has been approved by the organizer. Your WINTER ARC slot is confirmed."
                : "Payment Pending Verification — your submission is saved and awaiting manual organizer approval."}
            </div>
            {isAwaitingVerification && !submissionSaved && (
              <WhatsAppConfirmationHighlightCard
                whatsappUrl={whatsappGroupUrl}
                registeredName={registeredName}
                registrationCode={registrationCode}
                compact
              />
            )}
          </div>
        )}
      </section>

      {/* 5. Track Registration & Tournament Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-black/40 p-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Track Status Anytime
          </p>
          <p className="mt-0.5 text-sm text-slate-200">
            Save your registration ID{" "}
            <span className="font-mono font-bold text-ice-200">{registrationCode}</span> to
            check verification updates on Track Registration.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            href={`/track?code=${encodeURIComponent(registrationCode)}`}
            className="btn-secondary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold uppercase tracking-wider"
          >
            Track Registration
          </Link>
          <Link
            href={isAuthenticatedSession ? "/dashboard" : "/tournament"}
            className="btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold uppercase tracking-wider"
          >
            {isAuthenticatedSession ? "Player Dashboard" : "View Tournament"}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
