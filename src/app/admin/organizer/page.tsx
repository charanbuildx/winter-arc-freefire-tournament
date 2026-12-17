import { redirect } from "next/navigation";
import { AppShell } from "@/components/ui/AppShell";
import { OrganizerDashboardClient } from "@/components/admin/OrganizerDashboardClient";
import type { AdminRegistrationRow } from "@/components/admin/organizer/types";
import { getPageContext } from "@/lib/data/page-context";
import { getPublicLeaderboard } from "@/lib/data/public";
import { resolvePhotoSignedUrl } from "@/lib/storage/photos";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import type { Match, MatchResult, PaymentEvent } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function OrganizerAdminPage() {
  const { bundle, auth, userRole, userEmail } = await getPageContext();

  if (!auth) {
    redirect("/login?redirect=/admin/organizer");
  }
  if (auth.profile.role !== "organizer" && auth.profile.role !== "super_admin") {
    redirect("/dashboard");
  }
  if (auth.profile.must_change_password) {
    redirect("/auth/reset-password?required=1");
  }

  const adminDb = createAdminSupabaseClient();
  let registrations: AdminRegistrationRow[] = [];
  let paymentEvents: PaymentEvent[] = [];
  let matches: Match[] = [];
  let matchResults: MatchResult[] = [];
  let organizerAvatarUrl: string | null = auth.profile.avatar_url ?? null;

  if (adminDb) {
    if (auth.profile.avatar_url) {
      organizerAvatarUrl =
        (await resolvePhotoSignedUrl(adminDb, auth.profile.avatar_url, 600)) ??
        organizerAvatarUrl;
    }

    const [regRes, evRes, matchRes, resRes] = await Promise.all([
      adminDb
        .from("registrations")
        .select("*, payments(*), squads(*, squad_members(*))")
        .eq("tournament_id", bundle.tournament.id)
        .order("created_at", { ascending: false }),
      adminDb
        .from("payment_events")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50),
      adminDb
        .from("matches")
        .select("*")
        .eq("tournament_id", bundle.tournament.id)
        .order("created_at", { ascending: true }),
      adminDb.from("match_results").select("*"),
    ]);

    const rawRegs = (regRes.data as AdminRegistrationRow[]) ?? [];
    const userIds = Array.from(new Set(rawRegs.map((r) => r.user_id).filter(Boolean)));
    const avatarMap = new Map<string, string | null>();
    if (userIds.length > 0) {
      const { data: userProfiles } = await adminDb
        .from("profiles")
        .select("id, avatar_url")
        .in("id", userIds);
      for (const p of userProfiles ?? []) {
        avatarMap.set(p.id as string, (p.avatar_url as string | null) ?? null);
      }
    }

    registrations = rawRegs.map((r) => ({
      ...r,
      player_photo_ref: r.photo_path || avatarMap.get(r.user_id) || null,
    }));
    paymentEvents = (evRes.data as PaymentEvent[]) ?? [];
    matches = (matchRes.data as Match[]) ?? [];
    matchResults = (resRes.data as MatchResult[]) ?? [];
  }

  const { entries: leaderboardEntries, publishedMatches } = await getPublicLeaderboard(
    bundle.tournament.id
  );

  return (
    <AppShell bundle={bundle} userRole={userRole} userEmail={userEmail}>
      <OrganizerDashboardClient
        userRole={auth.profile.role}
        organizerProfile={{ ...auth.profile, avatar_url: organizerAvatarUrl }}
        tournament={bundle.tournament}
        registrations={registrations}
        paymentEvents={paymentEvents}
        announcements={bundle.announcements}
        matches={matches}
        matchResults={matchResults}
        leaderboardEntries={leaderboardEntries}
        publishedMatchesCount={publishedMatches.length}
        upiConfig={bundle.upiConfig}
        contactInfo={bundle.contactInfo}
        faqItems={bundle.faqItems}
        visualSections={bundle.visualSections}
        tournamentVisuals={bundle.tournamentVisuals}
      />
    </AppShell>
  );
}
