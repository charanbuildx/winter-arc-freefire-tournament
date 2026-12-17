"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Calendar,
  Download,
  FileSpreadsheet,
  FileText,
  Gamepad2,
  Image as ImageIcon,
  Layout,
  LayoutDashboard,
  Megaphone,
  QrCode,
  Settings,
  Shield,
  Trophy,
  UserCheck,
  UserCircle2,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { SignOutButton } from "@/components/ui/SignOutButton";
import { DirectVisualEditor } from "@/components/admin/DirectVisualEditor";
import { LeaderboardShowcaseClient } from "@/components/leaderboard/LeaderboardShowcaseClient";
import { OrganizerProfileSection } from "@/components/admin/organizer/OrganizerProfileSection";
import { RegisteredPlayersSection } from "@/components/admin/organizer/RegisteredPlayersSection";
import { PlayersTeamManagementSection } from "@/components/admin/organizer/PlayersTeamManagementSection";
import { UploadedPaymentPhotosSection } from "@/components/admin/organizer/UploadedPaymentPhotosSection";
import { PaymentsVerificationSection } from "@/components/admin/organizer/PaymentsVerificationSection";
import { MatchFixturesSection } from "@/components/admin/organizer/MatchFixturesSection";
import { PdfReportsSection } from "@/components/admin/organizer/PdfReportsSection";
import type {
  AdminRegistrationRow,
  NormalizedRegistrationRow,
} from "@/components/admin/organizer/types";
import type { ManualPaymentMethod } from "@/lib/payments/provider";
import type { PhotoDataFetcher } from "@/lib/pdf/organizer-report";
import { calculateRevenueStats } from "@/lib/revenue";
import { computeSlotAvailability } from "@/lib/slots";
import { notifySlotChange } from "@/hooks/useLiveSlots";
import { formatINR, formatISTDateTime } from "@/lib/utils";
import type {
  Announcement,
  ContactInfo,
  FaqItem,
  LeaderboardEntry,
  Match,
  MatchResult,
  PaymentEvent,
  Profile,
  Registration,
  Tournament,
  TournamentVisualOverrides,
  UpiConfig,
  UserRole,
  VisualSectionsConfig,
} from "@/types/database";

export type { AdminRegistrationRow };

interface OrganizerDashboardClientProps {
  userRole: UserRole;
  organizerProfile: Profile;
  tournament: Tournament;
  registrations: AdminRegistrationRow[];
  paymentEvents: PaymentEvent[];
  announcements: Announcement[];
  matches: Match[];
  matchResults: MatchResult[];
  leaderboardEntries: LeaderboardEntry[];
  publishedMatchesCount: number;
  upiConfig: UpiConfig;
  contactInfo: ContactInfo;
  faqItems: FaqItem[];
  visualSections: VisualSectionsConfig;
  tournamentVisuals: TournamentVisualOverrides;
}

type TabKey =
  | "overview"
  | "profile"
  | "players"
  | "team_management"
  | "payment_photos"
  | "payments"
  | "fixtures"
  | "leaderboard"
  | "settings"
  | "announcements"
  | "reports";

export function OrganizerDashboardClient({
  userRole,
  organizerProfile,
  tournament,
  registrations,
  paymentEvents,
  announcements,
  matches,
  matchResults,
  leaderboardEntries,
  publishedMatchesCount,
  upiConfig,
  contactInfo,
  faqItems,
  visualSections,
  tournamentVisuals,
}: OrganizerDashboardClientProps) {
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>("overview");
  const [showVisualEditor, setShowVisualEditor] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [editingReg, setEditingReg] = useState<{
    id: string;
    registration_code: string;
    player_name: string;
    free_fire_name: string;
    phone: string;
    email: string;
    registration_status: Registration["registration_status"];
  } | null>(null);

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

  const normalizedRows: NormalizedRegistrationRow[] = useMemo(() => {
    return registrations.map((r) => {
      const payment = Array.isArray(r.payments) ? r.payments[0] ?? null : r.payments;
      const squad = Array.isArray(r.squads) ? r.squads[0] ?? null : r.squads;
      return {
        ...r,
        payment,
        squad,
        player_photo_ref: r.photo_path || r.player_photo_ref || null,
      };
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

  const fetchPhotoData: PhotoDataFetcher = async (photoRef) => {
    const res = await fetch(
      `/api/admin/organizer/photo?path=${encodeURIComponent(photoRef)}&mode=dataurl`
    );
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as {
      dataUrl?: string;
      mimeType?: string;
    } | null;
    if (!data?.dataUrl) return null;
    return { dataUrl: data.dataUrl, mimeType: data.mimeType || "image/jpeg" };
  };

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

  async function handleVerifyPayment(params: {
    paymentId: string;
    action: "approve" | "reject" | "manual_paid" | "mark_refunded";
    notes?: string;
    confirmedReceived?: boolean;
    manualMethod?: ManualPaymentMethod;
  }) {
    setBusy(true);
    setErrorMsg(null);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/admin/organizer/payments/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          payment_id: params.paymentId,
          action: params.action,
          notes: params.notes,
          confirmed_received: params.confirmedReceived,
          manual_method: params.manualMethod,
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
      setStatusMessage("UPI QR uploaded! Click Save Tournament & UPI Settings to apply.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to upload QR");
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
        parsedFaq = JSON.parse(faqText) as FaqItem[];
      } catch {
        throw new Error("FAQ JSON is invalid. Keep valid JSON array format.");
      }

      const rulesArray = tourForm.rulesText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await fetch("/api/admin/organizer/tournament", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tournament_id: tournament.id,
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
          solo_slot_limit: Math.max(1, Number(tourForm.solo_slot_limit) || 12),
          squad_slot_limit: Math.max(1, Number(tourForm.squad_slot_limit) || 12),
          registration_limit: tourForm.registration_limit
            ? Number(tourForm.registration_limit)
            : null,
          prize_pool: tourForm.prize_pool || null,
          status: tourForm.status,
          rules: rulesArray,
          match_info: {
            mode: tourForm.mode,
            maps: tourForm.maps,
            scoring_system: tourForm.scoring_system,
            check_in_window: tourForm.check_in_window,
          },
          upi_config: upiForm,
          contact_info: contactForm,
          faq_items: parsedFaq,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save configuration");
      setStatusMessage("Tournament & UPI settings updated successfully.");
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
    setErrorMsg(null);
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
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to publish announcement");
      setAnnTitle("");
      setAnnMsg("");
      setStatusMessage("Announcement published.");
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Error publishing announcement");
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateMatch(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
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
    setErrorMsg(null);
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

  // Exact 11 navigation tabs required in specification
  const navItems: {
    key: TabKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { key: "overview", label: "Overview", icon: LayoutDashboard },
    { key: "profile", label: "My Profile", icon: UserCircle2 },
    { key: "players", label: "Registered Players", icon: Users },
    { key: "team_management", label: "Players & Team Management", icon: UserCheck },
    { key: "payment_photos", label: "Uploaded Payment Photos", icon: ImageIcon },
    { key: "payments", label: "Payments", icon: QrCode },
    { key: "fixtures", label: "Match Fixtures & Scheduling", icon: Calendar },
    { key: "leaderboard", label: "Leaderboard", icon: Trophy },
    { key: "settings", label: "Tournament Settings", icon: Settings },
    { key: "announcements", label: "Announcements", icon: Megaphone },
    { key: "reports", label: "PDF & Reports", icon: FileText },
  ];

  return (
    <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/10 pb-6">
        <div className="flex items-center gap-4">
          {organizerProfile.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={organizerProfile.avatar_url}
              alt={organizerProfile.full_name || "Tournament Organizer"}
              className="h-12 w-12 rounded-2xl border border-sky-400/40 object-cover"
            />
          ) : (
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-sky-400/40 bg-sky-500/15 font-display text-xl font-bold text-sky-300">
              {(organizerProfile.full_name || "O").slice(0, 1).toUpperCase()}
            </div>
          )}
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.22em] text-sky-400">
              <Shield className="h-3.5 w-3.5" /> {tournament.organizer_brand || "IQOOXLUCKY"} •{" "}
              {organizerProfile.full_name || "Tournament Organizer"}
            </span>
            <h1 className="mt-0.5 font-display text-2xl font-bold uppercase text-metallic sm:text-4xl">
              ORGANIZER CONTROL CENTER
            </h1>
          </div>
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
        {navItems.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold uppercase tracking-wider transition ${
              tab === item.key
                ? "border border-sky-400/45 bg-sky-500/20 text-sky-200 shadow-[0_0_18px_rgba(56,189,248,0.18)]"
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

      {/* TAB 1: OVERVIEW */}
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
              {
                label: "Solo Occupied / Max",
                value: `${slotBreakdown.solo.occupied} / ${slotBreakdown.solo.limit}`,
              },
              {
                label: "Squad Occupied / Max",
                value: `${slotBreakdown.squad.occupied} / ${slotBreakdown.squad.limit}`,
              },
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
                <p className="mt-2 font-mono-code text-2xl font-bold text-white">{card.value}</p>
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

      {/* TAB 2: MY PROFILE */}
      {tab === "profile" && (
        <OrganizerProfileSection
          profile={organizerProfile}
          tournament={tournament}
          stats={stats}
          slotBreakdown={slotBreakdown}
          onStatus={(msg, err) => {
            setStatusMessage(msg);
            setErrorMsg(err ?? null);
          }}
        />
      )}

      {/* TAB 3: REGISTERED PLAYERS */}
      {tab === "players" && (
        <RegisteredPlayersSection
          rows={normalizedRows}
          tournament={tournament}
          busy={busy}
          onEdit={(reg) => setEditingReg(reg)}
          onCancel={handleCancelRegistration}
          fetchPhotoData={fetchPhotoData}
        />
      )}

      {/* TAB 4: PLAYERS & TEAM MANAGEMENT */}
      {tab === "team_management" && (
        <PlayersTeamManagementSection
          rows={normalizedRows}
          tournament={tournament}
          fetchPhotoData={fetchPhotoData}
        />
      )}

      {/* TAB 5: UPLOADED PAYMENT PHOTOS */}
      {tab === "payment_photos" && <UploadedPaymentPhotosSection rows={normalizedRows} />}

      {/* TAB 6: PAYMENTS VERIFICATION */}
      {tab === "payments" && (
        <PaymentsVerificationSection
          rows={normalizedRows}
          paymentEvents={paymentEvents}
          stats={stats}
          pendingRevenue={pendingRevenue}
          busy={busy}
          onViewScreenshot={viewScreenshot}
          onVerifyAction={handleVerifyPayment}
        />
      )}

      {/* TAB 7: MATCH FIXTURES & SCHEDULING */}
      {tab === "fixtures" && (
        <MatchFixturesSection
          tournamentId={tournament.id}
          tournamentDate={tournament.tournament_date}
          rows={normalizedRows}
          existingMatches={matches}
          onStatus={(msg, err) => {
            setStatusMessage(msg);
            setErrorMsg(err ?? null);
          }}
          onJumpToLeaderboard={() => setTab("leaderboard")}
        />
      )}

      {/* TAB 8: LEADERBOARD & MATCH CONTROLS */}
      {tab === "leaderboard" && (
        <div className="mt-6 space-y-6">
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="glass-panel rounded-2xl p-6 lg:col-span-5">
              <div className="flex items-center gap-2 text-sky-400">
                <Gamepad2 className="h-5 w-5" />
                <h2 className="font-display text-xl font-bold uppercase text-white">
                  Quick Match &amp; Room Credentials
                </h2>
              </div>
              <form onSubmit={handleCreateMatch} className="mt-4 grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={newMatch.match_name}
                  onChange={(e) => setNewMatch({ ...newMatch, match_name: e.target.value })}
                  placeholder="Enter match name"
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
                      <p className="font-semibold text-white">
                        R{m.round_number ?? 1} • {m.lobby_name || m.match_name}
                      </p>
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

            <div className="glass-panel rounded-2xl p-6 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sky-400">
                  <Trophy className="h-5 w-5" />
                  <h2 className="font-display text-xl font-bold uppercase text-white">
                    Record Match Results (Leaderboard)
                  </h2>
                </div>
                <Link href="/leaderboard" className="text-xs font-semibold text-sky-300 hover:underline">
                  Open Public Leaderboard →
                </Link>
              </div>
              <form onSubmit={handleSaveResult} className="mt-4 grid gap-3 sm:grid-cols-6">
                <select
                  required
                  value={resultForm.match_id}
                  onChange={(e) => setResultForm({ ...resultForm, match_id: e.target.value })}
                  className="input-esports sm:col-span-3"
                >
                  <option value="">Select Match</option>
                  {matches.map((m) => (
                    <option key={m.id} value={m.id}>
                      R{m.round_number ?? 1} M{m.match_number ?? 1} — {m.match_name}
                    </option>
                  ))}
                </select>
                <select
                  required
                  value={resultForm.registration_id}
                  onChange={(e) =>
                    setResultForm({ ...resultForm, registration_id: e.target.value })
                  }
                  className="input-esports sm:col-span-3"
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
                  placeholder="Placement"
                  className="input-esports sm:col-span-2"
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
                  className="input-esports sm:col-span-2"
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
                  className="input-esports sm:col-span-2"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="btn-frost rounded-xl px-5 py-2.5 text-xs uppercase sm:col-span-3"
                >
                  Save Approved Score
                </button>
              </form>
              <p className="mt-3 text-xs text-slate-400">
                Recorded match rows: <strong>{matchResults.length}</strong>. Toggle &ldquo;Publish
                Results&rdquo; on a match to display approved scores publicly.
              </p>
            </div>
          </div>

          <LeaderboardShowcaseClient
            entries={leaderboardEntries}
            publishedMatchesCount={publishedMatchesCount}
            tournamentTitle={tournament.title}
            compact
          />
        </div>
      )}

      {/* TAB 9: TOURNAMENT SETTINGS */}
      {tab === "settings" && (
        <div className="mt-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl font-bold uppercase text-metallic">
              Tournament &amp; UPI Settings
            </h2>
            <button
              type="button"
              onClick={() => setShowVisualEditor((v) => !v)}
              className="btn-silver inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold"
            >
              <Layout className="h-3.5 w-3.5 text-sky-400" />
              <span>{showVisualEditor ? "Show Settings Form" : "Open Visual Section Editor"}</span>
            </button>
          </div>

          {showVisualEditor ? (
            <DirectVisualEditor
              mode="organizer"
              tournament={tournament}
              visualSections={visualSections}
              tournamentVisuals={tournamentVisuals}
            />
          ) : (
            <form onSubmit={handleSaveConfig} className="space-y-6">
              <div className="glass-panel rounded-2xl p-6">
                <h3 className="font-display text-xl font-bold uppercase text-white">
                  Tournament Configuration
                </h3>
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
                      onChange={(e) =>
                        setTourForm({ ...tourForm, tournament_date: e.target.value })
                      }
                      className="input-esports"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Start Time (IST)</label>
                    <input
                      type="text"
                      value={tourForm.start_time}
                      onChange={(e) => setTourForm({ ...tourForm, start_time: e.target.value })}
                      placeholder="Enter start time (IST)"
                      className="input-esports"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">
                      Registration Opening Date &amp; Time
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
                        setTourForm({
                          ...tourForm,
                          status: e.target.value as Tournament["status"],
                        })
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
                      placeholder="Enter prize pool"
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
                    <label className="mb-1 block text-xs text-slate-400">Max Solo Slots</label>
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
                    <label className="mb-1 block text-xs text-slate-400">Max Squad Slots</label>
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
                      onChange={(e) =>
                        setTourForm({ ...tourForm, scoring_system: e.target.value })
                      }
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
                <h3 className="font-display text-xl font-bold uppercase text-white">
                  UPI QR Payment Settings
                </h3>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">UPI ID</label>
                    <input
                      type="text"
                      value={upiForm.upi_id}
                      onChange={(e) => setUpiForm({ ...upiForm, upi_id: e.target.value })}
                      placeholder="Enter organizer UPI ID"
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
                      Upload / Replace Custom UPI QR Image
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
                <h3 className="font-display text-xl font-bold uppercase text-white">
                  Contact, Social Links &amp; FAQ
                </h3>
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
                    onChange={(e) =>
                      setContactForm({ ...contactForm, discord_url: e.target.value })
                    }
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
                    onChange={(e) =>
                      setContactForm({ ...contactForm, youtube_url: e.target.value })
                    }
                    placeholder="YouTube URL"
                    className="input-esports"
                  />
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-sky-300">
                      Official WhatsApp Group Invitation URL
                    </label>
                    <input
                      type="url"
                      value={contactForm.whatsapp_channel_url}
                      onChange={(e) =>
                        setContactForm({
                          ...contactForm,
                          whatsapp_channel_url: e.target.value,
                        })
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
        </div>
      )}

      {/* TAB 10: ANNOUNCEMENTS */}
      {tab === "announcements" && (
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
                rows={4}
                required
                value={annMsg}
                onChange={(e) => setAnnMsg(e.target.value)}
                placeholder="Message to all registered players"
                className="input-esports"
              />
              <button
                type="submit"
                disabled={busy}
                className="btn-frost rounded-xl px-5 py-2.5 text-xs uppercase"
              >
                Publish &amp; Notify Players
              </button>
            </form>
          </div>

          <div className="glass-panel rounded-2xl p-6">
            <h3 className="font-display text-xl font-bold uppercase text-white">
              Recent Broadcasts ({announcements.length})
            </h3>
            <ul className="mt-4 space-y-2.5 text-xs">
              {announcements.map((a) => (
                <li
                  key={a.id}
                  className="rounded-xl border border-slate-200/10 bg-white/[0.02] p-3.5"
                >
                  <p className="font-semibold text-white">{a.title}</p>
                  <p className="mt-1 text-slate-300">{a.message}</p>
                  <p className="mt-1 text-[10px] text-slate-500">
                    {formatISTDateTime(a.published_at)}
                  </p>
                </li>
              ))}
              {announcements.length === 0 && (
                <li className="text-slate-400">No announcements published yet.</li>
              )}
            </ul>
          </div>
        </div>
      )}

      {/* TAB 11: PDF & REPORTS */}
      {tab === "reports" && (
        <PdfReportsSection
          rows={normalizedRows}
          tournament={tournament}
          slotBreakdown={slotBreakdown}
          fetchPhotoData={fetchPhotoData}
        />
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

      {/* Payment Screenshot Modal */}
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
