import Link from "next/link";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/ui/AppShell";
import { UpiPaymentClient } from "@/components/payment/UpiPaymentClient";
import { getPageContext } from "@/lib/data/page-context";
import { getVerifiedCheckoutCookie } from "@/lib/auth/checkout-token";
import { createAdminSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function PaymentPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const { bundle, auth, userRole, userEmail } = await getPageContext();
  const normalizedCode = code.toUpperCase();
  const checkout = await getVerifiedCheckoutCookie(normalizedCode);

  if (!auth && !checkout) {
    redirect(`/login?redirect=/payment/${encodeURIComponent(code)}`);
  }

  const adminDb = createAdminSupabaseClient();
  if (!adminDb) {
    return (
      <AppShell bundle={bundle} userRole={userRole} userEmail={userEmail}>
        <div className="mx-auto max-w-xl px-4 py-16 text-center text-sm text-slate-300">
          Supabase service credentials are required to load payment details.
        </div>
      </AppShell>
    );
  }

  const { data: reg } = await adminDb
    .from("registrations")
    .select(
      "id, user_id, registration_code, registration_type, player_name, free_fire_name, player_uid, amount, payments(*), squads(squad_name)"
    )
    .eq("registration_code", normalizedCode)
    .maybeSingle();

  const isAdmin = auth?.profile.role === "organizer" || auth?.profile.role === "super_admin";
  const ownsSession = Boolean(auth && reg && reg.user_id === auth.userId);
  const ownsCheckoutCookie = Boolean(checkout && reg && reg.user_id === checkout.userId);

  if (!reg || (!ownsSession && !ownsCheckoutCookie && !isAdmin)) {
    return (
      <AppShell bundle={bundle} userRole={userRole} userEmail={userEmail}>
        <div className="mx-auto max-w-xl px-4 py-16 text-center">
          <h1 className="font-display text-3xl font-bold text-white">REGISTRATION NOT FOUND</h1>
          <p className="mt-2 text-sm text-slate-400">
            We could not find registration <span className="font-mono-code">{normalizedCode}</span>{" "}
            under your session.
          </p>
          <Link href="/dashboard" className="btn-silver mt-6 inline-block rounded-xl px-5 py-2.5 text-sm">
            Back to Dashboard
          </Link>
        </div>
      </AppShell>
    );
  }

  const payObj = Array.isArray(reg.payments) ? reg.payments[0] : reg.payments;
  const squadObj = Array.isArray(reg.squads) ? reg.squads[0] : reg.squads;
  const registeredName =
    reg.registration_type === "squad" && squadObj?.squad_name
      ? `${squadObj.squad_name} (Captain: ${reg.player_name})`
      : `${reg.player_name} (${reg.free_fire_name})`;

  return (
    <AppShell bundle={bundle} userRole={userRole} userEmail={userEmail}>
      <UpiPaymentClient
        registrationCode={reg.registration_code}
        registrationType={reg.registration_type}
        registeredName={registeredName}
        playerUid={reg.player_uid}
        amount={reg.amount}
        currentPaymentStatus={payObj?.payment_status ?? "unpaid"}
        existingUtr={payObj?.utr_number ?? null}
        verificationNotes={payObj?.verification_notes ?? null}
        upiConfig={bundle.upiConfig}
        whatsappGroupUrl={bundle.contactInfo.whatsapp_channel_url}
        isAuthenticatedSession={Boolean(auth)}
      />
    </AppShell>
  );
}
