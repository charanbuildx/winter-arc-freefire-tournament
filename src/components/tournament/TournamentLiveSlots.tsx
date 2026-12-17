"use client";

import React from "react";
import Link from "next/link";
import { RefreshCw, User, Users, AlertTriangle } from "lucide-react";
import { useLiveSlots } from "@/hooks/useLiveSlots";
import { formatINR } from "@/lib/utils";
import type { TournamentSlotBreakdown } from "@/lib/slots";

interface TournamentLiveSlotsProps {
  tournamentId: string;
  individualFee: number;
  squadFee: number;
  squadSize: number;
  initialSlots: TournamentSlotBreakdown;
  initialTotalRegistrations: number;
  initialTotalPlayers: number;
}

export function TournamentLiveSlots({
  tournamentId,
  individualFee,
  squadFee,
  squadSize,
  initialSlots,
  initialTotalRegistrations,
  initialTotalPlayers,
}: TournamentLiveSlotsProps) {
  const { slots, totalPlayers, isLoading, error, refreshSlots } = useLiveSlots({
    initialSlots,
    initialTotalRegistrations,
    initialTotalPlayers,
    tournamentId,
  });

  return (
    <div className="mt-8 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-sky-300">
          <span>Live Category Slot Availability</span>
          {isLoading && (
            <span className="inline-flex items-center gap-1 rounded-full border border-sky-400/30 bg-sky-500/10 px-2 py-0.5 text-[10px] text-sky-200">
              <RefreshCw className="h-3 w-3 animate-spin" /> Syncing
            </span>
          )}
        </div>
        <span className="text-xs text-slate-400">Total Players Joined: {totalPlayers}</span>
      </div>

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-300" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => void refreshSlots()}
            className="rounded-lg border border-amber-300/35 bg-black/40 px-3 py-1 font-semibold hover:bg-black/60"
          >
            Retry
          </button>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200/15 bg-white/[0.03] p-5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-300">
              <User className="h-4 w-4" /> Solo Slots
            </span>
            <span className="font-mono-code text-sm font-bold text-white">
              {slots.solo.soldOut
                ? "SOLD OUT"
                : `${slots.solo.available} / ${slots.solo.limit} Available`}
            </span>
          </div>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                slots.solo.soldOut ? "bg-rose-500" : "bg-sky-400"
              }`}
              style={{ width: `${slots.solo.percentUsed}%` }}
            />
          </div>
          <div className="mt-2.5 flex justify-between text-xs text-slate-400">
            <span>{slots.solo.occupied} / {slots.solo.limit} Registered</span>
            <span>{slots.solo.available} Slots Remaining</span>
          </div>
        </div>

        <div className="rounded-xl border border-sky-400/25 bg-white/[0.03] p-5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-300">
              <Users className="h-4 w-4" /> Squad Slots ({squadSize} Players)
            </span>
            <span className="font-mono-code text-sm font-bold text-white">
              {slots.squad.soldOut
                ? "SOLD OUT"
                : `${slots.squad.available} / ${slots.squad.limit} Available`}
            </span>
          </div>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                slots.squad.soldOut ? "bg-rose-500" : "bg-sky-400"
              }`}
              style={{ width: `${slots.squad.percentUsed}%` }}
            />
          </div>
          <div className="mt-2.5 flex justify-between text-xs text-slate-400">
            <span>{slots.squad.occupied} / {slots.squad.limit} Squads Registered</span>
            <span>{slots.squad.available} Slots Remaining</span>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-3 pt-2">
        {slots.solo.soldOut ? (
          <button
            type="button"
            disabled
            className="cursor-not-allowed rounded-xl border border-rose-400/35 bg-rose-500/15 px-6 py-3 text-sm font-semibold uppercase tracking-wider text-rose-200"
          >
            Solo Slots Sold Out
          </button>
        ) : (
          <Link
            href="/register/individual"
            className="btn-silver rounded-xl px-6 py-3 text-sm font-semibold uppercase tracking-wider"
          >
            Register Individual ({formatINR(individualFee)})
          </Link>
        )}

        {slots.squad.soldOut ? (
          <button
            type="button"
            disabled
            className="cursor-not-allowed rounded-xl border border-rose-400/35 bg-rose-500/15 px-6 py-3 text-sm font-semibold uppercase tracking-wider text-rose-200"
          >
            Squad Slots Sold Out
          </button>
        ) : (
          <Link
            href="/register/squad"
            className="btn-frost rounded-xl px-6 py-3 text-sm uppercase tracking-wider"
          >
            Register Squad ({formatINR(squadFee)})
          </Link>
        )}
      </div>
    </div>
  );
}
