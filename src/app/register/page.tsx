import Link from "next/link";
import { ArrowRight, User, Users, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/ui/AppShell";
import { getPageContext } from "@/lib/data/page-context";
import { formatINR } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function RegisterSelectorPage() {
  const { bundle, userRole, userEmail } = await getPageContext();
  const { tournament, registrationFormConfig, stats } = bundle;
  const soloSlots = stats.slots.solo;
  const squadSlots = stats.slots.squad;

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

        <div className="mt-10 grid gap-6 md:grid-cols-2">
          {registrationFormConfig.allow_individual && (
            <div className="glass-panel glass-panel-hover flex flex-col justify-between rounded-2xl p-7">
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
                    <User className="h-6 w-6" />
                  </div>
                  <span className="font-mono-code text-3xl font-bold text-white">
                    {formatINR(tournament.individual_fee)}
                  </span>
                </div>
                <div className="mt-5 flex items-center justify-between gap-2">
                  <h2 className="font-display text-2xl font-bold text-white">
                    SOLO REGISTRATION
                  </h2>
                  {soloSlots.soldOut ? (
                    <span className="rounded-full border border-rose-400/40 bg-rose-500/15 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-rose-200">
                      SOLD OUT
                    </span>
                  ) : (
                    <span className="rounded-full border border-sky-400/35 bg-sky-500/10 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-sky-200">
                      OPEN
                    </span>
                  )}
                </div>
                <p className="mt-2 text-sm text-slate-400">
                  Single competitor registration with Free Fire UID, IGN, state/city, and UPI QR
                  payment proof.
                </p>

                <div className="mt-5 rounded-xl border border-white/10 bg-black/45 p-4">
                  <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider">
                    <span className={soloSlots.soldOut ? "text-rose-300" : "text-sky-200"}>
                      {soloSlots.soldOut
                        ? `SOLD OUT (${soloSlots.limit} / ${soloSlots.limit})`
                        : `${soloSlots.available} / ${soloSlots.limit} SOLO SLOTS AVAILABLE`}
                    </span>
                    <span className="font-mono text-slate-300">{soloSlots.percentUsed}%</span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        soloSlots.soldOut
                          ? "bg-rose-500"
                          : "bg-gradient-to-r from-sky-400 to-cyan-300"
                      }`}
                      style={{ width: `${soloSlots.percentUsed}%` }}
                    />
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="rounded-lg bg-white/5 py-1.5">
                      <p className="text-[10px] uppercase text-slate-400">Total Slots</p>
                      <p className="font-mono font-bold text-white">{soloSlots.limit}</p>
                    </div>
                    <div className="rounded-lg bg-white/5 py-1.5">
                      <p className="text-[10px] uppercase text-slate-400">Registered</p>
                      <p className="font-mono font-bold text-sky-200">{soloSlots.occupied}</p>
                    </div>
                    <div className="rounded-lg bg-white/5 py-1.5">
                      <p className="text-[10px] uppercase text-slate-400">Available</p>
                      <p className="font-mono font-bold text-emerald-300">
                        {soloSlots.available}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {soloSlots.soldOut ? (
                <button
                  type="button"
                  disabled
                  className="mt-6 flex w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-5 py-3 text-sm font-bold uppercase tracking-wider text-rose-200 opacity-80"
                >
                  SOLO SLOTS SOLD OUT
                </button>
              ) : (
                <Link
                  href="/register/individual"
                  className="btn-primary mt-6 flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold uppercase tracking-wider"
                >
                  <span>Register Solo Player</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              )}
            </div>
          )}

          {registrationFormConfig.allow_squad && (
            <div className="glass-panel glass-panel-hover flex flex-col justify-between rounded-2xl border-sky-400/30 p-7">
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300">
                    <Users className="h-6 w-6" />
                  </div>
                  <span className="font-mono-code text-3xl font-bold text-sky-300">
                    {formatINR(tournament.squad_fee)}
                  </span>
                </div>
                <div className="mt-5 flex items-center justify-between gap-2">
                  <h2 className="font-display text-2xl font-bold text-white">
                    SQUAD REGISTRATION
                  </h2>
                  {squadSlots.soldOut ? (
                    <span className="rounded-full border border-rose-400/40 bg-rose-500/15 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-rose-200">
                      SOLD OUT
                    </span>
                  ) : (
                    <span className="rounded-full border border-sky-400/35 bg-sky-500/10 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-sky-200">
                      OPEN
                    </span>
                  )}
                </div>
                <p className="mt-2 text-sm text-slate-400">
                  Team registration for {tournament.squad_size} players submitted by the Squad
                  Captain under one {formatINR(tournament.squad_fee)} UPI QR payment.
                </p>

                <div className="mt-5 rounded-xl border border-white/10 bg-black/45 p-4">
                  <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider">
                    <span className={squadSlots.soldOut ? "text-rose-300" : "text-sky-200"}>
                      {squadSlots.soldOut
                        ? `SOLD OUT (${squadSlots.limit} / ${squadSlots.limit})`
                        : `${squadSlots.available} / ${squadSlots.limit} SQUAD SLOTS AVAILABLE`}
                    </span>
                    <span className="font-mono text-slate-300">{squadSlots.percentUsed}%</span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        squadSlots.soldOut
                          ? "bg-rose-500"
                          : "bg-gradient-to-r from-sky-400 to-cyan-300"
                      }`}
                      style={{ width: `${squadSlots.percentUsed}%` }}
                    />
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="rounded-lg bg-white/5 py-1.5">
                      <p className="text-[10px] uppercase text-slate-400">Total Slots</p>
                      <p className="font-mono font-bold text-white">{squadSlots.limit}</p>
                    </div>
                    <div className="rounded-lg bg-white/5 py-1.5">
                      <p className="text-[10px] uppercase text-slate-400">Registered</p>
                      <p className="font-mono font-bold text-sky-200">{squadSlots.occupied}</p>
                    </div>
                    <div className="rounded-lg bg-white/5 py-1.5">
                      <p className="text-[10px] uppercase text-slate-400">Available</p>
                      <p className="font-mono font-bold text-emerald-300">
                        {squadSlots.available}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {squadSlots.soldOut ? (
                <button
                  type="button"
                  disabled
                  className="mt-6 flex w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-5 py-3 text-sm font-bold uppercase tracking-wider text-rose-200 opacity-80"
                >
                  SQUAD SLOTS SOLD OUT
                </button>
              ) : (
                <Link
                  href="/register/squad"
                  className="btn-primary mt-6 flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold uppercase tracking-wider"
                >
                  <span>Register 4-Player Squad</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              )}
            </div>
          )}
        </div>
      </section>
    </AppShell>
  );
}
