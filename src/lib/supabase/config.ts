export interface SupabasePublicConfig {
  url: string;
  anonKey: string;
}

export interface SupabaseAdminConfig {
  url: string;
  serviceKey: string;
}

declare global {
  interface Window {
    __WINTER_ARC_SUPABASE__?: SupabasePublicConfig;
  }
}

function isPlaceholder(value: string): boolean {
  const v = value.trim();
  return (
    v.length === 0 ||
    v.includes("your-project-id") ||
    v.includes("your-supabase-anon-key") ||
    v.includes("your-supabase-publishable") ||
    v.includes("your-supabase-service-role")
  );
}

function isValidSupabaseUrl(url: string): boolean {
  const trimmed = url.trim().replace(/\/+$/, "");
  return (
    !isPlaceholder(trimmed) &&
    (trimmed.startsWith("https://") || trimmed.startsWith("http://"))
  );
}

function isValidPublicKey(key: string): boolean {
  const trimmed = key.trim();
  if (isPlaceholder(trimmed)) return false;
  // Never accept a secret key in a public browser variable
  if (trimmed.startsWith("sb_secret_")) return false;
  return trimmed.length >= 20;
}

function isValidSecretKey(key: string): boolean {
  const trimmed = key.trim();
  if (isPlaceholder(trimmed)) return false;
  // Never accept a publishable key as a privileged server secret key
  if (trimmed.startsWith("sb_publishable_")) return false;
  return trimmed.length >= 20;
}

/**
 * Resolves public Supabase URL and publishable/anon key.
 * Uses literal `process.env.NEXT_PUBLIC_*` accesses so Next.js inlines them in browser bundles,
 * and falls back to runtime-hydrated public config if `.env.local` was added after build.
 */
export function getSupabasePublicConfig(): SupabasePublicConfig | null {
  const rawUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    (typeof window !== "undefined" ? window.__WINTER_ARC_SUPABASE__?.url?.trim() : "") ||
    "";

  const rawKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    (typeof window !== "undefined" ? window.__WINTER_ARC_SUPABASE__?.anonKey?.trim() : "") ||
    "";

  if (!isValidSupabaseUrl(rawUrl) || !isValidPublicKey(rawKey)) {
    return null;
  }

  return { url: rawUrl.replace(/\/+$/, ""), anonKey: rawKey };
}

export function getSupabaseAdminConfig(): SupabaseAdminConfig | null {
  if (typeof window !== "undefined") {
    return null;
  }
  const pub = getSupabasePublicConfig();
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    "";

  if (!pub || !isValidSecretKey(serviceKey)) {
    return null;
  }

  return { url: pub.url, serviceKey };
}

export function isSupabaseConfigured(): boolean {
  return getSupabasePublicConfig() !== null;
}

export function isServiceRoleConfigured(): boolean {
  return getSupabaseAdminConfig() !== null;
}

export function getMissingEnvReport(): string[] {
  const missing: string[] = [];
  const pubCfg = getSupabasePublicConfig();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || pubCfg?.url || "";
  const pubKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    pubCfg?.anonKey ||
    "";

  if (!isValidSupabaseUrl(url)) {
    missing.push("NEXT_PUBLIC_SUPABASE_URL");
  }
  if (!isValidPublicKey(pubKey)) {
    missing.push("NEXT_PUBLIC_SUPABASE_ANON_KEY or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  }
  if (typeof window === "undefined") {
    const secKey =
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
      process.env.SUPABASE_SECRET_KEY?.trim() ||
      "";
    if (!isValidSecretKey(secKey)) {
      missing.push("SUPABASE_SERVICE_ROLE_KEY or SUPABASE_SECRET_KEY");
    }
  }
  return missing;
}

export const REQUIRED_ENV_VARS = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
] as const;
