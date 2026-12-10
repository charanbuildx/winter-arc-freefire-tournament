"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, Layout, Palette, Save, Sparkles, Upload } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type {
  Tournament,
  TournamentVisualOverrides,
  VisualSectionsConfig,
} from "@/types/database";

interface DirectVisualEditorProps {
  mode: "super_admin" | "organizer";
  tournament: Tournament;
  visualSections: VisualSectionsConfig;
  tournamentVisuals: TournamentVisualOverrides;
}

type SectionKey = "hero" | "weapons" | "character" | "prize" | "categories";

export function DirectVisualEditor({
  mode,
  tournament,
  visualSections,
  tournamentVisuals,
}: DirectVisualEditorProps) {
  const router = useRouter();
  const isSuper = mode === "super_admin";

  const [selectedSection, setSelectedSection] = useState<SectionKey>("hero");
  const [sections, setSections] = useState<VisualSectionsConfig>(visualSections);
  const [orgVisuals, setOrgVisuals] = useState<TournamentVisualOverrides>(tournamentVisuals);
  const [tourInfo, setTourInfo] = useState({
    title: tournament.title,
    prize_pool: tournament.prize_pool ?? "₹1,000",
    individual_fee: tournament.individual_fee,
    squad_fee: tournament.squad_fee,
    registration_limit: tournament.registration_limit ? String(tournament.registration_limit) : "12",
  });

  const [previewMode, setPreviewMode] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function uploadBanner(file: File) {
    const supabase = createClient();
    if (!supabase) {
      setErr("Supabase is not configured.");
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "png";
      const path = `banners/visual-${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from("site-assets")
        .upload(path, file, { upsert: true });
      if (error) throw error;
      const { data } = supabase.storage.from("site-assets").getPublicUrl(path);
      if (isSuper) {
        setSections((prev) => ({
          ...prev,
          hero: { ...prev.hero, banner_image_url: data.publicUrl },
        }));
      } else {
        setOrgVisuals((prev) => ({ ...prev, banner_image_url: data.publicUrl }));
      }
      setMsg("Banner image uploaded! Click Publish Changes to make it live.");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  async function publishChanges() {
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      if (isSuper) {
        const resSettings = await fetch("/api/admin/super/settings", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            settings: {
              visual_sections: sections,
              tournament_visual_overrides: orgVisuals,
            },
          }),
        });
        if (!resSettings.ok) {
          const d = await resSettings.json();
          throw new Error(d.error || "Failed to save visual sections");
        }
      }

      const resTour = await fetch("/api/admin/organizer/tournament", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tournament_id: tournament.id,
          tournament: {
            title: tourInfo.title,
            prize_pool: tourInfo.prize_pool || null,
            individual_fee: Number(tourInfo.individual_fee),
            squad_fee: Number(tourInfo.squad_fee),
            registration_limit: tourInfo.registration_limit
              ? Number(tourInfo.registration_limit)
              : null,
          },
          settings: {
            tournament_visual_overrides: orgVisuals,
          },
        }),
      });
      if (!resTour.ok) {
        const d = await resTour.json();
        throw new Error(d.error || "Failed to save tournament visual overrides");
      }

      setMsg("Changes published to Supabase! Refresh the homepage to verify live updates.");
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Publish failed");
    } finally {
      setBusy(false);
    }
  }

  const activeHeading =
    selectedSection === "hero"
      ? sections.hero.heading
      : sections[selectedSection].heading;
  const activeDesc =
    selectedSection === "hero"
      ? sections.hero.description
      : sections[selectedSection].description;

  return (
    <div className="space-y-6">
      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-5">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-sky-400">
            <Layout className="h-4 w-4" />
            {isSuper
              ? "Developer Full Visual Website Editor"
              : "Organizer Restricted Visual Editor"}
          </span>
          <p className="mt-1 text-xs text-slate-400">
            {isSuper
              ? "Select any website section below, edit headings, descriptions, button labels, colors, banners, and tournament values with live preview."
              : "Edit tournament headings, overview text, CTA button label, banner image, prize pool, and slots with live preview."}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setPreviewMode((p) => !p)}
            className="btn-silver inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
          >
            <Eye className="h-3.5 w-3.5 text-sky-400" />
            <span>{previewMode ? "Hide Preview" : "Show Live Preview"}</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={publishChanges}
            className="btn-frost inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs uppercase tracking-wider"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{busy ? "Publishing..." : "Save & Publish"}</span>
          </button>
        </div>
      </div>

      {msg && (
        <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-xs text-rose-200">
          {err}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Controls */}
        <div className="glass-panel space-y-5 rounded-2xl p-6 lg:col-span-6">
          {isSuper ? (
            <>
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-300">
                  1. Select Website Section to Edit
                </label>
                <div className="flex flex-wrap gap-2">
                  {(["hero", "weapons", "character", "prize", "categories"] as SectionKey[]).map(
                    (key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setSelectedSection(key)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold uppercase ${
                          selectedSection === key
                            ? "bg-sky-500/25 text-sky-200 border border-sky-400/50"
                            : "border border-slate-200/15 bg-white/5 text-slate-400"
                        }`}
                      >
                        {key}
                      </button>
                    )
                  )}
                </div>
              </div>

              <div className="space-y-3 border-t border-slate-200/10 pt-4">
                <label className="block text-xs text-slate-400">Section Heading</label>
                <input
                  type="text"
                  value={activeHeading}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSections((prev) => ({
                      ...prev,
                      [selectedSection]: { ...prev[selectedSection], heading: val },
                    }));
                  }}
                  className="input-esports"
                />

                {selectedSection === "hero" && (
                  <>
                    <label className="block text-xs text-slate-400">Hero Subheading</label>
                    <input
                      type="text"
                      value={sections.hero.subheading}
                      onChange={(e) =>
                        setSections((prev) => ({
                          ...prev,
                          hero: { ...prev.hero, subheading: e.target.value },
                        }))
                      }
                      className="input-esports"
                    />
                  </>
                )}

                <label className="block text-xs text-slate-400">Section Description</label>
                <textarea
                  rows={3}
                  value={activeDesc}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSections((prev) => ({
                      ...prev,
                      [selectedSection]: { ...prev[selectedSection], description: val },
                    }));
                  }}
                  className="input-esports"
                />

                {selectedSection === "hero" && (
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs text-slate-400">Primary Button</label>
                      <input
                        type="text"
                        value={sections.hero.primary_cta_label}
                        onChange={(e) => {
                          const v = e.target.value;
                          setSections((prev) => ({
                            ...prev,
                            hero: { ...prev.hero, primary_cta_label: v },
                          }));
                          setOrgVisuals((prev) => ({ ...prev, cta_button_label: v }));
                        }}
                        className="input-esports text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-400">Secondary Button</label>
                      <input
                        type="text"
                        value={sections.hero.secondary_cta_label}
                        onChange={(e) =>
                          setSections((prev) => ({
                            ...prev,
                            hero: { ...prev.hero, secondary_cta_label: e.target.value },
                          }))
                        }
                        className="input-esports text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 flex items-center gap-1 text-xs text-slate-400">
                        <Palette className="h-3 w-3" /> Accent Hex
                      </label>
                      <input
                        type="color"
                        value={sections.hero.accent_color || "#38bdf8"}
                        onChange={(e) =>
                          setSections((prev) => ({
                            ...prev,
                            hero: { ...prev.hero, accent_color: e.target.value },
                          }))
                        }
                        className="h-10 w-full cursor-pointer rounded-xl border border-slate-200/15 bg-black/50 p-1"
                      />
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <label className="block text-xs text-slate-400">Overview Card Heading</label>
              <input
                type="text"
                value={orgVisuals.overview_heading}
                onChange={(e) =>
                  setOrgVisuals({ ...orgVisuals, overview_heading: e.target.value })
                }
                className="input-esports"
              />
              <label className="block text-xs text-slate-400">Overview Description</label>
              <textarea
                rows={2}
                value={orgVisuals.overview_description}
                onChange={(e) =>
                  setOrgVisuals({ ...orgVisuals, overview_description: e.target.value })
                }
                className="input-esports"
              />
              <label className="block text-xs text-slate-400">Register Button Label</label>
              <input
                type="text"
                value={orgVisuals.cta_button_label}
                onChange={(e) =>
                  setOrgVisuals({ ...orgVisuals, cta_button_label: e.target.value })
                }
                className="input-esports"
              />
            </div>
          )}

          {/* Shared Tournament & Banner Controls */}
          <div className="space-y-3 border-t border-slate-200/10 pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-sky-300">
              Tournament Core Display & Banner
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs text-slate-400">Tournament Title</label>
                <input
                  type="text"
                  value={tourInfo.title}
                  onChange={(e) => setTourInfo({ ...tourInfo, title: e.target.value })}
                  className="input-esports text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Prize Pool</label>
                <input
                  type="text"
                  value={tourInfo.prize_pool}
                  onChange={(e) => setTourInfo({ ...tourInfo, prize_pool: e.target.value })}
                  className="input-esports text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Slot Limit</label>
                <input
                  type="number"
                  value={tourInfo.registration_limit}
                  onChange={(e) =>
                    setTourInfo({ ...tourInfo, registration_limit: e.target.value })
                  }
                  className="input-esports text-xs"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-400">Upload Banner Image</label>
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-sky-400/35 bg-white/[0.02] px-4 py-2.5 text-xs text-slate-300 hover:border-sky-400/70">
                <Upload className="h-4 w-4 text-sky-400" />
                <span>Choose PNG / JPG / WEBP banner</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) uploadBanner(f);
                  }}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Right Live Preview */}
        {previewMode && (
          <div className="glass-panel rounded-2xl p-6 lg:col-span-6">
            <div className="mb-4 flex items-center justify-between border-b border-slate-200/10 pb-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-sky-300">
                <Sparkles className="h-3.5 w-3.5" /> Live Visual Preview
              </span>
              <span className="text-[11px] text-slate-400">{selectedSection.toUpperCase()}</span>
            </div>

            <div
              className="relative overflow-hidden rounded-2xl border border-slate-200/15 bg-[#050608] p-6"
              style={{
                boxShadow: `0 0 40px ${sections.hero.accent_color}22`,
              }}
            >
              {(isSuper ? sections.hero.banner_image_url : orgVisuals.banner_image_url) && (
                <div
                  className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-25"
                  style={{
                    backgroundImage: `url(${
                      isSuper ? sections.hero.banner_image_url : orgVisuals.banner_image_url
                    })`,
                  }}
                />
              )}

              <div className="relative z-10">
                <span className="inline-block rounded-full border border-sky-400/35 bg-sky-500/15 px-3 py-1 text-[10px] font-semibold uppercase tracking-widest text-sky-300">
                  {tourInfo.title}
                </span>
                <h2 className="mt-4 font-display text-3xl font-bold uppercase text-metallic">
                  {isSuper ? activeHeading : orgVisuals.overview_heading}
                </h2>
                {isSuper && selectedSection === "hero" && (
                  <p className="mt-1 font-display text-sm font-semibold tracking-wider text-sky-300">
                    {sections.hero.subheading}
                  </p>
                )}
                <p className="mt-3 text-xs leading-relaxed text-slate-300">
                  {isSuper ? activeDesc : orgVisuals.overview_description}
                </p>

                <div className="mt-5 flex flex-wrap gap-3 text-xs">
                  <span
                    className="rounded-xl px-4 py-2 font-bold text-black"
                    style={{ backgroundColor: sections.hero.accent_color || "#38bdf8" }}
                  >
                    {orgVisuals.cta_button_label || sections.hero.primary_cta_label}
                  </span>
                  <span className="rounded-xl border border-slate-200/20 bg-white/5 px-4 py-2 text-slate-200">
                    Prize: {tourInfo.prize_pool} • {tourInfo.registration_limit || "Unlimited"} Slots
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
