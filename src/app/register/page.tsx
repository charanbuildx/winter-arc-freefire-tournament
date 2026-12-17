import { ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/ui/AppShell";
import { RegisterSelectorClient } from "@/components/registration/RegisterSelectorClient";
import { getPageContext } from "@/lib/data/page-context";

export const dynamic = "force-dynamic";

export default async function RegisterSelectorPage() {
  const { bundle, userRole, userEmail } = await getPageContext();
  const { tournament, registrationFormConfig, stats } = bundle;

  return (
    <AppShell bundle={bundle} userRole={userRole} userEmail={userEmail}>
      <section className="mx-auto max-w-4xl px-4 py-14 sm:px-6">
        <div className="text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/35 bg-sky-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-sky-300">
            <ShieldCheck className="h-3.5 w-3.5" /> Step 1 of 2 — Select Entry Category
          </span>
          <h1 className="mt-4 font-display text-4xl font-bold uppercase text-metallic sm:text-5xl">
            WINTER ARC REGISTRATION
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Select Solo Player or Squad of Four. Enter your details and proceed straight to
            UPI payment. Solo &amp; Squad categories each have separate slot limits.
          </p>
        </div>

        <RegisterSelectorClient
          tournamentId={tournament.id}
          individualFee={tournament.individual_fee}
          squadFee={tournament.squad_fee}
          squadSize={tournament.squad_size}
          allowIndividual={registrationFormConfig.allow_individual}
          allowSquad={registrationFormConfig.allow_squad}
          initialSlots={stats.slots}
          initialTotalRegistrations={stats.totalRegistrations}
          initialTotalPlayers={stats.totalPlayers}
        />
      </section>
    </AppShell>
  );
}
