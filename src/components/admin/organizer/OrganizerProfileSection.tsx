"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Calendar,
  CheckCircle2,
  KeyRound,
  Save,
  Shield,
  Upload,
  UserCheck,
  Users,
  Wallet,
  XCircle,
} from "lucide-react";
import type { RevenueDashboardStats } from "@/lib/revenue";
import type { TournamentSlotBreakdown } from "@/lib/slots";
import { formatISTDate } from "@/lib/utils";
import type { Profile, Tournament } from "@/types/database";

interface OrganizerProfileSectionProps {
  profile: Profile;
  tournament: Tournament;
  stats: RevenueDashboardStats;
  slotBreakdown: TournamentSlotBreakdown;
  onStatus: (msg: string | null, err?: string | null) => void;
}

export function OrganizerProfileSection({
  profile,
  tournament,
  stats,
  slotBreakdown,
  onStatus,
}: OrganizerProfileSectionProps) {
  const router = useRouter();
  const [fullName, setFullName] = useState(profile.full_name || "");
  const [phone, setPhone] = useState(profile.phone || "");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(profile.avatar_url ?? null);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    onStatus(null, null);
    try {
      const res = await fetch("/api/admin/organizer/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName,
          phone: phone || null,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to update organizer profile");
      onStatus("Organizer profile saved.");
      router.refresh();
    } catch (err) {
      onStatus(null, err instanceof Error ? err.message : "Failed to save profile");
    } finally {
      setSaving(false);
    }
  }

  async function handleAvatarUpload(file: File) {
    setUploadingAvatar(true);
    onStatus(null, null);
    try {
      const fd = new FormData();
      fd.append("avatar", file);
      const res = await fetch("/api/admin/organizer/profile", {
        method: "POST",
        body: fd,
      });
      const data = (await res.json().catch(() => ({}))) as {
        avatarUrl?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Avatar upload failed");
      if (data.avatarUrl) setAvatarUrl(data.avatarUrl);
      onStatus("Organizer profile picture updated.");
      router.refresh();
    } catch (err) {
      onStatus(null, err instanceof Error ? err.message : "Avatar upload failed");
    } finally {
      setUploadingAvatar(false);
    }
  }

  return (
    <div className="mt-6 space-y-6">
      {/* Identity Card */}
      <div className="glass-panel relative overflow-hidden rounded-2xl border-sky-400/30 p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-16 h-52 w-52 rounded-full bg-sky-500/15 blur-3xl" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-5">
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={avatarUrl}
                alt={fullName || "Organizer Avatar"}
                className="h-20 w-20 rounded-2xl border-2 border-sky-400/50 object-cover shadow-[0_0_24px_rgba(56,189,248,0.25)]"
              />
            ) : (
              <div className="flex h-20 w-20 items-center justify-center rounded-2xl border-2 border-sky-400/40 bg-gradient-to-br from-sky-500/25 to-blue-900/40 font-display text-3xl font-bold text-sky-200 shadow-[0_0_24px_rgba(56,189,248,0.2)]">
                {(fullName || "O").slice(0, 1).toUpperCase()}
              </div>
            )}

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/40 bg-sky-500/15 px-3 py-0.5 text-[11px] font-bold uppercase tracking-widest text-sky-200">
                  <Shield className="h-3.5 w-3.5" /> {profile.role}
                </span>
                {profile.username && (
                  <span className="rounded-full border border-slate-300/20 bg-white/5 px-2.5 py-0.5 font-mono-code text-[11px] text-slate-300">
                    @{profile.username}
                  </span>
                )}
              </div>
              <h2 className="mt-2 font-display text-3xl font-bold uppercase text-metallic">
                {fullName || "Tournament Organizer"}
              </h2>
              <p className="mt-1 text-xs text-slate-300">
                <strong className="text-sky-300">{tournament.title}</strong> •{" "}
                {tournament.organizer_brand || "IQOOXLUCKY"} ESPORTS ARENA
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
                <Calendar className="h-3.5 w-3.5 text-sky-400" />
                Tournament Date: {formatISTDate(tournament.tournament_date)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="btn-silver inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold">
              <Upload className="h-3.5 w-3.5 text-sky-400" />
              <span>{uploadingAvatar ? "Uploading..." : "Change Photo"}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                disabled={uploadingAvatar}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleAvatarUpload(f);
                }}
              />
            </label>
            <Link
              href="/auth/reset-password"
              className="btn-frost inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs uppercase tracking-wider"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>Change Password</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Live DB Registration & Payment Stats */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          {
            label: "Registered Individuals",
            value: stats.individualRegistrations,
            icon: UserCheck,
            tone: "text-sky-300",
          },
          {
            label: "Registered Squads",
            value: stats.squadRegistrations,
            icon: Users,
            tone: "text-sky-300",
          },
          {
            label: "Total Players",
            value: stats.totalRegisteredPlayers,
            icon: Users,
            tone: "text-white",
          },
          {
            label: "Pending Payments",
            value: stats.pendingPayments,
            icon: Wallet,
            tone: "text-amber-300",
          },
          {
            label: "Approved Payments",
            value: stats.approvedPayments,
            icon: CheckCircle2,
            tone: "text-emerald-300",
          },
          {
            label: "Rejected Payments",
            value: stats.rejectedPayments,
            icon: XCircle,
            tone: "text-rose-300",
          },
          {
            label: "Available Solo Slots",
            value: `${slotBreakdown.solo.available} / ${slotBreakdown.solo.limit}`,
            icon: UserCheck,
            tone: "text-cyan-300",
          },
          {
            label: "Available Squad Slots",
            value: `${slotBreakdown.squad.available} / ${slotBreakdown.squad.limit}`,
            icon: Users,
            tone: "text-cyan-300",
          },
        ].map((card) => (
          <div key={card.label} className="glass-panel rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {card.label}
              </span>
              <card.icon className={`h-4 w-4 ${card.tone}`} />
            </div>
            <p className={`mt-2.5 font-mono-code text-2xl font-bold ${card.tone}`}>
              {card.value}
            </p>
          </div>
        ))}
      </div>

      {/* Organizer Profile Form */}
      <form onSubmit={handleSaveProfile} className="glass-panel rounded-2xl p-6">
        <h3 className="font-display text-xl font-bold uppercase text-white">
          Organizer Contact &amp; Display Info
        </h3>
        <p className="mt-1 text-xs text-slate-400">
          Role and platform security permissions are managed exclusively by Developer Super Admin.
        </p>

        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs text-slate-400">Display Name</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="input-esports"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">Organizer Phone</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91..."
              className="input-esports"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">Account Email</label>
            <input
              type="text"
              disabled
              value={profile.email}
              className="input-esports opacity-60 cursor-not-allowed"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="btn-frost mt-4 inline-flex items-center gap-2 rounded-xl px-6 py-2.5 text-xs uppercase tracking-wider"
        >
          <Save className="h-3.5 w-3.5" />
          <span>{saving ? "Saving..." : "Save Profile"}</span>
        </button>
      </form>
    </div>
  );
}
