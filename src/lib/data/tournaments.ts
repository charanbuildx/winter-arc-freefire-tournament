import type { SupabaseClient } from "@supabase/supabase-js";
import type { Tournament, TournamentStatus } from "@/types/database";

const STATUS_PRIORITY: Record<TournamentStatus, number> = {
  registration_open: 1,
  upcoming: 2,
  live: 3,
  registration_closed: 4,
  completed: 5,
  cancelled: 99,
  draft: 100,
};

export type ActiveTournamentLookupResult =
  | { tournament: Tournament; reason: "ok"; errorMessage: null }
  | {
      tournament: null;
      reason: "schema_missing" | "permission_denied" | "query_error" | "not_found";
      errorMessage: string | null;
    };

/**
 * Selects the highest-priority public active tournament from candidate rows.
 * Never selects `draft` or `cancelled` for public/registration usage, and avoids
 * letting a newer `completed` record shadow an open `registration_open` event.
 */
export function pickActiveTournamentRow(rows: Tournament[]): Tournament | null {
  const eligible = rows.filter((r) => r.status !== "draft" && r.status !== "cancelled");
  if (eligible.length === 0) return null;

  const sorted = [...eligible].sort((a, b) => {
    const pDiff = (STATUS_PRIORITY[a.status] ?? 50) - (STATUS_PRIORITY[b.status] ?? 50);
    if (pDiff !== 0) return pDiff;
    return Date.parse(b.created_at || "0") - Date.parse(a.created_at || "0");
  });

  return sorted[0] ?? null;
}

export function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const code = (error.code ?? "").toUpperCase();
  const msg = (error.message ?? "").toLowerCase();
  return (
    code === "PGRST205" ||
    code === "42P01" ||
    msg.includes("could not find the table") ||
    msg.includes("schema cache") ||
    msg.includes("does not exist")
  );
}

export function isPermissionDeniedError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const code = (error.code ?? "").toUpperCase();
  const msg = (error.message ?? "").toLowerCase();
  return code === "42501" || msg.includes("permission denied");
}

export async function fetchActiveTournament(
  db: SupabaseClient
): Promise<ActiveTournamentLookupResult> {
  const { data, error } = await db
    .from("tournaments")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) {
    const reason = isMissingTableError(error)
      ? "schema_missing"
      : isPermissionDeniedError(error)
        ? "permission_denied"
        : "query_error";
    return {
      tournament: null,
      reason,
      errorMessage: error.message,
    };
  }

  const chosen = pickActiveTournamentRow((data as Tournament[]) ?? []);
  if (!chosen) {
    return {
      tournament: null,
      reason: "not_found",
      errorMessage: null,
    };
  }

  return {
    tournament: chosen,
    reason: "ok",
    errorMessage: null,
  };
}
