"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  Box,
  Database,
  Image as ImageIcon,
  Layout,
  Palette,
  Search,
  Settings2,
  ShieldAlert,
  UserPlus,
  Users,
  Wrench,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { SignOutButton } from "@/components/ui/SignOutButton";
import { DirectVisualEditor } from "@/components/admin/DirectVisualEditor";
import { formatINR, formatISTDateTime } from "@/lib/utils";
import type {
  ActivityLog,
  Assets3DConfig,
  IntegrationsConfig,
  MaintenanceConfig,
  MediaGalleryConfig,
  Profile,
  RegistrationFormConfig,
  SiteContentConfig,
  ThemeConfig,
  Tournament,
  TournamentVisualOverrides,
  VisualSectionsConfig,
} from "@/types/database";

interface DbStats {
  profiles: number;
  registrations: number;
  payments: number;
  squads: number;
  matches: number;
  activityLogs: number;
  verifiedRevenue: number;
  pendingRevenue: number;
}

interface SuperAdminDashboardClientProps {
  tournament: Tournament;
  siteContent: SiteContentConfig;
  themeConfig: ThemeConfig;
  visualSections: VisualSectionsConfig;
  tournamentVisuals: TournamentVisualOverrides;
  assets3D: Assets3DConfig;
  mediaGallery: MediaGalleryConfig;
  regFormConfig: RegistrationFormConfig;
  maintenance: MaintenanceConfig;
  integrations: IntegrationsConfig;
  organizers: Profile[];
  players: Profile[];
  activityLogs: ActivityLog[];
  dbStats: DbStats;
}

type SuperTab = "visual" | "images" | "cms" | "organizers" | "players" | "system" | "logs";

export function SuperAdminDashboardClient({
  tournament,
  siteContent,
  themeConfig,
  visualSections,
  tournamentVisuals,
  assets3D,
  mediaGallery,
  regFormConfig,
  maintenance,
  integrations,
  organizers,
  players,
  activityLogs,
  dbStats,
}: SuperAdminDashboardClientProps) {
  const router = useRouter();
  const [tab, setTab] = useState<SuperTab>("visual");
  const [contentForm, setContentForm] = useState(siteContent);
  const [themeForm, setThemeForm] = useState(themeConfig);
  const [assetsForm, setAssetsForm] = useState(assets3D);
  const [mediaForm, setMediaForm] = useState<MediaGalleryConfig>(mediaGallery);
  const [regForm, setRegForm] = useState(regFormConfig);
  const [maintForm, setMaintForm] = useState(maintenance);
  const [intForm, setIntForm] = useState(integrations);
  const [playerQuery, setPlayerQuery] = useState("");

  const [newOrg, setNewOrg] = useState({
    full_name: "",
    email: "",
    phone: "",
    password: "",
  });

  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const filteredPlayers = useMemo(() => {
    const q = playerQuery.trim().toLowerCase();
    if (!q) return players;
    return players.filter(
      (p) =>
        p.full_name.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        (p.phone?.toLowerCase().includes(q) ?? false)
    );
  }, [players, playerQuery]);

  async function saveSuperSettings(settingsPayload: Record<string, unknown>, label: string) {
    setBusy(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/admin/super/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings: settingsPayload }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save settings");
      setStatusMsg(`${label} saved successfully.`);
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleMediaUpload(
    file: File,
    field:
      | "brand_logo_url"
      | "hero_bg_url"
      | "hero_showcase_url"
      | "characters_image_url"
      | "weapon_image_url"
      | "promo_banner_url"
      | "battlefield_image_url"
  ) {
    const supabase = createClient();
    if (!supabase) {
      setErrorMsg("Supabase client is not configured.");
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "png";
      const filePath = `media/${field}-${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from("site-assets")
        .upload(filePath, file, { upsert: true });
      if (error) throw error;
      const { data } = supabase.storage.from("site-assets").getPublicUrl(filePath);
      setMediaForm((prev) => ({ ...prev, [field]: data.publicUrl }));
      setStatusMsg(`Uploaded replacement for ${field}. Click 'Publish Image Changes' to go live.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Image upload failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleAssetUpload(file: File, target: "banner" | "glb") {
    const supabase = createClient();
    if (!supabase) return;
    setBusy(true);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || (target === "glb" ? "glb" : "png");
      const folder = target === "glb" ? "models" : "banners";
      const filePath = `${folder}/${target}-${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from("site-assets")
        .upload(filePath, file, { upsert: true });
      if (error) throw error;
      const { data } = supabase.storage.from("site-assets").getPublicUrl(filePath);
      if (target === "banner") {
        setThemeForm((prev) => ({ ...prev, hero_banner_url: data.publicUrl }));
        setStatusMsg("Hero banner uploaded! Click 'Save Theme & 3D Settings' to apply.");
      } else {
        setAssetsForm((prev) => ({ ...prev, custom_glb_url: data.publicUrl }));
        setStatusMsg("3D GLB asset uploaded! Click 'Save Theme & 3D Settings' to apply.");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Asset upload failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateOrganizer(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/admin/super/organizers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newOrg),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create organizer");
      setNewOrg({ full_name: "", email: "", phone: "", password: "" });
      setStatusMsg(`Organizer account created for ${data.email}.`);
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Creation failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleOrganizer(org: Profile) {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/super/organizers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: org.id, is_active: !org.is_active }),
      });
      if (!res.ok) throw new Error("Failed to toggle organizer");
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Error");
    } finally {
      setBusy(false);
    }
  }

  async function handleTogglePlayer(player: Profile) {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/super/players", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: player.id, is_active: !player.is_active }),
      });
      if (!res.ok) throw new Error("Failed to toggle player account");
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/10 pb-6">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.22em] text-sky-400">
            <ShieldAlert className="h-3.5 w-3.5" /> Protected Developer Control Plane
          </span>
          <h1 className="mt-1 font-display text-3xl font-bold uppercase text-metallic sm:text-4xl">
            DEVELOPER SUPER ADMIN DASHBOARD
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/admin/organizer"
            className="btn-silver rounded-xl px-4 py-2 text-xs font-semibold"
          >
            Open Organizer Console
          </Link>
          <SignOutButton />
        </div>
      </div>

      {/* Analytics & Database Statistics Strip */}
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
        {[
          { label: "Profiles", value: dbStats.profiles },
          { label: "Registrations", value: dbStats.registrations },
          { label: "Squads", value: dbStats.squads },
          { label: "Payments", value: dbStats.payments },
          { label: "Verified Rev", value: formatINR(dbStats.verifiedRevenue) },
          { label: "Pending Rev", value: formatINR(dbStats.pendingRevenue) },
          { label: "Matches", value: dbStats.matches },
          { label: "Audit Logs", value: dbStats.activityLogs },
        ].map((s) => (
          <div key={s.label} className="glass-panel rounded-xl p-4">
            <span className="flex items-center gap-1 text-[10px] uppercase tracking-widest text-slate-400">
              <Database className="h-3 w-3 text-sky-400" /> {s.label}
            </span>
            <p className="mt-1.5 font-mono-code text-xl font-bold text-white">{s.value}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap gap-2">
        {[
          { key: "visual", label: "Direct Visual Editor", icon: Layout },
          { key: "images", label: "Image & Media Manager", icon: ImageIcon },
          { key: "cms", label: "Theme, 3D Assets & Forms", icon: Palette },
          { key: "organizers", label: "Organizer Accounts", icon: UserPlus },
          { key: "players", label: "Player Management", icon: Users },
          { key: "system", label: "Maintenance & Integrations", icon: Wrench },
          { key: "logs", label: "Activity Logs", icon: Activity },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key as SuperTab)}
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

      {statusMsg && (
        <div className="mt-4 rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="mt-4 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* TAB 1: DIRECT VISUAL WEBSITE EDITOR */}
      {tab === "visual" && (
        <div className="mt-6">
          <DirectVisualEditor
            mode="super_admin"
            tournament={tournament}
            visualSections={visualSections}
            tournamentVisuals={tournamentVisuals}
          />
        </div>
      )}

      {/* TAB 1B: IMAGE & MEDIA MANAGER */}
      {tab === "images" && (
        <div className="mt-6 space-y-6">
          <div className="glass-panel rounded-2xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/10 pb-4">
              <div>
                <h2 className="font-display text-2xl font-bold uppercase text-metallic">
                  Image & Promotional Media Manager
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Preview, replace, upload to Supabase Storage, and toggle homepage image sections.
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  saveSuperSettings({ media_gallery_config: mediaForm }, "Image & Media gallery")
                }
                className="btn-frost rounded-xl px-6 py-2.5 text-xs uppercase tracking-wider"
              >
                {busy ? "Publishing..." : "Publish Image Changes"}
              </button>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {[
                { key: "show_hero_showcase" as const, label: "Hero Showcase Card" },
                { key: "show_weapon_gallery" as const, label: "Weapon Highlight" },
                { key: "show_characters_section" as const, label: "Featured Characters" },
                { key: "show_promo_gallery" as const, label: "Promo Banner" },
                { key: "show_battlefield_section" as const, label: "Battlefield Zone" },
              ].map((toggle) => (
                <label
                  key={toggle.key}
                  className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200/10 bg-white/[0.03] p-3 text-xs text-slate-200"
                >
                  <input
                    type="checkbox"
                    checked={mediaForm[toggle.key]}
                    onChange={(e) =>
                      setMediaForm({ ...mediaForm, [toggle.key]: e.target.checked })
                    }
                    className="accent-sky-400"
                  />
                  <span>{toggle.label}</span>
                </label>
              ))}
            </div>

            <div className="mt-6 grid gap-5 md:grid-cols-2">
              {(
                [
                  { key: "hero_showcase_url", label: "Hero Showcase Image" },
                  { key: "hero_bg_url", label: "Hero Battlefield Background" },
                  { key: "characters_image_url", label: "Featured Squad Characters" },
                  { key: "weapon_image_url", label: "Featured Weapon Showcase" },
                  { key: "promo_banner_url", label: "Promotional Tournament Banner" },
                  { key: "battlefield_image_url", label: "Winter Battlefield Drop Zone" },
                  { key: "brand_logo_url", label: "Free Fire Emblem Logo" },
                ] as const
              ).map((slot) => (
                <div
                  key={slot.key}
                  className="rounded-xl border border-slate-200/15 bg-white/[0.02] p-4"
                >
                  <p className="text-xs font-semibold uppercase tracking-wider text-sky-300">
                    {slot.label}
                  </p>
                  {mediaForm[slot.key] && (
                    <div className="mt-3 overflow-hidden rounded-lg border border-slate-200/10 bg-black/40">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={mediaForm[slot.key]}
                        alt={slot.label}
                        className="h-36 w-full object-cover"
                      />
                    </div>
                  )}
                  <input
                    type="text"
                    value={mediaForm[slot.key]}
                    onChange={(e) =>
                      setMediaForm({ ...mediaForm, [slot.key]: e.target.value })
                    }
                    className="input-esports mt-3 font-mono-code text-xs"
                  />
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleMediaUpload(f, slot.key);
                    }}
                    className="input-esports mt-2 text-xs"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: THEME, 3D ASSETS & FORMS */}
      {tab === "cms" && (
        <div className="mt-6 space-y-6">
          <div className="glass-panel rounded-2xl p-6">
            <div className="flex items-center gap-2 text-sky-400">
              <Palette className="h-5 w-5" />
              <h2 className="font-display text-xl font-bold uppercase text-white">
                Global Content, Theme & 3D Asset Controls
              </h2>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-slate-400">Hero Eyebrow</label>
                <input
                  type="text"
                  value={contentForm.hero_eyebrow}
                  onChange={(e) =>
                    setContentForm({ ...contentForm, hero_eyebrow: e.target.value })
                  }
                  className="input-esports"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Hero Title</label>
                <input
                  type="text"
                  value={contentForm.hero_title}
                  onChange={(e) =>
                    setContentForm({ ...contentForm, hero_title: e.target.value })
                  }
                  className="input-esports"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs text-slate-400">Hero Subtitle</label>
                <input
                  type="text"
                  value={contentForm.hero_subtitle}
                  onChange={(e) =>
                    setContentForm({ ...contentForm, hero_subtitle: e.target.value })
                  }
                  className="input-esports"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs text-slate-400">
                  Affiliation Disclaimer
                </label>
                <textarea
                  rows={2}
                  value={contentForm.disclaimer}
                  onChange={(e) =>
                    setContentForm({ ...contentForm, disclaimer: e.target.value })
                  }
                  className="input-esports"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Primary Accent Color</label>
                <input
                  type="text"
                  value={themeForm.accent_color}
                  onChange={(e) => setThemeForm({ ...themeForm, accent_color: e.target.value })}
                  className="input-esports font-mono-code"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  Upload Hero Banner Image
                </label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleAssetUpload(f, "banner");
                  }}
                  className="input-esports text-xs"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={themeForm.enable_3d_hero}
                  onChange={(e) =>
                    setThemeForm({ ...themeForm, enable_3d_hero: e.target.checked })
                  }
                  className="accent-sky-400"
                />
                Enable Three.js 3D Hero Scene
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={themeForm.enable_snow_particles}
                  onChange={(e) =>
                    setThemeForm({ ...themeForm, enable_snow_particles: e.target.checked })
                  }
                  className="accent-sky-400"
                />
                Enable 3D Snow Particles
              </label>
            </div>

            <div className="mt-6 border-t border-slate-200/10 pt-5">
              <div className="flex items-center gap-2 text-sky-400">
                <Box className="h-4 w-4" />
                <h3 className="font-display text-lg font-bold uppercase text-white">
                  3D Asset Management
                </h3>
              </div>
              <div className="mt-3 grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs text-slate-400">3D Hero Showcase Mode</label>
                  <select
                    value={assetsForm.hero_showcase_mode}
                    onChange={(e) =>
                      setAssetsForm({
                        ...assetsForm,
                        hero_showcase_mode: e.target.value as Assets3DConfig["hero_showcase_mode"],
                      })
                    }
                    className="input-esports text-xs"
                  >
                    <option value="character_and_rifle">Operative + Tactical Rifle</option>
                    <option value="rifle_only">Tactical Rifle Showcase</option>
                    <option value="monolith">Operative + Battlefield</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Snow Particle Count</label>
                  <input
                    type="number"
                    min={50}
                    max={600}
                    value={assetsForm.snow_count}
                    onChange={(e) =>
                      setAssetsForm({ ...assetsForm, snow_count: Number(e.target.value) })
                    }
                    className="input-esports text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">
                    Red Accent Light Intensity
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    max={3}
                    value={assetsForm.red_accent_intensity}
                    onChange={(e) =>
                      setAssetsForm({
                        ...assetsForm,
                        red_accent_intensity: Number(e.target.value),
                      })
                    }
                    className="input-esports text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="mt-6 border-t border-slate-200/10 pt-5">
              <h3 className="font-display text-lg font-bold uppercase text-white">
                Registration Form Controls
              </h3>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={regForm.allow_individual}
                    onChange={(e) =>
                      setRegForm({ ...regForm, allow_individual: e.target.checked })
                    }
                    className="accent-sky-400"
                  />
                  Allow Individual Player Registrations
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={regForm.allow_squad}
                    onChange={(e) => setRegForm({ ...regForm, allow_squad: e.target.checked })}
                    className="accent-sky-400"
                  />
                  Allow Squad of Four Registrations
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={regForm.require_state_city}
                    onChange={(e) =>
                      setRegForm({ ...regForm, require_state_city: e.target.checked })
                    }
                    className="accent-sky-400"
                  />
                  Require State & City on Individual Form
                </label>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs text-slate-400">
                    Eligibility Confirmation Label
                  </label>
                  <input
                    type="text"
                    value={regForm.min_age_label}
                    onChange={(e) => setRegForm({ ...regForm, min_age_label: e.target.value })}
                    className="input-esports"
                  />
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() =>
                saveSuperSettings(
                  {
                    site_content: contentForm,
                    theme_config: themeForm,
                    assets_3d: assetsForm,
                    registration_form_config: regForm,
                  },
                  "Theme, 3D Assets, and Form configuration"
                )
              }
              className="btn-frost mt-6 rounded-xl px-6 py-3 text-xs uppercase tracking-wider"
            >
              {busy ? "Saving..." : "Save Theme & 3D Settings"}
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: ORGANIZER ACCOUNTS */}
      {tab === "organizers" && (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <div className="glass-panel rounded-2xl p-6 lg:col-span-5">
            <h2 className="font-display text-xl font-bold uppercase text-white">
              Create Organizer Account
            </h2>
            <form onSubmit={handleCreateOrganizer} className="mt-4 space-y-3">
              <input
                type="text"
                required
                value={newOrg.full_name}
                onChange={(e) => setNewOrg({ ...newOrg, full_name: e.target.value })}
                placeholder="Organizer Full Name"
                className="input-esports"
              />
              <input
                type="email"
                required
                value={newOrg.email}
                onChange={(e) => setNewOrg({ ...newOrg, email: e.target.value })}
                placeholder="Organizer Email"
                className="input-esports"
              />
              <input
                type="tel"
                value={newOrg.phone}
                onChange={(e) => setNewOrg({ ...newOrg, phone: e.target.value })}
                placeholder="Phone (optional)"
                className="input-esports"
              />
              <input
                type="password"
                required
                minLength={8}
                value={newOrg.password}
                onChange={(e) => setNewOrg({ ...newOrg, password: e.target.value })}
                placeholder="Temporary Password (min 8 chars)"
                className="input-esports"
              />
              <button
                type="submit"
                disabled={busy}
                className="btn-frost w-full rounded-xl py-3 text-xs uppercase tracking-wider"
              >
                Create Organizer Account
              </button>
            </form>
          </div>

          <div className="glass-panel rounded-2xl p-6 lg:col-span-7">
            <h2 className="font-display text-xl font-bold uppercase text-white">
              Organizer Accounts
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Organizers cannot modify Developer Super Admin access, service keys, or protected
              system settings.
            </p>
            <div className="mt-4 space-y-3">
              {organizers.length === 0 ? (
                <p className="text-sm text-slate-400">No organizer accounts created yet.</p>
              ) : (
                organizers.map((org) => (
                  <div
                    key={org.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/10 bg-white/[0.02] p-4"
                  >
                    <div>
                      <p className="font-semibold text-white">{org.full_name || org.email}</p>
                      <p className="text-xs text-slate-400">{org.email}</p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleToggleOrganizer(org)}
                      className={`rounded-xl px-3.5 py-2 text-xs font-semibold ${
                        org.is_active
                          ? "border border-emerald-400/35 bg-emerald-500/15 text-emerald-300"
                          : "border border-rose-400/35 bg-rose-500/15 text-rose-300"
                      }`}
                    >
                      {org.is_active ? "Active (Suspend)" : "Suspended (Reactivate)"}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: PLAYER MANAGEMENT */}
      {tab === "players" && (
        <div className="mt-6 space-y-4">
          <div className="glass-panel rounded-2xl p-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={playerQuery}
                onChange={(e) => setPlayerQuery(e.target.value)}
                placeholder="Search players by name, email, or phone..."
                className="input-esports pl-10"
              />
            </div>
          </div>
          <div className="glass-panel overflow-hidden rounded-2xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="border-b border-slate-200/10 bg-white/[0.03] text-xs uppercase text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Player</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Phone</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/10">
                  {filteredPlayers.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 font-semibold text-white">
                        {p.full_name || "Unnamed Player"}
                      </td>
                      <td className="px-4 py-3 text-slate-300">{p.email}</td>
                      <td className="px-4 py-3 text-slate-400">{p.phone || "—"}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            p.is_active
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-rose-500/15 text-rose-300"
                          }`}
                        >
                          {p.is_active ? "Active" : "Suspended"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleTogglePlayer(p)}
                          className="text-xs text-sky-400 hover:underline"
                        >
                          {p.is_active ? "Suspend" : "Activate"}
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredPlayers.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                        No player profiles found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: MAINTENANCE & INTEGRATIONS */}
      {tab === "system" && (
        <div className="mt-6 glass-panel rounded-2xl p-6">
          <div className="flex items-center gap-2 text-sky-400">
            <Settings2 className="h-5 w-5" />
            <h2 className="font-display text-xl font-bold uppercase text-white">
              Maintenance Mode & Integrations
            </h2>
          </div>

          <div className="mt-5 space-y-4">
            <label className="flex items-center gap-3 rounded-xl border border-rose-400/25 bg-rose-500/5 p-4 text-sm text-slate-200">
              <input
                type="checkbox"
                checked={maintForm.enabled}
                onChange={(e) => setMaintForm({ ...maintForm, enabled: e.target.checked })}
                className="h-4 w-4 accent-rose-400"
              />
              <span>Enable Public Website Maintenance Mode (Super Admin retains bypass access)</span>
            </label>

            <div>
              <label className="mb-1 block text-xs text-slate-400">Maintenance Message</label>
              <input
                type="text"
                value={maintForm.message}
                onChange={(e) => setMaintForm({ ...maintForm, message: e.target.value })}
                className="input-esports"
              />
            </div>

            <div className="grid gap-3 pt-3 sm:grid-cols-2">
              <label className="flex items-center gap-2 rounded-xl border border-slate-200/10 p-3 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={intForm.razorpay_v2_enabled}
                  onChange={(e) =>
                    setIntForm({ ...intForm, razorpay_v2_enabled: e.target.checked })
                  }
                  className="accent-sky-400"
                />
                Version 2 Razorpay Gateway Flag (Disabled in V1)
              </label>
              <label className="flex items-center gap-2 rounded-xl border border-slate-200/10 p-3 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={intForm.email_notifications_enabled}
                  onChange={(e) =>
                    setIntForm({ ...intForm, email_notifications_enabled: e.target.checked })
                  }
                  className="accent-sky-400"
                />
                Transactional Email Notifications Hook
              </label>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() =>
                saveSuperSettings(
                  { maintenance_mode: maintForm, integrations: intForm },
                  "System & Integration settings"
                )
              }
              className="btn-frost rounded-xl px-6 py-3 text-xs uppercase tracking-wider"
            >
              Save System Settings
            </button>
          </div>
        </div>
      )}

      {/* TAB 6: ACTIVITY LOGS */}
      {tab === "logs" && (
        <div className="mt-6 glass-panel overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200/10 bg-white/[0.03] uppercase text-slate-400">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">Metadata</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/10">
                {activityLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-3 font-mono-code text-slate-400">
                      {formatISTDateTime(log.created_at)}
                    </td>
                    <td className="px-4 py-3 font-semibold text-sky-300">{log.action}</td>
                    <td className="px-4 py-3 text-slate-300">
                      {log.entity_type} {log.entity_id ? `(${log.entity_id})` : ""}
                    </td>
                    <td className="px-4 py-3 font-mono-code text-slate-400">
                      {JSON.stringify(log.metadata)}
                    </td>
                  </tr>
                ))}
                {activityLogs.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                      No activity logs recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
