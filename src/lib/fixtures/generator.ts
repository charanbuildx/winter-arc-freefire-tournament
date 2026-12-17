import type { RegistrationType } from "@/types/database";

export interface FixtureParticipant {
  registration_id: string;
  registration_code: string;
  registration_type: RegistrationType;
  display_name: string;
  captain_name: string | null;
}

export interface FixtureGenerationConfig {
  category: RegistrationType;
  rounds: number;
  maxPerLobby: number;
  matchDate: string; // YYYY-MM-DD
  startTime: string; // HH:mm (IST)
  breakMinutes: number;
  lobbyPrefix: string;
  matchNotes: string;
  shuffleSeed?: number;
}

export interface GeneratedFixtureMatch {
  tempId: string;
  round_number: number;
  match_number: number;
  lobby_name: string;
  match_name: string;
  match_date_iso: string;
  category: RegistrationType;
  max_participants: number;
  match_notes: string;
  participants: FixtureParticipant[];
}

function seededPermute<T>(items: T[], seed: number): T[] {
  const arr = [...items];
  let s = (seed >>> 0) || 1;
  for (let i = arr.length - 1; i > 0; i -= 1) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Generates fair, round-based balanced tournament lobbies in Asia/Kolkata (IST).
 * Guarantees a participant never appears in two lobbies in the same round,
 * and distributes participants across lobbies as evenly as possible.
 */
export function generateRoundBasedFixtures(
  participants: FixtureParticipant[],
  config: FixtureGenerationConfig
): GeneratedFixtureMatch[] {
  const uniqueMap = new Map<string, FixtureParticipant>();
  for (const p of participants) {
    if (!uniqueMap.has(p.registration_id)) {
      uniqueMap.set(p.registration_id, p);
    }
  }
  const pool = Array.from(uniqueMap.values());
  if (pool.length === 0) return [];

  const rounds = Math.max(1, Math.min(8, Math.floor(config.rounds) || 1));
  const maxPerLobby = Math.max(2, Math.min(50, Math.floor(config.maxPerLobby) || 12));
  const breakMins = Math.max(0, Math.min(240, Math.floor(config.breakMinutes) || 0));
  const lobbyCount = Math.max(1, Math.ceil(pool.length / maxPerLobby));
  const prefix = (config.lobbyPrefix || "Lobby").trim() || "Lobby";

  const baseTime = config.startTime && /^\d{2}:\d{2}$/.test(config.startTime)
    ? config.startTime
    : "18:00";
  const baseDate = config.matchDate && /^\d{4}-\d{2}-\d{2}$/.test(config.matchDate)
    ? config.matchDate
    : "2026-12-20";
  const baseTimestampMs = Date.parse(`${baseDate}T${baseTime}:00+05:30`);

  const baseOrder = seededPermute(pool, config.shuffleSeed ?? 42);
  const fixtures: GeneratedFixtureMatch[] = [];
  let matchCounter = 0;

  for (let round = 1; round <= rounds; round += 1) {
    // Rotate order across rounds so participants mix fairly without ever duplicating in a round
    const shift = ((round - 1) * Math.max(1, Math.floor(baseOrder.length / lobbyCount))) % baseOrder.length;
    const roundPool = [...baseOrder.slice(shift), ...baseOrder.slice(0, shift)];

    // Balanced round-robin assignment across lobbies
    const buckets: FixtureParticipant[][] = Array.from({ length: lobbyCount }, () => []);
    roundPool.forEach((p, idx) => {
      buckets[idx % lobbyCount].push(p);
    });

    const roundStartMs =
      (Number.isNaN(baseTimestampMs) ? Date.now() : baseTimestampMs) +
      (round - 1) * Math.max(15, breakMins + 30) * 60_000;

    for (let lobbyIdx = 0; lobbyIdx < buckets.length; lobbyIdx += 1) {
      matchCounter += 1;
      const lobbyName = `${prefix} ${lobbyIdx + 1}`;
      const lobbyTimeMs = roundStartMs + lobbyIdx * 5 * 60_000;

      fixtures.push({
        tempId: `r${round}-m${matchCounter}`,
        round_number: round,
        match_number: matchCounter,
        lobby_name: lobbyName,
        match_name: `Round ${round} — ${lobbyName} (${config.category === "squad" ? "Squad" : "Solo"})`,
        match_date_iso: new Date(lobbyTimeMs).toISOString(),
        category: config.category,
        max_participants: maxPerLobby,
        match_notes: config.matchNotes.trim(),
        participants: buckets[lobbyIdx],
      });
    }
  }

  return fixtures;
}
