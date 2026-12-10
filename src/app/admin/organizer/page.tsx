import { redirect } from "next/navigation";
import { AppShell } from "@/components/ui/AppShell";
import {
  OrganizerDashboardClient,
  type AdminRegistrationRow,
} from "@/components/admin/OrganizerDashboardClient";
import { getPageContext } from "@/lib/data/page-context";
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

  const adminDb = createAdminSupabaseClient();
  let registrations: AdminRegistrationRow[] = [];
  let paymentEvents: PaymentEvent[] = [];
  let matches: Match[] = [];
  let matchResults: MatchResult[] = [];

  if (adminDb) {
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

    registrations = (regRes.data as AdminRegistrationRow[]) ?? [];
    paymentEvents = (evRes.data as PaymentEvent[]) ?? [];
    matches = (matchRes.data as Match[]) ?? [];
    matchResults = (resRes.data as MatchResult[]) ?? [];
  }

  return (
    <AppShell bundle={bundle} userRole={userRole} userEmail={userEmail}>
      <OrganizerDashboardClient
        userRole={auth.profile.role}
        tournament={bundle.tournament}
        registrations={registrations}
        paymentEvents={paymentEvents}
        announcements={bundle.announcements}
        matches={matches}
        matchResults={matchResults}
        upiConfig={bundle.upiConfig}
        contactInfo={bundle.contactInfo}
        faqItems={bundle.faqItems}
        visualSections={bundle.visualSections}
        tournamentVisuals={bundle.tournamentVisuals}
      />
    </AppShell>
  );
}
