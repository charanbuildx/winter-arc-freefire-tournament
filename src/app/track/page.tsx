import { AppShell } from "@/components/ui/AppShell";
import { getPageContext } from "@/lib/data/page-context";
import { TrackStatusClient } from "@/components/track/TrackStatusClient";

export const dynamic = "force-dynamic";

export default async function TrackPage() {
  const { bundle, userRole, userEmail } = await getPageContext();

  return (
    <AppShell bundle={bundle} userRole={userRole} userEmail={userEmail}>
      <TrackStatusClient />
    </AppShell>
  );
}
