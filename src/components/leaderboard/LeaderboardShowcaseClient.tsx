"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Award,
  Crown,
  Crosshair,
  Flame,
  Medal,
  Shield,
  Sparkles,
  Trophy,
  User,
  Users,
} from "lucide-react";
import { usePerformanceMode } from "@/components/providers/PerformanceProvider";
import type { LeaderboardEntry } from "@/types/database";

interface LeaderboardShowcaseClientProps {
  entries: LeaderboardEntry[];
  publishedMatchesCount: number;
  tournamentTitle?: string;
  compact?: boolean;
}

const PODIUM_STYLES = [
  {
    rank: 1,
    badge: "CHAMPION",
    ring: "border-amber-300/60 bg-gradient-to-b from-amber-500/20 via-sky-500/10 to-[#060b14] shadow-[0_0_34px_rgba(251,191,36,0.22)]",
    iconColor: "text-amber-300",
    rankColor: "text-amber-300",
    orderClass: "md:order-2 md:-translate-y-3",
    Icon: Crown,
  },
  {
    rank: 2,
    badge: "RUNNER-UP",
    ring: "border-slate-300/50 bg-gradient-to-b from-slate-300/15 via-sky-500/5 to-[#060b14] shadow-[0_0_26px_rgba(203,213,225,0.16)]",
    iconColor: "text-slate-200",
    rankColor: "text-slate-200",
    orderClass: "md:order-1",
    Icon: Medal,
  },
  {
    rank: 3,
    badge: "THIRD PLACE",
    ring: "border-cyan-400/45 bg-gradient-to-b from-cyan-500/15 via-blue-900/10 to-[#060b14] shadow-[0_0_24px_rgba(34,211,238,0.16)]",
    iconColor: "text-cyan-300",
    rankColor: "text-cyan-300",
    orderClass: "md:order-3",
    Icon: Award,
  },
];

export function LeaderboardShowcaseClient({
  entries,
  publishedMatchesCount,
  tournamentTitle = "WINTER ARC",
  compact = false,
}: LeaderboardShowcaseClientProps) {
  const { prefersReducedMotion, liteMode } = usePerformanceMode();
  const [category, setCategory] = useState<"all" | "squad" | "individual">("all");
  const reduceEffects = prefersReducedMotion || liteMode;

  const hasIndividual = useMemo(
    () => entries.some((e) => e.registration_type === "individual"),
    [entries]
  );
  const hasSquad = useMemo(
    () => entries.some((e) => e.registration_type === "squad"),
    [entries]
  );

  const filteredEntries = useMemo(() => {
    if (category === "all") return entries;
    return entries.filter((e) => e.registration_type === category);
  }, [entries, category]);

  const topThree = filteredEntries.slice(0, 3);

  return (
    <div className={compact ? "space-y-6" : "space-y-8"}>
      {/* Cinematic Header */}
      {!compact && (
        <div className="glass-panel relative overflow-hidden rounded-3xl border-sky-400/30 p-6 sm:p-10">
          <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-sky-500/15 blur-3xl" />
          <div className="pointer-events-none absolute -left-20 bottom-0 h-56 w-56 rounded-full bg-blue-600/15 blur-3xl" />
          {!reduceEffects && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_25%_20%,rgba(56,189,248,0.12),transparent_40%),radial-gradient(circle_at_80%_75%,rgba(239,68,68,0.08),transparent_40%)]"
            />
          )}

          <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/40 bg-sky-500/15 px-3.5 py-1 text-xs font-bold uppercase tracking-[0.2em] text-sky-200">
                <Trophy className="h-3.5 w-3.5 text-sky-300" /> Official Free Fire Standings
              </span>
              <h1 className="mt-3 font-display text-4xl font-bold uppercase text-metallic sm:text-5xl">
                {tournamentTitle} LEADERBOARD
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-slate-300">
                Live verified standings computed strictly from organizer-approved and published
                match scores. No demo or placeholder scores.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-2xl border border-sky-400/30 bg-black/50 px-4 py-3 text-xs">
                <span className="block text-[10px] uppercase tracking-widest text-slate-400">
                  Published Matches
                </span>
                <span className="font-mono-code text-xl font-bold text-sky-300">
                  {publishedMatchesCount}
                </span>
              </div>
              <div className="rounded-2xl border border-slate-300/20 bg-black/50 px-4 py-3 text-xs">
                <span className="block text-[10px] uppercase tracking-widest text-slate-400">
                  Ranked Competitors
                </span>
                <span className="font-mono-code text-xl font-bold text-white">
                  {entries.length}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Category Filter */}
      {(hasIndividual || hasSquad) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {[
              { key: "all", label: "All Standings", icon: Sparkles },
              ...(hasSquad ? [{ key: "squad", label: "Squad Leaderboard", icon: Users }] : []),
              ...(hasIndividual
                ? [{ key: "individual", label: "Individual Leaderboard", icon: User }]
                : []),
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setCategory(item.key as "all" | "squad" | "individual")}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold uppercase tracking-wider transition ${
                  category === item.key
                    ? "border border-sky-400/45 bg-sky-500/20 text-sky-200"
                    : "border border-slate-200/10 bg-white/[0.03] text-slate-400 hover:text-white"
                }`}
              >
                <item.icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {filteredEntries.length === 0 ? (
        <div className="glass-panel rounded-2xl p-10 text-center">
          <Shield className="mx-auto h-11 w-11 text-sky-400/80" />
          <h2 className="mt-4 font-display text-2xl font-bold uppercase text-white">
            NO PUBLISHED RESULTS YET
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
            Standings will light up automatically once matches conclude and the tournament organizer
            approves and publishes the official scores.
          </p>
        </div>
      ) : (
        <>
          {/* TOP 3 PODIUM */}
          {topThree.length > 0 && (
            <div className="grid gap-5 md:grid-cols-3 md:items-end">
              {topThree.map((entry, idx) => {
                const style = PODIUM_STYLES[idx] ?? PODIUM_STYLES[2];
                const PodiumIcon = style.Icon;
                return (
                  <motion.div
                    key={entry.registration_id}
                    initial={reduceEffects ? false : { opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35, delay: idx * 0.08 }}
                    className={`relative overflow-hidden rounded-2xl border p-6 transition hover:border-sky-300/70 ${style.ring} ${style.orderClass}`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/50 px-3 py-1 text-[10px] font-extrabold uppercase tracking-widest ${style.iconColor}`}
                      >
                        <PodiumIcon className="h-3.5 w-3.5" />
                        <span>
                          #{style.rank} • {style.badge}
                        </span>
                      </span>
                      <span className="font-mono-code text-xs text-slate-400">
                        {entry.registration_code}
                      </span>
                    </div>

                    <h3 className="mt-4 truncate font-display text-2xl font-bold uppercase text-white">
                      {entry.display_name}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-300">
                      {entry.registration_type === "squad" && entry.captain_name
                        ? `Captain: ${entry.captain_name}`
                        : entry.registration_type.toUpperCase()}
                    </p>

                    <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl border border-white/10 bg-black/45 p-3 text-center">
                      <div>
                        <span className="block text-[10px] uppercase text-slate-400">Kills</span>
                        <span className="font-mono-code text-base font-bold text-white">
                          {entry.total_kills}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase text-slate-400">Best</span>
                        <span className="font-mono-code text-base font-bold text-slate-200">
                          #{entry.best_placement}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase text-slate-400">Points</span>
                        <span
                          className={`font-mono-code text-base font-bold ${style.rankColor}`}
                        >
                          {entry.total_points}
                        </span>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}

          {/* FULL STANDINGS (Desktop Table + Mobile Cards) */}
          <div className="glass-panel overflow-hidden rounded-2xl">
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200/10 bg-white/[0.03] text-xs uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-5 py-4">Rank</th>
                    <th className="px-5 py-4">Player / Squad</th>
                    <th className="px-5 py-4">Reg ID</th>
                    <th className="px-5 py-4">Category</th>
                    <th className="px-5 py-4 text-right">Matches</th>
                    <th className="px-5 py-4 text-right">Kills</th>
                    <th className="px-5 py-4 text-right">Best Pos</th>
                    <th className="px-5 py-4 text-right">Match Pts</th>
                    <th className="px-5 py-4 text-right">Total Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/10">
                  {filteredEntries.map((row, idx) => (
                    <tr
                      key={row.registration_id}
                      className="transition hover:bg-sky-500/[0.05]"
                    >
                      <td className="px-5 py-4 font-mono-code font-bold text-sky-400">
                        #{idx + 1}
                      </td>
                      <td className="px-5 py-4">
                        <p className="font-semibold text-white">{row.display_name}</p>
                        {row.registration_type === "squad" && row.captain_name && (
                          <p className="text-xs text-slate-400">Capt: {row.captain_name}</p>
                        )}
                      </td>
                      <td className="px-5 py-4 font-mono-code text-xs text-slate-400">
                        {row.registration_code}
                      </td>
                      <td className="px-5 py-4 text-xs uppercase text-slate-300">
                        {row.registration_type}
                      </td>
                      <td className="px-5 py-4 text-right font-mono-code text-slate-300">
                        {row.matches_played}
                      </td>
                      <td className="px-5 py-4 text-right font-mono-code text-slate-200">
                        <span className="inline-flex items-center gap-1">
                          <Crosshair className="h-3.5 w-3.5 text-rose-400" />
                          {row.total_kills}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-right font-mono-code text-slate-300">
                        #{row.best_placement}
                      </td>
                      <td className="px-5 py-4 text-right font-mono-code text-slate-200">
                        {row.match_points}
                      </td>
                      <td className="px-5 py-4 text-right font-mono-code text-base font-bold text-sky-300">
                        <span className="inline-flex items-center gap-1">
                          <Flame className="h-3.5 w-3.5 text-sky-400" />
                          {row.total_points}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="divide-y divide-slate-200/10 md:hidden">
              {filteredEntries.map((row, idx) => (
                <div key={row.registration_id} className="p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-mono-code text-sm font-bold text-sky-400">
                      RANK #{idx + 1}
                    </span>
                    <span className="font-mono-code text-xs text-slate-400">
                      {row.registration_code}
                    </span>
                  </div>
                  <h4 className="mt-1 font-display text-lg font-bold uppercase text-white">
                    {row.display_name}
                  </h4>
                  {row.captain_name && (
                    <p className="text-xs text-slate-400">Captain: {row.captain_name}</p>
                  )}
                  <div className="mt-3 grid grid-cols-4 gap-2 text-center text-xs">
                    <div className="rounded-lg bg-white/[0.03] p-2">
                      <span className="block text-[10px] text-slate-400">Matches</span>
                      <strong className="font-mono-code text-white">{row.matches_played}</strong>
                    </div>
                    <div className="rounded-lg bg-white/[0.03] p-2">
                      <span className="block text-[10px] text-slate-400">Kills</span>
                      <strong className="font-mono-code text-white">{row.total_kills}</strong>
                    </div>
                    <div className="rounded-lg bg-white/[0.03] p-2">
                      <span className="block text-[10px] text-slate-400">Best</span>
                      <strong className="font-mono-code text-white">#{row.best_placement}</strong>
                    </div>
                    <div className="rounded-lg bg-sky-500/15 p-2">
                      <span className="block text-[10px] text-sky-300">Points</span>
                      <strong className="font-mono-code text-sky-200">{row.total_points}</strong>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
