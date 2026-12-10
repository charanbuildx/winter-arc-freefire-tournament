import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckCircle2, Clock, ArrowRight } from "lucide-react";
import { AppShell } from "@/components/ui/AppShell";
import { getPageContext } from "@/lib/data/page-context";
import { getVerifiedCheckoutCookie } from "@/lib/auth/checkout-token";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { formatINR } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function ConfirmationPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const { bundle, auth, userRole, userEmail } = await getPageContext();
  const normalizedCode = code.toUpperCase();
  const checkout = await getVerifiedCheckoutCookie(normalizedCode);

  if (!auth && !checkout) {
    redirect(`/login?redirect=/confirmation/${encodeURIComponent(code)}`);
  }

  const adminDb = createAdminSupabaseClient();
  const reg = adminDb
    ? (
        await adminDb
          .from("registrations")
          .select("*, payments(*), squads(squad_name)")
          .eq("registration_code", normalizedCode)
          .maybeSingle()
      ).data
    : null;

  const isAdmin = auth?.profile.role === "organizer" || auth?.profile.role === "super_admin";
  const ownsSession = Boolean(auth && reg && reg.user_id === auth.userId);
  const ownsCheckout = Boolean(checkout && reg && reg.user_id === checkout.userId);

  if (!reg || (!ownsSession && !ownsCheckout && !isAdmin)) {
    return (
      <AppShell bundle={bundle} userRole={userRole} userEmail={userEmail}>
        <div className="mx-auto max-w-xl px-4 py-16 text-center text-sm text-slate-300">
          Registration confirmation not found for this session.
        </div>
      </AppShell>
    );
  }

  const payObj = Array.isArray(reg.payments) ? reg.payments[0] : reg.payments;
  const squadObj = Array.isArray(reg.squads) ? reg.squads[0] : reg.squads;
  const isApproved = payObj?.payment_status === "approved";

  return (
    <AppShell bundle={bundle} userRole={userRole} userEmail={userEmail}>
      <section className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
        <div className="glass-panel rounded-2xl p-6 text-center sm:p-10">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-sky-400/35 bg-sky-500/15 text-sky-300">
            {isApproved ? <CheckCircle2 className="h-8 w-8" /> : <Clock className="h-8 w-8" />}
          </div>
          <h1 className="mt-5 font-display text-3xl font-bold uppercase text-metallic sm:text-4xl">
            {isApproved ? "REGISTRATION CONFIRMED" : "PAYMENT PROOF RECEIVED"}
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            {isApproved
              ? "Your entry has been approved by the tournament organizer."
              : "Your registration is saved and your payment proof is Under Verification by the organizer."}
          </p>

          <div className="mt-6 rounded-2xl border border-slate-200/10 bg-white/[0.03] p-5 text-left text-sm">
            <dl className="space-y-2.5">
              <div className="flex justify-between">
                <dt className="text-slate-400">Registration ID</dt>
                <dd className="font-mono-code font-bold text-sky-300">{reg.registration_code}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Entry Category</dt>
                <dd className="uppercase text-white">{reg.registration_type}</dd>
              </div>
              {squadObj?.squad_name && (
                <div className="flex justify-between">
                  <dt className="text-slate-400">Squad Name</dt>
                  <dd className="font-semibold text-white">{squadObj.squad_name}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-slate-400">Entry Fee</dt>
                <dd className="font-mono-code font-semibold text-white">{formatINR(reg.amount)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">UTR Submitted</dt>
                <dd className="font-mono-code text-slate-200">{payObj?.utr_number || "Not submitted"}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Payment Status</dt>
                <dd className="font-semibold uppercase text-sky-300">
                  {(payObj?.payment_status || "unpaid").replace("_", " ")}
                </dd>
              </div>
            </dl>
          </div>

          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link
              href={auth ? "/dashboard" : "/login?redirect=/dashboard"}
              className="btn-frost inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm uppercase tracking-wider"
            >
              <span>{auth ? "Open Player Dashboard" : "Sign In for Player Dashboard"}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/track" className="btn-silver rounded-xl px-5 py-3 text-sm font-semibold">
              Track Status
            </Link>
          </div>
        </div>
      </section>
    </AppShell>
  );
}
