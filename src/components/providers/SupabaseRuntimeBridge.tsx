"use client";

import { useEffect } from "react";
import { setRuntimeSupabaseConfig } from "@/lib/supabase/client";
import type { SupabasePublicConfig } from "@/lib/supabase/config";

export function SupabaseRuntimeBridge({
  publicConfig,
}: {
  publicConfig: SupabasePublicConfig | null;
}) {
  if (typeof window !== "undefined") {
    setRuntimeSupabaseConfig(publicConfig);
  }

  useEffect(() => {
    setRuntimeSupabaseConfig(publicConfig);
  }, [publicConfig]);

  return null;
}
