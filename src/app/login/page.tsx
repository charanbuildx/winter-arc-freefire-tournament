import { LoginClient } from "@/components/auth/LoginClient";
import { getSupabasePublicConfig } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  const publicConfig = getSupabasePublicConfig();
  return <LoginClient publicConfig={publicConfig} />;
}
