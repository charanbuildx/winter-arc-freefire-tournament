"use client";

import React from "react";
import { Calendar, Clock, Shield, Users } from "lucide-react";
import { formatISTDateTime } from "@/lib/utils";
import type { PublicMatch } from "@/types/database";

interface MatchScheduleSectionProps {
  matches: PublicMatch[];
  highlightRegistrationCode?: string | null;
}

export function MatchScheduleSection({
  matches,
  highlightRegistrationCode,
}: MatchScheduleSectionProps) {
  const published = matches.filter((m) => m.is_published !== false);

  if (published.length === 0) {
    return (
      <div className="glass-panel rounded-2xl p-6">
        <div className="flex items-center gap-2 text-sky-300">
          <Calendar className="h-5 w-5" />
          <h2 className="font-display text-2xl font-bold uppercase text-metallic">
            MATCH SCHEDULE
          </h2>
        </div>
        <p className="mt-3 text-sm text-slate-400">
          Official match fixtures and lobbies have not been published by the organizer yet. Check
          back once brackets open.
        </p>
      </div>
    );
  }

  return (
    <div className="glass-panel rounded-2xl p-6 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/10 pb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/35 bg-sky-500/10 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-sky-300">
            <Calendar className="h-3.5 w-3.5" /> Official Fixtures (Asia/Kolkata IST)
          </span>
          <h2 className="mt-2 font-display text-2xl font-bold uppercase text-metallic sm:text-3xl">
            MATCH SCHEDULE
          </h2>
        </div>
        <p className="flex items-center gap-1.5 text-xs text-slate-400">
          <Shield className="h-3.5 w-3.5 text-sky-400" />
          Room ID &amp; passwords unlock privately inside Dashboard for verified participants.
        </p>
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {published.map((m) => {
          const isPlayerInMatch = Boolean(
            highlightRegistrationCode &&
              m.participants?.some((p) => p.registration_code === highlightRegistrationCode)
          );

          return (
            <div
              key={m.id}
              className={`rounded-2xl border p-5 transition hover:border-sky-300/60 ${
                isPlayerInMatch
                  ? "border-sky-400/60 bg-sky-500/[0.09] shadow-[0_0_24px_rgba(56,189,248,0.18)]"
                  : "border-slate-200/15 bg-white/[0.02]"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-sky-400/40 bg-sky-500/15 px-2.5 py-0.5 font-mono-code text-[11px] font-bold uppercase text-sky-200">
                    Round {m.round_number ?? 1} • Match #{m.match_number ?? 1}
                  </span>
                  {m.lobby_name && (
                    <span className="rounded-full border border-slate-300/20 bg-white/5 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-slate-200">
                      {m.lobby_name}
                    </span>
                  )}
                  {isPlayerInMatch && (
                    <span className="rounded-full border border-emerald-400/40 bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-200">
                      Your Lobby
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-semibold uppercase text-sky-300">{m.status}</span>
              </div>

              <h3 className="mt-2.5 font-display text-xl font-bold uppercase text-white">
                {m.match_name}
              </h3>

              <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-300">
                <Clock className="h-3.5 w-3.5 text-sky-400" />
                <span>{m.match_date ? formatISTDateTime(m.match_date) : "Time TBD"}</span>
              </p>

              {m.match_notes && (
                <p className="mt-2 text-xs leading-relaxed text-slate-400">{m.match_notes}</p>
              )}

              {m.participants && m.participants.length > 0 && (
                <div className="mt-4 border-t border-slate-200/10 pt-3">
                  <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <Users className="h-3 w-3 text-sky-400" />
                    Assigned {m.category === "individual" ? "Players" : "Squads"} (
                    {m.participants.length})
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {m.participants.map((p) => {
                      const isSelf = p.registration_code === highlightRegistrationCode;
                      return (
                        <span
                          key={p.registration_id}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] ${
                            isSelf
                              ? "border-emerald-400/50 bg-emerald-500/15 font-bold text-emerald-200"
                              : "border-slate-200/10 bg-black/45 text-slate-200"
                          }`}
                        >
                          {p.display_name}{" "}
                          <span className="font-mono-code text-[10px] text-slate-400">
                            ({p.registration_code})
                          </span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
