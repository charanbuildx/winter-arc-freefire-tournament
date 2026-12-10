import { Trophy, Medal } from "lucide-react";
import { AppShell } from "@/components/ui/AppShell";
import { getPageContext } from "@/lib/data/page-context";
import { getPublicLeaderboard } from "@/lib/data/public";

export const dynamic = "force-dynamic";

export default async function LeaderboardPage() {
  const { bundle, userRole, userEmail } = await getPageContext();
  const { entries, publishedMatches } = await getPublicLeaderboard(bundle.tournament.id);

  return (
    <AppShell bundle={bundle} userRole={userRole} userEmail={userEmail}>
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/35 bg-sky-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-sky-300">
              <Trophy className="h-3.5 w-3.5" /> Official Standings
            </span>
            <h1 className="mt-3 font-display text-4xl font-bold uppercase text-metallic sm:text-5xl">
              TOURNAMENT LEADERBOARD
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Only organizer-approved and published match results appear here.
            </p>
          </div>
          <div className="glass-panel rounded-xl px-4 py-2.5 text-xs text-slate-300">
            Published Matches:{" "}
            <span className="font-mono-code font-bold text-sky-300">
              {publishedMatches.length}
            </span>
          </div>
        </div>

        <div className="glass-panel mt-8 overflow-hidden rounded-2xl">
          {entries.length === 0 ? (
            <div className="p-10 text-center">
              <Medal className="mx-auto h-10 w-10 text-slate-500" />
              <h2 className="mt-4 font-display text-2xl font-bold text-white">
                NO PUBLISHED RESULTS YET
              </h2>
              <p className="mt-2 text-sm text-slate-400">
                Standings will go live automatically once matches conclude and the organizer
                publishes approved scores.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200/10 bg-white/[0.03] text-xs uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-5 py-4">Rank</th>
                    <th className="px-5 py-4">Player / Squad</th>
                    <th className="px-5 py-4">Reg ID</th>
                    <th className="px-5 py-4">Type</th>
                    <th className="px-5 py-4 text-right">Best Pos</th>
                    <th className="px-5 py-4 text-right">Kills</th>
                    <th className="px-5 py-4 text-right">Match Pts</th>
                    <th className="px-5 py-4 text-right">Total Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/10">
                  {entries.map((row, idx) => (
                    <tr key={row.registration_id} className="hover:bg-white/[0.02]">
                      <td className="px-5 py-4 font-mono-code font-bold text-sky-400">
                        #{idx + 1}
                      </td>
                      <td className="px-5 py-4 font-semibold text-white">{row.display_name}</td>
                      <td className="px-5 py-4 font-mono-code text-xs text-slate-400">
                        {row.registration_code}
                      </td>
                      <td className="px-5 py-4 uppercase text-xs text-slate-300">
                        {row.registration_type}
                      </td>
                      <td className="px-5 py-4 text-right font-mono-code text-slate-300">
                        #{row.best_placement}
                      </td>
                      <td className="px-5 py-4 text-right font-mono-code text-slate-200">
                        {row.total_kills}
                      </td>
                      <td className="px-5 py-4 text-right font-mono-code text-slate-200">
                        {row.match_points}
                      </td>
                      <td className="px-5 py-4 text-right font-mono-code text-base font-bold text-sky-300">
                        {row.total_points}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </AppShell>
  );
}
