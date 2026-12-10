import Link from "next/link";
import { Calendar, Clock, Gamepad2, Megaphone, Shield, Trophy, Users } from "lucide-react";
import { AppShell } from "@/components/ui/AppShell";
import { getPageContext } from "@/lib/data/page-context";
import { formatINR, formatISTDate, formatISTDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function TournamentPage() {
  const { bundle, userRole, userEmail } = await getPageContext();
  const { tournament, stats, announcements, matches } = bundle;

  return (
    <AppShell bundle={bundle} userRole={userRole} userEmail={userEmail}>
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="glass-panel rounded-2xl p-6 sm:p-10">
          <span className="inline-flex items-center gap-2 rounded-full border border-sky-400/35 bg-sky-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-sky-300">
            Official Tournament Brief
          </span>
          <h1 className="mt-4 font-display text-4xl font-bold uppercase tracking-wide text-metallic sm:text-5xl">
            {tournament.title}
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-300 sm:text-base">
            {tournament.description}
          </p>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200/10 bg-white/[0.03] p-4">
              <Calendar className="h-5 w-5 text-sky-400" />
              <p className="mt-2 text-xs uppercase tracking-widest text-slate-400">Date</p>
              <p className="mt-1 font-semibold text-white">
                {formatISTDate(tournament.tournament_date)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200/10 bg-white/[0.03] p-4">
              <Clock className="h-5 w-5 text-sky-400" />
              <p className="mt-2 text-xs uppercase tracking-widest text-slate-400">Start Time</p>
              <p className="mt-1 font-semibold text-white">
                {tournament.start_time ?? "To Be Announced"}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200/10 bg-white/[0.03] p-4">
              <Trophy className="h-5 w-5 text-sky-400" />
              <p className="mt-2 text-xs uppercase tracking-widest text-slate-400">Prize Pool</p>
              <p className="mt-1 font-semibold text-white">
                {tournament.prize_pool ?? "To Be Announced"}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200/10 bg-white/[0.03] p-4">
              <Users className="h-5 w-5 text-sky-400" />
              <p className="mt-2 text-xs uppercase tracking-widest text-slate-400">Slots</p>
              <p className="mt-1 font-semibold text-white">
                {tournament.registration_limit
                  ? `${stats.totalRegistrations} / ${tournament.registration_limit} (${Math.max(
                      0,
                      tournament.registration_limit - stats.totalRegistrations
                    )} left)`
                  : `Unlimited (${stats.totalRegistrations} joined)`}
              </p>
            </div>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200/10 bg-white/[0.02] p-5">
              <div className="flex items-center gap-2 text-sky-400">
                <Shield className="h-5 w-5" />
                <h2 className="font-display text-xl font-bold uppercase text-white">
                  Fees & Deadline
                </h2>
              </div>
              <dl className="mt-4 space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <dt className="text-slate-400">Individual Entry Fee</dt>
                  <dd className="font-mono-code font-semibold text-white">
                    {formatINR(tournament.individual_fee)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-400">Squad ({tournament.squad_size} Players) Fee</dt>
                  <dd className="font-mono-code font-semibold text-white">
                    {formatINR(tournament.squad_fee)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-400">Registrations Open</dt>
                  <dd className="font-semibold text-slate-200">
                    {tournament.registration_opens_at
                      ? formatISTDateTime(tournament.registration_opens_at)
                      : "Open Now"}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-400">Registration Closes</dt>
                  <dd className="font-semibold text-slate-200">
                    {tournament.registration_deadline
                      ? formatISTDateTime(tournament.registration_deadline)
                      : "Configured by Admin"}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-400">Payment Method (V1)</dt>
                  <dd className="font-semibold text-sky-300">UPI QR Manual Verification</dd>
                </div>
              </dl>
            </div>

            <div className="rounded-xl border border-slate-200/10 bg-white/[0.02] p-5">
              <div className="flex items-center gap-2 text-sky-400">
                <Gamepad2 className="h-5 w-5" />
                <h2 className="font-display text-xl font-bold uppercase text-white">
                  Match Format
                </h2>
              </div>
              <dl className="mt-4 space-y-2.5 text-sm">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-400">Mode</dt>
                  <dd className="text-right text-slate-200">
                    {tournament.match_info?.mode || "To Be Announced"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-400">Maps</dt>
                  <dd className="text-right text-slate-200">
                    {tournament.match_info?.maps || "To Be Announced"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-400">Scoring System</dt>
                  <dd className="text-right text-slate-200">
                    {tournament.match_info?.scoring_system || "To Be Announced"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-400">Check-in Window</dt>
                  <dd className="text-right text-slate-200">
                    {tournament.match_info?.check_in_window || "To Be Announced"}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/register/individual"
              className="btn-silver rounded-xl px-6 py-3 text-sm font-semibold uppercase tracking-wider"
            >
              Register Individual ({formatINR(tournament.individual_fee)})
            </Link>
            <Link
              href="/register/squad"
              className="btn-frost rounded-xl px-6 py-3 text-sm uppercase tracking-wider"
            >
              Register Squad ({formatINR(tournament.squad_fee)})
            </Link>
          </div>
        </div>

        {/* Scheduled Matches (without room credentials) & Announcements */}
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <div className="glass-panel rounded-2xl p-6">
            <h2 className="font-display text-2xl font-bold uppercase text-metallic">
              Match Schedule
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Room ID and password are visible only inside the Player Dashboard for approved
              registrations.
            </p>
            {matches.length === 0 ? (
              <p className="mt-5 text-sm text-slate-400">
                Match schedule has not yet been published by the organizer.
              </p>
            ) : (
              <ul className="mt-4 space-y-3">
                {matches.map((m) => (
                  <li
                    key={m.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200/10 bg-white/[0.02] p-3.5 text-sm"
                  >
                    <div>
                      <p className="font-semibold text-white">{m.match_name}</p>
                      <p className="text-xs text-slate-400">{formatISTDateTime(m.match_date)}</p>
                    </div>
                    <span className="rounded-full border border-sky-400/30 bg-sky-500/10 px-2.5 py-0.5 text-xs uppercase text-sky-300">
                      {m.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="glass-panel rounded-2xl p-6">
            <div className="flex items-center gap-2 text-sky-400">
              <Megaphone className="h-5 w-5" />
              <h2 className="font-display text-2xl font-bold uppercase text-metallic">
                Official Announcements
              </h2>
            </div>
            {announcements.length === 0 ? (
              <p className="mt-5 text-sm text-slate-400">No announcements published yet.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {announcements.map((a) => (
                  <li
                    key={a.id}
                    className="rounded-xl border border-slate-200/10 bg-white/[0.02] p-4"
                  >
                    <p className="font-semibold text-white">{a.title}</p>
                    <p className="mt-1 text-sm text-slate-300">{a.message}</p>
                    <p className="mt-2 text-xs text-slate-500">
                      {formatISTDateTime(a.published_at)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>
    </AppShell>
  );
}
