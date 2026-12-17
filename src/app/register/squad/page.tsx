import { AppShell } from "@/components/ui/AppShell";
import { SquadForm } from "@/components/registration/SquadForm";
import { getPageContext } from "@/lib/data/page-context";

export const dynamic = "force-dynamic";

export default async function SquadRegistrationPage() {
  const { bundle, auth, userRole, userEmail } = await getPageContext();

  return (
    <AppShell bundle={bundle} userRole={userRole} userEmail={userEmail}>
      <SquadForm
        tournamentId={bundle.tournament.id}
        fee={bundle.tournament.squad_fee}
        defaultEmail={auth?.profile.email ?? null}
        defaultName={auth?.profile.full_name ?? null}
        ageLabel={bundle.registrationFormConfig.min_age_label}
        slots={bundle.stats.slots.squad}
        initialSlots={bundle.stats.slots}
        initialTotalRegistrations={bundle.stats.totalRegistrations}
        initialTotalPlayers={bundle.stats.totalPlayers}
      />
    </AppShell>
  );
}
