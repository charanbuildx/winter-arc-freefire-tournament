"use client";

import React, { useState } from "react";
import { Wrench } from "lucide-react";
import { Navbar } from "./Navbar";
import { Footer } from "./Footer";
import { RegisterChoiceModal } from "./RegisterChoiceModal";
import { SupabaseRuntimeBridge } from "@/components/providers/SupabaseRuntimeBridge";
import { useLiveSlots } from "@/hooks/useLiveSlots";
import type { PublicSiteBundle } from "@/lib/data/public";
import type { UserRole } from "@/types/database";

interface AppShellProps {
  bundle: PublicSiteBundle;
  userRole: UserRole | null;
  userEmail: string | null;
  children: React.ReactNode;
}

export function AppShell({ bundle, userRole, userEmail, children }: AppShellProps) {
  const [regModalOpen, setRegModalOpen] = useState(false);
  const { slots: liveSlots } = useLiveSlots({
    initialSlots: bundle.stats.slots,
    initialTotalRegistrations: bundle.stats.totalRegistrations,
    initialTotalPlayers: bundle.stats.totalPlayers,
    tournamentId: bundle.tournament.id,
  });

  const isPrivileged = userRole === "super_admin" || userRole === "organizer";
  const showMaintenanceGate = bundle.maintenance.enabled && userRole !== "super_admin";

  return (
    <div className="flex min-h-screen flex-col">
      <SupabaseRuntimeBridge publicConfig={bundle.supabasePublicConfig} />

      {bundle.maintenance.enabled && isPrivileged && (
        <div className="border-b border-rose-400/30 bg-rose-500/15 px-4 py-2 text-center text-xs text-rose-200">
          Maintenance Mode is currently ENABLED for public visitors.
        </div>
      )}

      <Navbar
        userRole={userRole}
        userEmail={userEmail}
        onOpenRegisterModal={() => setRegModalOpen(true)}
      />

      <main className="flex-1">
        {showMaintenanceGate ? (
          <div className="mx-auto flex max-w-2xl flex-col items-center justify-center px-4 py-28 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-sky-400/30 bg-sky-500/10 text-sky-400">
              <Wrench className="h-8 w-8" />
            </div>
            <h1 className="mt-6 font-display text-4xl font-bold tracking-wider text-metallic">
              SCHEDULED MAINTENANCE
            </h1>
            <p className="mt-3 text-slate-300">{bundle.maintenance.message}</p>
          </div>
        ) : (
          children
        )}
      </main>

      <Footer contactInfo={bundle.contactInfo} siteContent={bundle.siteContent} />

      <RegisterChoiceModal
        open={regModalOpen}
        onClose={() => setRegModalOpen(false)}
        individualFee={bundle.tournament.individual_fee}
        squadFee={bundle.tournament.squad_fee}
        slots={liveSlots}
      />
    </div>
  );
}
