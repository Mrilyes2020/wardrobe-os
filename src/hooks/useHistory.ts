import { useQuery } from "@tanstack/react-query";
import { historyService } from "@/services/historyService";
import type { ActivityActionType } from "@/types/wardrobe";
import { useAuth } from "./useAuth";
import { wardrobeKeys } from "./queryKeys";

export function useWearHistory(options?: {
  limit?: number;
  clothingId?: string;
}) {
  const { isAuthenticated, isConfigured } = useAuth();

  return useQuery({
    queryKey: wardrobeKeys.wearHistoryList(options),
    queryFn: () => historyService.getWearHistory(options),
    enabled: isConfigured && isAuthenticated,
    staleTime: 60 * 1000,
  });
}

export function useActivityLogs(options?: {
  limit?: number;
  actionType?: ActivityActionType | "all";
}) {
  const { isAuthenticated, isConfigured } = useAuth();

  return useQuery({
    queryKey: wardrobeKeys.activityLogsList(options),
    queryFn: () => historyService.getActivityLogs(options),
    enabled: isConfigured && isAuthenticated,
    staleTime: 30 * 1000,
  });
}

export function useWardrobeStatistics() {
  const { isAuthenticated, isConfigured } = useAuth();

  return useQuery({
    queryKey: wardrobeKeys.statistics(),
    queryFn: () => historyService.getWardrobeStatistics(),
    enabled: isConfigured && isAuthenticated,
    staleTime: 60 * 1000,
  });
}
