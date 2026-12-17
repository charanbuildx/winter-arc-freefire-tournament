"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Eye,
  Plus,
  RefreshCw,
  Save,
  Send,
  Sliders,
  Trash2,
  Trophy,
  Users,
} from "lucide-react";
import {
  generateRoundBasedFixtures,
  type FixtureParticipant,
  type GeneratedFixtureMatch,
} from "@/lib/fixtures/generator";
import { formatISTDateTime } from "@/lib/utils";
import type { Match, RegistrationType } from "@/types/database";
import type { NormalizedRegistrationRow } from "./types";

interface MatchFixturesSectionProps {
  tournamentId: string;
  tournamentDate: string;
  rows: NormalizedRegistrationRow[];
  existingMatches: Match[];
  onStatus: (msg: string | null, err?: string | null) => void;
  onJumpToLeaderboard: () => void;
}

type EligibilityMode = "approved" | "approved_or_verifying" | "all_active";

export function MatchFixturesSection({
  tournamentId,
  tournamentDate,
  rows,
  existingMatches,
  onStatus,
  onJumpToLeaderboard,
}: MatchFixturesSectionProps) {
  const router = useRouter();
  const [category, setCategory] = useState<RegistrationType>("squad");
  const [eligibility, setEligibility] = useState<EligibilityMode>("approved");
  const [excludedIds, setExcludedIds] = useState<Set<string>>(new Set());
  const [rounds, setRounds] = useState(2);
  const [maxPerLobby, setMaxPerLobby] = useState(12);
  const [matchDate, setMatchDate] = useState(tournamentDate || "2026-12-20");
  const [startTime, setStartTime] = useState("18:00");
  const [breakMinutes, setBreakMinutes] = useState(15);
  const [lobbyPrefix, setLobbyPrefix] = useState("Lobby");
  const [matchNotes, setMatchNotes] = useState(
    "Report 10 minutes before match time. Custom Room ID & Password appear in your dashboard once verified."
  );
  const [shuffleSeed, setShuffleSeed] = useState(101);
  const [previewFixtures, setPreviewFixtures] = useState<GeneratedFixtureMatch[]>([]);
  const [playerPreviewOpen, setPlayerPreviewOpen] = useState(false);
  const [saveMode, setSaveMode] = useState<"append" | "replace_drafts">("append");
  const [saving, setSaving] = useState(false);
  const [addingByMatch, setAddingByMatch] = useState<Record<string, string>>({});

  const eligiblePool = useMemo<FixtureParticipant[]>(() => {
    return rows
      .filter((r) => r.registration_type === category)
      .filter((r) => {
        if (r.registration_status === "cancelled" || r.registration_status === "rejected") {
          return false;
        }
        if (eligibility === "approved") {
          return r.registration_status === "approved";
        }
        if (eligibility === "approved_or_verifying") {
          return (
            r.registration_status === "approved" ||
            r.registration_status === "under_verification"
          );
        }
        return true;
      })
      .map((r) => ({
        registration_id: r.id,
        registration_code: r.registration_code,
        registration_type: r.registration_type,
        display_name: r.squad?.squad_name || r.free_fire_name || r.player_name,
        captain_name:
          r.registration_type === "squad" ? r.squad?.captain_name || r.player_name : null,
      }));
  }, [rows, category, eligibility]);

  const selectedParticipants = useMemo(
    () => eligiblePool.filter((p) => !excludedIds.has(p.registration_id)),
    [eligiblePool, excludedIds]
  );

  function toggleEligibilitySelect(regId: string) {
    setExcludedIds((prev) => {
      const next = new Set(prev);
      if (next.has(regId)) next.delete(regId);
      else next.add(regId);
      return next;
    });
  }

  function handleGeneratePreview(newSeed?: number) {
    onStatus(null, null);
    if (selectedParticipants.length === 0) {
      onStatus(
        null,
        `No ${category} participants match the selected eligibility filter (${eligibility.replace(/_/g, " ")}).`
      );
      return;
    }
    const seed = newSeed ?? shuffleSeed;
    const generated = generateRoundBasedFixtures(selectedParticipants, {
      category,
      rounds,
      maxPerLobby,
      matchDate,
      startTime,
      breakMinutes,
      lobbyPrefix,
      matchNotes,
      shuffleSeed: seed,
    });
    setPreviewFixtures(generated);
    setShuffleSeed(seed);
    onStatus(
      `Generated ${generated.length} match lobby preview(s). Review and click Save as Draft or Publish Fixtures.`
    );
  }

  function updatePreviewField(
    tempId: string,
    patch: Partial<Pick<GeneratedFixtureMatch, "lobby_name" | "match_name" | "match_date_iso" | "match_notes">>
  ) {
    setPreviewFixtures((prev) =>
      prev.map((m) => (m.tempId === tempId ? { ...m, ...patch } : m))
    );
  }

  function moveParticipant(fromTempId: string, toTempId: string, regId: string) {
    if (!toTempId || fromTempId === toTempId) return;
    setPreviewFixtures((prev) => {
      const fromMatch = prev.find((m) => m.tempId === fromTempId);
      const target = fromMatch?.participants.find((p) => p.registration_id === regId);
      if (!target) return prev;
      return prev.map((m) => {
        if (m.tempId === fromTempId) {
          return {
            ...m,
            participants: m.participants.filter((p) => p.registration_id !== regId),
          };
        }
        if (m.tempId === toTempId) {
          if (m.participants.some((p) => p.registration_id === regId)) return m;
          return { ...m, participants: [...m.participants, target] };
        }
        return m;
      });
    });
  }

  function removeParticipant(tempId: string, regId: string) {
    setPreviewFixtures((prev) =>
      prev.map((m) =>
        m.tempId === tempId
          ? {
              ...m,
              participants: m.participants.filter((p) => p.registration_id !== regId),
            }
          : m
      )
    );
  }

  function addParticipantToMatch(tempId: string, regId: string) {
    if (!regId) return;
    const item = eligiblePool.find((p) => p.registration_id === regId);
    if (!item) return;
    setPreviewFixtures((prev) =>
      prev.map((m) => {
        if (m.tempId !== tempId) return m;
        if (m.participants.some((p) => p.registration_id === regId)) return m;
        return { ...m, participants: [...m.participants, item] };
      })
    );
    setAddingByMatch((prev) => ({ ...prev, [tempId]: "" }));
  }

  async function persistFixtures(publish: boolean) {
    if (previewFixtures.length === 0) return;
    setSaving(true);
    onStatus(null, null);
    try {
      const res = await fetch("/api/admin/organizer/fixtures", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tournament_id: tournamentId,
          mode: saveMode,
          publish,
          fixtures: previewFixtures.map((m) => ({
            round_number: m.round_number,
            match_number: m.match_number,
            lobby_name: m.lobby_name,
            match_name: m.match_name,
            match_date_iso: m.match_date_iso,
            category: m.category,
            max_participants: m.max_participants,
            match_notes: m.match_notes,
            participant_ids: m.participants.map((p) => p.registration_id),
          })),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; count?: number };
      if (!res.ok) throw new Error(data.error || "Failed to save match fixtures");

      onStatus(
        publish
          ? `Published ${data.count ?? previewFixtures.length} match fixture(s) to the public Match Schedule.`
          : `Saved ${data.count ?? previewFixtures.length} draft match fixture(s). Players cannot see drafts until published.`
      );
      setPreviewFixtures([]);
      router.refresh();
    } catch (err) {
      onStatus(null, err instanceof Error ? err.message : "Failed to save fixtures");
    } finally {
      setSaving(false);
    }
  }

  async function toggleSavedPublish(match: Match) {
    setSaving(true);
    onStatus(null, null);
    try {
      const res = await fetch("/api/admin/organizer/fixtures", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          match_id: match.id,
          is_published: !match.is_published,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to update fixture publish state");
      onStatus(
        !match.is_published
          ? `Published "${match.match_name}" to public Match Schedule.`
          : `Moved "${match.match_name}" back to Draft.`
      );
      router.refresh();
    } catch (err) {
      onStatus(null, err instanceof Error ? err.message : "Update failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold uppercase text-metallic">
            MATCH FIXTURES &amp; SCHEDULING
          </h2>
          <p className="text-xs text-slate-400">
            Round-based fair lobby generator (Asia/Kolkata IST). Drafts stay hidden until explicitly
            published.
          </p>
        </div>
        <button
          type="button"
          onClick={onJumpToLeaderboard}
          className="btn-silver inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold"
        >
          <Trophy className="h-3.5 w-3.5 text-sky-400" />
          <span>Enter Match Scores &amp; Leaderboard</span>
        </button>
      </div>

      {/* Generator Settings + Participant Eligibility */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="glass-panel rounded-2xl p-6 lg:col-span-7">
          <div className="flex items-center gap-2 text-sky-400">
            <Sliders className="h-5 w-5" />
            <h3 className="font-display text-xl font-bold uppercase text-white">
              Fixture Generator Settings
            </h3>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-400">Tournament Category</label>
              <select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value as RegistrationType);
                  setExcludedIds(new Set());
                }}
                className="input-esports text-xs"
              >
                <option value="squad">Squad (4-Player Teams)</option>
                <option value="individual">Individual (Solo Competitors)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Eligibility Rule</label>
              <select
                value={eligibility}
                onChange={(e) => {
                  setEligibility(e.target.value as EligibilityMode);
                  setExcludedIds(new Set());
                }}
                className="input-esports text-xs"
              >
                <option value="approved">Approved Registrations Only</option>
                <option value="approved_or_verifying">Approved + Under Verification</option>
                <option value="all_active">All Active (incl. Pending Payment)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Number of Rounds</label>
              <input
                type="number"
                min={1}
                max={8}
                value={rounds}
                onChange={(e) => setRounds(Number(e.target.value))}
                className="input-esports text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">
                Max {category === "squad" ? "Squads" : "Players"} per Lobby
              </label>
              <input
                type="number"
                min={2}
                max={50}
                value={maxPerLobby}
                onChange={(e) => setMaxPerLobby(Number(e.target.value))}
                className="input-esports text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Match Date (IST)</label>
              <input
                type="date"
                value={matchDate}
                onChange={(e) => setMatchDate(e.target.value)}
                className="input-esports text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Start Time (Asia/Kolkata)</label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="input-esports text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">
                Break Between Rounds (Mins)
              </label>
              <input
                type="number"
                min={0}
                max={240}
                value={breakMinutes}
                onChange={(e) => setBreakMinutes(Number(e.target.value))}
                className="input-esports text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Lobby Name Prefix</label>
              <input
                type="text"
                value={lobbyPrefix}
                onChange={(e) => setLobbyPrefix(e.target.value)}
                className="input-esports text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs text-slate-400">Match Instructions / Notes</label>
              <textarea
                rows={2}
                value={matchNotes}
                onChange={(e) => setMatchNotes(e.target.value)}
                className="input-esports text-xs"
              />
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => handleGeneratePreview(shuffleSeed)}
              className="btn-frost inline-flex items-center gap-2 rounded-xl px-5 py-3 text-xs uppercase"
            >
              <Calendar className="h-4 w-4" />
              <span>Generate Fixture Preview ({selectedParticipants.length} Selected)</span>
            </button>
            {previewFixtures.length > 0 && (
              <button
                type="button"
                onClick={() => handleGeneratePreview(shuffleSeed + 17)}
                className="btn-silver inline-flex items-center gap-2 rounded-xl px-4 py-3 text-xs font-semibold"
              >
                <RefreshCw className="h-4 w-4 text-sky-400" />
                <span>Reshuffle Fixtures</span>
              </button>
            )}
          </div>
        </div>

        {/* Eligible Participant Selection */}
        <div className="glass-panel rounded-2xl p-6 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-display text-xl font-bold uppercase text-white">
              <Users className="h-5 w-5 text-sky-400" />
              <span>Eligible {category === "squad" ? "Squads" : "Players"}</span>
            </h3>
            <span className="font-mono-code text-xs text-sky-300">
              {selectedParticipants.length} / {eligiblePool.length}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Select which qualified registrations enter the generated lobbies.
          </p>

          <ul className="mt-4 max-h-[340px] space-y-2 overflow-y-auto text-xs">
            {eligiblePool.map((p) => {
              const checked = !excludedIds.has(p.registration_id);
              return (
                <li
                  key={p.registration_id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/10 bg-white/[0.02] px-3 py-2.5"
                >
                  <label className="flex flex-1 cursor-pointer items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleEligibilitySelect(p.registration_id)}
                      className="h-4 w-4 accent-sky-400"
                    />
                    <div>
                      <p className="font-semibold text-white">{p.display_name}</p>
                      <p className="font-mono-code text-[11px] text-slate-400">
                        {p.registration_code}
                        {p.captain_name ? ` • Capt: ${p.captain_name}` : ""}
                      </p>
                    </div>
                  </label>
                </li>
              );
            })}
            {eligiblePool.length === 0 && (
              <li className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-4 text-amber-200">
                No {category} entries match &ldquo;{eligibility.replace(/_/g, " ")}&rdquo;.
                Switch eligibility rule to include verifying or pending registrations if needed.
              </li>
            )}
          </ul>
        </div>
      </div>

      {/* Interactive Fixture Preview */}
      {previewFixtures.length > 0 && (
        <div className="glass-panel rounded-2xl border-sky-400/40 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/10 pb-4">
            <div>
              <h3 className="font-display text-2xl font-bold uppercase text-white">
                FIXTURE PREVIEW ({previewFixtures.length} Lobbies)
              </h3>
              <p className="text-xs text-slate-400">
                Edit lobby details, adjust participants, preview player view, then Save as Draft or
                Publish.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPlayerPreviewOpen((v) => !v)}
              className="btn-silver inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold"
            >
              <Eye className="h-3.5 w-3.5 text-sky-400" />
              <span>{playerPreviewOpen ? "Back to Editor" : "Preview Player View"}</span>
            </button>
          </div>

          {existingMatches.length > 0 && (
            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-amber-400/35 bg-amber-500/10 p-4 text-xs text-amber-100">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
              <span className="font-semibold">
                {existingMatches.length} match record(s) already exist:
              </span>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  name="fx-save-mode"
                  checked={saveMode === "append"}
                  onChange={() => setSaveMode("append")}
                />
                <span>Create additional schedule (keep all existing matches)</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  name="fx-save-mode"
                  checked={saveMode === "replace_drafts"}
                  onChange={() => setSaveMode("replace_drafts")}
                />
                <span>Replace unpublished Draft fixtures only (preserves published/results)</span>
              </label>
            </div>
          )}

          {playerPreviewOpen ? (
            <div className="grid gap-4 md:grid-cols-2">
              {previewFixtures.map((fx) => (
                <div
                  key={fx.tempId}
                  className="rounded-2xl border border-sky-400/30 bg-[#071122] p-5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="rounded-full border border-sky-400/40 bg-sky-500/15 px-2.5 py-0.5 font-bold uppercase text-sky-200">
                      Round {fx.round_number} • Match #{fx.match_number}
                    </span>
                    <span className="font-semibold text-emerald-300">Player Preview</span>
                  </div>
                  <h4 className="mt-2 font-display text-xl font-bold uppercase text-white">
                    {fx.lobby_name} — {fx.match_name}
                  </h4>
                  <p className="mt-1 text-xs text-sky-300">
                    {formatISTDateTime(fx.match_date_iso)}
                  </p>
                  {fx.match_notes && (
                    <p className="mt-2 text-xs text-slate-300">{fx.match_notes}</p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {fx.participants.map((p) => (
                      <span
                        key={p.registration_id}
                        className="rounded-lg border border-slate-200/15 bg-white/[0.04] px-2.5 py-1 text-[11px] text-white"
                      >
                        {p.display_name} ({p.registration_code})
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {previewFixtures.map((fx) => {
                const sameRoundLobbies = previewFixtures.filter(
                  (m) => m.round_number === fx.round_number && m.tempId !== fx.tempId
                );
                const unassignedInRound = eligiblePool.filter(
                  (p) =>
                    !previewFixtures
                      .filter((m) => m.round_number === fx.round_number)
                      .some((m) =>
                        m.participants.some((mp) => mp.registration_id === p.registration_id)
                      )
                );

                return (
                  <div
                    key={fx.tempId}
                    className="rounded-2xl border border-slate-200/15 bg-white/[0.02] p-4 text-xs space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono-code font-bold text-sky-300">
                        Round {fx.round_number} • Match #{fx.match_number}
                      </span>
                      <span className="text-slate-400">
                        {fx.participants.length} / {fx.max_participants} assigned
                      </span>
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        value={fx.lobby_name}
                        onChange={(e) =>
                          updatePreviewField(fx.tempId, { lobby_name: e.target.value })
                        }
                        className="input-esports py-1.5 text-xs"
                        placeholder="Lobby name"
                      />
                      <input
                        type="text"
                        value={fx.match_name}
                        onChange={(e) =>
                          updatePreviewField(fx.tempId, { match_name: e.target.value })
                        }
                        className="input-esports py-1.5 text-xs"
                        placeholder="Match title"
                      />
                    </div>
                    <p className="text-[11px] text-sky-300">
                      Scheduled: {formatISTDateTime(fx.match_date_iso)}
                    </p>

                    <ul className="space-y-1.5">
                      {fx.participants.map((p) => (
                        <li
                          key={p.registration_id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/10 bg-black/40 px-2.5 py-1.5"
                        >
                          <div>
                            <span className="font-semibold text-white">{p.display_name}</span>{" "}
                            <span className="font-mono-code text-slate-400">
                              ({p.registration_code})
                            </span>
                            {p.captain_name && (
                              <span className="ml-1 text-slate-400">• {p.captain_name}</span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            {sameRoundLobbies.length > 0 && (
                              <select
                                value=""
                                onChange={(e) =>
                                  moveParticipant(fx.tempId, e.target.value, p.registration_id)
                                }
                                className="rounded border border-slate-300/20 bg-black/60 px-1.5 py-0.5 text-[10px] text-sky-200"
                              >
                                <option value="">Move to...</option>
                                {sameRoundLobbies.map((other) => (
                                  <option key={other.tempId} value={other.tempId}>
                                    {other.lobby_name}
                                  </option>
                                ))}
                              </select>
                            )}
                            <button
                              type="button"
                              onClick={() => removeParticipant(fx.tempId, p.registration_id)}
                              title="Remove from lobby"
                              className="text-rose-400 hover:text-rose-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>

                    {unassignedInRound.length > 0 && (
                      <div className="flex items-center gap-2 pt-1">
                        <select
                          value={addingByMatch[fx.tempId] ?? ""}
                          onChange={(e) =>
                            setAddingByMatch((prev) => ({
                              ...prev,
                              [fx.tempId]: e.target.value,
                            }))
                          }
                          className="input-esports flex-1 py-1 text-[11px]"
                        >
                          <option value="">Add eligible participant...</option>
                          {unassignedInRound.map((u) => (
                            <option key={u.registration_id} value={u.registration_id}>
                              {u.display_name} ({u.registration_code})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            addParticipantToMatch(fx.tempId, addingByMatch[fx.tempId] || "")
                          }
                          className="btn-silver inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px]"
                        >
                          <Plus className="h-3 w-3" /> Add
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-3 border-t border-slate-200/10 pt-4">
            <button
              type="button"
              disabled={saving}
              onClick={() => void persistFixtures(false)}
              className="btn-silver inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold uppercase"
            >
              <Save className="h-4 w-4 text-sky-400" />
              <span>{saving ? "Saving..." : "Save as Draft"}</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void persistFixtures(true)}
              className="btn-frost inline-flex items-center gap-2 rounded-xl px-6 py-2.5 text-xs uppercase"
            >
              <Send className="h-4 w-4" />
              <span>{saving ? "Publishing..." : "Publish Fixtures"}</span>
            </button>
          </div>
        </div>
      )}

      {/* Existing Saved Matches */}
      <div className="glass-panel rounded-2xl p-6">
        <h3 className="font-display text-xl font-bold uppercase text-white">
          Saved Matches &amp; Fixtures ({existingMatches.length})
        </h3>
        {existingMatches.length === 0 ? (
          <p className="mt-3 text-xs text-slate-400">
            No saved fixtures yet. Generate a preview above to schedule lobbies.
          </p>
        ) : (
          <ul className="mt-4 space-y-2.5 text-xs">
            {existingMatches.map((m) => (
              <li
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/10 bg-white/[0.02] p-3.5"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-code font-bold text-sky-300">
                      R{m.round_number ?? 1} • M{m.match_number ?? 1}
                    </span>
                    <span className="font-semibold text-white">{m.match_name}</span>
                    {m.is_published ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" /> Published Schedule
                      </span>
                    ) : (
                      <span className="rounded-full border border-amber-400/30 bg-amber-500/10 px-2 py-0.5 text-[10px] uppercase text-amber-200">
                        Draft Only
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-slate-400">
                    {m.lobby_name ? `${m.lobby_name} • ` : ""}
                    {m.match_date ? formatISTDateTime(m.match_date) : "Time TBD"} • Room:{" "}
                    {m.room_id || "—"}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void toggleSavedPublish(m)}
                    className="btn-silver rounded-xl px-3.5 py-2 text-xs font-semibold"
                  >
                    {m.is_published ? "Move to Draft" : "Publish Fixture"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
