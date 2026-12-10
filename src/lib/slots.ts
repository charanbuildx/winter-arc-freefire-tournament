import type { RegistrationStatus, RegistrationType } from "@/types/database";

export interface SlotRegistrationRow {
  registration_type: RegistrationType;
  registration_status: RegistrationStatus;
  reservation_expires_at?: string | null;
}

export interface CategorySlotSummary {
  limit: number;
  occupied: number;
  available: number;
  soldOut: boolean;
  percentUsed: number;
}

export interface TournamentSlotBreakdown {
  solo: CategorySlotSummary;
  squad: CategorySlotSummary;
  pendingCount: number;
  approvedCount: number;
  rejectedCount: number;
  expiredOrCancelledCount: number;
}

export function isActiveSlotReservation(
  row: SlotRegistrationRow,
  nowMs = Date.now()
): boolean {
  if (row.registration_status === "approved" || row.registration_status === "under_verification") {
    return true;
  }
  if (row.registration_status === "pending_payment") {
    if (!row.reservation_expires_at) return true;
    const exp = Date.parse(row.reservation_expires_at);
    return Number.isNaN(exp) || exp > nowMs;
  }
  return false;
}

export function computeSlotAvailability(
  rows: SlotRegistrationRow[],
  limits: { soloLimit?: number | null; squadLimit?: number | null },
  nowMs = Date.now()
): TournamentSlotBreakdown {
  const soloLimit = Math.max(1, limits.soloLimit ?? 12);
  const squadLimit = Math.max(1, limits.squadLimit ?? 12);

  let soloOccupied = 0;
  let squadOccupied = 0;
  let pendingCount = 0;
  let approvedCount = 0;
  let rejectedCount = 0;
  let expiredOrCancelledCount = 0;

  for (const row of rows) {
    const active = isActiveSlotReservation(row, nowMs);

    if (row.registration_status === "approved") {
      approvedCount += 1;
    } else if (row.registration_status === "rejected") {
      rejectedCount += 1;
    } else if (row.registration_status === "cancelled") {
      expiredOrCancelledCount += 1;
    } else if (row.registration_status === "pending_payment" && !active) {
      expiredOrCancelledCount += 1;
    } else if (
      row.registration_status === "pending_payment" ||
      row.registration_status === "under_verification"
    ) {
      pendingCount += 1;
    }

    if (active) {
      if (row.registration_type === "individual") {
        soloOccupied += 1;
      } else if (row.registration_type === "squad") {
        squadOccupied += 1;
      }
    }
  }

  const soloAvailable = Math.max(0, soloLimit - soloOccupied);
  const squadAvailable = Math.max(0, squadLimit - squadOccupied);

  return {
    solo: {
      limit: soloLimit,
      occupied: soloOccupied,
      available: soloAvailable,
      soldOut: soloAvailable === 0,
      percentUsed: Math.min(100, Math.round((soloOccupied / soloLimit) * 100)),
    },
    squad: {
      limit: squadLimit,
      occupied: squadOccupied,
      available: squadAvailable,
      soldOut: squadAvailable === 0,
      percentUsed: Math.min(100, Math.round((squadOccupied / squadLimit) * 100)),
    },
    pendingCount,
    approvedCount,
    rejectedCount,
    expiredOrCancelledCount,
  };
}
