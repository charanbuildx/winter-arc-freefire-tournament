import Link from "next/link";
import { ShieldAlert, CheckCircle2 } from "lucide-react";
import { AppShell } from "@/components/ui/AppShell";
import { getPageContext } from "@/lib/data/page-context";

export const dynamic = "force-dynamic";

export default async function RulesPage() {
  const { bundle, userRole, userEmail } = await getPageContext();
  const { tournament } = bundle;

  return (
    <AppShell bundle={bundle} userRole={userRole} userEmail={userEmail}>
      <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <div className="glass-panel rounded-2xl p-6 sm:p-10">
          <span className="inline-flex items-center gap-2 rounded-full border border-sky-400/35 bg-sky-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-sky-300">
            <ShieldAlert className="h-3.5 w-3.5" /> Official Rulebook
          </span>
          <h1 className="mt-4 font-display text-4xl font-bold uppercase text-metallic">
            TOURNAMENT RULES & FAIR PLAY
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            All rules below are synced directly from the organizer configuration.
          </p>

          {tournament.rules.length === 0 ? (
            <div className="mt-8 rounded-xl border border-amber-400/25 bg-amber-500/5 p-6 text-sm text-amber-100">
              <p className="font-semibold">Rulebook Pending Organizer Publication</p>
              <p className="mt-1.5 text-slate-300">
                The organizer has not yet published custom tournament rules. Mandatory platform
                integrity policies remain enforced: one Free Fire UID per player across the entire
                tournament, no duplicate registrations, and verified UPI payment prior to room
                credential release.
              </p>
            </div>
          ) : (
            <ol className="mt-8 space-y-3">
              {tournament.rules.map((rule, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-3.5 rounded-xl border border-slate-200/10 bg-white/[0.02] p-4 text-sm text-slate-200"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                  <div>
                    <span className="mr-2 font-mono-code text-xs font-bold text-sky-400">
                      RULE #{idx + 1}
                    </span>
                    <span>{rule}</span>
                  </div>
                </li>
              ))}
            </ol>
          )}

          <div className="mt-8 flex flex-wrap gap-3 border-t border-slate-200/10 pt-6">
            <Link href="/register" className="btn-frost rounded-xl px-6 py-3 text-sm uppercase">
              Proceed to Register
            </Link>
            <Link
              href="/tournament"
              className="btn-silver rounded-xl px-6 py-3 text-sm font-semibold"
            >
              View Tournament Details
            </Link>
          </div>
        </div>
      </section>
    </AppShell>
  );
}
