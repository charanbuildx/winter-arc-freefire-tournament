"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, Mail, User, Phone, Shield, Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getMissingEnvReport, type SupabasePublicConfig } from "@/lib/supabase/config";
import { SupabaseRuntimeBridge } from "@/components/providers/SupabaseRuntimeBridge";

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTarget = searchParams.get("redirect");

  const [mode, setMode] = useState<"signin" | "signup" | "reset">("signin");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const supabase = createClient();
    if (!supabase) {
      const missing = getMissingEnvReport();
      setError(
        `Supabase credentials are not configured yet (${
          missing.join(", ") || "NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY"
        }). Configure .env.local and restart the dev/production server.`
      );
      return;
    }

    setLoading(true);
    setResetNotice(null);
    try {
      const normalizedIdentifier = identifier.trim().toLowerCase();

      if (mode === "reset") {
        if (!normalizedIdentifier.includes("@")) {
          throw new Error("Enter the email address associated with your account to send a password reset link.");
        }
        const redirectTo =
          typeof window !== "undefined"
            ? `${window.location.origin}/auth/callback?next=/auth/reset-password`
            : undefined;
        const { error: resetErr } = await supabase.auth.resetPasswordForEmail(
          normalizedIdentifier,
          redirectTo ? { redirectTo } : undefined
        );
        if (resetErr) throw resetErr;
        setResetNotice(
          "Password reset instructions were sent if that email exists. Check your inbox and open the reset link."
        );
      } else if (mode === "signup") {
        const res = await fetch("/api/auth/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            full_name: fullName.trim(),
            phone: phone.trim(),
            email: normalizedIdentifier,
            password,
          }),
        });

        const payload = (await res.json().catch(() => ({}))) as {
          error?: string;
          code?: string;
        };

        if (!res.ok) {
          if (payload.code === "EMAIL_EXISTS") {
            setMode("signin");
          }
          throw new Error(payload.error || "Unable to create player account.");
        }

        const { error: signInAfterSignupErr } = await supabase.auth.signInWithPassword({
          email: normalizedIdentifier,
          password,
        });
        if (signInAfterSignupErr) throw signInAfterSignupErr;

        router.push(
          redirectTarget && redirectTarget.startsWith("/") ? redirectTarget : "/register"
        );
        router.refresh();
      } else {
        const res = await fetch("/api/auth/signin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            identifier: normalizedIdentifier,
            password,
          }),
        });

        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          role?: string;
          mustChangePassword?: boolean;
          error?: string;
        };

        if (!res.ok || !data.ok) {
          throw new Error(data.error || "Authentication failed");
        }

        if (data.mustChangePassword) {
          router.push("/auth/reset-password?required=1");
        } else if (redirectTarget && redirectTarget.startsWith("/")) {
          router.push(redirectTarget);
        } else if (data.role === "super_admin") {
          router.push("/admin/super");
        } else if (data.role === "organizer") {
          router.push("/admin/organizer");
        } else {
          router.push("/register");
        }
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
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
        <div className="mb-6 flex rounded-xl border border-slate-200/10 bg-black/40 p-1">
          <button
            type="button"
            onClick={() => {
              setMode("signin");
              setError(null);
            }}
            className={`flex-1 rounded-lg py-2 text-sm font-semibold transition ${
              mode === "signin" ? "bg-sky-500/20 text-sky-300" : "text-slate-400"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setError(null);
            }}
            className={`flex-1 rounded-lg py-2 text-sm font-semibold transition ${
              mode === "signup" ? "bg-sky-500/20 text-sky-300" : "text-slate-400"
            }`}
          >
            Create Account
          </button>
        </div>

        <h1 className="font-display text-2xl font-bold uppercase text-white">
          {mode === "signin"
            ? "Player & Admin Login"
            : mode === "signup"
              ? "Create Player Account"
              : "Reset Account Password"}
        </h1>
        <p className="mt-1 text-xs text-slate-400">
          {mode === "signin"
            ? "Sign in with your email address or username and password."
            : mode === "signup"
              ? "Create an instant player account with email & password — no email verification wait."
              : "Enter your account email to receive a secure password reset link."}
        </p>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}
        {resetNotice && (
          <div className="mt-4 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-200">
            {resetNotice}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode === "signup" && (
            <>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Full Name
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-500" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter your full name"
                    className="input-esports pl-10"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Mobile Number
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-500" />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="input-esports pl-10"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              {mode === "signin" ? "Email Address or Username" : "Email Address"}
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-500" />
              <input
                type={mode === "signin" ? "text" : "email"}
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={mode === "signin" ? "Enter your email address or username" : "Enter your email address"}
                autoComplete="username"
                className="input-esports pl-10"
              />
            </div>
          </div>

          {mode !== "reset" && (
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-xs font-medium text-slate-300">Password</label>
                {mode === "signin" && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode("reset");
                      setError(null);
                      setResetNotice(null);
                    }}
                    className="text-[11px] font-medium text-sky-400 hover:underline"
                  >
                    Forgot Password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-500" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete={mode === "signin" ? "current-password" : "new-password"}
                  className="input-esports pl-10"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn-frost w-full rounded-xl py-3 text-sm uppercase tracking-wider disabled:opacity-60"
          >
            {loading
              ? "Processing..."
              : mode === "signin"
                ? "Sign In & Continue"
                : mode === "signup"
                  ? "Create Account & Register"
                  : "Send Password Reset Link"}
          </button>

          {mode === "reset" && (
            <button
              type="button"
              onClick={() => {
                setMode("signin");
                setError(null);
                setResetNotice(null);
              }}
              className="w-full text-center text-xs text-slate-400 hover:text-white"
            >
              Back to Sign In
            </button>
          )}
        </form>

        <div className="mt-6 flex items-center justify-between border-t border-slate-200/10 pt-4 text-xs text-slate-400">
          <span className="inline-flex items-center gap-1">
            <Shield className="h-3.5 w-3.5 text-sky-400" /> Role-protected Supabase Auth
          </span>
          <Link href="/" className="text-sky-400 hover:underline">
            Back Home
          </Link>
        </div>
      </div>
    </div>
  );
}

export function LoginClient({
  publicConfig,
}: {
  publicConfig: SupabasePublicConfig | null;
}) {
  return (
    <>
      <SupabaseRuntimeBridge publicConfig={publicConfig} />
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center text-sm text-slate-400">
            Loading authentication portal...
          </div>
        }
      >
        <LoginFormInner />
      </Suspense>
    </>
  );
}
