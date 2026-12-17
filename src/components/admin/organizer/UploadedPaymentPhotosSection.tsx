"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ImageOff,
  Lock,
  Search,
  ZoomIn,
} from "lucide-react";
import { formatINR, formatISTDateTime } from "@/lib/utils";
import type { NormalizedRegistrationRow } from "./types";

interface UploadedPaymentPhotosSectionProps {
  rows: NormalizedRegistrationRow[];
}

export function UploadedPaymentPhotosSection({ rows }: UploadedPaymentPhotosSectionProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [onlyWithScreenshot, setOnlyWithScreenshot] = useState(false);
  const [page, setPage] = useState(1);
  const [signedUrls, setSignedUrls] = useState<Map<string, string>>(new Map());
  const [loadingPaths, setLoadingPaths] = useState<Set<string>>(new Set());
  const [failedPaths, setFailedPaths] = useState<Set<string>>(new Set());
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const pageSize = 12;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      const p = r.payment;
      if (onlyWithScreenshot && !p?.screenshot_path) return false;
      const pStatus = p?.payment_status ?? "unpaid";
      if (statusFilter !== "all" && pStatus !== statusFilter) return false;
      if (!q) return true;

      return (
        r.registration_code.toLowerCase().includes(q) ||
        r.player_name.toLowerCase().includes(q) ||
        r.free_fire_name.toLowerCase().includes(q) ||
        (r.squad?.squad_name.toLowerCase().includes(q) ?? false) ||
        (p?.utr_number?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [rows, search, statusFilter, onlyWithScreenshot]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  // Lazy-fetch short-lived signed URLs from private `payment-screenshots` bucket
  useEffect(() => {
    let active = true;
    const toFetch = pageItems
      .map((r) => r.payment?.screenshot_path)
      .filter(
        (path): path is string =>
          Boolean(path) && !signedUrls.has(path!) && !failedPaths.has(path!)
      );

    const unique = Array.from(new Set(toFetch));
    if (unique.length === 0) return;

    setLoadingPaths((prev) => {
      const next = new Set(prev);
      unique.forEach((p) => next.add(p));
      return next;
    });

    Promise.all(
      unique.map(async (path) => {
        try {
          const res = await fetch("/api/payments/screenshot", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ screenshot_path: path }),
          });
          if (!res.ok) return { path, url: null };
          const data = (await res.json()) as { signedUrl?: string };
          return { path, url: data.signedUrl || null };
        } catch {
          return { path, url: null };
        }
      })
    ).then((results) => {
      if (!active) return;
      setSignedUrls((prev) => {
        const next = new Map(prev);
        for (const r of results) {
          if (r.url) next.set(r.path, r.url);
        }
        return next;
      });
      setFailedPaths((prev) => {
        const next = new Set(prev);
        for (const r of results) {
          if (!r.url) next.add(r.path);
        }
        return next;
      });
      setLoadingPaths((prev) => {
        const next = new Set(prev);
        unique.forEach((p) => next.delete(p));
        return next;
      });
    });

    return () => {
      active = false;
    };
  }, [pageItems, signedUrls, failedPaths]);

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxIdx(null);
      if (e.key === "ArrowLeft") setLightboxIdx((i) => (i === null ? null : Math.max(0, i - 1)));
      if (e.key === "ArrowRight")
        setLightboxIdx((i) => (i === null ? null : Math.min(filtered.length - 1, i + 1)));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxIdx, filtered.length]);

  const activeRow = lightboxIdx !== null ? filtered[lightboxIdx] ?? null : null;
  const activeScreenshotPath = activeRow?.payment?.screenshot_path ?? null;
  const activeUrl = activeScreenshotPath ? signedUrls.get(activeScreenshotPath) ?? null : null;

  return (
    <div className="mt-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold uppercase text-metallic">
            UPLOADED PAYMENT PHOTOS
          </h2>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
            <Lock className="h-3.5 w-3.5 text-sky-400" />
            Private payment proof viewer (`payment-screenshots` bucket only, short-lived signed
            URLs).
          </p>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300/15 bg-white/[0.03] px-3.5 py-2 text-xs text-slate-200">
          <input
            type="checkbox"
            checked={onlyWithScreenshot}
            onChange={(e) => {
              setOnlyWithScreenshot(e.target.checked);
              setPage(1);
            }}
            className="h-3.5 w-3.5 accent-sky-400"
          />
          <span>Uploaded screenshots only</span>
        </label>
      </div>

      {/* Search & Status Filters */}
      <div className="glass-panel flex flex-wrap gap-3 rounded-2xl p-4">
        <div className="relative flex-1 min-w-[230px]">
          <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by Registration ID, Player, Squad, or UTR..."
            className="input-esports pl-10"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="input-esports w-auto min-w-[180px] text-xs"
        >
          <option value="all">All Payment Statuses</option>
          <option value="unpaid">Pending (Unpaid)</option>
          <option value="submitted">Submitted</option>
          <option value="under_verification">Under Verification</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      {pageItems.length === 0 ? (
        <div className="glass-panel rounded-2xl p-10 text-center text-sm text-slate-400">
          No payment records match your filter.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {pageItems.map((r, idx) => {
            const p = r.payment;
            const globalIndex = (safePage - 1) * pageSize + idx;
            const shotPath = p?.screenshot_path ?? null;
            const shotUrl = shotPath ? signedUrls.get(shotPath) ?? null : null;
            const isLoading = shotPath ? loadingPaths.has(shotPath) : false;
            const payStatus = p?.payment_status ?? "unpaid";

            return (
              <div
                key={r.id}
                className="glass-panel glass-panel-hover flex flex-col overflow-hidden rounded-2xl"
              >
                <button
                  type="button"
                  onClick={() => setLightboxIdx(globalIndex)}
                  className="group relative flex h-52 w-full items-center justify-center bg-black/60"
                >
                  {shotUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={shotUrl}
                      alt={`Payment proof for ${r.registration_code}`}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-2 px-4 text-center">
                      <ImageOff className="h-8 w-8 text-slate-500" />
                      <span className="text-xs text-slate-400">
                        {!shotPath
                          ? "No screenshot uploaded"
                          : isLoading
                            ? "Loading signed screenshot..."
                            : "Screenshot unavailable"}
                      </span>
                    </div>
                  )}
                  <span className="absolute right-2.5 top-2.5 rounded-lg bg-black/75 p-1.5 text-sky-300 opacity-0 transition group-hover:opacity-100">
                    <ZoomIn className="h-4 w-4" />
                  </span>
                </button>

                <div className="flex flex-1 flex-col justify-between p-4 text-xs">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-code font-bold text-sky-300">
                        {r.registration_code}
                      </span>
                      <span className="rounded-full border border-sky-400/30 bg-sky-500/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-sky-200">
                        {payStatus === "unpaid" ? "Pending" : payStatus.replace(/_/g, " ")}
                      </span>
                    </div>
                    <h3 className="mt-1 truncate text-sm font-semibold text-white">
                      {r.squad?.squad_name || r.player_name}
                    </h3>
                    <p className="mt-0.5 uppercase text-[11px] text-slate-400">
                      {r.registration_type} • {formatINR(p?.amount ?? r.amount)}
                    </p>
                    <p className="mt-1 font-mono-code text-[11px] text-slate-300">
                      UTR: {p?.utr_number || "Not submitted"}
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-500">
                      Submitted:{" "}
                      {formatISTDateTime(p?.submitted_at || p?.updated_at || r.created_at)}
                    </p>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-slate-200/10 pt-2.5">
                    <button
                      type="button"
                      onClick={() => setLightboxIdx(globalIndex)}
                      className="font-semibold text-sky-300 hover:underline"
                    >
                      Open Lightbox
                    </button>
                    {shotPath && (
                      <a
                        href={`/api/payments/screenshot?path=${encodeURIComponent(
                          shotPath
                        )}&mode=download&name=${encodeURIComponent(
                          `${r.registration_code}-payment-proof`
                        )}`}
                        className="inline-flex items-center gap-1 font-semibold text-emerald-300 hover:underline"
                      >
                        <Download className="h-3.5 w-3.5" /> Download
                      </a>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-end gap-3 text-xs text-slate-400">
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
      )}

      {/* Full-Size Lightbox */}
      {activeRow && lightboxIdx !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          onClick={() => setLightboxIdx(null)}
        >
          <div
            className="glass-panel w-full max-w-2xl rounded-2xl p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-mono-code text-xs font-bold text-sky-300">
                  {activeRow.registration_code} •{" "}
                  {formatINR(activeRow.payment?.amount ?? activeRow.amount)}
                </span>
                <h3 className="font-display text-xl font-bold uppercase text-white">
                  {activeRow.squad?.squad_name || activeRow.player_name}
                </h3>
                <p className="font-mono-code text-xs text-slate-400">
                  UTR: {activeRow.payment?.utr_number || "Not submitted"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxIdx(null)}
                className="btn-silver rounded-xl px-3 py-1.5 text-xs"
              >
                Close
              </button>
            </div>

            <div className="flex min-h-[280px] items-center justify-center rounded-xl border border-slate-200/10 bg-black/65 p-4">
              {activeUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={activeUrl}
                  alt={`Payment screenshot ${activeRow.registration_code}`}
                  className="max-h-[60vh] rounded-xl object-contain"
                />
              ) : (
                <div className="text-center text-xs text-slate-400">
                  <ImageOff className="mx-auto mb-2 h-9 w-9 text-slate-500" />
                  {activeScreenshotPath
                    ? "Signed screenshot preview unavailable."
                    : "No payment screenshot uploaded for this registration."}
                </div>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={lightboxIdx <= 0}
                  onClick={() => setLightboxIdx((i) => (i === null ? null : Math.max(0, i - 1)))}
                  className="btn-silver inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" /> Previous
                </button>
                <button
                  type="button"
                  disabled={lightboxIdx >= filtered.length - 1}
                  onClick={() =>
                    setLightboxIdx((i) =>
                      i === null ? null : Math.min(filtered.length - 1, i + 1)
                    )
                  }
                  className="btn-silver inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs disabled:opacity-40"
                >
                  Next <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              {activeScreenshotPath && (
                <a
                  href={`/api/payments/screenshot?path=${encodeURIComponent(
                    activeScreenshotPath
                  )}&mode=download&name=${encodeURIComponent(
                    `${activeRow.registration_code}-payment-proof`
                  )}`}
                  className="btn-frost inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs uppercase"
                >
                  <Download className="h-4 w-4" /> Download Screenshot
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
