import { AppShell } from "@/components/ui/AppShell";
import { LeaderboardShowcaseClient } from "@/components/leaderboard/LeaderboardShowcaseClient";
import { getPageContext } from "@/lib/data/page-context";
import { getPublicLeaderboard } from "@/lib/data/public";

export const dynamic = "force-dynamic";

export default async function LeaderboardPage() {
  const { bundle, userRole, userEmail } = await getPageContext();
  const { entries, publishedMatches } = await getPublicLeaderboard(bundle.tournament.id);

  return (
    <AppShell bundle={bundle} userRole={userRole} userEmail={userEmail}>
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        <LeaderboardShowcaseClient
          entries={entries}
          publishedMatchesCount={publishedMatches.length}
          tournamentTitle={bundle.siteContent.hero_title || "WINTER ARC"}
        />
      </section>
    </AppShell>
  );
}
