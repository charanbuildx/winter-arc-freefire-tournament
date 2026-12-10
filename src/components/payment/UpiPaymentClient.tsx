"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { QrCode, Upload, Copy, Check, ShieldAlert, ExternalLink } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatINR } from "@/lib/utils";
import type { UpiConfig } from "@/types/database";

interface UpiPaymentClientProps {
  userId: string;
  registrationCode: string;
  registrationType: "individual" | "squad";
  amount: number;
  currentPaymentStatus: string;
  existingUtr: string | null;
  verificationNotes: string | null;
  upiConfig: UpiConfig;
}

export function UpiPaymentClient({
  userId,
  registrationCode,
  registrationType,
  amount,
  currentPaymentStatus,
  existingUtr,
  verificationNotes,
  upiConfig,
}: UpiPaymentClientProps) {
  const router = useRouter();
  const [utr, setUtr] = useState(existingUtr ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [copied, setCopied] = useState(false);
  const [dynamicQrDataUrl, setDynamicQrDataUrl] = useState<string | null>(null);
  const [preferDynamicQr, setPreferDynamicQr] = useState(!upiConfig.upi_qr_url);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isLocked = currentPaymentStatus === "approved";

  const upiDeepLink = upiConfig.upi_id
    ? `upi://pay?pa=${encodeURIComponent(upiConfig.upi_id)}&pn=${encodeURIComponent(
        upiConfig.payee_name || "IQOOXLUCKY — WINTER ARC"
      )}&am=${amount}&cu=INR&tn=${encodeURIComponent(`WINTER ARC ${registrationCode}`)}`
    : null;

  useEffect(() => {
    let active = true;
    if (!upiDeepLink) {
      setDynamicQrDataUrl(null);
      return;
    }
    QRCode.toDataURL(upiDeepLink, {
      width: 320,
      margin: 2,
      color: { dark: "#050608", light: "#ffffff" },
    })
      .then((url) => {
        if (active) setDynamicQrDataUrl(url);
      })
      .catch(() => {
        if (active) setDynamicQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [upiDeepLink]);

  async function copyUpiId() {
    if (!upiConfig.upi_id) return;
    await navigator.clipboard.writeText(upiConfig.upi_id);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const supabase = createClient();
    if (!supabase) {
      setError("Supabase client is not configured.");
      return;
    }

    if (!file) {
      setError("Please select your payment screenshot image (PNG, JPG, or WEBP).");
      return;
    }

    const allowedTypes = ["image/png", "image/jpeg", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      setError("Only PNG, JPEG, or WEBP screenshots are allowed.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Screenshot must be 5 MB or smaller.");
      return;
    }

    setLoading(true);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "png";
      const safeExt = ["png", "jpg", "jpeg", "webp"].includes(ext) ? ext : "png";
      const storagePath = `${userId}/${registrationCode}-${Date.now()}.${safeExt}`;

      const { error: uploadErr } = await supabase.storage
        .from("payment-screenshots")
        .upload(storagePath, file, {
          contentType: file.type,
          upsert: false,
        });

      if (uploadErr) {
        throw new Error(`Screenshot upload failed: ${uploadErr.message}`);
      }

      const res = await fetch("/api/payments/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          registration_code: registrationCode,
          utr_number: utr.trim(),
          screenshot_path: storagePath,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Payment submission failed");
      }

      router.push(`/confirmation/${registrationCode}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit payment proof");
    } finally {
      setLoading(false);
    }
  }

  const displayedQrSrc =
    preferDynamicQr && dynamicQrDataUrl
      ? dynamicQrDataUrl
      : upiConfig.upi_qr_url || dynamicQrDataUrl;

  return (
    <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: UPI QR Display */}
        <div className="glass-panel rounded-2xl p-6 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-200/10 pb-4">
            <div>
              <span className="text-[11px] uppercase tracking-widest text-sky-400">
                Registration ID
              </span>
              <p className="font-mono-code text-lg font-bold text-white">{registrationCode}</p>
            </div>
            <div className="text-right">
              <span className="text-[11px] uppercase tracking-widest text-slate-400">
                Amount Due
              </span>
              <p className="font-mono-code text-2xl font-bold text-sky-300">
                {formatINR(amount)}
              </p>
            </div>
          </div>

          <div className="mt-5 flex flex-col items-center rounded-2xl border border-slate-200/10 bg-black/40 p-5 text-center">
            {displayedQrSrc ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={displayedQrSrc}
                alt="Official UPI QR Code"
                className="h-56 w-56 rounded-xl bg-white object-contain p-2 shadow-lg"
              />
            ) : (
              <div className="flex h-56 w-56 flex-col items-center justify-center rounded-xl border border-dashed border-slate-500/40 p-4 text-slate-400">
                <QrCode className="h-12 w-12 text-sky-400/80" />
                <p className="mt-3 text-xs">
                  Organizer UPI ID / QR code has not been configured yet. Contact the organizer.
                </p>
              </div>
            )}

            {upiConfig.upi_qr_url && dynamicQrDataUrl && (
              <button
                type="button"
                onClick={() => setPreferDynamicQr((p) => !p)}
                className="mt-3 text-[11px] font-medium text-sky-400 hover:underline"
              >
                {preferDynamicQr
                  ? "Show Organizer Uploaded QR"
                  : `Switch to Dynamic ₹${amount} UPI QR`}
              </button>
            )}

            <div className="mt-4 w-full">
              <p className="text-xs text-slate-400">Payee: {upiConfig.payee_name}</p>
              {upiConfig.upi_id ? (
                <div className="mt-2 flex items-center justify-between rounded-xl border border-slate-200/15 bg-white/5 px-3 py-2">
                  <span className="font-mono-code text-xs text-white">{upiConfig.upi_id}</span>
                  <button
                    type="button"
                    onClick={copyUpiId}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-sky-400"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied ? "Copied" : "Copy"}</span>
                  </button>
                </div>
              ) : (
                <p className="mt-2 text-xs text-amber-300">UPI ID pending organizer configuration.</p>
              )}

              {upiDeepLink && (
                <a
                  href={upiDeepLink}
                  className="btn-silver mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold"
                >
                  <span>Pay {formatINR(amount)} in UPI App</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </div>

          <p className="mt-4 text-xs leading-relaxed text-slate-400">{upiConfig.instructions}</p>
        </div>

        {/* Right: UTR & Private Screenshot Upload */}
        <div className="glass-panel rounded-2xl p-6 sm:p-8 lg:col-span-7">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/35 bg-sky-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-sky-300">
            UPI QR Manual Verification
          </span>
          <h1 className="mt-3 font-display text-3xl font-bold uppercase text-metallic">
            SUBMIT PAYMENT PROOF
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Category: <span className="uppercase text-slate-200">{registrationType}</span> • Status:{" "}
            <span className="font-semibold uppercase text-sky-300">
              {currentPaymentStatus === "unpaid"
                ? "Pending"
                : currentPaymentStatus.replace("_", " ")}
            </span>
          </p>

          {verificationNotes && (
            <div className="mt-4 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
              <strong className="block uppercase">Organizer Note / Rejection Reason:</strong>
              <span>{verificationNotes}</span>
            </div>
          )}

          {isLocked ? (
            <div className="mt-6 rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-5 text-sm text-emerald-200">
              Your payment has been verified and approved! Head to your Player Dashboard for
              announcements and Room ID/Password.
              <div className="mt-4">
                <Link href="/dashboard" className="btn-frost inline-block rounded-xl px-5 py-2.5 text-xs uppercase">
                  Go to Player Dashboard
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              {error && (
                <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3.5 text-sm text-rose-200">
                  {error}
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  UTR / Transaction Reference Number *
                </label>
                <input
                  type="text"
                  required
                  value={utr}
                  onChange={(e) => setUtr(e.target.value)}
                  placeholder="Enter 12-digit UTR (e.g. 435612345678)"
                  className="input-esports font-mono-code uppercase"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Upload Payment Screenshot (PNG / JPG / WEBP, max 5MB) *
                </label>
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-sky-400/35 bg-white/[0.02] p-6 text-center transition hover:border-sky-400/70">
                  <Upload className="h-7 w-7 text-sky-400" />
                  <span className="mt-2 text-sm font-medium text-white">
                    {file ? file.name : "Tap to choose payment screenshot"}
                  </span>
                  <span className="mt-1 text-xs text-slate-400">
                    Stored privately and accessible only to you and verified organizers.
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="flex items-start gap-2.5 rounded-xl border border-slate-200/10 bg-white/[0.02] p-3.5 text-xs text-slate-400">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <span>
                  Uploading a screenshot moves your status to <strong>Under Verification</strong>.
                  Only an authorized organizer can approve your payment after checking your UTR.
                </span>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn-frost min-h-[48px] w-full rounded-xl py-3.5 text-sm uppercase tracking-wider disabled:opacity-60"
              >
                {loading ? "Uploading & Submitting..." : "Submit UTR & Payment Screenshot"}
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
