"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabasePublicConfig, type SupabasePublicConfig } from "./config";

let cachedClient: SupabaseClient | null = null;
let cachedSignature = "";

export function setRuntimeSupabaseConfig(cfg: SupabasePublicConfig | null) {
  if (typeof window === "undefined") return;
  if (cfg) {
    window.__WINTER_ARC_SUPABASE__ = cfg;
  } else {
    delete window.__WINTER_ARC_SUPABASE__;
  }
}

export function createClient(): SupabaseClient | null {
  const cfg = getSupabasePublicConfig();
  if (!cfg) {
    return null;
  }

  const sig = `${cfg.url}|${cfg.anonKey}`;
  if (!cachedClient || cachedSignature !== sig) {
    cachedClient = createBrowserClient(cfg.url, cfg.anonKey);
    cachedSignature = sig;
  }
  return cachedClient;
}
