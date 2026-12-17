"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
  const [slots, setSlots] = useState<TournamentSlotBreakdown>(initialSlots);
  const [totalRegistrations, setTotalRegistrations] = useState(initialTotalRegistrations);
  const [totalPlayers, setTotalPlayers] = useState(initialTotalPlayers);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const mountedRef = useRef(true);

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

      if (!mountedRef.current) return;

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
      if (!mountedRef.current) return;
      setError("Network error while checking live slot availability.");
    } finally {
      if (mountedRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void refreshSlots();

    const onFocus = () => {
      void refreshSlots();
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void refreshSlots();
      }
    };

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void refreshSlots();
      }
    }, POLL_INTERVAL_MS);

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        bc = new BroadcastChannel(SLOT_CHANNEL_NAME);
        bc.onmessage = () => {
          void refreshSlots();
        };
      } catch {
        bc = null;
      }
    }

    // Best-effort Supabase Realtime subscription for instant cross-visitor sync
    const supabase = createClient();
    const filter = tournamentId ? `tournament_id=eq.${tournamentId}` : undefined;
    const channel = supabase
      ? supabase
          .channel(`live-slots-${tournamentId || "active"}`)
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "registrations",
              ...(filter ? { filter } : {}),
            },
            () => {
              void refreshSlots();
            }
          )
          .on(
            "postgres_changes",
            {
              event: "UPDATE",
              schema: "public",
              table: "tournaments",
            },
            () => {
              void refreshSlots();
            }
          )
          .subscribe()
      : null;

    return () => {
      mountedRef.current = false;
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(timer);
      if (bc) bc.close();
      if (supabase && channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, [refreshSlots, tournamentId]);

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
