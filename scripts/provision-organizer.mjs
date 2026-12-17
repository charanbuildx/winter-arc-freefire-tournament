#!/usr/bin/env node
/**
 * Trusted server-side organizer provisioning script for WINTER ARC.
 * Never hardcodes or logs passwords. Reads initial password from
 * ORGANIZER_INITIAL_PASSWORD env var or interactive CLI prompt.
 *
 * Usage:
 *   ORGANIZER_INITIAL_PASSWORD="<temp-pass>" node scripts/provision-organizer.mjs \
 *     --username karthik --name Karthik --email karthik.organizer@winterarc.in
 */
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match && !process.env[match[1]]) {
      process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, "");
    }
  }
}

function getArg(flag) {
  const idx = process.argv.indexOf(flag);
  return idx !== -1 && process.argv[idx + 1] ? process.argv[idx + 1].trim() : null;
}

async function promptPassword() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stderr });
  return new Promise((resolve) => {
    rl.question("Enter initial organizer password (min 8 chars, hidden input not echoed in logs): ", (ans) => {
      rl.close();
      resolve(ans.trim());
    });
  });
}

async function main() {
  loadEnvLocal();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !serviceKey) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.");
    process.exit(1);
  }

  const username = (getArg("--username") || "karthik").toLowerCase();
  const fullName = getArg("--name") || "Karthik";
  const email = (getArg("--email") || `${username}.organizer@winterarc.iqooxlucky.in`).toLowerCase();
  const phone = getArg("--phone") || null;
  const resetExisting = process.argv.includes("--reset-password");
  const password = process.env.ORGANIZER_INITIAL_PASSWORD || (await promptPassword());

  if (!password || password.length < 8) {
    console.error("Password must be at least 8 characters.");
    process.exit(1);
  }

  const adminDb = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: existingUserList } = await adminDb.auth.admin.listUsers({ page: 1, perPage: 200 });
  const existingAuthUser = (existingUserList?.users || []).find(
    (u) =>
      (u.email || "").toLowerCase() === email ||
      String(u.app_metadata?.username || "").toLowerCase() === username
  );

  // 1. Check existing profiles by email first (never overwrite unrelated player/super_admin!)
  const { data: existingEmailProfile } = await adminDb
    .from("profiles")
    .select("id, role, email")
    .ilike("email", email)
    .maybeSingle();

  const isProvisionedOrganizerAuth =
    Boolean(existingAuthUser) &&
    String(existingAuthUser.app_metadata?.username || "").toLowerCase() === username;

  if (existingEmailProfile && existingEmailProfile.role !== "organizer" && !isProvisionedOrganizerAuth) {
    console.error(
      `Refusing to overwrite existing ${existingEmailProfile.role} profile (${existingEmailProfile.id}). Provide a dedicated organizer email.`
    );
    process.exit(1);
  }

  let userId = existingAuthUser?.id || null;

  if (existingAuthUser) {
    const { data: existingRoleProf } = await adminDb
      .from("profiles")
      .select("id, role")
      .eq("id", existingAuthUser.id)
      .maybeSingle();

    if (existingRoleProf && existingRoleProf.role !== "organizer" && !isProvisionedOrganizerAuth) {
      console.error(
        `Auth user ${existingAuthUser.id} already belongs to non-organizer role (${existingRoleProf.role}). Aborting.`
      );
      process.exit(1);
    }

    if (resetExisting) {
      const { error: updAuthErr } = await adminDb.auth.admin.updateUserById(existingAuthUser.id, {
        password,
        app_metadata: {
          ...(existingAuthUser.app_metadata || {}),
          username,
          must_change_password: true,
        },
      });
      if (updAuthErr) {
        console.error("Failed updating existing organizer password:", updAuthErr.message);
        process.exit(1);
      }
      console.log(`Updated existing organizer credentials for user ${existingAuthUser.id} (@${username}).`);
    } else {
      console.log(`Organizer account already exists (${existingAuthUser.id}). Pass --reset-password to rotate temporary password.`);
    }
  } else {
    const { data: created, error: createErr } = await adminDb.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName, phone: phone || "" },
      app_metadata: { username, must_change_password: true },
    });

    if (createErr || !created.user) {
      console.error("Failed to create organizer auth user:", createErr?.message);
      process.exit(1);
    }
    userId = created.user.id;
    console.log(`Provisioned new organizer Auth user: ${userId} (@${username})`);
  }

  const defaultPermissions = {
    manage_tournament: true,
    manage_registrations: true,
    manage_payments: true,
    manage_matches: true,
    publish_announcements: true,
    export_reports: true,
  };

  // Upsert / update profile cleanly (gracefully handle pre-012 schemas without username/must_change_password)
  const baseProfile = {
    id: userId,
    email,
    full_name: fullName,
    phone,
    role: "organizer",
    is_active: true,
    permissions: defaultPermissions,
  };

  const { error: extErr } = await adminDb.from("profiles").upsert(
    {
      ...baseProfile,
      username,
      must_change_password: true,
    },
    { onConflict: "id" }
  );

  const isMissingColumn =
    extErr &&
    (extErr.code === "42703" ||
      extErr.code === "PGRST204" ||
      String(extErr.message || "").includes("schema cache"));

  if (isMissingColumn) {
    const { error: fallbackErr } = await adminDb
      .from("profiles")
      .upsert(baseProfile, { onConflict: "id" });
    if (fallbackErr) {
      console.error("Failed to upsert organizer profile:", fallbackErr.message);
      process.exit(1);
    }
    console.log("Profile updated (pre-migration 012 mode; username/must_change_password stored in app_metadata).");
  } else if (extErr) {
    console.error("Failed to upsert organizer profile:", extErr.message);
    process.exit(1);
  } else {
    console.log(`Profile updated cleanly with role='organizer', username='${username}', must_change_password=true.`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
