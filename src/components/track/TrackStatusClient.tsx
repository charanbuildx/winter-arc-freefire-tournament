"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Search, ShieldCheck, ArrowRight } from "lucide-react";
import { formatINR, formatISTDate } from "@/lib/utils";

interface TrackResult {
  registration_code: string;
  registration_type: "individual" | "squad";
  display_name: string;
  amount: number;
  registration_status: string;
  payment_status: string;
  verification_notes: string | null;
  tournament_title: string;
  tournament_date: string;
}

export function TrackStatusClient() {
  const [code, setCode] = useState("");
  const [verifier, setVerifier] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TrackResult | null>(null);

  async function handleTrack(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(null);
    setLoading(true);

    try {
      const res = await fetch("/api/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          registration_code: code.trim(),
          verifier: verifier.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Unable to track registration");
      }
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lookup failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <div className="glass-panel rounded-2xl p-6 sm:p-9">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/35 bg-sky-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-sky-300">
          <ShieldCheck className="h-3.5 w-3.5" /> Live Status Lookup
        </span>
        <h1 className="mt-3 font-display text-3xl font-bold uppercase text-metallic sm:text-4xl">
          TRACK REGISTRATION STATUS
        </h1>
        <p className="mt-1.5 text-sm text-slate-400">
          Enter your Registration ID (e.g. <span className="font-mono-code">WA-2026-0001</span>)
          and your registered Email or Free Fire UID.
        </p>

        <form onSubmit={handleTrack} className="mt-6 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Registration ID
            </label>
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="WA-2026-0001"
              className="input-esports font-mono-code uppercase"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Registered Email or Free Fire UID
            </label>
            <input
              type="text"
              required
              value={verifier}
              onChange={(e) => setVerifier(e.target.value)}
              placeholder="player@example.com or 1234567890"
              className="input-esports"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="btn-frost flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm uppercase tracking-wider disabled:opacity-60"
          >
            <Search className="h-4 w-4" />
            <span>{loading ? "Checking..." : "Check Status"}</span>
          </button>
        </form>

        {error && (
          <div className="mt-5 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3.5 text-sm text-rose-200">
            {error}
          </div>
        )}

        {result && (
          <div className="mt-6 rounded-2xl border border-sky-400/25 bg-white/[0.03] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/10 pb-3">
              <div>
                <p className="font-mono-code text-lg font-bold text-sky-300">
                  {result.registration_code}
                </p>
                <p className="text-xs text-slate-400">{result.tournament_title}</p>
              </div>
              <span className="rounded-full border border-sky-400/30 bg-sky-500/15 px-3 py-1 text-xs font-semibold uppercase text-sky-300">
                {result.payment_status.replace("_", " ")}
              </span>
            </div>

            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-400">Player / Squad</dt>
                <dd className="font-semibold text-white">{result.display_name}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Category</dt>
                <dd className="uppercase text-slate-200">{result.registration_type}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Entry Fee</dt>
                <dd className="font-mono-code font-semibold text-white">
                  {formatINR(result.amount)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Tournament Date</dt>
                <dd className="text-slate-200">{formatISTDate(result.tournament_date)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Registration Status</dt>
                <dd className="uppercase text-slate-200">
                  {result.registration_status.replace("_", " ")}
                </dd>
              </div>
            </dl>

            {result.verification_notes && (
              <div className="mt-4 rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-xs text-amber-200">
                Organizer Note: {result.verification_notes}
              </div>
            )}

            <div className="mt-5 flex flex-wrap gap-3">
              {(result.payment_status === "unpaid" || result.payment_status === "rejected") && (
                <Link
                  href={`/payment/${result.registration_code}`}
                  className="btn-frost inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs uppercase tracking-wider"
                >
                  <span>Submit / Retry UPI Payment</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
              <Link
                href="/dashboard"
                className="btn-silver inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold"
              >
                Open Player Dashboard
              </Link>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
