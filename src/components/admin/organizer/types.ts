import type {
  Payment,
  Registration,
  Squad,
  SquadMember,
} from "@/types/database";

export interface AdminRegistrationRow extends Registration {
  payments: Payment | Payment[] | null;
  squads:
    | (Squad & { squad_members: SquadMember[] })
    | (Squad & { squad_members: SquadMember[] })[]
    | null;
  player_photo_ref?: string | null;
}

export interface NormalizedRegistrationRow extends Registration {
  payment: Payment | null;
  squad: (Squad & { squad_members: SquadMember[] }) | null;
  player_photo_ref: string | null;
}
