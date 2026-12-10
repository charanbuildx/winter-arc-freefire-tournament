import { AppShell } from "@/components/ui/AppShell";
import { HomeLanding } from "@/components/home/HomeLanding";
import { getPageContext } from "@/lib/data/page-context";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { bundle, userRole, userEmail } = await getPageContext();

  return (
    <AppShell bundle={bundle} userRole={userRole} userEmail={userEmail}>
      <HomeLanding bundle={bundle} />
    </AppShell>
  );
}
