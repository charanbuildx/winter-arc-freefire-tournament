"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Edit3,
  Eye,
  FileDown,
  Image as ImageIcon,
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
import type { Registration, Tournament } from "@/types/database";
import type { NormalizedRegistrationRow } from "./types";

interface RegisteredPlayersSectionProps {
  rows: NormalizedRegistrationRow[];
  tournament: Tournament;
  busy: boolean;
  onEdit: (reg: {
    id: string;
    registration_code: string;
    player_name: string;
    free_fire_name: string;
    phone: string;
    email: string;
    registration_status: Registration["registration_status"];
  }) => void;
  onCancel: (regId: string) => void;
  fetchPhotoData: PhotoDataFetcher;
}

export function RegisteredPlayersSection({
  rows,
  tournament,
  busy,
  onEdit,
  onCancel,
  fetchPhotoData,
}: RegisteredPlayersSectionProps) {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "individual" | "squad">("all");
  const [payFilter, setPayFilter] = useState("all");
  const [regStatusFilter, setRegStatusFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [detailRow, setDetailRow] = useState<NormalizedRegistrationRow | null>(null);
  const [detailPhotoUrl, setDetailPhotoUrl] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matched = rows.filter((r) => {
      if (typeFilter !== "all" && r.registration_type !== typeFilter) return false;
      const pStatus = r.payment?.payment_status ?? "unpaid";
      if (payFilter !== "all" && pStatus !== payFilter) return false;
      if (regStatusFilter !== "all" && r.registration_status !== regStatusFilter) return false;
      if (!q) return true;

      const squadMatch = r.squad?.squad_name.toLowerCase().includes(q);
      const memberMatch = r.squad?.squad_members?.some(
        (m) =>
          m.free_fire_uid.toLowerCase().includes(q) ||
          m.free_fire_name.toLowerCase().includes(q) ||
          (m.full_name || "").toLowerCase().includes(q)
      );
      return (
        r.registration_code.toLowerCase().includes(q) ||
        r.player_name.toLowerCase().includes(q) ||
        r.free_fire_name.toLowerCase().includes(q) ||
        r.player_uid.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        Boolean(squadMatch) ||
        Boolean(memberMatch)
      );
    });

    return matched.sort((a, b) => {
      const diff = Date.parse(a.created_at) - Date.parse(b.created_at);
      return sortOrder === "newest" ? -diff : diff;
    });
  }, [rows, search, typeFilter, payFilter, regStatusFilter, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  useEffect(() => {
    setPage(1);
  }, [search, typeFilter, payFilter, regStatusFilter, sortOrder, pageSize]);

  useEffect(() => {
    let cancelled = false;
    setDetailPhotoUrl(null);
    if (!detailRow?.player_photo_ref) return;
    fetch(`/api/admin/organizer/photo?path=${encodeURIComponent(detailRow.player_photo_ref)}&mode=url`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { signedUrl?: string } | null) => {
        if (!cancelled && data?.signedUrl) setDetailPhotoUrl(data.signedUrl);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [detailRow]);

  async function handleDownloadRowPdf(r: NormalizedRegistrationRow) {
    setDownloadingId(r.id);
    try {
      const pdfRecord = {
        ...r,
        player_photo_ref: r.player_photo_ref,
      };
      if (r.registration_type === "squad") {
        await downloadSingleSquadPdf(pdfRecord, tournament, fetchPhotoData);
      } else {
        await downloadSingleIndividualPdf(pdfRecord, tournament, fetchPhotoData);
      }
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <div className="mt-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold uppercase text-metallic">
            REGISTERED PLAYERS
          </h2>
          <p className="text-xs text-slate-400">
            Complete Individual and Squad participant directory ({filteredRows.length} matching records)
          </p>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="glass-panel grid gap-3 rounded-2xl p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search player, UID, WA-2026-..., squad..."
            className="input-esports pl-10"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as "all" | "individual" | "squad")}
          className="input-esports text-xs"
        >
          <option value="all">All Categories</option>
          <option value="individual">Individual Only</option>
          <option value="squad">Squad Only</option>
        </select>
        <select
          value={regStatusFilter}
          onChange={(e) => setRegStatusFilter(e.target.value)}
          className="input-esports text-xs"
        >
          <option value="all">All Reg Statuses</option>
          <option value="pending_payment">Pending Payment</option>
          <option value="under_verification">Under Verification</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <select
          value={payFilter}
          onChange={(e) => setPayFilter(e.target.value)}
          className="input-esports text-xs"
        >
          <option value="all">All Payment Statuses</option>
          <option value="unpaid">Unpaid / Pending</option>
          <option value="submitted">Submitted</option>
          <option value="under_verification">Under Verification</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="refunded">Refunded</option>
        </select>
        <select
          value={sortOrder}
          onChange={(e) => setSortOrder(e.target.value as "newest" | "oldest")}
          className="input-esports text-xs"
        >
          <option value="newest">Sort: Newest First</option>
          <option value="oldest">Sort: Oldest First</option>
        </select>
      </div>

      {/* Responsive Table */}
      <div className="glass-panel overflow-hidden rounded-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-slate-200/10 bg-white/[0.03] text-xs uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">Reg ID</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Player / Squad</th>
                <th className="px-4 py-3">Free Fire UID</th>
                <th className="px-4 py-3">Contact &amp; Date</th>
                <th className="px-4 py-3">Reg &amp; Pay Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/10">
              {pageRows.map((r) => {
                const isExpanded = expandedId === r.id;
                const payStatus = r.payment?.payment_status ?? "unpaid";
                const members = (r.squad?.squad_members ?? [])
                  .slice()
                  .sort((a, b) => a.slot_number - b.slot_number);

                return (
                  <React.Fragment key={r.id}>
                    <tr className="hover:bg-white/[0.02]">
                      <td className="px-4 py-3 font-mono-code font-semibold text-sky-300">
                        {r.registration_code}
                        {r.player_photo_ref && (
                          <span className="mt-1 inline-flex items-center gap-1 rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] text-sky-200">
                            <ImageIcon className="h-2.5 w-2.5" /> Photo
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 rounded-md border border-slate-300/15 bg-white/5 px-2 py-0.5 text-[11px] uppercase text-slate-200">
                          {r.registration_type === "squad" ? (
                            <Users className="h-3 w-3 text-sky-300" />
                          ) : (
                            <User className="h-3 w-3 text-sky-300" />
                          )}
                          {r.registration_type}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-white">
                          {r.squad?.squad_name || r.player_name}
                        </p>
                        <p className="text-xs text-slate-400">
                          {r.registration_type === "squad"
                            ? `Captain: ${r.squad?.captain_name || r.player_name}`
                            : `IGN: ${r.free_fire_name}`}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-mono-code text-xs text-slate-300">
                        <div>{r.player_uid}</div>
                        {members.length > 1 && (
                          <div className="text-[10px] text-sky-300">
                            +{members.length - 1} teammates
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-400">
                        <div>{r.phone}</div>
                        <div className="truncate max-w-[170px]">{r.email}</div>
                        <div className="text-[10px] text-slate-500">
                          {formatISTDateTime(r.created_at)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col items-start gap-1">
                          <span className="rounded-full border border-sky-400/30 bg-sky-500/10 px-2.5 py-0.5 text-[11px] uppercase text-sky-300">
                            Reg: {r.registration_status.replace(/_/g, " ")}
                          </span>
                          <span className="rounded-full border border-slate-300/20 bg-white/5 px-2.5 py-0.5 text-[10px] uppercase text-slate-300">
                            Pay: {payStatus === "unpaid" ? "Pending" : payStatus.replace(/_/g, " ")}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex flex-wrap justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setExpandedId(isExpanded ? null : r.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300/15 px-2 py-1 text-[11px] text-slate-200 hover:bg-white/5"
                          >
                            {isExpanded ? (
                              <ChevronUp className="h-3 w-3" />
                            ) : (
                              <ChevronDown className="h-3 w-3" />
                            )}
                            Roster
                          </button>
                          <button
                            type="button"
                            onClick={() => setDetailRow(r)}
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-400/30 bg-sky-500/10 px-2 py-1 text-[11px] text-sky-200 hover:bg-sky-500/20"
                          >
                            <Eye className="h-3 w-3" /> Details
                          </button>
                          <button
                            type="button"
                            disabled={downloadingId === r.id}
                            onClick={() => void handleDownloadRowPdf(r)}
                            className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/30 bg-cyan-500/10 px-2 py-1 text-[11px] text-cyan-200 hover:bg-cyan-500/20"
                          >
                            <FileDown className="h-3 w-3" />
                            {downloadingId === r.id ? "..." : "PDF"}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onEdit({
                                id: r.id,
                                registration_code: r.registration_code,
                                player_name: r.player_name,
                                free_fire_name: r.free_fire_name,
                                phone: r.phone,
                                email: r.email,
                                registration_status: r.registration_status,
                              })
                            }
                            className="inline-flex items-center gap-1 text-xs text-sky-400 hover:underline"
                          >
                            <Edit3 className="h-3 w-3" /> Edit
                          </button>
                          {r.registration_status !== "cancelled" && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => onCancel(r.id)}
                              className="text-xs text-rose-400 hover:underline"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr className="bg-black/40">
                        <td colSpan={7} className="px-5 py-4 text-xs">
                          {r.registration_type === "squad" ? (
                            <div className="space-y-2">
                              <p className="font-semibold uppercase tracking-wider text-sky-300">
                                Squad Roster ({members.length} recorded members)
                              </p>
                              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                                {members.map((m) => (
                                  <div
                                    key={m.id}
                                    className="rounded-xl border border-slate-200/10 bg-white/[0.03] p-3"
                                  >
                                    <p className="text-[10px] font-bold uppercase text-sky-300">
                                      Slot #{m.slot_number} {m.is_captain ? "• TEAM LEADER" : ""}
                                    </p>
                                    <p className="mt-1 font-semibold text-white">
                                      {m.free_fire_name}
                                    </p>
                                    <p className="text-slate-400">{m.full_name}</p>
                                    <p className="font-mono-code text-slate-300">
                                      UID: {m.free_fire_uid}
                                    </p>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ) : (
                            <div className="grid gap-3 sm:grid-cols-4">
                              <div>
                                <span className="text-slate-400">Full Name:</span>{" "}
                                <strong className="text-white">{r.player_name}</strong>
                              </div>
                              <div>
                                <span className="text-slate-400">IGN:</span>{" "}
                                <strong className="text-white">{r.free_fire_name}</strong>
                              </div>
                              <div>
                                <span className="text-slate-400">Location:</span>{" "}
                                <strong className="text-white">
                                  {[r.city, r.state].filter(Boolean).join(", ") || "—"}
                                </strong>
                              </div>
                              <div>
                                <span className="text-slate-400">Fee:</span>{" "}
                                <strong className="text-sky-300">{formatINR(r.amount)}</strong>
                              </div>
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}

              {pageRows.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    No registered participants match your search or filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/10 bg-white/[0.02] px-4 py-3 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <span>Rows per page:</span>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="rounded-lg border border-slate-300/20 bg-black/50 px-2 py-1 text-white"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
          </div>
          <div className="flex items-center gap-3">
            <span>
              Page {safePage} of {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-300/20 p-1.5 text-white disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-slate-300/20 p-1.5 text-white disabled:opacity-40"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Full Registration Detail Modal */}
      {detailRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setDetailRow(null)}
        >
          <div
            className="glass-panel max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200/10 pb-4">
              <div className="flex items-center gap-4">
                {detailPhotoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={detailPhotoUrl}
                    alt={detailRow.player_name}
                    className="h-16 w-16 rounded-2xl border border-sky-400/40 object-cover"
                  />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-sky-400/30 bg-sky-500/15 font-display text-2xl font-bold text-sky-300">
                    {detailRow.player_name.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div>
                  <span className="font-mono-code text-xs font-bold text-sky-300">
                    {detailRow.registration_code}
                  </span>
                  <h3 className="font-display text-2xl font-bold uppercase text-white">
                    {detailRow.squad?.squad_name || detailRow.player_name}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {detailRow.registration_type.toUpperCase()} •{" "}
                    {formatISTDateTime(detailRow.created_at)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailRow(null)}
                className="btn-silver rounded-xl px-3 py-1.5 text-xs"
              >
                Close
              </button>
            </div>

            <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200/10 bg-white/[0.02] p-3">
                <dt className="text-slate-400">Full Name / Captain</dt>
                <dd className="mt-0.5 font-semibold text-white">{detailRow.player_name}</dd>
              </div>
              <div className="rounded-xl border border-slate-200/10 bg-white/[0.02] p-3">
                <dt className="text-slate-400">Free Fire IGN &amp; UID</dt>
                <dd className="mt-0.5 font-mono-code font-semibold text-white">
                  {detailRow.free_fire_name} • {detailRow.player_uid}
                </dd>
              </div>
              <div className="rounded-xl border border-slate-200/10 bg-white/[0.02] p-3">
                <dt className="text-slate-400">Email &amp; Phone</dt>
                <dd className="mt-0.5 text-white">
                  {detailRow.email} • {detailRow.phone}
                </dd>
              </div>
              <div className="rounded-xl border border-slate-200/10 bg-white/[0.02] p-3">
                <dt className="text-slate-400">Registration &amp; Payment Status</dt>
                <dd className="mt-0.5 uppercase text-sky-300">
                  {detailRow.registration_status.replace(/_/g, " ")} /{" "}
                  {(detailRow.payment?.payment_status ?? "unpaid").replace(/_/g, " ")}
                </dd>
              </div>
            </dl>

            {detailRow.registration_type === "squad" && (
              <div className="mt-5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-sky-300">
                  Squad Members
                </h4>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {(detailRow.squad?.squad_members ?? [])
                    .slice()
                    .sort((a, b) => a.slot_number - b.slot_number)
                    .map((m) => (
                      <div
                        key={m.id}
                        className="rounded-xl border border-slate-200/10 bg-white/[0.02] p-3 text-xs"
                      >
                        <p className="font-bold text-sky-300">
                          Player {m.slot_number} {m.is_captain ? "(Team Leader)" : ""}
                        </p>
                        <p className="mt-0.5 font-semibold text-white">
                          {m.free_fire_name} ({m.full_name})
                        </p>
                        <p className="font-mono-code text-slate-300">UID: {m.free_fire_uid}</p>
                      </div>
                    ))}
                </div>
              </div>
            )}

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => void handleDownloadRowPdf(detailRow)}
                className="btn-frost inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs uppercase"
              >
                <FileDown className="h-4 w-4" />
                <span>Download PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
