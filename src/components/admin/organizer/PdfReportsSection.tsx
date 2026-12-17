"use client";

import React, { useState } from "react";
import { Download, FileDown, FileSpreadsheet, FileText, Users } from "lucide-react";
import {
  downloadIndividualPlayersOnlyPdf,
  downloadRegisteredPlayersPdf,
  downloadSingleIndividualPdf,
  downloadSingleSquadPdf,
  downloadSquadsDetailedPdf,
  downloadTournamentParticipantReportPdf,
  type PhotoDataFetcher,
} from "@/lib/pdf/organizer-report";
import type { TournamentSlotBreakdown } from "@/lib/slots";
import type { Tournament } from "@/types/database";
import type { NormalizedRegistrationRow } from "./types";

interface PdfReportsSectionProps {
  rows: NormalizedRegistrationRow[];
  tournament: Tournament;
  slotBreakdown: TournamentSlotBreakdown;
  fetchPhotoData: PhotoDataFetcher;
}

export function PdfReportsSection({
  rows,
  tournament,
  slotBreakdown,
  fetchPhotoData,
}: PdfReportsSectionProps) {
  const [selectedId, setSelectedId] = useState(rows[0]?.id ?? "");
  const [generating, setGenerating] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function runExport(key: string, fn: () => Promise<void>) {
    setGenerating(key);
    setErr(null);
    try {
      await fn();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to generate PDF report.");
    } finally {
      setGenerating(null);
    }
  }

  const selectedRow = rows.find((r) => r.id === selectedId) ?? rows[0] ?? null;

  return (
    <div className="mt-6 space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold uppercase text-metallic">
          PDF &amp; TOURNAMENT REPORTS
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          Generate branded WINTER ARC — IQOOXLUCKY ESPORTS ARENA PDF reports with repeated table
          headers, page numbers, embedded permitted photos, and live Supabase data.
        </p>
      </div>

      {err && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
          {err}
        </div>
      )}

      <div className="grid gap-5 md:grid-cols-2">
        <div className="glass-panel flex flex-col justify-between rounded-2xl p-6">
          <div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
              <FileText className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-display text-xl font-bold uppercase text-white">
              Individual Players Report PDF
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              Lists Solo/Individual registrations only with Reg ID, IGN, UID, contact info, statuses,
              and permitted photos.
            </p>
          </div>
          <button
            type="button"
            disabled={generating !== null}
            onClick={() =>
              void runExport("indOnly", () =>
                downloadIndividualPlayersOnlyPdf(rows, tournament, fetchPhotoData)
              )
            }
            className="btn-silver mt-5 inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-xs font-semibold uppercase disabled:opacity-50"
          >
            <FileDown className="h-4 w-4 text-sky-400" />
            <span>{generating === "indOnly" ? "Building PDF..." : "Download Individual PDF"}</span>
          </button>
        </div>

        <div className="glass-panel flex flex-col justify-between rounded-2xl p-6">
          <div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
              <Users className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-display text-xl font-bold uppercase text-white">
              Squads, Captains &amp; Teammates PDF
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              Separate Registered Squads summary and detailed Captain (Team Leader) + 3 teammates
              rosters with UIDs.
            </p>
          </div>
          <button
            type="button"
            disabled={generating !== null}
            onClick={() =>
              void runExport("squadOnly", () => downloadSquadsDetailedPdf(rows, tournament))
            }
            className="btn-silver mt-5 inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-xs font-semibold uppercase disabled:opacity-50"
          >
            <FileDown className="h-4 w-4 text-sky-400" />
            <span>{generating === "squadOnly" ? "Building PDF..." : "Download Squads PDF"}</span>
          </button>
        </div>

        <div className="glass-panel flex flex-col justify-between rounded-2xl p-6">
          <div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
              <FileText className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-display text-xl font-bold uppercase text-white">
              Complete Registered Players PDF
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              Landscape multi-page table of all {rows.length} deduplicated entries with Reg ID,
              category, IGN, UID, contact info, and statuses.
            </p>
          </div>
          <button
            type="button"
            disabled={generating !== null || rows.length === 0}
            onClick={() =>
              void runExport("list", () =>
                downloadRegisteredPlayersPdf(rows, tournament, fetchPhotoData)
              )
            }
            className="btn-frost mt-5 inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-xs uppercase disabled:opacity-50"
          >
            <FileDown className="h-4 w-4" />
            <span>{generating === "list" ? "Building PDF..." : "Download PDF"}</span>
          </button>
        </div>

        <div className="glass-panel flex flex-col justify-between rounded-2xl border-sky-400/35 p-6">
          <div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300">
              <Users className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-display text-xl font-bold uppercase text-white">
              Complete Tournament Participant Report PDF
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              4-part organizer dossier: 1. Individual Players, 2. Registered Squads, 3. Squad
              Captains &amp; Teammates, 4. Payment Summary (no payment screenshots).
            </p>
          </div>
          <button
            type="button"
            disabled={generating !== null}
            onClick={() =>
              void runExport("full", () =>
                downloadTournamentParticipantReportPdf(
                  rows,
                  tournament,
                  slotBreakdown,
                  fetchPhotoData
                )
              )
            }
            className="btn-frost mt-5 inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-xs uppercase disabled:opacity-50"
          >
            <FileDown className="h-4 w-4" />
            <span>{generating === "full" ? "Building PDF..." : "Download PDF"}</span>
          </button>
        </div>
      </div>

      {/* Single Player / Single Squad Export */}
      <div className="glass-panel rounded-2xl p-6">
        <h3 className="font-display text-xl font-bold uppercase text-white">
          Single Player or Squad PDF Dossier
        </h3>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <select
            value={selectedRow?.id ?? ""}
            onChange={(e) => setSelectedId(e.target.value)}
            className="input-esports flex-1 min-w-[260px] text-xs"
          >
            {rows.map((r) => (
              <option key={r.id} value={r.id}>
                {r.registration_code} — {r.registration_type.toUpperCase()} —{" "}
                {r.squad?.squad_name || r.player_name}
              </option>
            ))}
            {rows.length === 0 && <option value="">No registrations recorded yet</option>}
          </select>

          <button
            type="button"
            disabled={!selectedRow || generating !== null}
            onClick={() =>
              selectedRow &&
              void runExport("single", () =>
                selectedRow.registration_type === "squad"
                  ? downloadSingleSquadPdf(selectedRow, tournament, fetchPhotoData)
                  : downloadSingleIndividualPdf(selectedRow, tournament, fetchPhotoData)
              )
            }
            className="btn-silver inline-flex items-center gap-2 rounded-xl px-5 py-3 text-xs font-semibold disabled:opacity-50"
          >
            <FileDown className="h-4 w-4 text-sky-400" />
            <span>
              {generating === "single"
                ? "Generating..."
                : selectedRow?.registration_type === "squad"
                  ? "Download Squad PDF"
                  : "Download Individual PDF"}
            </span>
          </button>
        </div>
      </div>

      {/* Existing Spreadsheet / CSV Exports */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
        <div>
          <h4 className="font-semibold text-white">Spreadsheet &amp; CSV Backups</h4>
          <p className="text-xs text-slate-400">
            Formula-safe CSV and Excel (.xlsx) exports remain available anytime.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <a
            href="/api/admin/organizer/export?format=csv"
            className="btn-silver inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
          >
            <Download className="h-3.5 w-3.5 text-sky-400" /> Export CSV
          </a>
          <a
            href="/api/admin/organizer/export?format=xlsx"
            className="btn-silver inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" /> Export Excel (.xlsx)
          </a>
        </div>
      </div>
    </div>
  );
}
