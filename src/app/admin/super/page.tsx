import { redirect } from "next/navigation";
import { AppShell } from "@/components/ui/AppShell";
import { SuperAdminDashboardClient } from "@/components/admin/SuperAdminDashboardClient";
import { getPageContext } from "@/lib/data/page-context";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { calculateRevenueStats } from "@/lib/revenue";
import type { ActivityLog, PaymentStatus, Profile, RegistrationType } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function SuperAdminPage() {
  const { bundle, auth, userRole, userEmail } = await getPageContext();

  if (!auth) {
    redirect("/login?redirect=/admin/super");
  }
  if (auth.profile.role !== "super_admin") {
    redirect(auth.profile.role === "organizer" ? "/admin/organizer" : "/dashboard");
  }

  const adminDb = createAdminSupabaseClient();
  let organizers: Profile[] = [];
  let players: Profile[] = [];
  let activityLogs: ActivityLog[] = [];
  const dbStats = {
    profiles: 0,
    registrations: 0,
    payments: 0,
    squads: 0,
    matches: 0,
    activityLogs: 0,
    verifiedRevenue: 0,
    pendingRevenue: 0,
  };

  if (adminDb) {
    const [orgRes, playerRes, logsRes, regRevRes, pCount, rCount, payCount, sqCount, mCount, lCount] =
      await Promise.all([
        adminDb
          .from("profiles")
          .select("*")
          .eq("role", "organizer")
          .order("created_at", { ascending: false }),
        adminDb
          .from("profiles")
          .select("*")
          .eq("role", "player")
          .order("created_at", { ascending: false })
          .limit(100),
        adminDb
          .from("activity_logs")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(60),
        adminDb
          .from("registrations")
          .select("registration_type, registration_status, amount, payments(payment_status)")
          .eq("tournament_id", bundle.tournament.id),
        adminDb.from("profiles").select("*", { count: "exact", head: true }),
        adminDb.from("registrations").select("*", { count: "exact", head: true }),
        adminDb.from("payments").select("*", { count: "exact", head: true }),
        adminDb.from("squads").select("*", { count: "exact", head: true }),
        adminDb.from("matches").select("*", { count: "exact", head: true }),
        adminDb.from("activity_logs").select("*", { count: "exact", head: true }),
      ]);

    organizers = (orgRes.data as Profile[]) ?? [];
    players = (playerRes.data as Profile[]) ?? [];
    activityLogs = (logsRes.data as ActivityLog[]) ?? [];
    dbStats.profiles = pCount.count ?? 0;
    dbStats.registrations = rCount.count ?? 0;
    dbStats.payments = payCount.count ?? 0;
    dbStats.squads = sqCount.count ?? 0;
    dbStats.matches = mCount.count ?? 0;
    dbStats.activityLogs = lCount.count ?? 0;

    const revRows = (regRevRes.data ?? []).map((row) => {
      const payObj = Array.isArray(row.payments) ? row.payments[0] : row.payments;
      return {
        registration_type: row.registration_type as RegistrationType,
        registration_status: row.registration_status as string,
        amount: row.amount as number,
        payment_status: (payObj?.payment_status ?? "unpaid") as PaymentStatus,
      };
    });
    const revStats = calculateRevenueStats(revRows, bundle.tournament.squad_size, {
      individual: bundle.tournament.individual_fee,
      squad: bundle.tournament.squad_fee,
    });
    dbStats.verifiedRevenue = revStats.totalCollectedRevenue;
    dbStats.pendingRevenue = Math.max(
      0,
      revStats.totalExpectedRevenue - revStats.totalCollectedRevenue
    );
  }

  return (
    <AppShell bundle={bundle} userRole={userRole} userEmail={userEmail}>
      <SuperAdminDashboardClient
        tournament={bundle.tournament}
        siteContent={bundle.siteContent}
        themeConfig={bundle.themeConfig}
        visualSections={bundle.visualSections}
        tournamentVisuals={bundle.tournamentVisuals}
        assets3D={bundle.assets3D}
        mediaGallery={bundle.mediaGallery}
        regFormConfig={bundle.registrationFormConfig}
        maintenance={bundle.maintenance}
        integrations={bundle.integrations}
        organizers={organizers}
        players={players}
        activityLogs={activityLogs}
        dbStats={dbStats}
      />
    </AppShell>
  );
}
