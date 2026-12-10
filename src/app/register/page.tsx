import Link from "next/link";
import { ArrowRight, User, Users, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/ui/AppShell";
import { getPageContext } from "@/lib/data/page-context";
import { formatINR } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function RegisterSelectorPage() {
  const { bundle, userRole, userEmail } = await getPageContext();
  const { tournament, registrationFormConfig } = bundle;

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
            Select Individual Player or Squad of Four. Note: You must be signed in to lock your
            registration and track payment status.
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-2">
          {registrationFormConfig.allow_individual && (
            <Link
              href="/register/individual"
              className="glass-panel glass-panel-hover flex flex-col justify-between rounded-2xl p-7"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
                    <User className="h-6 w-6" />
                  </div>
                  <span className="font-mono-code text-3xl font-bold text-white">
                    {formatINR(tournament.individual_fee)}
                  </span>
                </div>
                <h2 className="mt-5 font-display text-2xl font-bold text-white">
                  INDIVIDUAL PLAYER
                </h2>
                <p className="mt-2 text-sm text-slate-400">
                  Single competitor registration with Free Fire UID, IGN, state/city, and UPI QR
                  payment proof.
                </p>
              </div>
              <div className="mt-6 flex items-center gap-2 text-sm font-semibold text-sky-400">
                <span>Start Individual Registration</span>
                <ArrowRight className="h-4 w-4" />
              </div>
            </Link>
          )}

          {registrationFormConfig.allow_squad && (
            <Link
              href="/register/squad"
              className="glass-panel glass-panel-hover flex flex-col justify-between rounded-2xl border-sky-400/30 p-7"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300">
                    <Users className="h-6 w-6" />
                  </div>
                  <span className="font-mono-code text-3xl font-bold text-sky-300">
                    {formatINR(tournament.squad_fee)}
                  </span>
                </div>
                <h2 className="mt-5 font-display text-2xl font-bold text-white">
                  SQUAD OF FOUR
                </h2>
                <p className="mt-2 text-sm text-slate-400">
                  Team registration for 4 players submitted by the Squad Captain under one ₹
                  {tournament.squad_fee} UPI QR payment.
                </p>
              </div>
              <div className="mt-6 flex items-center gap-2 text-sm font-semibold text-sky-300">
                <span>Start Squad Registration</span>
                <ArrowRight className="h-4 w-4" />
              </div>
            </Link>
          )}
        </div>
      </section>
    </AppShell>
  );
}
