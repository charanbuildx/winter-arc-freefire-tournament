"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Crown,
  FileDown,
  Search,
  User,
  Users,
} from "lucide-react";
import {
  downloadSingleIndividualPdf,
  downloadSingleSquadPdf,
  type PhotoDataFetcher,
} from "@/lib/pdf/organizer-report";
import { formatINR, formatISTDateTime } from "@/lib/utils";
import type { Tournament } from "@/types/database";
import type { NormalizedRegistrationRow } from "./types";

interface PlayersTeamManagementSectionProps {
  rows: NormalizedRegistrationRow[];
  tournament: Tournament;
  fetchPhotoData: PhotoDataFetcher;
}

export function PlayersTeamManagementSection({
  rows,
  tournament,
  fetchPhotoData,
}: PlayersTeamManagementSectionProps) {
  const [viewMode, setViewMode] = useState<"individual" | "squad">("individual");
  const [indSearch, setIndSearch] = useState("");
  const [indRegFilter, setIndRegFilter] = useState("all");
  const [indPayFilter, setIndPayFilter] = useState("all");
  const [indPage, setIndPage] = useState(1);
  const [expandedIndId, setExpandedIndId] = useState<string | null>(null);
  const [squadSearch, setSquadSearch] = useState("");
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const pageSize = 10;

  const individualRows = useMemo(
    () => rows.filter((r) => r.registration_type === "individual"),
    [rows]
  );
  const squadRows = useMemo(
    () => rows.filter((r) => r.registration_type === "squad"),
    [rows]
  );

  const filteredIndividuals = useMemo(() => {
    const q = indSearch.trim().toLowerCase();
    return individualRows.filter((r) => {
      if (indRegFilter !== "all" && r.registration_status !== indRegFilter) return false;
      const pStatus = r.payment?.payment_status ?? "unpaid";
      if (indPayFilter !== "all" && pStatus !== indPayFilter) return false;
      if (!q) return true;
      return (
        r.registration_code.toLowerCase().includes(q) ||
        r.player_name.toLowerCase().includes(q) ||
        r.free_fire_name.toLowerCase().includes(q) ||
        r.player_uid.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q)
      );
    });
  }, [individualRows, indSearch, indRegFilter, indPayFilter]);

  const totalIndPages = Math.max(1, Math.ceil(filteredIndividuals.length / pageSize));
  const safeIndPage = Math.min(indPage, totalIndPages);
  const pageIndividuals = filteredIndividuals.slice(
    (safeIndPage - 1) * pageSize,
    safeIndPage * pageSize
  );

  useEffect(() => {
    setIndPage(1);
  }, [indSearch, indRegFilter, indPayFilter]);

  const filteredSquads = useMemo(() => {
    const q = squadSearch.trim().toLowerCase();
    return squadRows.filter((r) => {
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
  }, [squadRows, squadSearch]);

  async function handleDownloadPdf(r: NormalizedRegistrationRow) {
    setDownloadingId(r.id);
    try {
      if (r.registration_type === "squad") {
        await downloadSingleSquadPdf(r, tournament, fetchPhotoData);
      } else {
        await downloadSingleIndividualPdf(r, tournament, fetchPhotoData);
      }
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <div className="mt-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold uppercase text-metallic">
            PLAYERS &amp; TEAM MANAGEMENT
          </h2>
          <p className="text-xs text-slate-400">
            Separate verified rosters for Solo competitors ({individualRows.length}) and 4-player
            Squad teams ({squadRows.length}).
          </p>
        </div>

        <div className="flex rounded-xl border border-slate-200/15 bg-black/40 p-1">
          <button
            type="button"
            onClick={() => setViewMode("individual")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold uppercase tracking-wider transition ${
              viewMode === "individual"
                ? "bg-sky-500/25 text-sky-200"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <User className="h-3.5 w-3.5" />
            <span>A. Individual Players ({individualRows.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("squad")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold uppercase tracking-wider transition ${
              viewMode === "squad"
                ? "bg-sky-500/25 text-sky-200"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>B. Squads &amp; Team Members ({squadRows.length})</span>
          </button>
        </div>
      </div>

      {/* VIEW A: INDIVIDUAL PLAYERS */}
      {viewMode === "individual" && (
        <div className="space-y-4">
          <div className="glass-panel grid gap-3 rounded-2xl p-4 sm:grid-cols-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={indSearch}
                onChange={(e) => setIndSearch(e.target.value)}
                placeholder="Search individual player, IGN, UID, Reg ID..."
                className="input-esports pl-10 text-xs"
              />
            </div>
            <select
              value={indRegFilter}
              onChange={(e) => setIndRegFilter(e.target.value)}
              className="input-esports text-xs"
            >
              <option value="all">All Registration Statuses</option>
              <option value="pending_payment">Pending Payment</option>
              <option value="under_verification">Under Verification</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <select
              value={indPayFilter}
              onChange={(e) => setIndPayFilter(e.target.value)}
              className="input-esports text-xs"
            >
              <option value="all">All Payment Statuses</option>
              <option value="unpaid">Pending (Unpaid)</option>
              <option value="submitted">Submitted</option>
              <option value="under_verification">Under Verification</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          <div className="glass-panel overflow-hidden rounded-2xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="border-b border-slate-200/10 bg-white/[0.03] text-xs uppercase text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Reg ID</th>
                    <th className="px-4 py-3">Full Name</th>
                    <th className="px-4 py-3">Free Fire Name</th>
                    <th className="px-4 py-3">UID</th>
                    <th className="px-4 py-3">Registered Date</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/10">
                  {pageIndividuals.map((r) => {
                    const isOpen = expandedIndId === r.id;
                    const payStatus = r.payment?.payment_status ?? "unpaid";
                    return (
                      <React.Fragment key={r.id}>
                        <tr className="hover:bg-white/[0.02]">
                          <td className="px-4 py-3 font-mono-code font-bold text-sky-300">
                            {r.registration_code}
                          </td>
                          <td className="px-4 py-3 font-semibold text-white">{r.player_name}</td>
                          <td className="px-4 py-3 text-slate-200">{r.free_fire_name}</td>
                          <td className="px-4 py-3 font-mono-code text-sky-200">
                            {r.player_uid}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-400">
                            {formatISTDateTime(r.created_at)}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-col gap-1">
                              <span className="w-fit rounded-full border border-sky-400/30 bg-sky-500/10 px-2.5 py-0.5 text-[10px] uppercase text-sky-300">
                                Reg: {r.registration_status.replace(/_/g, " ")}
                              </span>
                              <span className="w-fit rounded-full border border-slate-300/20 bg-white/5 px-2.5 py-0.5 text-[10px] uppercase text-slate-300">
                                Pay:{" "}
                                {payStatus === "unpaid" ? "Pending" : payStatus.replace(/_/g, " ")}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setExpandedIndId(isOpen ? null : r.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300/20 px-2.5 py-1 text-xs text-slate-200 hover:bg-white/5"
                              >
                                {isOpen ? (
                                  <ChevronUp className="h-3.5 w-3.5" />
                                ) : (
                                  <ChevronDown className="h-3.5 w-3.5" />
                                )}
                                View
                              </button>
                              <button
                                type="button"
                                disabled={downloadingId === r.id}
                                onClick={() => void handleDownloadPdf(r)}
                                className="inline-flex items-center gap-1 rounded-lg border border-sky-400/30 bg-sky-500/10 px-2.5 py-1 text-xs text-sky-200"
                              >
                                <FileDown className="h-3.5 w-3.5" /> PDF
                              </button>
                            </div>
                          </td>
                        </tr>
                        {isOpen && (
                          <tr className="bg-black/45">
                            <td colSpan={7} className="px-5 py-4 text-xs">
                              <div className="grid gap-3 sm:grid-cols-4">
                                <div>
                                  <span className="text-slate-400">Email:</span>{" "}
                                  <strong className="text-white">{r.email}</strong>
                                </div>
                                <div>
                                  <span className="text-slate-400">Phone:</span>{" "}
                                  <strong className="text-white">{r.phone}</strong>
                                </div>
                                <div>
                                  <span className="text-slate-400">Location:</span>{" "}
                                  <strong className="text-white">
                                    {[r.city, r.state].filter(Boolean).join(", ") || "Not specified"}
                                  </strong>
                                </div>
                                <div>
                                  <span className="text-slate-400">Entry Fee:</span>{" "}
                                  <strong className="text-sky-300">{formatINR(r.amount)}</strong>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                  {pageIndividuals.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                        No individual registrations found. Solo counts are strictly separate from
                        squad teams.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {totalIndPages > 1 && (
              <div className="flex items-center justify-end gap-3 border-t border-slate-200/10 px-4 py-3 text-xs text-slate-400">
                <span>
                  Page {safeIndPage} of {totalIndPages}
                </span>
                <button
                  type="button"
                  disabled={safeIndPage <= 1}
                  onClick={() => setIndPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-slate-300/20 p-1.5 text-white disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={safeIndPage >= totalIndPages}
                  onClick={() => setIndPage((p) => Math.min(totalIndPages, p + 1))}
                  className="rounded-lg border border-slate-300/20 p-1.5 text-white disabled:opacity-40"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW B: SQUADS & TEAM MEMBERS */}
      {viewMode === "squad" && (
        <div className="space-y-5">
          <div className="glass-panel rounded-2xl p-4">
            <div className="relative max-w-md">
              <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={squadSearch}
                onChange={(e) => setSquadSearch(e.target.value)}
                placeholder="Search squad name, captain, member IGN, or UID..."
                className="input-esports pl-10 text-xs"
              />
            </div>
          </div>

          {filteredSquads.length === 0 ? (
            <div className="glass-panel rounded-2xl p-10 text-center text-sm text-slate-400">
              No squad registrations match your search.
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {filteredSquads.map((r) => {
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
                            Pay:{" "}
                            {payStatus === "unpaid" ? "Pending" : payStatus.replace(/_/g, " ")}
                          </span>
                        </div>
                      </div>

                      <div className="mt-4 rounded-xl border border-sky-400/35 bg-sky-500/10 p-3.5">
                        <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-widest text-sky-300">
                          <Crown className="h-3.5 w-3.5 text-amber-300" />
                          <span>TEAM LEADER</span>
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
                              {r.squad?.captain_phone || r.phone} •{" "}
                              {r.squad?.captain_email || r.email}
                            </p>
                          </div>
                          <span className="rounded-lg border border-sky-300/25 bg-black/50 px-2.5 py-1 font-mono-code text-xs font-semibold text-sky-200">
                            UID: {leader?.free_fire_uid || r.player_uid}
                          </span>
                        </div>
                      </div>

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
                            members stored).
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="mt-5 flex justify-end border-t border-slate-200/10 pt-3">
                      <button
                        type="button"
                        disabled={downloadingId === r.id}
                        onClick={() => void handleDownloadPdf(r)}
                        className="btn-silver inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold"
                      >
                        <FileDown className="h-3.5 w-3.5 text-sky-400" />
                        <span>
                          {downloadingId === r.id ? "Generating..." : "Download Squad PDF"}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
