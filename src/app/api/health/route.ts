import { NextResponse } from "next/server";
import {
  getMissingEnvReport,
  getSupabaseAdminConfig,
  getSupabasePublicConfig,
} from "@/lib/supabase/config";
import { createAdminSupabaseClient } from "@/lib/supabase/server";

const EXPECTED_TABLES = [
  "profiles",
  "tournaments",
  "registrations",
  "tournament_player_uids",
  "squads",
  "squad_members",
  "payments",
  "payment_events",
  "announcements",
  "matches",
  "match_results",
  "site_settings",
  "activity_logs",
  "notifications",
] as const;

export async function GET() {
  const pubCfg = getSupabasePublicConfig();
  const adminCfg = getSupabaseAdminConfig();
  const missingEnv = getMissingEnvReport();

  const publicKeyFormat = !pubCfg
    ? "missing"
    : pubCfg.anonKey.startsWith("sb_publishable_")
      ? "sb_publishable"
      : "legacy_jwt";

  const secretKeyFormat = !adminCfg
    ? "missing"
    : adminCfg.serviceKey.startsWith("sb_secret_")
      ? "sb_secret"
      : "legacy_jwt";

  if (!pubCfg || !adminCfg) {
    return NextResponse.json(
      {
        ok: false,
        supabaseConnected: false,
        publicConfigValid: false,
        adminConfigValid: false,
        databaseReachable: false,
        authReachable: false,
        storageReachable: false,
        publicKeyFormat,
        secretKeyFormat,
        missingEnv,
      },
      { status: 503 }
    );
  }

  // 1. Validate public/publishable key independently against Supabase Auth settings endpoint
  let publicConfigValid = false;
  let authReachable = false;
  try {
    const authRes = await fetch(`${pubCfg.url}/auth/v1/settings`, {
      headers: { apikey: pubCfg.anonKey },
      cache: "no-store",
    });
    if (authRes.ok) {
      publicConfigValid = true;
      authReachable = true;
    }
  } catch {
    publicConfigValid = false;
    authReachable = false;
  }

  // 2. Validate admin/secret key independently via Auth Admin API
  const adminDb = createAdminSupabaseClient()!;
  let adminConfigValid = false;
  try {
    const { error: adminAuthErr } = await adminDb.auth.admin.listUsers({
      page: 1,
      perPage: 1,
    });
    if (!adminAuthErr) {
      adminConfigValid = true;
      authReachable = true;
    }
  } catch {
    adminConfigValid = false;
  }

  // 3. Test safe database reachability & inspect expected tables
  const tableChecks: Record<string, boolean> = {};
  let databaseReachable = adminConfigValid;

  for (const tbl of EXPECTED_TABLES) {
    // Use GET (not HEAD) so PostgREST reliably returns PGRST205 when a table is missing
    const { error } = await adminDb.from(tbl).select("id").limit(1);
    if (error) {
      tableChecks[tbl] = false;
      const msg = error.message.toLowerCase();
      if (
        msg.includes("fetch failed") ||
        msg.includes("enotfound") ||
        msg.includes("invalid api key") ||
        msg.includes("jwt")
      ) {
        databaseReachable = false;
      } else {
        // Postgres/PostgREST responded (e.g., PGRST205 table not created yet) -> DB itself is reachable
        databaseReachable = true;
      }
    } else {
      tableChecks[tbl] = true;
      databaseReachable = true;
    }
  }

  // 4. Test Storage availability
  let storageReachable = false;
  let bucketNames: string[] = [];
  try {
    const { data: buckets, error: storageErr } = await adminDb.storage.listBuckets();
    if (!storageErr && Array.isArray(buckets)) {
      storageReachable = true;
      bucketNames = buckets.map((b) => b.id);
    }
  } catch {
    storageReachable = false;
  }

  const allTablesPresent = Object.values(tableChecks).every(Boolean);
  const bucketsReady =
    bucketNames.includes("payment-screenshots") && bucketNames.includes("site-assets");
  const supabaseConnected =
    publicConfigValid && adminConfigValid && databaseReachable && authReachable && storageReachable;

  return NextResponse.json(
    {
      ok: supabaseConnected && allTablesPresent && bucketsReady,
      supabaseConnected,
      schemaReady: allTablesPresent && bucketsReady,
      publicConfigValid,
      adminConfigValid,
      databaseReachable,
      authReachable,
      storageReachable,
      publicKeyFormat,
      secretKeyFormat,
      missingEnv: [],
      tables: tableChecks,
      storageBuckets: {
        "payment-screenshots": bucketNames.includes("payment-screenshots"),
        "site-assets": bucketNames.includes("site-assets"),
      },
    },
    { status: supabaseConnected ? 200 : 503 }
  );
}
