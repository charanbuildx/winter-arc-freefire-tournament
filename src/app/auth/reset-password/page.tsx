"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, Shield, Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

function ResetPasswordInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isForcedRotation = searchParams.get("required") === "1";

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function handleUpdatePassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    const supabase = createClient();
    if (!supabase) {
      setError("Supabase credentials are not configured yet.");
      return;
    }

    setLoading(true);
    try {
      const { error: upErr } = await supabase.auth.updateUser({ password });
      if (upErr) throw upErr;

      const syncRes = await fetch("/api/auth/password-changed", { method: "POST" });
      const syncData = (await syncRes.json().catch(() => ({}))) as { role?: string };

      const target =
        syncData.role === "super_admin"
          ? "/admin/super"
          : syncData.role === "organizer"
            ? "/admin/organizer"
            : "/login";

      setMessage("Password updated securely! Redirecting...");
      setTimeout(() => {
        router.push(target);
        router.refresh();
      }, 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update password");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <Link href="/" className="mb-8 flex items-center gap-2.5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-400/40 bg-sky-500/10">
          <Sparkles className="h-5 w-5 text-sky-400" />
        </div>
        <span className="font-display text-2xl font-bold tracking-widest text-metallic">
          WINTER ARC
        </span>
      </Link>

      <div className="glass-panel w-full max-w-md rounded-2xl p-6 sm:p-8">
        <h1 className="font-display text-2xl font-bold uppercase text-white">
          {isForcedRotation ? "Change Initial Password" : "Set New Password"}
        </h1>
        <p className="mt-1 text-xs text-slate-400">
          {isForcedRotation
            ? "Security requirement: replace your temporary organizer password before entering the control center."
            : "Enter a new password for your WINTER ARC account."}
        </p>

        {isForcedRotation && (
          <div className="mt-4 rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-xs text-amber-200">
            First-time sign-in detected. Choose a strong personal password (minimum 8 characters).
          </div>
        )}
        {error && (
          <div className="mt-4 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}
        {message && (
          <div className="mt-4 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-200">
            {message}
          </div>
        )}

        <form onSubmit={handleUpdatePassword} className="mt-5 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              New Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-500" />
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                autoComplete="new-password"
                className="input-esports pl-10"
              />
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Confirm Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-500" />
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                autoComplete="new-password"
                className="input-esports pl-10"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-frost w-full rounded-xl py-3 text-sm uppercase tracking-wider"
          >
            {loading ? "Updating..." : "Update Password"}
          </button>
        </form>

        <div className="mt-6 flex items-center justify-center gap-2 text-xs text-slate-400">
          <Shield className="h-3.5 w-3.5 text-sky-400" />
          <Link href="/login" className="hover:text-white">
            Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-sm text-slate-400">
          Loading password security...
        </div>
      }
    >
      <ResetPasswordInner />
    </Suspense>
  );
}
