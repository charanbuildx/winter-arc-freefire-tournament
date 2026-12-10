"use client";

import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function SignOutButton() {
  const router = useRouter();

  async function handleSignOut() {
    const supabase = createClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    router.push("/login");
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={handleSignOut}
      className="btn-silver inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold"
    >
      <LogOut className="h-3.5 w-3.5 text-rose-400" />
      <span>Sign Out</span>
    </button>
  );
}
