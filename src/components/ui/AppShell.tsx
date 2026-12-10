"use client";

import React, { useState } from "react";
import { AlertTriangle, Wrench } from "lucide-react";
import { Navbar } from "./Navbar";
import { Footer } from "./Footer";
import { RegisterChoiceModal } from "./RegisterChoiceModal";
import { SupabaseRuntimeBridge } from "@/components/providers/SupabaseRuntimeBridge";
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

  const isPrivileged = userRole === "super_admin" || userRole === "organizer";
  const showMaintenanceGate = bundle.maintenance.enabled && userRole !== "super_admin";
  const showEnvWarning = !bundle.supabaseConfigured || !bundle.supabaseAdminConfigured;
  const showSchemaWarning =
    !showEnvWarning &&
    (!bundle.databaseSchemaReady || bundle.databasePermissionDenied || !bundle.tournamentFoundInDb);

  return (
    <div className="flex min-h-screen flex-col">
      <SupabaseRuntimeBridge publicConfig={bundle.supabasePublicConfig} />
      {showEnvWarning && (
        <div className="border-b border-amber-400/30 bg-amber-500/10 px-4 py-2 text-center text-xs text-amber-200">
          <span className="inline-flex flex-wrap items-center justify-center gap-1.5 font-medium">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
            <span>
              Supabase credentials are not configured yet (missing:{" "}
              <code className="rounded bg-black/40 px-1.5 py-0.5 font-mono-code">
                {bundle.missingEnv.join(", ") || "NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY"}
              </code>
              ). Configure{" "}
              <code className="rounded bg-black/40 px-1.5 py-0.5 font-mono-code">
                .env.local
              </code>{" "}
              and restart the server.
            </span>
          </span>
        </div>
      )}
      {showSchemaWarning && (
        <div className="border-b border-amber-400/30 bg-amber-500/10 px-4 py-2 text-center text-xs text-amber-200">
          <span className="inline-flex flex-wrap items-center justify-center gap-1.5 font-medium">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
            <span>
              {!bundle.databaseSchemaReady
                ? "Supabase connected, but database tables (public.tournaments) are not created yet. Run supabase/setup_complete.sql in your Supabase SQL Editor."
                : bundle.databasePermissionDenied
                  ? "Supabase tables exist, but role grants are missing (permission denied for table tournaments). Run supabase/migrations/007_schema_grants_for_roles.sql in your Supabase SQL Editor."
                  : "Database connected, but no active tournament configuration exists in public.tournaments. Run supabase/migrations/006_ensure_active_tournament.sql or publish a tournament from Admin Dashboard."}
            </span>
          </span>
        </div>
      )}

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
        slots={bundle.stats.slots}
      />
    </div>
  );
}
