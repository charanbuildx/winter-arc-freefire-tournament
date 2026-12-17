"use client";

import React, { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Users, ShieldCheck, Crown, AlertCircle, RefreshCw, AlertTriangle } from "lucide-react";
import { useLiveSlots, notifySlotChange } from "@/hooks/useLiveSlots";
import { formatINR } from "@/lib/utils";
import type { CategorySlotSummary, TournamentSlotBreakdown } from "@/lib/slots";

interface SquadFormProps {
  tournamentId: string;
  fee: number;
  defaultEmail: string | null;
  defaultName: string | null;
  ageLabel: string;
  slots: CategorySlotSummary;
  initialSlots: TournamentSlotBreakdown;
  initialTotalRegistrations: number;
  initialTotalPlayers: number;
}

interface MemberDraft {
  full_name: string;
  free_fire_name: string;
  free_fire_uid: string;
  phone?: string;
}

export function SquadForm({
  tournamentId,
  fee,
  defaultEmail,
  defaultName,
  ageLabel,
  initialSlots,
  initialTotalRegistrations,
  initialTotalPlayers,
}: SquadFormProps) {
  const router = useRouter();
  const {
    slots: liveBreakdown,
    isLoading: slotsLoading,
    error: slotsError,
    refreshSlots,
  } = useLiveSlots({
    initialSlots,
    initialTotalRegistrations,
    initialTotalPlayers,
    tournamentId,
  });
  const slots = liveBreakdown.squad;
  const [squadName, setSquadName] = useState("");
  const [captainName, setCaptainName] = useState(defaultName || "");
  const [captainEmail, setCaptainEmail] = useState(defaultEmail || "");
  const [captainPhone, setCaptainPhone] = useState("");
  const [ageConfirmed, setAgeConfirmed] = useState(false);

  const [player1, setPlayer1] = useState<MemberDraft>({
    full_name: defaultName || "",
    free_fire_name: "",
    free_fire_uid: "",
    phone: "",
  });
  const [player2, setPlayer2] = useState<MemberDraft>({
    full_name: "",
    free_fire_name: "",
    free_fire_uid: "",
  });
  const [player3, setPlayer3] = useState<MemberDraft>({
    full_name: "",
    free_fire_name: "",
    free_fire_uid: "",
  });
  const [player4, setPlayer4] = useState<MemberDraft>({
    full_name: "",
    free_fire_name: "",
    free_fire_uid: "",
  });

  const [loading, setLoading] = useState(false);
  const inFlightRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (slots.soldOut) {
      setError(`Squad registration is sold out (${slots.limit} / ${slots.limit} squad slots occupied).`);
      return;
    }
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/registrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "squad",
          payload: {
            squad_name: squadName,
            captain_name: captainName,
            captain_email: captainEmail.trim().toLowerCase(),
            captain_phone: captainPhone,
            age_confirmed: ageConfirmed,
            player1: {
              ...player1,
              free_fire_uid: player1.free_fire_uid.trim(),
              full_name: player1.full_name || captainName,
            },
            player2: {
              ...player2,
              free_fire_uid: player2.free_fire_uid.trim(),
              full_name: player2.full_name || player2.free_fire_name,
            },
            player3: {
              ...player3,
              free_fire_uid: player3.free_fire_uid.trim(),
              full_name: player3.full_name || player3.free_fire_name,
            },
            player4: {
              ...player4,
              free_fire_uid: player4.free_fire_uid.trim(),
              full_name: player4.full_name || player4.free_fire_name,
            },
          },
        }),
      });

      const data = await res.json();
      notifySlotChange();
      void refreshSlots();

      if (!res.ok || !data?.registration_code) {
        throw new Error(data.error || "Unable to complete squad registration. Please check all 4 players.");
      }

      router.push(`/payment/${data.registration_code}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to register squad");
      void refreshSlots();
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }

  const players = [
    { label: "Player 1 — Squad Captain", state: player1, setState: setPlayer1, isCaptain: true },
    { label: "Player 2", state: player2, setState: setPlayer2, isCaptain: false },
    { label: "Player 3", state: player3, setState: setPlayer3, isCaptain: false },
    { label: "Player 4", state: player4, setState: setPlayer4, isCaptain: false },
  ];

  return (
    <section className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <div className="glass-panel rounded-2xl p-6 sm:p-9">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/10 pb-5">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/35 bg-sky-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-sky-300">
              <Users className="h-3.5 w-3.5 stroke-[2.2]" /> Squad of Four Entry
            </span>
            <h1 className="mt-3 font-display text-3xl font-bold uppercase text-metallic">
              SQUAD REGISTRATION
            </h1>
          </div>
          <div className="rounded-xl border border-sky-400/30 bg-sky-500/10 px-4 py-2 text-right">
            <span className="block text-[10px] uppercase tracking-widest text-slate-400">
              Squad Entry Fee
            </span>
            <span className="font-mono-code text-2xl font-bold text-sky-300">
              {formatINR(fee)}
            </span>
          </div>
        </div>

        {/* Live Squad Slot Availability Bar */}
        <div className="mt-5 rounded-xl border border-sky-400/25 bg-[#070b14]/90 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-sky-300">
              <span>
                {slots.soldOut
                  ? `SOLD OUT — 0 / ${slots.limit} Slots Remaining`
                  : `${slots.available} Slots Remaining`}
              </span>
              {slotsLoading && <RefreshCw className="h-3 w-3 animate-spin text-sky-300" />}
            </span>
            <span className="font-mono-code text-slate-300">
              {slots.occupied} / {slots.limit} Squads Registered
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
          {slotsError && (
            <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-amber-300">
              <span className="inline-flex items-center gap-1">
                <AlertTriangle className="h-3 w-3" /> {slotsError}
              </span>
              <button type="button" onClick={() => void refreshSlots()} className="underline">
                Retry
              </button>
            </div>
          )}
        </div>

        {slots.soldOut ? (
          <div className="mt-6 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-6 text-center">
            <AlertCircle className="mx-auto h-8 w-8 text-rose-400" />
            <h2 className="mt-3 font-display text-2xl font-bold uppercase text-white">
              SQUAD REGISTRATION SOLD OUT
            </h2>
            <p className="mt-1.5 text-sm text-slate-300">
              All {slots.limit} Squad slots are currently occupied. A slot will only reopen if an
              organizer explicitly cancels or releases an existing registration.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-6">
            {error && (
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3.5 text-sm text-rose-200">
                {error}
              </div>
            )}

            <div className="rounded-xl border border-slate-200/10 bg-white/[0.02] p-5">
              <h2 className="font-display text-lg font-bold uppercase text-sky-300">
                Squad &amp; Captain Details
              </h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">
                    Squad Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={squadName}
                    onChange={(e) => setSquadName(e.target.value)}
                    placeholder="Enter squad name"
                    className="input-esports"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">
                    Captain Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={captainName}
                    onChange={(e) => setCaptainName(e.target.value)}
                    placeholder="Enter captain full name"
                    className="input-esports"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">
                    Captain Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={captainEmail}
                    onChange={(e) => setCaptainEmail(e.target.value)}
                    placeholder="Enter captain email address"
                    className="input-esports"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">
                    Captain Mobile Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={captainPhone}
                    onChange={(e) => setCaptainPhone(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="input-esports"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-4">
              {players.map((p, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-200/10 bg-white/[0.02] p-5"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-2 font-display text-base font-bold uppercase text-white">
                      {p.isCaptain && <Crown className="h-4 w-4 text-amber-400" />}
                      <span>{p.label}</span>
                    </h3>
                    {p.isCaptain && (
                      <span className="rounded-full border border-amber-400/35 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-amber-300">
                        Captain Designation
                      </span>
                    )}
                  </div>

                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs text-slate-400">
                        In-Game Name (Free Fire IGN) *
                      </label>
                      <input
                        type="text"
                        required
                        value={p.state.free_fire_name}
                        onChange={(e) =>
                          p.setState({ ...p.state, free_fire_name: e.target.value })
                        }
                        placeholder="In-game name"
                        className="input-esports"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-400">Free Fire UID *</label>
                      <input
                        type="text"
                        required
                        inputMode="numeric"
                        value={p.state.free_fire_uid}
                        onChange={(e) =>
                          p.setState({ ...p.state, free_fire_uid: e.target.value })
                        }
                        placeholder="5–15 digit UID"
                        className="input-esports font-mono-code"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs text-slate-400">
                        Player Full Name (Optional)
                      </label>
                      <input
                        type="text"
                        value={p.state.full_name}
                        onChange={(e) => p.setState({ ...p.state, full_name: e.target.value })}
                        placeholder="Defaults to IGN / Captain Name if left blank"
                        className="input-esports"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200/10 bg-white/[0.02] p-4 text-xs leading-relaxed text-slate-300">
              <input
                type="checkbox"
                required
                checked={ageConfirmed}
                onChange={(e) => setAgeConfirmed(e.target.checked)}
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
                  ? "Proceeding to Payment..."
                  : `Proceed to Payment (${formatINR(fee)})`}
              </span>
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
