import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import { useAuth } from "./useAuth";
import { wardrobeKeys } from "./queryKeys";

export type RealtimeSyncStatus =
  | "idle"
  | "connecting"
  | "connected"
  | "error";

const TABLE_INVALIDATION_MAP: Record<string, ReadonlyArray<readonly unknown[]>> =
  {
    clothes: [
      wardrobeKeys.clothes(),
      wardrobeKeys.summary(),
      wardrobeKeys.statistics(),
      wardrobeKeys.outfits(),
      wardrobeKeys.wearHistory(),
    ],
    laundry_batches: [
      wardrobeKeys.laundry(),
      wardrobeKeys.summary(),
      wardrobeKeys.clothes(),
      wardrobeKeys.statistics(),
    ],
    travel_sessions: [
      wardrobeKeys.travel(),
      wardrobeKeys.summary(),
      wardrobeKeys.clothes(),
    ],
    outfits: [wardrobeKeys.outfits(), wardrobeKeys.summary()],
    shopping_list: [wardrobeKeys.shopping(), wardrobeKeys.summary()],
    user_settings: [wardrobeKeys.settings(), wardrobeKeys.summary()],
    activity_logs: [wardrobeKeys.activityLogs()],
    wear_history: [
      wardrobeKeys.wearHistory(),
      wardrobeKeys.statistics(),
      wardrobeKeys.clothes(),
    ],
  };

export function useRealtimeSync(): { status: RealtimeSyncStatus } {
  const queryClient = useQueryClient();
  const { user, isAuthenticated } = useAuth();
  const [status, setStatus] = useState<RealtimeSyncStatus>("idle");
  const pendingKeysRef = useRef<Map<string, readonly unknown[]>>(new Map());
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured || !isAuthenticated || !user?.id) {
      setStatus("idle");
      return;
    }

    setStatus("connecting");
    const pendingKeys = pendingKeysRef.current;

    const scheduleInvalidation = (table: string) => {
      const keys = TABLE_INVALIDATION_MAP[table];
      if (!keys) return;

      for (const queryKey of keys) {
        pendingKeys.set(JSON.stringify(queryKey), queryKey);
      }

      if (flushTimerRef.current) {
        clearTimeout(flushTimerRef.current);
      }

      flushTimerRef.current = setTimeout(() => {
        const queued = Array.from(pendingKeys.values());
        pendingKeys.clear();
        flushTimerRef.current = null;

        for (const queryKey of queued) {
          void queryClient.invalidateQueries({ queryKey });
        }
      }, 150);
    };

    const userFilter = `user_id=eq.${user.id}`;
    const channel = supabase
      .channel(`wardrobe-os-realtime-${user.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "clothes", filter: userFilter },
        () => scheduleInvalidation("clothes")
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "laundry_batches",
          filter: userFilter,
        },
        () => scheduleInvalidation("laundry_batches")
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "travel_sessions",
          filter: userFilter,
        },
        () => scheduleInvalidation("travel_sessions")
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "outfits", filter: userFilter },
        () => scheduleInvalidation("outfits")
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "shopping_list",
          filter: userFilter,
        },
        () => scheduleInvalidation("shopping_list")
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "user_settings",
          filter: userFilter,
        },
        () => scheduleInvalidation("user_settings")
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "activity_logs",
          filter: userFilter,
        },
        () => scheduleInvalidation("activity_logs")
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "wear_history",
          filter: userFilter,
        },
        () => scheduleInvalidation("wear_history")
      )
      .subscribe((subscriptionStatus) => {
        if (subscriptionStatus === "SUBSCRIBED") {
          setStatus("connected");
        } else if (
          subscriptionStatus === "CHANNEL_ERROR" ||
          subscriptionStatus === "TIMED_OUT"
        ) {
          setStatus("error");
        }
      });

    return () => {
      if (flushTimerRef.current) {
        clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }
      pendingKeys.clear();
      void supabase.removeChannel(channel);
      setStatus("idle");
    };
  }, [user?.id, isAuthenticated, queryClient]);

  return { status };
}
