"use client";

import React, { useMemo, useState } from "react";
import { AlertTriangle, Crown, FileDown, Search, Users } from "lucide-react";
import { downloadSingleSquadPdf, type PhotoDataFetcher } from "@/lib/pdf/organizer-report";
import type { Tournament } from "@/types/database";
import type { NormalizedRegistrationRow } from "./types";

interface SquadsTeamsSectionProps {
  rows: NormalizedRegistrationRow[];
  tournament: Tournament;
  fetchPhotoData: PhotoDataFetcher;
}

export function SquadsTeamsSection({
  rows,
  tournament,
  fetchPhotoData,
}: SquadsTeamsSectionProps) {
  const [search, setSearch] = useState("");
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const squadRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows
      .filter((r) => r.registration_type === "squad")
      .filter((r) => {
        if (!q) return true;
        const memberMatch = r.squad?.squad_members?.some(
          (m) =>
            m.free_fire_name.toLowerCase().includes(q) ||
            m.free_fire_uid.toLowerCase().includes(q) ||
            (m.full_name || "").toLowerCase().includes(q)
        );
        return (
          r.registration_code.toLowerCase().includes(q) ||
          (r.squad?.squad_name || "").toLowerCase().includes(q) ||
          (r.squad?.captain_name || r.player_name).toLowerCase().includes(q) ||
          Boolean(memberMatch)
        );
      });
  }, [rows, search]);

  async function handleDownloadSquad(r: NormalizedRegistrationRow) {
    setDownloadingId(r.id);
    try {
      await downloadSingleSquadPdf(r, tournament, fetchPhotoData);
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <div className="mt-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold uppercase text-metallic">
            SQUADS &amp; TEAM MEMBERS
          </h2>
          <p className="text-xs text-slate-400">
            Live Supabase squad rosters ({squadRows.length} squad registrations) with Team Leader &amp;
            teammate UIDs.
          </p>
        </div>
      </div>

      <div className="glass-panel rounded-2xl p-4">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search squad name, captain, member IGN, or UID..."
            className="input-esports pl-10"
          />
        </div>
      </div>

      {squadRows.length === 0 ? (
        <div className="glass-panel rounded-2xl p-10 text-center text-sm text-slate-400">
          No squad registrations found.
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {squadRows.map((r) => {
            const members = (r.squad?.squad_members ?? [])
              .slice()
              .sort((a, b) => a.slot_number - b.slot_number);
            const leader = members.find((m) => m.is_captain) ?? members[0] ?? null;
            const teammates = leader
              ? members.filter((m) => m.id !== leader.id)
              : members;
            const payStatus = r.payment?.payment_status ?? "unpaid";
            const isIncomplete = !r.squad || members.length < (tournament.squad_size || 4);

            return (
              <div
                key={r.id}
                className="glass-panel flex flex-col justify-between rounded-2xl border-sky-400/25 p-6"
              >
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200/10 pb-3">
                    <div>
                      <span className="font-mono-code text-xs font-bold text-sky-300">
                        {r.registration_code}
                      </span>
                      <h3 className="mt-0.5 flex items-center gap-2 font-display text-2xl font-bold uppercase text-white">
                        <Users className="h-5 w-5 text-sky-400" />
                        <span>SQUAD: {r.squad?.squad_name || "Unnamed Squad"}</span>
                      </h3>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span className="rounded-full border border-sky-400/35 bg-sky-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase text-sky-200">
                        Reg: {r.registration_status.replace(/_/g, " ")}
                      </span>
                      <span className="rounded-full border border-slate-300/20 bg-white/5 px-2.5 py-0.5 text-[10px] uppercase text-slate-300">
                        Pay: {payStatus === "unpaid" ? "Pending" : payStatus.replace(/_/g, " ")}
                      </span>
                    </div>
                  </div>

                  {/* TEAM LEADER */}
                  <div className="mt-4 rounded-xl border border-sky-400/35 bg-sky-500/10 p-3.5">
                    <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-widest text-sky-300">
                      <Crown className="h-3.5 w-3.5 text-amber-300" />
                      <span>TEAM LEADER (CAPTAIN)</span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-white">
                          {leader?.free_fire_name || r.free_fire_name}{" "}
                          <span className="text-xs font-normal text-slate-300">
                            ({r.squad?.captain_name || leader?.full_name || r.player_name})
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {r.squad?.captain_phone || r.phone} • {r.squad?.captain_email || r.email}
                        </p>
                      </div>
                      <span className="rounded-lg border border-sky-300/25 bg-black/50 px-2.5 py-1 font-mono-code text-xs font-semibold text-sky-200">
                        UID: {leader?.free_fire_uid || r.player_uid}
                      </span>
                    </div>
                  </div>

                  {/* TEAM MEMBERS */}
                  <div className="mt-4">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      TEAM MEMBERS
                    </p>
                    {teammates.length > 0 ? (
                      <ol className="mt-2 space-y-2">
                        {teammates.map((m, idx) => (
                          <li
                            key={m.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/10 bg-white/[0.03] px-3 py-2 text-xs"
                          >
                            <span className="font-medium text-white">
                              {idx + 1}. {m.free_fire_name}{" "}
                              {m.full_name && m.full_name !== m.free_fire_name && (
                                <span className="text-slate-400">({m.full_name})</span>
                              )}
                            </span>
                            <span className="font-mono-code text-slate-300">
                              UID: {m.free_fire_uid}
                            </span>
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p className="mt-2 text-xs text-amber-300">
                        No additional teammate records saved for this squad.
                      </p>
                    )}

                    {isIncomplete && (
                      <p className="mt-2 flex items-center gap-1.5 text-[11px] text-amber-300">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Incomplete roster data ({members.length} / {tournament.squad_size || 4}{" "}
                        members stored in database).
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-5 flex justify-end border-t border-slate-200/10 pt-3">
                  <button
                    type="button"
                    disabled={downloadingId === r.id}
                    onClick={() => void handleDownloadSquad(r)}
                    className="btn-silver inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold"
                  >
                    <FileDown className="h-3.5 w-3.5 text-sky-400" />
                    <span>{downloadingId === r.id ? "Generating..." : "Download Squad PDF"}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
