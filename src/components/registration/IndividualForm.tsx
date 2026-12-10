"use client";

import React, { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { User, Lock, ShieldCheck, Upload, Sparkles, AlertCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getMissingEnvReport } from "@/lib/supabase/config";
import { formatINR } from "@/lib/utils";
import type { CategorySlotSummary } from "@/lib/slots";

interface IndividualFormProps {
  fee: number;
  isAuthenticated: boolean;
  userId: string | null;
  defaultEmail: string | null;
  defaultName: string | null;
  ageLabel: string;
  requireStateCity: boolean;
  slots: CategorySlotSummary;
}

export function IndividualForm({
  fee,
  isAuthenticated,
  userId,
  defaultEmail,
  defaultName,
  ageLabel,
  requireStateCity,
  slots,
}: IndividualFormProps) {
  const router = useRouter();
  const [authMode, setAuthMode] = useState<"signup" | "signin">("signup");
  const [password, setPassword] = useState("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);

  const [form, setForm] = useState({
    full_name: defaultName || "",
    free_fire_name: "",
    free_fire_uid: "",
    email: defaultEmail || "",
    phone: "",
    state: "",
    city: "",
    age_confirmed: false,
  });
  const [loading, setLoading] = useState(false);
  const inFlightRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  async function uploadOptionalAvatar(activeUserId: string | null): Promise<string | null> {
    if (!avatarFile || !activeUserId) return null;
    const supabase = createClient();
    if (!supabase) return null;

    const allowed = ["image/png", "image/jpeg", "image/webp"];
    if (!allowed.includes(avatarFile.type)) {
      throw new Error("Profile image must be PNG, JPEG, or WEBP.");
    }
    if (avatarFile.size > 3 * 1024 * 1024) {
      throw new Error("Profile image must be 3 MB or smaller.");
    }

    const ext = avatarFile.name.split(".").pop()?.toLowerCase() || "png";
    const path = `avatars/${activeUserId}/avatar-${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage
      .from("site-assets")
      .upload(path, avatarFile, { contentType: avatarFile.type, upsert: true });
    if (upErr) return null;
    return supabase.storage.from("site-assets").getPublicUrl(path).data.publicUrl;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (slots.soldOut) {
      setError("SOLO REGISTRATION IS SOLD OUT (12 / 12 slots occupied).");
      return;
    }
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setError(null);
    setLoading(true);

    try {
      const missing = getMissingEnvReport();
      if (!isAuthenticated && missing.length > 0 && !createClient()) {
        throw new Error(
          `Supabase credentials are not configured yet (${missing.join(", ")}). Configure .env.local and restart the server.`
        );
      }

      if (!isAuthenticated && password.trim().length < 8) {
        throw new Error("Please enter an account password (minimum 8 characters).");
      }

      const avatarUrl = await uploadOptionalAvatar(userId);

      const res = await fetch("/api/registrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "individual",
          auth: isAuthenticated ? undefined : { mode: authMode, password },
          payload: {
            ...form,
            email: form.email.trim().toLowerCase(),
            avatar_url: avatarUrl,
          },
        }),
      });

      const data = await res.json();
      if (!res.ok || !data?.registration_code) {
        if (data?.code === "EMAIL_EXISTS") {
          setAuthMode("signin");
        }
        throw new Error(data.error || "Registration submission failed");
      }

      router.push(`/payment/${data.registration_code}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to register");
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }

  return (
    <section className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <div className="glass-panel rounded-2xl p-6 sm:p-9">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/10 pb-5">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/35 bg-sky-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-sky-300">
              <User className="h-3.5 w-3.5 stroke-[2.2]" /> Individual Player Entry
            </span>
            <h1 className="mt-3 font-display text-3xl font-bold uppercase text-metallic">
              SOLO REGISTRATION
            </h1>
          </div>
          <div className="rounded-xl border border-sky-400/30 bg-sky-500/10 px-4 py-2 text-right">
            <span className="block text-[10px] uppercase tracking-widest text-slate-400">
              Entry Fee
            </span>
            <span className="font-mono-code text-2xl font-bold text-white">
              {formatINR(fee)}
            </span>
          </div>
        </div>

        {/* Live Solo Slot Availability Bar */}
        <div className="mt-5 rounded-xl border border-sky-400/25 bg-[#070b14]/90 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold uppercase tracking-wider text-sky-300">
              {slots.soldOut
                ? `SOLD OUT — 0 / ${slots.limit} Slots Remaining`
                : `${slots.available} Slots Remaining`}
            </span>
            <span className="font-mono-code text-slate-300">
              {slots.occupied} / {slots.limit} Registered
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                slots.soldOut ? "bg-rose-500" : "bg-sky-400"
              }`}
              style={{ width: `${slots.percentUsed}%` }}
            />
          </div>
        </div>

        {slots.soldOut ? (
          <div className="mt-6 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-6 text-center">
            <AlertCircle className="mx-auto h-8 w-8 text-rose-400" />
            <h2 className="mt-3 font-display text-2xl font-bold uppercase text-white">
              SOLO REGISTRATION SOLD OUT
            </h2>
            <p className="mt-1.5 text-sm text-slate-300">
              All {slots.limit} Solo slots are currently occupied or reserved. If an unpaid
              reservation expires or is cancelled, a slot will automatically reopen.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            {error && (
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3.5 text-sm text-rose-200">
                {error}
              </div>
            )}

            {!isAuthenticated && (
              <div className="rounded-xl border border-sky-400/25 bg-sky-500/[0.06] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-sky-300">
                    <Sparkles className="h-4 w-4" /> Player Account Setup
                  </span>
                  <div className="flex rounded-lg border border-slate-200/15 bg-black/40 p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setAuthMode("signup")}
                      className={`rounded-md px-2.5 py-1 font-medium ${
                        authMode === "signup" ? "bg-sky-500/25 text-sky-200" : "text-slate-400"
                      }`}
                    >
                      New Account
                    </button>
                    <button
                      type="button"
                      onClick={() => setAuthMode("signin")}
                      className={`rounded-md px-2.5 py-1 font-medium ${
                        authMode === "signin" ? "bg-sky-500/25 text-sky-200" : "text-slate-400"
                      }`}
                    >
                      Existing Login
                    </button>
                  </div>
                </div>
                <p className="mt-1.5 text-xs text-slate-400">
                  {authMode === "signup"
                    ? "Enter a password below — your account will be created and you will go directly to the payment page."
                    : "Enter your existing account password to sign in and proceed to payment."}
                </p>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  placeholder="Player full legal name"
                  className="input-esports"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Free Fire Player Name (IGN) *
                </label>
                <input
                  type="text"
                  required
                  value={form.free_fire_name}
                  onChange={(e) => setForm({ ...form, free_fire_name: e.target.value })}
                  placeholder="In-game display name"
                  className="input-esports"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Free Fire UID / Account ID *
                </label>
                <input
                  type="text"
                  required
                  inputMode="numeric"
                  value={form.free_fire_uid}
                  onChange={(e) => setForm({ ...form, free_fire_uid: e.target.value })}
                  placeholder="5–15 digit UID"
                  className="input-esports font-mono-code"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Mobile Number *
                </label>
                <input
                  type="tel"
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="10-digit mobile number"
                  className="input-esports"
                />
              </div>

              <div className={isAuthenticated ? "sm:col-span-2" : ""}>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="you@example.com"
                  className="input-esports"
                />
              </div>

              {!isAuthenticated && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">
                    Account Password *
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min 8 characters"
                      className="input-esports pl-10"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  State {requireStateCity ? "*" : "(Optional)"}
                </label>
                <input
                  type="text"
                  required={requireStateCity}
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                  placeholder="e.g. Maharashtra"
                  className="input-esports"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  City {requireStateCity ? "*" : "(Optional)"}
                </label>
                <input
                  type="text"
                  required={requireStateCity}
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  placeholder="e.g. Pune"
                  className="input-esports"
                />
              </div>

              {isAuthenticated && (
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">
                    Optional Profile Image (PNG / JPG / WEBP, max 3MB)
                  </label>
                  <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-slate-400/30 bg-white/[0.02] px-4 py-3 text-xs text-slate-300 transition hover:border-sky-400/60">
                    <Upload className="h-4 w-4 shrink-0 text-sky-400" />
                    <span className="truncate">
                      {avatarFile ? avatarFile.name : "Choose optional player avatar"}
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => setAvatarFile(e.target.files?.[0] ?? null)}
                      className="hidden"
                    />
                  </label>
                </div>
              )}
            </div>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200/10 bg-white/[0.02] p-4 text-xs leading-relaxed text-slate-300">
              <input
                type="checkbox"
                required
                checked={form.age_confirmed}
                onChange={(e) => setForm({ ...form, age_confirmed: e.target.checked })}
                className="mt-0.5 h-4 w-4 rounded border-slate-400 accent-sky-400"
              />
              <span>{ageLabel}</span>
            </label>

            <button
              type="submit"
              disabled={loading || slots.soldOut}
              className="btn-frost flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm uppercase tracking-wider disabled:cursor-not-allowed disabled:opacity-60"
            >
              <ShieldCheck className="h-4 w-4 stroke-[2.2]" />
              <span>
                {loading
                  ? "Reserving Slot & Redirecting..."
                  : `Submit & Proceed to Payment (${formatINR(fee)})`}
              </span>
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
