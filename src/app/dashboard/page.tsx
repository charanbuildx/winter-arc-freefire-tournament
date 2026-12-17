import { redirect } from "next/navigation";
import { AppShell } from "@/components/ui/AppShell";
import { PlayerDashboardClient } from "@/components/dashboard/PlayerDashboardClient";
import { getPageContext } from "@/lib/data/page-context";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { resolvePhotoSignedUrl } from "@/lib/storage/photos";
import type {
  Match,
  NotificationItem,
  Payment,
  PublicMatch,
  Registration,
  Squad,
  SquadMember,
} from "@/types/database";

export const dynamic = "force-dynamic";

export default async function PlayerDashboardPage() {
  const { bundle, auth, userRole, userEmail } = await getPageContext();

  if (!auth) {
    redirect("/login?redirect=/dashboard");
  }

  const adminDb = createAdminSupabaseClient();
  let registration: Registration | null = null;
  let payment: Payment | null = null;
  let squad: (Squad & { squad_members: SquadMember[] }) | null = null;
  let matches: Match[] = [];
  let notifications: NotificationItem[] = [];
  let canViewRoomCredentials = false;
  let resolvedAvatarUrl: string | null = auth.profile.avatar_url ?? null;

  if (adminDb) {
    if (auth.profile.avatar_url) {
      resolvedAvatarUrl =
        (await resolvePhotoSignedUrl(adminDb, auth.profile.avatar_url, 600)) ??
        resolvedAvatarUrl;
    }
    const { data: regData } = await adminDb
      .from("registrations")
      .select("*, payments(*), squads(*, squad_members(*))")
      .eq("user_id", auth.userId)
      .eq("tournament_id", bundle.tournament.id)
      .neq("registration_status", "cancelled")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (regData) {
      registration = regData as Registration;
      const payRaw = (regData as { payments?: Payment | Payment[] }).payments;
      payment = Array.isArray(payRaw) ? payRaw[0] ?? null : payRaw ?? null;

      const squadRaw = (
        regData as {
          squads?: (Squad & { squad_members: SquadMember[] }) | (Squad & { squad_members: SquadMember[] })[];
        }
      ).squads;
      squad = Array.isArray(squadRaw) ? squadRaw[0] ?? null : squadRaw ?? null;

      canViewRoomCredentials =
        registration.registration_status === "approved" &&
        payment?.payment_status === "approved";
    }

    // Only query full matches (with room_id & room_password) when approved or admin
    const isAdmin = auth.profile.role === "organizer" || auth.profile.role === "super_admin";
    if (canViewRoomCredentials || isAdmin) {
      canViewRoomCredentials = true;
      const { data: fullMatches } = await adminDb
        .from("matches")
        .select("*")
        .eq("tournament_id", bundle.tournament.id)
        .order("match_date", { ascending: true });
      matches = (fullMatches as Match[]) ?? [];
    }

    const { data: notifData } = await adminDb
      .from("notifications")
      .select("*")
      .or(`user_id.eq.${auth.userId},user_id.is.null`)
      .order("created_at", { ascending: false })
      .limit(20);
    notifications = (notifData as NotificationItem[]) ?? [];
  }

  return (
    <AppShell bundle={bundle} userRole={userRole} userEmail={userEmail}>
      <PlayerDashboardClient
        profile={{ ...auth.profile, avatar_url: resolvedAvatarUrl }}
        tournament={bundle.tournament}
        registration={registration}
        payment={payment}
        squad={squad}
        announcements={bundle.announcements}
        matches={matches}
        publishedMatches={bundle.matches as PublicMatch[]}
        leaderboardPreview={bundle.leaderboardPreview}
        canViewRoomCredentials={canViewRoomCredentials}
        initialNotifications={notifications}
      />
    </AppShell>
  );
}
