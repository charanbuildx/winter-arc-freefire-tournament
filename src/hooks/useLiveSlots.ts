"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { TournamentSlotBreakdown } from "@/lib/slots";
import type { LiveSlotSnapshot } from "@/lib/data/live-slots";

const SLOT_CHANNEL_NAME = "winter-arc-slots";
const POLL_INTERVAL_MS = 10_000;

export function notifySlotChange() {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return;
  try {
    const bc = new BroadcastChannel(SLOT_CHANNEL_NAME);
    bc.postMessage({ type: "slots-updated", ts: Date.now() });
    bc.close();
  } catch {
    // ignore unsupported BroadcastChannel environments
  }
}

interface UseLiveSlotsOptions {
  initialSlots: TournamentSlotBreakdown;
  initialTotalRegistrations: number;
  initialTotalPlayers: number;
  tournamentId?: string;
}

export function useLiveSlots({
  initialSlots,
  initialTotalRegistrations,
  initialTotalPlayers,
  tournamentId,
}: UseLiveSlotsOptions) {
  const hookId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [slots, setSlots] = useState<TournamentSlotBreakdown>(initialSlots);
  const [totalRegistrations, setTotalRegistrations] = useState(initialTotalRegistrations);
  const [totalPlayers, setTotalPlayers] = useState(initialTotalPlayers);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const refreshSlots = useCallback(async () => {
    try {
      const res = await fetch(`/api/slots?t=${Date.now()}`, {
        method: "GET",
        cache: "no-store",
        headers: { "Cache-Control": "no-cache" },
      });
      const data = (await res.json().catch(() => null)) as
        | (LiveSlotSnapshot & { error?: string })
        | null;

      if (!res.ok || !data?.ok) {
        setError(data?.error || "Could not refresh live slot availability.");
        return;
      }

      setSlots(data.slots);
      setTotalRegistrations(data.totalRegistrations);
      setTotalPlayers(data.totalPlayers);
      setLastSyncedAt(data.updatedAt);
      setError(null);
    } catch {
      setError("Network error while checking live slot availability.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const safeRefresh = () => {
      if (active) void refreshSlots();
    };

    safeRefresh();

    const onFocus = () => safeRefresh();
    const onVisibility = () => {
      if (document.visibilityState === "visible") safeRefresh();
    };

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") safeRefresh();
    }, POLL_INTERVAL_MS);

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        bc = new BroadcastChannel(SLOT_CHANNEL_NAME);
        bc.onmessage = () => safeRefresh();
      } catch {
        bc = null;
      }
    }

    // Unique per-hook channel name prevents @supabase/realtime-js collision when
    // AppShell and page components mount useLiveSlots simultaneously on the same client.
    let supabase: ReturnType<typeof createClient> = null;
    let channel: ReturnType<NonNullable<ReturnType<typeof createClient>>["channel"]> | null = null;

    try {
      supabase = createClient();
      if (supabase) {
        const channelName = `live-slots-${tournamentId || "active"}-${hookId}-${Math.random()
          .toString(36)
          .slice(2, 8)}`;
        const filter = tournamentId ? `tournament_id=eq.${tournamentId}` : undefined;
        channel = supabase
          .channel(channelName)
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "registrations",
              ...(filter ? { filter } : {}),
            },
            safeRefresh
          )
          .on(
            "postgres_changes",
            {
              event: "UPDATE",
              schema: "public",
              table: "tournaments",
            },
            safeRefresh
          )
          .subscribe();
      }
    } catch (rtErr) {
      console.warn("[useLiveSlots] Realtime subscription fallback to polling:", rtErr);
      channel = null;
    }

    return () => {
      active = false;
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(timer);
      if (bc) {
        try {
          bc.close();
        } catch {
          // ignore
        }
      }
      if (supabase && channel) {
        void supabase.removeChannel(channel).catch(() => undefined);
      }
    };
  }, [hookId, refreshSlots, tournamentId]);

  return {
    slots,
    totalRegistrations,
    totalPlayers,
    isLoading,
    error,
    lastSyncedAt,
    refreshSlots,
  };
}
