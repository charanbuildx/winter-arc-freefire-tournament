"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Eye,
  Search,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import type { RevenueDashboardStats } from "@/lib/revenue";
import type { ManualPaymentMethod } from "@/lib/payments/provider";
import { formatINR, formatISTDateTime } from "@/lib/utils";
import type { PaymentEvent } from "@/types/database";
import type { NormalizedRegistrationRow } from "./types";

interface PaymentsVerificationSectionProps {
  rows: NormalizedRegistrationRow[];
  paymentEvents: PaymentEvent[];
  stats: RevenueDashboardStats;
  pendingRevenue: number;
  busy: boolean;
  onViewScreenshot: (path: string) => void;
  onVerifyAction: (params: {
    paymentId: string;
    action: "approve" | "reject" | "manual_paid" | "mark_refunded";
    notes?: string;
    confirmedReceived?: boolean;
    manualMethod?: ManualPaymentMethod;
  }) => Promise<void>;
}

export function PaymentsVerificationSection({
  rows,
  paymentEvents,
  stats,
  pendingRevenue,
  busy,
  onViewScreenshot,
  onVerifyAction,
}: PaymentsVerificationSectionProps) {
  const [paySearch, setPaySearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [verifyNotes, setVerifyNotes] = useState<Record<string, string>>({});
  const [manualOpenId, setManualOpenId] = useState<string | null>(null);
  const [manualMethod, setManualMethod] = useState<ManualPaymentMethod>("manual_upi");
  const [manualNote, setManualNote] = useState("");
  const [manualConfirmed, setManualConfirmed] = useState(false);

  const utrFrequency = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of rows) {
      const u = r.payment?.utr_number?.trim().toUpperCase();
      if (u) map.set(u, (map.get(u) ?? 0) + 1);
    }
    return map;
  }, [rows]);

  const filteredPayments = useMemo(() => {
    const q = paySearch.trim().toLowerCase();
    return rows.filter((r) => {
      const pStatus = r.payment?.payment_status ?? "unpaid";
      if (statusFilter !== "all" && pStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        r.registration_code.toLowerCase().includes(q) ||
        r.player_name.toLowerCase().includes(q) ||
        (r.squad?.squad_name.toLowerCase().includes(q) ?? false) ||
        (r.payment?.utr_number?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [rows, paySearch, statusFilter]);

  function openManualConfirm(paymentId: string) {
    if (manualOpenId === paymentId) {
      setManualOpenId(null);
      return;
    }
    setManualOpenId(paymentId);
    setManualMethod("manual_upi");
    setManualNote("");
    setManualConfirmed(false);
  }

  return (
    <div className="mt-6 space-y-4">
      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
        <div className="relative flex-1 min-w-[230px]">
          <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={paySearch}
            onChange={(e) => setPaySearch(e.target.value)}
            placeholder="Search payment by Registration ID, UTR number, or Player/Squad..."
            className="input-esports pl-10"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="input-esports w-auto min-w-[165px] text-xs"
        >
          <option value="all">All Statuses</option>
          <option value="unpaid">Pending (Unpaid)</option>
          <option value="submitted">Submitted</option>
          <option value="under_verification">Under Verification</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="refunded">Refunded</option>
        </select>
        <div className="text-xs text-slate-300">
          Verified:{" "}
          <strong className="text-emerald-300">{formatINR(stats.totalCollectedRevenue)}</strong> •
          Pending: <strong className="text-amber-300">{formatINR(pendingRevenue)}</strong>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          {filteredPayments.map((r) => {
            const p = r.payment;
            if (!p) return null;
            const utrKey = p.utr_number?.trim().toUpperCase();
            const isDupUtr = utrKey ? (utrFrequency.get(utrKey) ?? 0) > 1 : false;
            const isManualMode =
              p.verification_mode === "manual_confirmation" ||
              p.payment_method === "cash" ||
              p.payment_method === "manual_upi" ||
              p.payment_method === "manual_transfer" ||
              Boolean(p.verification_notes?.startsWith("[MANUAL"));
            const noteText = verifyNotes[p.id] ?? "";
            const rejectDisabled = busy || noteText.trim().length < 3;

            return (
              <div key={p.id} className="glass-panel rounded-2xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/10 pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-code text-base font-bold text-sky-300">
                      {r.registration_code}
                    </span>
                    <span className="text-xs uppercase text-slate-400">
                      {r.registration_type} • {formatINR(p.amount)}
                    </span>
                    {isManualMode && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-cyan-400/40 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-cyan-200">
                        <Banknote className="h-3 w-3" /> Manual Confirmation (
                        {p.payment_method.replace("_", " ")})
                      </span>
                    )}
                    {isDupUtr && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-semibold text-rose-300">
                        <AlertTriangle className="h-3 w-3" /> Duplicate UTR Alert
                      </span>
                    )}
                  </div>
                  <span className="rounded-full border border-sky-400/30 bg-sky-500/10 px-3 py-1 text-xs font-semibold uppercase text-sky-300">
                    {p.payment_status === "unpaid"
                      ? "Pending"
                      : p.payment_status.replace(/_/g, " ")}
                  </span>
                </div>

                <div className="mt-3 grid gap-2 text-xs text-slate-300 sm:grid-cols-2">
                  <div>
                    Participant / Squad:{" "}
                    <strong className="text-white">
                      {r.squad?.squad_name || r.player_name}
                    </strong>
                  </div>
                  <div>
                    UTR / Reference:{" "}
                    <strong className="font-mono-code text-white">
                      {p.utr_number || "Not submitted"}
                    </strong>
                  </div>
                  <div>
                    Submitted:{" "}
                    <strong className="text-slate-200">
                      {formatISTDateTime(p.submitted_at || p.created_at)}
                    </strong>
                  </div>
                  <div>
                    Verified At:{" "}
                    <strong className="text-slate-200">
                      {p.verified_at ? formatISTDateTime(p.verified_at) : "Not verified yet"}
                    </strong>
                  </div>
                </div>

                {(p.manual_confirmation_reason || p.verification_notes) && (
                  <p className="mt-2 rounded-xl border border-slate-200/10 bg-white/[0.02] px-3 py-2 text-xs text-slate-300">
                    Note: {p.manual_confirmation_reason || p.verification_notes}
                  </p>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {p.screenshot_path && (
                    <button
                      type="button"
                      onClick={() => onViewScreenshot(p.screenshot_path!)}
                      className="btn-silver inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold"
                    >
                      <Eye className="h-3.5 w-3.5 text-sky-400" /> View Screenshot
                    </button>
                  )}

                  <input
                    type="text"
                    value={noteText}
                    onChange={(e) =>
                      setVerifyNotes((prev) => ({ ...prev, [p.id]: e.target.value }))
                    }
                    placeholder="Verification note / required rejection reason"
                    className="input-esports flex-1 min-w-[200px] py-1.5 text-xs"
                  />

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void onVerifyAction({
                        paymentId: p.id,
                        action: "approve",
                        notes: noteText || undefined,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/30 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve Payment
                  </button>
                  <button
                    type="button"
                    disabled={rejectDisabled}
                    title={
                      rejectDisabled
                        ? "Enter a rejection reason in the note box first"
                        : "Reject payment"
                    }
                    onClick={() =>
                      void onVerifyAction({
                        paymentId: p.id,
                        action: "reject",
                        notes: noteText,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-400/40 bg-rose-500/20 px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/30 disabled:opacity-45"
                  >
                    <XCircle className="h-3.5 w-3.5" /> Reject Payment
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => openManualConfirm(p.id)}
                    className="inline-flex items-center gap-1 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/25"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" /> Mark as Paid Manually
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void onVerifyAction({
                        paymentId: p.id,
                        action: "mark_refunded",
                        notes: noteText || undefined,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-300/20 bg-white/5 px-3 py-2 text-xs text-slate-300"
                  >
                    Refunded
                  </button>
                </div>

                {/* Explicit Manual Payment Confirmation Drawer */}
                {manualOpenId === p.id && (
                  <div className="mt-4 space-y-3 rounded-xl border border-sky-400/35 bg-[#061224]/90 p-4 text-xs">
                    <p className="font-bold uppercase tracking-wider text-sky-300">
                      Manual Payment Confirmation (No Fake UTR Created)
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-slate-400">Payment Channel</label>
                        <select
                          value={manualMethod}
                          onChange={(e) =>
                            setManualMethod(e.target.value as ManualPaymentMethod)
                          }
                          className="input-esports text-xs"
                        >
                          <option value="manual_upi">Direct UPI / WhatsApp Verified</option>
                          <option value="cash">Verified Cash</option>
                          <option value="manual_transfer">Manual Bank Transfer</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-slate-400">
                          Confirmation Reason / Reference *
                        </label>
                        <input
                          type="text"
                          value={manualNote}
                          onChange={(e) => setManualNote(e.target.value)}
                          placeholder="Explain how payment of ₹ was confirmed"
                          className="input-esports text-xs"
                        />
                      </div>
                    </div>

                    <label className="flex cursor-pointer items-center gap-2.5 text-slate-200">
                      <input
                        type="checkbox"
                        checked={manualConfirmed}
                        onChange={(e) => setManualConfirmed(e.target.checked)}
                        className="h-4 w-4 accent-sky-400"
                      />
                      <span>
                        <strong>Confirm payment received</strong> ({formatINR(p.amount)} verified
                        outside website screenshot upload)
                      </span>
                    </label>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setManualOpenId(null)}
                        className="btn-silver rounded-xl px-3.5 py-2 text-xs"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={busy || !manualConfirmed || manualNote.trim().length < 4}
                        onClick={async () => {
                          await onVerifyAction({
                            paymentId: p.id,
                            action: "manual_paid",
                            notes: manualNote.trim(),
                            confirmedReceived: manualConfirmed,
                            manualMethod,
                          });
                          setManualOpenId(null);
                        }}
                        className="btn-frost rounded-xl px-4 py-2 text-xs uppercase disabled:opacity-45"
                      >
                        Confirm &amp; Mark Approved
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          {filteredPayments.length === 0 && (
            <div className="glass-panel rounded-2xl p-8 text-center text-sm text-slate-400">
              No payment records match your search.
            </div>
          )}
        </div>

        <div className="glass-panel h-fit rounded-2xl p-5 lg:col-span-4">
          <h3 className="font-display text-lg font-bold uppercase text-white">
            Payment Audit History
          </h3>
          <ul className="mt-4 max-h-[560px] space-y-2.5 overflow-y-auto text-xs">
            {paymentEvents.slice(0, 35).map((ev) => (
              <li
                key={ev.id}
                className="rounded-xl border border-slate-200/10 bg-white/[0.02] p-3"
              >
                <p className="font-semibold uppercase text-sky-300">
                  {ev.action.replace(/_/g, " ")}
                </p>
                <p className="mt-0.5 text-slate-300">
                  {ev.previous_status ?? "none"} → {ev.new_status}
                </p>
                {ev.notes && <p className="mt-1 text-slate-400">{ev.notes}</p>}
                <p className="mt-1 text-[10px] text-slate-500">
                  {formatISTDateTime(ev.created_at)}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
