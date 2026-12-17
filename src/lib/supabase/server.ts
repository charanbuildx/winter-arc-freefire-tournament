import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { createClient as createSupabaseAdmin, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { getSupabaseAdminConfig, getSupabasePublicConfig } from "./config";

const noStoreFetch: typeof fetch = (input, init) =>
  fetch(input, { ...init, cache: "no-store" });

export async function createServerSupabaseClient(): Promise<SupabaseClient | null> {
  const cfg = getSupabasePublicConfig();
  if (!cfg) {
    return null;
  }

  const cookieStore = await cookies();

  return createServerClient(cfg.url, cfg.anonKey, {
    global: {
      fetch: noStoreFetch,
    },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Called from a Server Component where setting cookies is ignored
        }
      },
    },
  });
}

/**
 * Server-only privileged client. Never import in Client Components.
 */
export function createAdminSupabaseClient(): SupabaseClient | null {
  if (typeof window !== "undefined") {
    throw new Error("SECURITY VIOLATION: Service role client cannot run in the browser");
  }
  const cfg = getSupabaseAdminConfig();
  if (!cfg) {
    return null;
  }
  return createSupabaseAdmin(cfg.url, cfg.serviceKey, {
    global: {
      fetch: noStoreFetch,
    },
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
