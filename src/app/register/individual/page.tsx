import { AppShell } from "@/components/ui/AppShell";
import { IndividualForm } from "@/components/registration/IndividualForm";
import { getPageContext } from "@/lib/data/page-context";

export const dynamic = "force-dynamic";

export default async function IndividualRegistrationPage() {
  const { bundle, auth, userRole, userEmail } = await getPageContext();

  return (
    <AppShell bundle={bundle} userRole={userRole} userEmail={userEmail}>
      <IndividualForm
        tournamentId={bundle.tournament.id}
        fee={bundle.tournament.individual_fee}
        defaultEmail={auth?.profile.email ?? null}
        defaultName={auth?.profile.full_name ?? null}
        ageLabel={bundle.registrationFormConfig.min_age_label}
        requireStateCity={bundle.registrationFormConfig.require_state_city}
        slots={bundle.stats.slots.solo}
        initialSlots={bundle.stats.slots}
        initialTotalRegistrations={bundle.stats.totalRegistrations}
        initialTotalPlayers={bundle.stats.totalPlayers}
      />
    </AppShell>
  );
}
