import type { ClothesFilters } from "@/services/wardrobeService";
import type { ActivityActionType, Occasion } from "@/types/wardrobe";

export const wardrobeKeys = {
  all: ["wardrobe"] as const,
  clothes: () => ["clothes"] as const,
  clothesList: (filters?: ClothesFilters) =>
    filters ? (["clothes", "list", filters] as const) : (["clothes", "list"] as const),
  clothingDetail: (id: string) => ["clothes", "detail", id] as const,
  summary: () => ["wardrobe-summary"] as const,
  outfits: () => ["outfits"] as const,
  outfitsList: (filters?: { occasion?: Occasion | "all"; favoriteOnly?: boolean }) =>
    filters ? (["outfits", "list", filters] as const) : (["outfits", "list"] as const),
  laundry: () => ["laundry-batches"] as const,
  travel: () => ["travel-sessions"] as const,
  shopping: () => ["shopping-list"] as const,
  settings: () => ["user-settings"] as const,
  wearHistory: () => ["wear-history"] as const,
  wearHistoryList: (options?: { limit?: number; clothingId?: string }) =>
    options
      ? (["wear-history", "list", options] as const)
      : (["wear-history", "list"] as const),
  activityLogs: () => ["activity-logs"] as const,
  activityLogsList: (options?: {
    limit?: number;
    actionType?: ActivityActionType | "all";
  }) =>
    options
      ? (["activity-logs", "list", options] as const)
      : (["activity-logs", "list"] as const),
  statistics: () => ["wardrobe-statistics"] as const,
  weather: (city: string) => ["weather", city.trim().toLowerCase()] as const,
  signedUrl: (path: string) => ["signed-url", path] as const,
  signedUrlsBatch: (pathsKey: string) => ["signed-urls-batch", pathsKey] as const,
};
