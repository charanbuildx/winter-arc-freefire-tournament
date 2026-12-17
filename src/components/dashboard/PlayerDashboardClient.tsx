"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  Calendar,
  CheckCheck,
  Edit3,
  KeyRound,
  Lock,
  Megaphone,
  Save,
  Shield,
  Trophy,
  Users,
  Wallet,
  ArrowRight,
} from "lucide-react";
import { SignOutButton } from "@/components/ui/SignOutButton";
import { formatINR, formatISTDate, formatISTDateTime } from "@/lib/utils";
import type {
  Announcement,
  LeaderboardEntry,
  Match,
  NotificationItem,
  Payment,
  Profile,
  PublicMatch,
  Registration,
  Squad,
  SquadMember,
  Tournament,
} from "@/types/database";

interface PlayerDashboardClientProps {
  profile: Profile;
  tournament: Tournament;
  registration: Registration | null;
  payment: Payment | null;
  squad: (Squad & { squad_members: SquadMember[] }) | null;
  announcements: Announcement[];
  matches: Match[];
  publishedMatches?: PublicMatch[];
  leaderboardPreview: LeaderboardEntry[];
  canViewRoomCredentials: boolean;
  initialNotifications: NotificationItem[];
}

export function PlayerDashboardClient({
  profile,
  tournament,
  registration,
  payment,
  squad,
  announcements,
  matches,
  publishedMatches = [],
  leaderboardPreview,
  canViewRoomCredentials,
  initialNotifications,
}: PlayerDashboardClientProps) {
  const router = useRouter();
  const [notifications, setNotifications] = useState(initialNotifications);

  // Profile edit state
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({
    full_name: profile.full_name || "",
    phone: profile.phone || "",
  });

  // Squad edit state (permitted before approval & deadline)
  const [editingSquad, setEditingSquad] = useState(false);
  const sortedMembers = (squad?.squad_members ?? [])
    .slice()
    .sort((a, b) => a.slot_number - b.slot_number);

  const [squadForm, setSquadForm] = useState({
    squad_name: squad?.squad_name || "",
    captain_name: squad?.captain_name || "",
    captain_phone: squad?.captain_phone || "",
    members: sortedMembers.map((m) => ({
      id: m.id,
      slot_number: m.slot_number,
      free_fire_name: m.free_fire_name,
      full_name: m.full_name,
      free_fire_uid: m.free_fire_uid,
    })),
  });

  const [avatarUrl, setAvatarUrl] = useState<string | null>(profile.avatar_url ?? null);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const deadlinePassed =
    Boolean(tournament.registration_deadline) &&
    Date.now() > new Date(tournament.registration_deadline!).getTime();
  const canEditSquad =
    Boolean(squad) &&
    registration?.registration_status !== "approved" &&
    !deadlinePassed;

  async function markAllRead() {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  }

  async function handlePhotoUpload(file: File) {
    setPhotoUploading(true);
    setErr(null);
    setMsg(null);
    try {
      const fd = new FormData();
      fd.append("photo", file);
      const res = await fetch("/api/player/photo", {
        method: "POST",
        body: fd,
      });
      const data = (await res.json().catch(() => ({}))) as {
        signedUrl?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Failed to upload photo");
      if (data.signedUrl) setAvatarUrl(data.signedUrl);
      setMsg("Profile photo uploaded securely.");
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Photo upload failed");
    } finally {
      setPhotoUploading(false);
    }
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const res = await fetch("/api/player/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profileForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update profile");
      setMsg("Profile updated.");
      setEditingProfile(false);
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Update failed");
    } finally {
      setBusy(false);
    }
  }

  async function saveSquad(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const res = await fetch("/api/player/squad", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          squad_name: squadForm.squad_name,
          captain_name: squadForm.captain_name,
          captain_phone: squadForm.captain_phone,
          members: squadForm.members.map((m) => ({
            id: m.id,
            free_fire_name: m.free_fire_name,
            full_name: m.full_name || m.free_fire_name,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update squad");
      setMsg("Squad details updated.");
      setEditingSquad(false);
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Update failed");
    } finally {
      setBusy(false);
    }
  }

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={avatarUrl}
              alt={profile.full_name || "Player Avatar"}
              className="h-14 w-14 rounded-2xl border border-sky-400/40 object-cover"
            />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-sky-400/40 bg-sky-500/15 font-display text-2xl font-bold text-sky-300">
              {(profile.full_name || profile.email).slice(0, 1).toUpperCase()}
            </div>
          )}
          <div>
            <span className="text-xs font-semibold uppercase tracking-[0.25em] text-sky-400">
              Player Command Center
            </span>
            <h1 className="mt-0.5 font-display text-3xl font-bold uppercase text-metallic sm:text-4xl">
              {profile.full_name || profile.email}
            </h1>
            <p className="text-xs text-slate-400">
              {profile.email} {profile.phone ? `• ${profile.phone}` : ""}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setEditingProfile((p) => !p)}
            className="btn-silver inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
          >
            <Edit3 className="h-3.5 w-3.5 text-sky-400" />
            <span>{editingProfile ? "Close Profile Edit" : "Edit Profile"}</span>
          </button>
          {(profile.role === "organizer" || profile.role === "super_admin") && (
            <Link
              href={profile.role === "super_admin" ? "/admin/super" : "/admin/organizer"}
              className="btn-frost rounded-xl px-4 py-2 text-xs uppercase"
            >
              Open Admin Console
            </Link>
          )}
          <SignOutButton />
        </div>
      </div>

      {msg && (
        <div className="mt-4 rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
          {msg}
        </div>
      )}
      {err && (
        <div className="mt-4 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-xs text-rose-200">
          {err}
        </div>
      )}

      {editingProfile && (
        <form onSubmit={saveProfile} className="glass-panel mt-6 rounded-2xl p-5">
          <h2 className="font-display text-lg font-bold uppercase text-white">
            Edit Permitted Profile Info
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-400">Full Name</label>
              <input
                type="text"
                required
                value={profileForm.full_name}
                onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })}
                className="input-esports"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Mobile Number</label>
              <input
                type="tel"
                required
                value={profileForm.phone}
                onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                className="input-esports"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs text-slate-400">
                Player Profile Photo (Private storage — visible only to you &amp; tournament organizer)
              </label>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={photoUploading}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handlePhotoUpload(file);
                }}
                className="input-esports text-xs"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="btn-frost mt-4 inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs uppercase"
          >
            <Save className="h-3.5 w-3.5" /> Save Profile
          </button>
        </form>
      )}

      {/* Registration Summary */}
      {!registration ? (
        <div className="glass-panel mt-8 rounded-2xl p-8 text-center">
          <Shield className="mx-auto h-10 w-10 text-sky-400" />
          <h2 className="mt-3 font-display text-2xl font-bold text-white">
            NO TOURNAMENT REGISTRATION YET
          </h2>
          <p className="mt-2 text-sm text-slate-400">
            Register as an Individual Player ({formatINR(tournament.individual_fee)}) or Squad of
            Four ({formatINR(tournament.squad_fee)}) for {formatISTDate(tournament.tournament_date)}.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/register/individual"
              className="btn-silver rounded-xl px-5 py-2.5 text-sm font-semibold"
            >
              Register Individual ({formatINR(tournament.individual_fee)})
            </Link>
            <Link
              href="/register/squad"
              className="btn-frost rounded-xl px-5 py-2.5 text-sm uppercase"
            >
              Register Squad ({formatINR(tournament.squad_fee)})
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 lg:grid-cols-12">
          {/* Registration & Payment Card */}
          <div className="glass-panel rounded-2xl p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/10 pb-4">
              <div>
                <span className="text-[11px] uppercase tracking-widest text-slate-400">
                  Registration ID
                </span>
                <p className="font-mono-code text-2xl font-bold text-sky-300">
                  {registration.registration_code}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <span className="rounded-full border border-sky-400/30 bg-sky-500/15 px-3 py-1 text-xs font-semibold uppercase text-sky-300">
                  Reg: {registration.registration_status.replace("_", " ")}
                </span>
                <span
                  className={`rounded-full border px-3 py-1 text-xs font-semibold uppercase ${
                    payment?.payment_status === "approved"
                      ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-300"
                      : payment?.payment_status === "rejected"
                        ? "border-rose-400/35 bg-rose-500/15 text-rose-300"
                        : "border-amber-400/35 bg-amber-500/15 text-amber-300"
                  }`}
                >
                  Pay:{" "}
                  {payment?.payment_status === "unpaid"
                    ? "pending"
                    : (payment?.payment_status || "pending").replace("_", " ")}
                </span>
              </div>
            </div>

            <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-slate-400">Category</dt>
                <dd className="mt-0.5 font-semibold uppercase text-white">
                  {registration.registration_type}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Tournament</dt>
                <dd className="mt-0.5 flex items-center gap-1.5 font-semibold text-white">
                  <Calendar className="h-3.5 w-3.5 text-sky-400" />
                  {formatISTDate(tournament.tournament_date)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Player / Captain Name</dt>
                <dd className="mt-0.5 text-slate-200">{registration.player_name}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Free Fire IGN / UID</dt>
                <dd className="mt-0.5 font-mono-code text-slate-200">
                  {registration.free_fire_name} ({registration.player_uid})
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Entry Fee</dt>
                <dd className="mt-0.5 flex items-center gap-1.5 font-mono-code font-semibold text-white">
                  <Wallet className="h-3.5 w-3.5 text-sky-400" />
                  {formatINR(registration.amount)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">UTR Reference</dt>
                <dd className="mt-0.5 font-mono-code text-slate-200">
                  {payment?.utr_number || "Not submitted yet"}
                </dd>
              </div>
            </dl>

            {payment?.verification_notes && (
              <div className="mt-4 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                Organizer Note: {payment.verification_notes}
              </div>
            )}

            {(payment?.payment_status === "unpaid" || payment?.payment_status === "rejected") && (
              <div className="mt-6">
                <Link
                  href={`/payment/${registration.registration_code}`}
                  className="btn-frost inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs uppercase tracking-wider"
                >
                  <span>
                    {payment?.payment_status === "rejected"
                      ? "Re-submit UPI Payment Proof"
                      : "Complete UPI QR Payment"}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}

            {/* Squad Roster & Permitted Captain Editing */}
            {squad && (
              <div className="mt-6 border-t border-slate-200/10 pt-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sky-400">
                    <Users className="h-4 w-4" />
                    <h3 className="font-display text-lg font-bold uppercase text-white">
                      Squad Roster — {squad.squad_name}
                    </h3>
                  </div>
                  {canEditSquad && (
                    <button
                      type="button"
                      onClick={() => setEditingSquad((prev) => !prev)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-sky-400 hover:underline"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>{editingSquad ? "Cancel Edit" : "Edit Squad Details"}</span>
                    </button>
                  )}
                </div>

                {editingSquad ? (
                  <form onSubmit={saveSquad} className="mt-4 space-y-3 rounded-xl border border-sky-400/25 bg-black/30 p-4">
                    <div className="grid gap-3 sm:grid-cols-3">
                      <input
                        type="text"
                        required
                        value={squadForm.squad_name}
                        onChange={(e) => setSquadForm({ ...squadForm, squad_name: e.target.value })}
                        placeholder="Squad Name"
                        className="input-esports text-xs"
                      />
                      <input
                        type="text"
                        required
                        value={squadForm.captain_name}
                        onChange={(e) =>
                          setSquadForm({ ...squadForm, captain_name: e.target.value })
                        }
                        placeholder="Captain Name"
                        className="input-esports text-xs"
                      />
                      <input
                        type="tel"
                        required
                        value={squadForm.captain_phone}
                        onChange={(e) =>
                          setSquadForm({ ...squadForm, captain_phone: e.target.value })
                        }
                        placeholder="Captain Phone"
                        className="input-esports text-xs"
                      />
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {squadForm.members.map((m, idx) => (
                        <div key={m.id} className="rounded-lg border border-slate-200/10 p-2.5 text-xs">
                          <span className="font-semibold text-sky-300">
                            Slot {m.slot_number} (UID Locked: {m.free_fire_uid})
                          </span>
                          <input
                            type="text"
                            required
                            value={m.free_fire_name}
                            onChange={(e) => {
                              const next = [...squadForm.members];
                              next[idx] = { ...next[idx], free_fire_name: e.target.value };
                              setSquadForm({ ...squadForm, members: next });
                            }}
                            placeholder="In-Game Name"
                            className="input-esports mt-1.5 text-xs"
                          />
                        </div>
                      ))}
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="btn-frost rounded-xl px-4 py-2 text-xs uppercase"
                    >
                      Save Squad Changes
                    </button>
                  </form>
                ) : (
                  <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                    {sortedMembers.map((m) => (
                      <div
                        key={m.id}
                        className="rounded-xl border border-slate-200/10 bg-white/[0.02] p-3 text-xs"
                      >
                        <p className="font-semibold text-white">
                          Slot {m.slot_number}: {m.free_fire_name}{" "}
                          {m.is_captain && (
                            <span className="ml-1 rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] text-sky-300">
                              CAPTAIN
                            </span>
                          )}
                        </p>
                        <p className="mt-1 text-slate-400">{m.full_name}</p>
                        <p className="mt-0.5 font-mono-code text-sky-300">
                          UID: {m.free_fire_uid}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Column: Room Credentials + Notifications */}
          <div className="space-y-6 lg:col-span-5">
            <div className="glass-panel rounded-2xl p-6">
              <div className="flex items-center gap-2 text-sky-400">
                <KeyRound className="h-5 w-5" />
                <h2 className="font-display text-xl font-bold uppercase text-white">
                  Match Schedule & Room Access
                </h2>
              </div>

              {!canViewRoomCredentials ? (
                <div className="mt-4 space-y-3">
                  <div className="flex items-start gap-3 rounded-xl border border-slate-200/10 bg-white/[0.02] p-4 text-xs text-slate-300">
                    <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <span>
                      Room ID and Password remain locked until your entry payment is approved by
                      the organizer.
                    </span>
                  </div>
                  {publishedMatches.length > 0 && (
                    <ul className="space-y-2">
                      {publishedMatches
                        .filter((pm) =>
                          pm.participants?.some(
                            (p) => p.registration_code === registration.registration_code
                          )
                        )
                        .map((pm) => (
                          <li
                            key={pm.id}
                            className="rounded-xl border border-sky-400/25 bg-sky-500/[0.05] p-3 text-xs"
                          >
                            <p className="font-semibold text-sky-300">
                              Your Assigned Fixture: Round {pm.round_number ?? 1} •{" "}
                              {pm.lobby_name || pm.match_name}
                            </p>
                            <p className="mt-0.5 text-slate-300">
                              {formatISTDateTime(pm.match_date)}
                            </p>
                          </li>
                        ))}
                    </ul>
                  )}
                </div>
              ) : matches.length === 0 ? (
                <p className="mt-4 text-sm text-slate-400">
                  Your slot is approved! Match schedules and room credentials will appear here when
                  published by the organizer.
                </p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {matches.map((m) => (
                    <li
                      key={m.id}
                      className="rounded-xl border border-sky-400/25 bg-sky-500/[0.05] p-4 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-white">{m.match_name}</span>
                        <span className="uppercase text-sky-300">{m.status}</span>
                      </div>
                      <p className="mt-1 text-slate-400">{formatISTDateTime(m.match_date)}</p>
                      <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-black/40 p-2.5 font-mono-code">
                        <div>
                          <span className="block text-[10px] text-slate-400">ROOM ID</span>
                          <span className="text-white">{m.room_id || "Pending"}</span>
                        </div>
                        <div>
                          <span className="block text-[10px] text-slate-400">PASSWORD</span>
                          <span className="text-white">{m.room_password || "Pending"}</span>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* In-App Notifications */}
            <div className="glass-panel rounded-2xl p-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sky-400">
                  <Bell className="h-5 w-5" />
                  <h2 className="font-display text-xl font-bold uppercase text-white">
                    Notifications {unreadCount > 0 && `(${unreadCount})`}
                  </h2>
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllRead}
                    className="inline-flex items-center gap-1 text-xs text-sky-400 hover:underline"
                  >
                    <CheckCheck className="h-3.5 w-3.5" /> Mark all read
                  </button>
                )}
              </div>

              {notifications.length === 0 ? (
                <p className="mt-4 text-sm text-slate-400">No notifications yet.</p>
              ) : (
                <ul className="mt-4 max-h-60 space-y-2.5 overflow-y-auto pr-1">
                  {notifications.map((n) => (
                    <li
                      key={n.id}
                      className={`rounded-xl border p-3 text-xs ${
                        n.is_read
                          ? "border-slate-200/10 bg-white/[0.01] text-slate-400"
                          : "border-sky-400/30 bg-sky-500/10 text-slate-200"
                      }`}
                    >
                      <p className="font-semibold text-white">{n.title}</p>
                      <p className="mt-1">{n.message}</p>
                      <p className="mt-1.5 text-[10px] text-slate-500">
                        {formatISTDateTime(n.created_at)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Announcements + Leaderboard Preview */}
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <div className="glass-panel rounded-2xl p-6">
          <div className="flex items-center gap-2 text-sky-400">
            <Megaphone className="h-5 w-5" />
            <h2 className="font-display text-xl font-bold uppercase text-white">
              Tournament Announcements
            </h2>
          </div>
          {announcements.length === 0 ? (
            <p className="mt-3 text-sm text-slate-400">No announcements published yet.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {announcements.map((a) => (
                <div
                  key={a.id}
                  className="rounded-xl border border-slate-200/10 bg-white/[0.02] p-4 text-sm"
                >
                  <p className="font-semibold text-white">{a.title}</p>
                  <p className="mt-1 text-xs text-slate-300">{a.message}</p>
                  <p className="mt-2 text-[10px] text-slate-500">
                    {formatISTDateTime(a.published_at)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="glass-panel rounded-2xl p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sky-400">
              <Trophy className="h-5 w-5" />
              <h2 className="font-display text-xl font-bold uppercase text-white">
                Leaderboard Standings
              </h2>
            </div>
            <Link href="/leaderboard" className="text-xs font-semibold text-sky-400 hover:underline">
              Full Leaderboard →
            </Link>
          </div>
          {leaderboardPreview.length === 0 ? (
            <p className="mt-3 text-sm text-slate-400">
              No published match standings yet. Results will appear after official organizer
              approval.
            </p>
          ) : (
            <div className="mt-4 space-y-2 text-xs">
              {leaderboardPreview.map((row, idx) => (
                <div
                  key={row.registration_id}
                  className="flex items-center justify-between rounded-xl border border-slate-200/10 bg-white/[0.02] px-4 py-2.5"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono-code font-bold text-sky-400">#{idx + 1}</span>
                    <span className="font-semibold text-white">{row.display_name}</span>
                  </div>
                  <div className="flex items-center gap-4 font-mono-code">
                    <span className="text-slate-400">{row.total_kills} Kills</span>
                    <span className="font-bold text-sky-300">{row.total_points} Pts</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
