import { unstable_noStore as noStore } from "next/cache";
import { createAdminSupabaseClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { fetchActiveTournament } from "@/lib/data/tournaments";
import {
  computeSlotAvailability,
  type SlotRegistrationRow,
  type TournamentSlotBreakdown,
} from "@/lib/slots";
import type { Tournament } from "@/types/database";

export interface LiveSlotSnapshot {
  ok: boolean;
  tournamentId: string | null;
  tournamentStatus: Tournament["status"] | null;
  individualFee: number;
  squadFee: number;
  squadSize: number;
  totalRegistrations: number;
  totalPlayers: number;
  slots: TournamentSlotBreakdown;
  updatedAt: string;
  error: string | null;
}

/**
 * Single authoritative server-side slot calculation backed directly by Supabase.
 * Uses noStore() + cache:"no-store" fetch so every visitor receives live counts.
 */
export async function fetchLiveSlotSnapshot(
  existingTournament?: Tournament | null
): Promise<LiveSlotSnapshot> {
  noStore();

  const adminDb = createAdminSupabaseClient();
  const serverDb = await createServerSupabaseClient();
  const db = adminDb ?? serverDb;

  if (!db) {
    return {
      ok: false,
      tournamentId: null,
      tournamentStatus: null,
      individualFee: 25,
      squadFee: 100,
      squadSize: 4,
      totalRegistrations: 0,
      totalPlayers: 0,
      slots: computeSlotAvailability([], { soloLimit: 12, squadLimit: 12 }),
      updatedAt: new Date().toISOString(),
      error: "Database connection unavailable.",
    };
  }

  let tournament = existingTournament ?? null;
  if (!tournament) {
    const lookup = await fetchActiveTournament(db);
    if (lookup.reason !== "ok" || !lookup.tournament) {
      return {
        ok: false,
        tournamentId: null,
        tournamentStatus: null,
        individualFee: 25,
        squadFee: 100,
        squadSize: 4,
        totalRegistrations: 0,
        totalPlayers: 0,
        slots: computeSlotAvailability([], { soloLimit: 12, squadLimit: 12 }),
        updatedAt: new Date().toISOString(),
        error: lookup.errorMessage ?? "Active tournament not found.",
      };
    }
    tournament = lookup.tournament;
  }

  // Expire stale unpaid reservations cleanly so DB state stays consistent across all visitors
  if (adminDb) {
    await adminDb
      .from("registrations")
      .update({ registration_status: "cancelled" })
      .eq("tournament_id", tournament.id)
      .eq("registration_status", "pending_payment")
      .not("reservation_expires_at", "is", null)
      .lte("reservation_expires_at", new Date().toISOString());
  }

  const { data: regRows, error: regErr } = await db
    .from("registrations")
    .select("registration_type, registration_status, reservation_expires_at")
    .eq("tournament_id", tournament.id);

  if (regErr) {
    return {
      ok: false,
      tournamentId: tournament.id,
      tournamentStatus: tournament.status,
      individualFee: tournament.individual_fee,
      squadFee: tournament.squad_fee,
      squadSize: tournament.squad_size || 4,
      totalRegistrations: 0,
      totalPlayers: 0,
      slots: computeSlotAvailability([], {
        soloLimit: tournament.solo_slot_limit,
        squadLimit: tournament.squad_slot_limit,
      }),
      updatedAt: new Date().toISOString(),
      error: "Failed to load live slot counts.",
    };
  }

  const rows = (regRows ?? []) as SlotRegistrationRow[];
  const slots = computeSlotAvailability(rows, {
    soloLimit: tournament.solo_slot_limit,
    squadLimit: tournament.squad_slot_limit,
  });

  const squadSize = tournament.squad_size || 4;
  return {
    ok: true,
    tournamentId: tournament.id,
    tournamentStatus: tournament.status,
    individualFee: tournament.individual_fee,
    squadFee: tournament.squad_fee,
    squadSize,
    totalRegistrations: slots.solo.occupied + slots.squad.occupied,
    totalPlayers: slots.solo.occupied + slots.squad.occupied * squadSize,
    slots,
    updatedAt: new Date().toISOString(),
    error: null,
  };
}
