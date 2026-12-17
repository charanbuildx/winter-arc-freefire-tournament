"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  Gamepad2,
  Layout,
  Megaphone,
  QrCode,
  Search,
  Settings,
  Shield,
  Trophy,
  Users,
  Wallet,
  XCircle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { SignOutButton } from "@/components/ui/SignOutButton";
import { DirectVisualEditor } from "@/components/admin/DirectVisualEditor";
import { calculateRevenueStats } from "@/lib/revenue";
import { computeSlotAvailability } from "@/lib/slots";
import { notifySlotChange } from "@/hooks/useLiveSlots";
import { formatINR, formatISTDateTime } from "@/lib/utils";
import type {
  Announcement,
  ContactInfo,
  FaqItem,
  Match,
  MatchResult,
  Payment,
  PaymentEvent,
  Registration,
  Squad,
  SquadMember,
  Tournament,
  TournamentVisualOverrides,
  UpiConfig,
  UserRole,
  VisualSectionsConfig,
} from "@/types/database";

export interface AdminRegistrationRow extends Registration {
  payments: Payment | Payment[] | null;
  squads:
    | (Squad & { squad_members: SquadMember[] })
    | (Squad & { squad_members: SquadMember[] })[]
    | null;
}

interface OrganizerDashboardClientProps {
  userRole: UserRole;
  tournament: Tournament;
  registrations: AdminRegistrationRow[];
  paymentEvents: PaymentEvent[];
  announcements: Announcement[];
  matches: Match[];
  matchResults: MatchResult[];
  upiConfig: UpiConfig;
  contactInfo: ContactInfo;
  faqItems: FaqItem[];
  visualSections: VisualSectionsConfig;
  tournamentVisuals: TournamentVisualOverrides;
}

type TabKey = "overview" | "registrations" | "payments" | "settings" | "visual" | "matches";

export function OrganizerDashboardClient({
  userRole,
  tournament,
  registrations,
  paymentEvents,
  announcements,
  matches,
  matchResults,
  upiConfig,
  contactInfo,
  faqItems,
  visualSections,
  tournamentVisuals,
}: OrganizerDashboardClientProps) {
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>("overview");
  const [search, setSearch] = useState("");
  const [paySearch, setPaySearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "individual" | "squad">("all");
  const [payFilter, setPayFilter] = useState<string>("all");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Screenshot & Edit Registration modals
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [verifyNotes, setVerifyNotes] = useState<Record<string, string>>({});
  const [editingReg, setEditingReg] = useState<{
    id: string;
    registration_code: string;
    player_name: string;
    free_fire_name: string;
    phone: string;
    email: string;
    registration_status: Registration["registration_status"];
  } | null>(null);

  // Tournament & UPI edit state
  const [tourForm, setTourForm] = useState({
    title: tournament.title,
    organizer_brand: tournament.organizer_brand ?? "IQOOXLUCKY",
    description: tournament.description,
    tournament_date: tournament.tournament_date,
    registration_opens_at: tournament.registration_opens_at
      ? tournament.registration_opens_at.slice(0, 16)
      : "",
    start_time: tournament.start_time ?? "",
    registration_deadline: tournament.registration_deadline
      ? tournament.registration_deadline.slice(0, 16)
      : "",
    individual_fee: tournament.individual_fee,
    squad_fee: tournament.squad_fee,
    squad_size: tournament.squad_size,
    solo_slot_limit: tournament.solo_slot_limit ?? 12,
    squad_slot_limit: tournament.squad_slot_limit ?? 12,
    registration_limit: tournament.registration_limit ? String(tournament.registration_limit) : "",
    prize_pool: tournament.prize_pool ?? "",
    status: tournament.status,
    rulesText: (tournament.rules ?? []).join("\n"),
    mode: tournament.match_info?.mode ?? "",
    maps: tournament.match_info?.maps ?? "",
    scoring_system: tournament.match_info?.scoring_system ?? "",
    check_in_window: tournament.match_info?.check_in_window ?? "",
  });

  const [upiForm, setUpiForm] = useState<UpiConfig>(upiConfig);
  const [contactForm, setContactForm] = useState<ContactInfo>(contactInfo);
  const [faqText, setFaqText] = useState(JSON.stringify(faqItems, null, 2));

  // Announcements & Matches state
  const [annTitle, setAnnTitle] = useState("");
  const [annMsg, setAnnMsg] = useState("");

  const [newMatch, setNewMatch] = useState({
    match_name: "",
    match_date: "",
    room_id: "",
    room_password: "",
  });

  const [resultForm, setResultForm] = useState({
    match_id: matches[0]?.id ?? "",
    registration_id: "",
    placement: 1,
    kills: 0,
    points: 12,
    is_approved: true,
  });

  const normalizedRows = useMemo(() => {
    return registrations.map((r) => {
      const payment = Array.isArray(r.payments) ? r.payments[0] ?? null : r.payments;
      const squad = Array.isArray(r.squads) ? r.squads[0] ?? null : r.squads;
      return { ...r, payment, squad };
    });
  }, [registrations]);

  const stats = useMemo(
    () =>
      calculateRevenueStats(
        normalizedRows.map((r) => ({
          registration_type: r.registration_type,
          registration_status: r.registration_status,
          amount: r.amount,
          payment_status: r.payment?.payment_status ?? "unpaid",
        })),
        tournament.squad_size,
        { individual: tournament.individual_fee, squad: tournament.squad_fee }
      ),
    [normalizedRows, tournament.individual_fee, tournament.squad_fee, tournament.squad_size]
  );

  const slotBreakdown = useMemo(
    () =>
      computeSlotAvailability(
        normalizedRows.map((r) => ({
          registration_type: r.registration_type,
          registration_status: r.registration_status,
          reservation_expires_at: r.reservation_expires_at ?? null,
        })),
        {
          soloLimit: tournament.solo_slot_limit ?? 12,
          squadLimit: tournament.squad_slot_limit ?? 12,
        }
      ),
    [normalizedRows, tournament.solo_slot_limit, tournament.squad_slot_limit]
  );

  const pendingRevenue = Math.max(0, stats.totalExpectedRevenue - stats.totalCollectedRevenue);

  // Detect duplicate UTR strings across active payments
  const utrFrequency = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of normalizedRows) {
      const u = r.payment?.utr_number?.trim().toUpperCase();
      if (u) map.set(u, (map.get(u) ?? 0) + 1);
    }
    return map;
  }, [normalizedRows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return normalizedRows.filter((r) => {
      if (typeFilter !== "all" && r.registration_type !== typeFilter) return false;
      const pStatus = r.payment?.payment_status ?? "unpaid";
      if (payFilter !== "all" && pStatus !== payFilter) return false;
      if (!q) return true;
      const squadMatch = r.squad?.squad_name.toLowerCase().includes(q);
      const memberUidMatch = r.squad?.squad_members?.some((m) =>
        m.free_fire_uid.toLowerCase().includes(q)
      );
      return (
        r.registration_code.toLowerCase().includes(q) ||
        r.player_name.toLowerCase().includes(q) ||
        r.free_fire_name.toLowerCase().includes(q) ||
        r.player_uid.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        Boolean(squadMatch) ||
        Boolean(memberUidMatch)
      );
    });
  }, [normalizedRows, search, typeFilter, payFilter]);

  const filteredPayments = useMemo(() => {
    const q = paySearch.trim().toLowerCase();
    if (!q) return normalizedRows;
    return normalizedRows.filter(
      (r) =>
        r.registration_code.toLowerCase().includes(q) ||
        r.player_name.toLowerCase().includes(q) ||
        (r.squad?.squad_name.toLowerCase().includes(q) ?? false) ||
        (r.payment?.utr_number?.toLowerCase().includes(q) ?? false)
    );
  }, [normalizedRows, paySearch]);

  async function viewScreenshot(path: string) {
    setErrorMsg(null);
    const res = await fetch("/api/payments/screenshot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ screenshot_path: path }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Could not load screenshot");
      return;
    }
    setPreviewUrl(data.signedUrl);
  }

  async function handleVerifyPayment(
    paymentId: string,
    action: "approve" | "reject" | "mark_under_verification" | "mark_refunded"
  ) {
    setBusy(true);
    setErrorMsg(null);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/admin/organizer/payments/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          payment_id: paymentId,
          action,
          notes: verifyNotes[paymentId] || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Verification failed");
      setStatusMessage(data.message);
      notifySlotChange();
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Payment verification failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveEditedRegistration(e: React.FormEvent) {
    e.preventDefault();
    if (!editingReg) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/admin/organizer/registrations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          registration_id: editingReg.id,
          player_name: editingReg.player_name,
          free_fire_name: editingReg.free_fire_name,
          phone: editingReg.phone,
          email: editingReg.email,
          registration_status: editingReg.registration_status,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      setStatusMessage(`Updated ${editingReg.registration_code}.`);
      setEditingReg(null);
      notifySlotChange();
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleCancelRegistration(regId: string) {
    if (!confirm("Cancel this registration and release its Free Fire UID(s)?")) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/organizer/registrations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ registration_id: regId, registration_status: "cancelled" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Cancel failed");
      setStatusMessage("Registration cancelled and UIDs released.");
      notifySlotChange();
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleQrUpload(file: File) {
    const supabase = createClient();
    if (!supabase) {
      setErrorMsg("Supabase client not configured");
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "png";
      const filePath = `upi-qr/qr-${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from("site-assets")
        .upload(filePath, file, { upsert: true });
      if (error) throw error;
      const { data } = supabase.storage.from("site-assets").getPublicUrl(filePath);
      setUpiForm((prev) => ({ ...prev, upi_qr_url: data.publicUrl }));
      setStatusMessage("UPI QR uploaded! Click 'Save Tournament & UPI Settings' to publish.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "QR upload failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setStatusMessage(null);
    try {
      let parsedFaq: FaqItem[] = [];
      try {
        parsedFaq = JSON.parse(faqText || "[]");
      } catch {
        throw new Error("FAQ JSON is invalid. Please fix syntax before saving.");
      }

      const res = await fetch("/api/admin/organizer/tournament", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tournament_id: tournament.id,
          tournament: {
            title: tourForm.title,
            organizer_brand: tourForm.organizer_brand,
            description: tourForm.description,
            tournament_date: tourForm.tournament_date,
            registration_opens_at: tourForm.registration_opens_at
              ? new Date(tourForm.registration_opens_at).toISOString()
              : null,
            start_time: tourForm.start_time || null,
            registration_deadline: tourForm.registration_deadline
              ? new Date(tourForm.registration_deadline).toISOString()
              : null,
            individual_fee: Number(tourForm.individual_fee),
            squad_fee: Number(tourForm.squad_fee),
            squad_size: Number(tourForm.squad_size),
            solo_slot_limit: Math.max(1, Number(tourForm.solo_slot_limit || 12)),
            squad_slot_limit: Math.max(1, Number(tourForm.squad_slot_limit || 12)),
            registration_limit: tourForm.registration_limit
              ? Number(tourForm.registration_limit)
              : null,
            prize_pool: tourForm.prize_pool || null,
            status: tourForm.status,
            rules: tourForm.rulesText
              .split("\n")
              .map((l) => l.trim())
              .filter(Boolean),
            match_info: {
              mode: tourForm.mode,
              maps: tourForm.maps,
              scoring_system: tourForm.scoring_system,
              check_in_window: tourForm.check_in_window,
            },
          },
          settings: {
            upi_config: upiForm,
            contact_info: contactForm,
            faq_items: parsedFaq,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      setStatusMessage("Tournament, UPI QR, Contact, and FAQ settings saved to Supabase.");
      notifySlotChange();
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setBusy(false);
    }
  }

  async function handlePublishAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/admin/organizer/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tournament_id: tournament.id,
          title: annTitle,
          message: annMsg,
        }),
      });
      if (!res.ok) throw new Error("Failed to publish announcement");
      setAnnTitle("");
      setAnnMsg("");
      setStatusMessage("Announcement published and players notified.");
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Error");
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateMatch(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/admin/organizer/matches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tournament_id: tournament.id,
          match_name: newMatch.match_name,
          match_date: newMatch.match_date ? new Date(newMatch.match_date).toISOString() : null,
          room_id: newMatch.room_id || null,
          room_password: newMatch.room_password || null,
        }),
      });
      if (!res.ok) throw new Error("Failed to create match");
      setNewMatch({ match_name: "", match_date: "", room_id: "", room_password: "" });
      setStatusMessage("Match created.");
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Error");
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleMatchPublish(match: Match) {
    setBusy(true);
    try {
      await fetch("/api/admin/organizer/matches", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: match.id,
          results_published: !match.results_published,
          status: !match.results_published ? "completed" : match.status,
        }),
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveResult(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/admin/organizer/results", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...resultForm,
          placement: Number(resultForm.placement),
          kills: Number(resultForm.kills),
          points: Number(resultForm.points),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save result");
      setStatusMessage("Match result saved.");
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/10 pb-6">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.22em] text-sky-400">
            <Shield className="h-3.5 w-3.5" /> {tournament.organizer_brand || "IQOOXLUCKY"} Operations
          </span>
          <h1 className="mt-1 font-display text-3xl font-bold uppercase text-metallic sm:text-4xl">
            ORGANIZER ADMIN DASHBOARD
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {userRole === "super_admin" && (
            <Link href="/admin/super" className="btn-frost rounded-xl px-4 py-2 text-xs uppercase">
              Developer Super Admin
            </Link>
          )}
          <a
            href="/api/admin/organizer/export?format=csv"
            className="btn-silver inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
          >
            <Download className="h-3.5 w-3.5 text-sky-400" /> CSV
          </a>
          <a
            href="/api/admin/organizer/export?format=xlsx"
            className="btn-silver inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" /> Excel
          </a>
          <SignOutButton />
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="mt-6 flex flex-wrap gap-2">
        {[
          { key: "overview", label: "Overview & Revenue", icon: Wallet },
          { key: "registrations", label: "Registrations & Squads", icon: Users },
          { key: "payments", label: "Payment Verification", icon: QrCode },
          { key: "settings", label: "Tournament & UPI Config", icon: Settings },
          { key: "visual", label: "Visual Editor", icon: Layout },
          { key: "matches", label: "Matches & Leaderboard", icon: Trophy },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key as TabKey)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold uppercase tracking-wider transition ${
              tab === item.key
                ? "border border-sky-400/40 bg-sky-500/20 text-sky-200"
                : "border border-slate-200/10 bg-white/[0.03] text-slate-400 hover:text-white"
            }`}
          >
            <item.icon className="h-4 w-4" />
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {statusMessage && (
        <div className="mt-4 rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
          {statusMessage}
        </div>
      )}
      {errorMsg && (
        <div className="mt-4 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* TAB 1: OVERVIEW & REVENUE */}
      {tab === "overview" && (
        <div className="mt-6 space-y-6">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="glass-panel rounded-2xl border-sky-400/25 p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-sky-300">
                    Solo Slots (Max {slotBreakdown.solo.limit})
                  </p>
                  <p className="mt-1 font-mono-code text-2xl font-bold text-white">
                    {slotBreakdown.solo.soldOut
                      ? `SOLD OUT (${slotBreakdown.solo.occupied}/${slotBreakdown.solo.limit})`
                      : `${slotBreakdown.solo.available} Available (${slotBreakdown.solo.occupied} Occupied)`}
                  </p>
                </div>
                <span className="font-mono-code text-sm font-bold text-sky-200">
                  {slotBreakdown.solo.percentUsed}%
                </span>
              </div>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className={`h-full rounded-full ${
                    slotBreakdown.solo.soldOut ? "bg-rose-500" : "bg-sky-400"
                  }`}
                  style={{ width: `${slotBreakdown.solo.percentUsed}%` }}
                />
              </div>
            </div>

            <div className="glass-panel rounded-2xl border-sky-400/25 p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-sky-300">
                    Squad Slots (Max {slotBreakdown.squad.limit})
                  </p>
                  <p className="mt-1 font-mono-code text-2xl font-bold text-white">
                    {slotBreakdown.squad.soldOut
                      ? `SOLD OUT (${slotBreakdown.squad.occupied}/${slotBreakdown.squad.limit})`
                      : `${slotBreakdown.squad.available} Available (${slotBreakdown.squad.occupied} Occupied)`}
                  </p>
                </div>
                <span className="font-mono-code text-sm font-bold text-sky-200">
                  {slotBreakdown.squad.percentUsed}%
                </span>
              </div>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className={`h-full rounded-full ${
                    slotBreakdown.squad.soldOut ? "bg-rose-500" : "bg-sky-400"
                  }`}
                  style={{ width: `${slotBreakdown.squad.percentUsed}%` }}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            {[
              { label: "Total Registrations", value: stats.totalRegistrations },
              { label: "Solo Occupied / Max", value: `${slotBreakdown.solo.occupied} / ${slotBreakdown.solo.limit}` },
              { label: "Squad Occupied / Max", value: `${slotBreakdown.squad.occupied} / ${slotBreakdown.squad.limit}` },
              { label: "Total Players", value: stats.totalRegisteredPlayers },
              { label: "Approved Registrations", value: slotBreakdown.approvedCount },
              { label: "Pending Payment Regs", value: slotBreakdown.pendingCount },
              { label: "Rejected Registrations", value: slotBreakdown.rejectedCount },
              { label: "Cancelled Registrations", value: slotBreakdown.expiredOrCancelledCount },
              { label: "Expected Revenue", value: formatINR(stats.totalExpectedRevenue) },
              { label: "Pending Revenue", value: formatINR(pendingRevenue) },
            ].map((card) => (
              <div key={card.label} className="glass-panel rounded-2xl p-5">
                <p className="text-xs uppercase tracking-wider text-slate-400">{card.label}</p>
                <p className="mt-2 font-mono-code text-2xl font-bold text-white">
                  {card.value}
                </p>
              </div>
            ))}
          </div>

          <div className="glass-panel rounded-2xl border-sky-400/30 p-6">
            <h2 className="font-display text-2xl font-bold uppercase text-metallic">
              Verified Revenue Breakdown (Approved Only)
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Pending, submitted, under verification, rejected, and refunded payments never count
              toward verified revenue.
            </p>
            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200/10 bg-white/[0.03] p-4">
                <span className="text-xs text-slate-400">
                  Individual Revenue (Approved × ₹{tournament.individual_fee})
                </span>
                <p className="mt-1 font-mono-code text-2xl font-bold text-white">
                  {formatINR(stats.individualRevenue)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200/10 bg-white/[0.03] p-4">
                <span className="text-xs text-slate-400">
                  Squad Revenue (Approved × ₹{tournament.squad_fee})
                </span>
                <p className="mt-1 font-mono-code text-2xl font-bold text-white">
                  {formatINR(stats.squadRevenue)}
                </p>
              </div>
              <div className="rounded-xl border border-sky-400/35 bg-sky-500/15 p-4">
                <span className="text-xs font-semibold uppercase text-sky-300">
                  Verified Collected Revenue
                </span>
                <p className="mt-1 font-mono-code text-3xl font-bold text-white">
                  {formatINR(stats.totalCollectedRevenue)}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: REGISTRATIONS */}
      {tab === "registrations" && (
        <div className="mt-6 space-y-4">
          <div className="glass-panel flex flex-wrap gap-3 rounded-2xl p-4">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search player, UID, phone, email, or WA-2026-..."
                className="input-esports pl-10"
              />
            </div>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as "all" | "individual" | "squad")}
              className="input-esports w-auto min-w-[150px]"
            >
              <option value="all">All Types</option>
              <option value="individual">Individual</option>
              <option value="squad">Squad</option>
            </select>
            <select
              value={payFilter}
              onChange={(e) => setPayFilter(e.target.value)}
              className="input-esports w-auto min-w-[170px]"
            >
              <option value="all">All Payment Statuses</option>
              <option value="unpaid">Pending (Unpaid)</option>
              <option value="submitted">Submitted</option>
              <option value="under_verification">Under Verification</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="refunded">Refunded</option>
            </select>
          </div>

          <div className="glass-panel overflow-hidden rounded-2xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="border-b border-slate-200/10 bg-white/[0.03] text-xs uppercase text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Reg ID</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Player / Squad</th>
                    <th className="px-4 py-3">UID(s)</th>
                    <th className="px-4 py-3">Contact</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/10">
                  {filteredRows.map((r) => (
                    <tr key={r.id} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-3 font-mono-code font-semibold text-sky-300">
                        {r.registration_code}
                      </td>
                      <td className="px-4 py-3 uppercase text-xs text-slate-300">
                        {r.registration_type}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-white">
                          {r.squad?.squad_name || r.player_name}
                        </p>
                        <p className="text-xs text-slate-400">IGN: {r.free_fire_name}</p>
                      </td>
                      <td className="px-4 py-3 font-mono-code text-xs text-slate-300">
                        <div>{r.player_uid}</div>
                        {r.squad?.squad_members && r.squad.squad_members.length > 1 && (
                          <div className="text-[10px] text-slate-400">
                            +{r.squad.squad_members.length - 1} squadmates
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-400">
                        <div>{r.phone}</div>
                        <div>{r.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full border border-sky-400/30 bg-sky-500/10 px-2.5 py-0.5 text-xs uppercase text-sky-300">
                          {r.registration_status.replace("_", " ")}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right space-x-3">
                        <button
                          type="button"
                          onClick={() =>
                            setEditingReg({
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
                          <Edit3 className="h-3.5 w-3.5" /> Edit
                        </button>
                        {r.registration_status !== "cancelled" && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleCancelRegistration(r.id)}
                            className="text-xs text-rose-400 hover:underline"
                          >
                            Cancel
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {filteredRows.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                        No registrations match your filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PAYMENTS */}
      {tab === "payments" && (
        <div className="mt-6 space-y-4">
          <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={paySearch}
                onChange={(e) => setPaySearch(e.target.value)}
                placeholder="Search payment by Registration ID, UTR number, or Player/Squad..."
                className="input-esports pl-10"
              />
            </div>
            <div className="text-xs text-slate-300">
              Verified: <strong className="text-emerald-300">{formatINR(stats.totalCollectedRevenue)}</strong> • Pending:{" "}
              <strong className="text-amber-300">{formatINR(pendingRevenue)}</strong>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-8">
              {filteredPayments.map((r) => {
                const p = r.payment;
                if (!p) return null;
                const utrKey = p.utr_number?.trim().toUpperCase();
                const isDupUtr = utrKey ? (utrFrequency.get(utrKey) ?? 0) > 1 : false;

                return (
                  <div key={p.id} className="glass-panel rounded-2xl p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/10 pb-3">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-code text-base font-bold text-sky-300">
                          {r.registration_code}
                        </span>
                        <span className="text-xs uppercase text-slate-400">
                          {r.registration_type} • {formatINR(p.amount)}
                        </span>
                        {isDupUtr && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-semibold text-rose-300">
                            <AlertTriangle className="h-3 w-3" /> Duplicate UTR Alert
                          </span>
                        )}
                      </div>
                      <span className="rounded-full border border-sky-400/30 bg-sky-500/10 px-3 py-1 text-xs font-semibold uppercase text-sky-300">
                        {p.payment_status === "unpaid"
                          ? "Pending"
                          : p.payment_status.replace("_", " ")}
                      </span>
                    </div>

                    <div className="mt-3 grid gap-2 text-xs text-slate-300 sm:grid-cols-2">
                      <div>
                        Player / Squad:{" "}
                        <strong className="text-white">
                          {r.squad?.squad_name || r.player_name}
                        </strong>
                      </div>
                      <div>
                        UTR:{" "}
                        <strong className="font-mono-code text-white">
                          {p.utr_number || "Not submitted"}
                        </strong>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      {p.screenshot_path && (
                        <button
                          type="button"
                          onClick={() => viewScreenshot(p.screenshot_path!)}
                          className="btn-silver inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold"
                        >
                          <Eye className="h-3.5 w-3.5 text-sky-400" /> View Screenshot
                        </button>
                      )}

                      <input
                        type="text"
                        value={verifyNotes[p.id] ?? ""}
                        onChange={(e) =>
                          setVerifyNotes((prev) => ({ ...prev, [p.id]: e.target.value }))
                        }
                        placeholder="Verification note / rejection reason"
                        className="input-esports flex-1 min-w-[180px] py-1.5 text-xs"
                      />

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleVerifyPayment(p.id, "approve")}
                        className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/30"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleVerifyPayment(p.id, "reject")}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-400/40 bg-rose-500/20 px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/30"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Reject
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleVerifyPayment(p.id, "mark_refunded")}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-300/20 bg-white/5 px-3 py-2 text-xs text-slate-300"
                      >
                        Refunded
                      </button>
                    </div>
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
              <ul className="mt-4 max-h-[520px] space-y-2.5 overflow-y-auto text-xs">
                {paymentEvents.slice(0, 30).map((ev) => (
                  <li
                    key={ev.id}
                    className="rounded-xl border border-slate-200/10 bg-white/[0.02] p-3"
                  >
                    <p className="font-semibold uppercase text-sky-300">{ev.action}</p>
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
      )}

      {/* TAB 4: TOURNAMENT & UPI SETTINGS */}
      {tab === "settings" && (
        <form onSubmit={handleSaveConfig} className="mt-6 space-y-6">
          <div className="glass-panel rounded-2xl p-6">
            <h2 className="font-display text-2xl font-bold uppercase text-metallic">
              Tournament Configuration
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-slate-400">Tournament Title</label>
                <input
                  type="text"
                  value={tourForm.title}
                  onChange={(e) => setTourForm({ ...tourForm, title: e.target.value })}
                  className="input-esports"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Organizer Brand</label>
                <input
                  type="text"
                  value={tourForm.organizer_brand}
                  onChange={(e) =>
                    setTourForm({ ...tourForm, organizer_brand: e.target.value })
                  }
                  className="input-esports"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs text-slate-400">Description</label>
                <textarea
                  rows={3}
                  value={tourForm.description}
                  onChange={(e) => setTourForm({ ...tourForm, description: e.target.value })}
                  className="input-esports"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Tournament Date</label>
                <input
                  type="date"
                  value={tourForm.tournament_date}
                  onChange={(e) => setTourForm({ ...tourForm, tournament_date: e.target.value })}
                  className="input-esports"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Start Time (IST)</label>
                <input
                  type="text"
                  value={tourForm.start_time}
                  onChange={(e) => setTourForm({ ...tourForm, start_time: e.target.value })}
                  placeholder="e.g. 18:30 IST"
                  className="input-esports"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  Registration Opening Date & Time
                </label>
                <input
                  type="datetime-local"
                  value={tourForm.registration_opens_at}
                  onChange={(e) =>
                    setTourForm({ ...tourForm, registration_opens_at: e.target.value })
                  }
                  className="input-esports"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  Registration Closing Deadline
                </label>
                <input
                  type="datetime-local"
                  value={tourForm.registration_deadline}
                  onChange={(e) =>
                    setTourForm({ ...tourForm, registration_deadline: e.target.value })
                  }
                  className="input-esports"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Status</label>
                <select
                  value={tourForm.status}
                  onChange={(e) =>
                    setTourForm({ ...tourForm, status: e.target.value as Tournament["status"] })
                  }
                  className="input-esports"
                >
                  <option value="upcoming">Upcoming</option>
                  <option value="registration_open">Registration Open</option>
                  <option value="registration_closed">Registration Closed</option>
                  <option value="live">Live</option>
                  <option value="completed">Completed</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Prize Pool</label>
                <input
                  type="text"
                  value={tourForm.prize_pool}
                  onChange={(e) => setTourForm({ ...tourForm, prize_pool: e.target.value })}
                  placeholder="₹1,000"
                  className="input-esports"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Individual Fee (₹)</label>
                <input
                  type="number"
                  value={tourForm.individual_fee}
                  onChange={(e) =>
                    setTourForm({ ...tourForm, individual_fee: Number(e.target.value) })
                  }
                  className="input-esports"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Squad Fee (₹)</label>
                <input
                  type="number"
                  value={tourForm.squad_fee}
                  onChange={(e) =>
                    setTourForm({ ...tourForm, squad_fee: Number(e.target.value) })
                  }
                  className="input-esports"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  Max Solo Slots
                </label>
                <input
                  type="number"
                  min={1}
                  value={tourForm.solo_slot_limit}
                  onChange={(e) =>
                    setTourForm({ ...tourForm, solo_slot_limit: Number(e.target.value) })
                  }
                  className="input-esports"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  Max Squad Slots
                </label>
                <input
                  type="number"
                  min={1}
                  value={tourForm.squad_slot_limit}
                  onChange={(e) =>
                    setTourForm({ ...tourForm, squad_slot_limit: Number(e.target.value) })
                  }
                  className="input-esports"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  Legacy Combined Limit (Optional)
                </label>
                <input
                  type="number"
                  value={tourForm.registration_limit}
                  onChange={(e) =>
                    setTourForm({ ...tourForm, registration_limit: e.target.value })
                  }
                  placeholder="Optional"
                  className="input-esports"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Tournament Mode</label>
                <input
                  type="text"
                  value={tourForm.mode}
                  onChange={(e) => setTourForm({ ...tourForm, mode: e.target.value })}
                  className="input-esports"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Maps</label>
                <input
                  type="text"
                  value={tourForm.maps}
                  onChange={(e) => setTourForm({ ...tourForm, maps: e.target.value })}
                  className="input-esports"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Scoring System</label>
                <input
                  type="text"
                  value={tourForm.scoring_system}
                  onChange={(e) => setTourForm({ ...tourForm, scoring_system: e.target.value })}
                  className="input-esports"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs text-slate-400">
                  Tournament Rules (one rule per line)
                </label>
                <textarea
                  rows={6}
                  value={tourForm.rulesText}
                  onChange={(e) => setTourForm({ ...tourForm, rulesText: e.target.value })}
                  className="input-esports"
                />
              </div>
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-6">
            <h2 className="font-display text-2xl font-bold uppercase text-metallic">
              UPI QR Payment Settings
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-slate-400">UPI ID</label>
                <input
                  type="text"
                  value={upiForm.upi_id}
                  onChange={(e) => setUpiForm({ ...upiForm, upi_id: e.target.value })}
                  placeholder="organizer@upi"
                  className="input-esports font-mono-code"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Payee Name</label>
                <input
                  type="text"
                  value={upiForm.payee_name}
                  onChange={(e) => setUpiForm({ ...upiForm, payee_name: e.target.value })}
                  className="input-esports"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs text-slate-400">
                  Upload / Replace Custom UPI QR Image (Optional — Dynamic QR also generates from
                  UPI ID)
                </label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleQrUpload(f);
                  }}
                  className="input-esports text-xs"
                />
                {upiForm.upi_qr_url && (
                  <p className="mt-1 truncate text-xs text-sky-400">
                    Current QR: {upiForm.upi_qr_url}
                  </p>
                )}
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs text-slate-400">Payment Instructions</label>
                <textarea
                  rows={2}
                  value={upiForm.instructions}
                  onChange={(e) => setUpiForm({ ...upiForm, instructions: e.target.value })}
                  className="input-esports"
                />
              </div>
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-6">
            <h2 className="font-display text-2xl font-bold uppercase text-metallic">
              Contact, Social Links & FAQ
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <input
                type="text"
                value={contactForm.support_email}
                onChange={(e) =>
                  setContactForm({ ...contactForm, support_email: e.target.value })
                }
                placeholder="Support Email"
                className="input-esports"
              />
              <input
                type="text"
                value={contactForm.support_phone}
                onChange={(e) =>
                  setContactForm({ ...contactForm, support_phone: e.target.value })
                }
                placeholder="Support Phone"
                className="input-esports"
              />
              <input
                type="url"
                value={contactForm.discord_url}
                onChange={(e) => setContactForm({ ...contactForm, discord_url: e.target.value })}
                placeholder="Discord Invite URL"
                className="input-esports"
              />
              <input
                type="url"
                value={contactForm.instagram_url}
                onChange={(e) =>
                  setContactForm({ ...contactForm, instagram_url: e.target.value })
                }
                placeholder="Instagram URL"
                className="input-esports"
              />
              <input
                type="url"
                value={contactForm.youtube_url}
                onChange={(e) => setContactForm({ ...contactForm, youtube_url: e.target.value })}
                placeholder="YouTube URL"
                className="input-esports"
              />
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-sky-300">
                  Official WhatsApp Group Invitation URL (Shown on Payment Confirmation &amp; Contact Pages)
                </label>
                <input
                  type="url"
                  value={contactForm.whatsapp_channel_url}
                  onChange={(e) =>
                    setContactForm({ ...contactForm, whatsapp_channel_url: e.target.value })
                  }
                  placeholder="https://chat.whatsapp.com/..."
                  className="input-esports"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs text-slate-400">FAQ JSON Array</label>
                <textarea
                  rows={4}
                  value={faqText}
                  onChange={(e) => setFaqText(e.target.value)}
                  className="input-esports font-mono-code text-xs"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="btn-frost rounded-xl px-8 py-3.5 text-sm uppercase tracking-wider"
          >
            {busy ? "Saving..." : "Save Tournament & UPI Settings"}
          </button>
        </form>
      )}

      {/* TAB 5: RESTRICTED VISUAL EDITOR */}
      {tab === "visual" && (
        <div className="mt-6">
          <DirectVisualEditor
            mode="organizer"
            tournament={tournament}
            visualSections={visualSections}
            tournamentVisuals={tournamentVisuals}
          />
        </div>
      )}

      {/* TAB 6: ANNOUNCEMENTS, MATCHES & LEADERBOARD */}
      {tab === "matches" && (
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <div className="glass-panel rounded-2xl p-6">
            <div className="flex items-center gap-2 text-sky-400">
              <Megaphone className="h-5 w-5" />
              <h2 className="font-display text-xl font-bold uppercase text-white">
                Publish Announcement
              </h2>
            </div>
            <form onSubmit={handlePublishAnnouncement} className="mt-4 space-y-3">
              <input
                type="text"
                required
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="Announcement Title"
                className="input-esports"
              />
              <textarea
                rows={3}
                required
                value={annMsg}
                onChange={(e) => setAnnMsg(e.target.value)}
                placeholder="Message to all players"
                className="input-esports"
              />
              <button
                type="submit"
                disabled={busy}
                className="btn-frost rounded-xl px-5 py-2.5 text-xs uppercase"
              >
                Publish & Notify Players
              </button>
            </form>
            <ul className="mt-5 space-y-2 text-xs">
              {announcements.map((a) => (
                <li key={a.id} className="rounded-xl border border-slate-200/10 p-3">
                  <p className="font-semibold text-white">{a.title}</p>
                  <p className="mt-0.5 text-slate-400">{a.message}</p>
                </li>
              ))}
            </ul>
          </div>

          <div className="glass-panel rounded-2xl p-6">
            <div className="flex items-center gap-2 text-sky-400">
              <Gamepad2 className="h-5 w-5" />
              <h2 className="font-display text-xl font-bold uppercase text-white">
                Create Match & Room Details
              </h2>
            </div>
            <form onSubmit={handleCreateMatch} className="mt-4 grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                value={newMatch.match_name}
                onChange={(e) => setNewMatch({ ...newMatch, match_name: e.target.value })}
                placeholder="Match Name (e.g. Qualifier Lobby 1)"
                className="input-esports sm:col-span-2"
              />
              <input
                type="datetime-local"
                value={newMatch.match_date}
                onChange={(e) => setNewMatch({ ...newMatch, match_date: e.target.value })}
                className="input-esports sm:col-span-2"
              />
              <input
                type="text"
                value={newMatch.room_id}
                onChange={(e) => setNewMatch({ ...newMatch, room_id: e.target.value })}
                placeholder="Room ID"
                className="input-esports font-mono-code"
              />
              <input
                type="text"
                value={newMatch.room_password}
                onChange={(e) => setNewMatch({ ...newMatch, room_password: e.target.value })}
                placeholder="Room Password"
                className="input-esports font-mono-code"
              />
              <button
                type="submit"
                disabled={busy}
                className="btn-frost rounded-xl px-5 py-2.5 text-xs uppercase sm:col-span-2"
              >
                Create Match
              </button>
            </form>

            <ul className="mt-5 space-y-2 text-xs">
              {matches.map((m) => (
                <li
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/10 p-3"
                >
                  <div>
                    <p className="font-semibold text-white">{m.match_name}</p>
                    <p className="font-mono-code text-slate-400">
                      Room: {m.room_id || "—"} | Pass: {m.room_password || "—"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleMatchPublish(m)}
                    className={`rounded-lg px-3 py-1.5 font-semibold ${
                      m.results_published
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-white/5 text-slate-300"
                    }`}
                  >
                    {m.results_published ? "Results Published" : "Publish Results"}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="glass-panel rounded-2xl p-6 lg:col-span-2">
            <div className="flex items-center gap-2 text-sky-400">
              <Trophy className="h-5 w-5" />
              <h2 className="font-display text-xl font-bold uppercase text-white">
                Record Match Results (Leaderboard)
              </h2>
            </div>
            <form onSubmit={handleSaveResult} className="mt-4 grid gap-3 sm:grid-cols-6">
              <select
                required
                value={resultForm.match_id}
                onChange={(e) => setResultForm({ ...resultForm, match_id: e.target.value })}
                className="input-esports sm:col-span-2"
              >
                <option value="">Select Match</option>
                {matches.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.match_name}
                  </option>
                ))}
              </select>
              <select
                required
                value={resultForm.registration_id}
                onChange={(e) =>
                  setResultForm({ ...resultForm, registration_id: e.target.value })
                }
                className="input-esports sm:col-span-2"
              >
                <option value="">Select Approved Player / Squad</option>
                {normalizedRows
                  .filter((r) => r.registration_status === "approved")
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.registration_code} — {r.squad?.squad_name || r.free_fire_name}
                    </option>
                  ))}
              </select>
              <input
                type="number"
                min={1}
                required
                value={resultForm.placement}
                onChange={(e) =>
                  setResultForm({ ...resultForm, placement: Number(e.target.value) })
                }
                placeholder="Pos"
                className="input-esports"
              />
              <input
                type="number"
                min={0}
                required
                value={resultForm.kills}
                onChange={(e) =>
                  setResultForm({ ...resultForm, kills: Number(e.target.value) })
                }
                placeholder="Kills"
                className="input-esports"
              />
              <input
                type="number"
                min={0}
                required
                value={resultForm.points}
                onChange={(e) =>
                  setResultForm({ ...resultForm, points: Number(e.target.value) })
                }
                placeholder="Total Pts"
                className="input-esports"
              />
              <button
                type="submit"
                disabled={busy}
                className="btn-frost rounded-xl px-5 py-2.5 text-xs uppercase sm:col-span-2"
              >
                Save Approved Score
              </button>
            </form>
            <p className="mt-3 text-xs text-slate-400">
              Recorded scores count ({matchResults.length}). Toggle &ldquo;Publish Results&rdquo; on
              the match above to display standings publicly on the Leaderboard.
            </p>
          </div>
        </div>
      )}

      {/* Edit Registration Modal */}
      {editingReg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setEditingReg(null)}
        >
          <form
            onSubmit={handleSaveEditedRegistration}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel w-full max-w-md space-y-4 rounded-2xl p-6"
          >
            <h3 className="font-display text-xl font-bold uppercase text-white">
              Edit Registration ({editingReg.registration_code})
            </h3>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Player / Captain Name</label>
              <input
                type="text"
                required
                value={editingReg.player_name}
                onChange={(e) =>
                  setEditingReg({ ...editingReg, player_name: e.target.value })
                }
                className="input-esports"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Free Fire IGN</label>
              <input
                type="text"
                required
                value={editingReg.free_fire_name}
                onChange={(e) =>
                  setEditingReg({ ...editingReg, free_fire_name: e.target.value })
                }
                className="input-esports"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Phone</label>
              <input
                type="text"
                required
                value={editingReg.phone}
                onChange={(e) => setEditingReg({ ...editingReg, phone: e.target.value })}
                className="input-esports"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Registration Status</label>
              <select
                value={editingReg.registration_status}
                onChange={(e) =>
                  setEditingReg({
                    ...editingReg,
                    registration_status: e.target.value as Registration["registration_status"],
                  })
                }
                className="input-esports"
              >
                <option value="pending_payment">Pending Payment</option>
                <option value="under_verification">Under Verification</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingReg(null)}
                className="btn-silver rounded-xl px-4 py-2 text-xs font-semibold"
              >
                Close
              </button>
              <button type="submit" disabled={busy} className="btn-frost rounded-xl px-5 py-2 text-xs uppercase">
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Screenshot Modal */}
      {previewUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setPreviewUrl(null)}
        >
          <div
            className="glass-panel max-w-lg rounded-2xl p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase text-sky-300">
                Private Payment Screenshot (Signed URL)
              </span>
              <button
                type="button"
                onClick={() => setPreviewUrl(null)}
                className="text-xs text-slate-400 hover:text-white"
              >
                Close
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt="Payment Screenshot Proof"
              className="max-h-[75vh] w-full rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </section>
  );
}
