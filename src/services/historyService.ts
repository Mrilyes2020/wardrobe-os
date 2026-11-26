import { supabase } from "@/integrations/supabase/client";
import { DEFAULT_TIMEZONE, ITEM_TYPES } from "@/lib/constants";
import { isItemNeedsWashSoon } from "@/lib/utils";
import type {
  ActivityActionType,
  ActivityLog,
  ClothingItem,
  ClothingLocation,
  ClothingStatus,
  ItemType,
  Outfit,
  WearHistoryEntry,
} from "@/types/wardrobe";
import {
  requireAuthenticatedUserId,
  throwArabicServiceError,
} from "./serviceUtils";

export interface WearHistoryWithClothing extends WearHistoryEntry {
  clothing?: Pick<
    ClothingItem,
    "id" | "name" | "item_type" | "color" | "image_path" | "image_url"
  > | null;
  outfit?: Pick<Outfit, "id" | "name" | "occasion"> | null;
}

export interface TypeStatisticEntry {
  item_type: ItemType;
  count: number;
  clean_count: number;
  total_wears: number;
  total_washes: number;
}

export interface ActivityBucket {
  key: string;
  label: string;
  wearsCount: number;
}

export interface WardrobeStatistics {
  totalItems: number;
  totalWears: number;
  totalWashes: number;
  averageWearsPerItem: number;
  needsWashSoonCount: number;
  topWorn: ClothingItem[];
  leastWorn: ClothingItem[];
  notWornRecently: ClothingItem[];
  countsByType: TypeStatisticEntry[];
  countsByLocation: Record<ClothingLocation, number>;
  countsByStatus: Record<ClothingStatus, number>;
  countsByOccasion: Array<{ occasion: string; count: number }>;
  weeklyActivity: ActivityBucket[];
  monthlyActivity: ActivityBucket[];
  totalLaundryBatches: number;
  completedLaundryBatches: number;
}

export async function getWearHistory(options?: {
  limit?: number;
  clothingId?: string;
}): Promise<WearHistoryWithClothing[]> {
  const userId = await requireAuthenticatedUserId();

  let query = supabase
    .from("wear_history")
    .select(
      "*, clothing:clothes(id, name, item_type, color, image_path, image_url), outfit:outfits(id, name, occasion)"
    )
    .eq("user_id", userId)
    .order("worn_at", { ascending: false })
    .limit(options?.limit ?? 100);

  if (options?.clothingId) {
    query = query.eq("clothing_id", options.clothingId);
  }

  const { data, error } = await query;
  if (error) {
    throwArabicServiceError(error, "تعذر تحميل سجل الارتداء.");
  }

  return (data ?? []) as unknown as WearHistoryWithClothing[];
}

export async function getActivityLogs(options?: {
  limit?: number;
  actionType?: ActivityActionType | "all";
}): Promise<ActivityLog[]> {
  const userId = await requireAuthenticatedUserId();

  let query = supabase
    .from("activity_logs")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(options?.limit ?? 100);

  if (options?.actionType && options.actionType !== "all") {
    query = query.eq("action_type", options.actionType);
  }

  const { data, error } = await query;
  if (error) {
    throwArabicServiceError(error, "تعذر تحميل سجل النشاطات.");
  }

  return (data ?? []) as ActivityLog[];
}

function getAlgiersDayKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: DEFAULT_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function getAlgiersMonthKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: DEFAULT_TIMEZONE,
    year: "numeric",
    month: "2-digit",
  })
    .format(date)
    .slice(0, 7);
}

export async function getWardrobeStatistics(): Promise<WardrobeStatistics> {
  const userId = await requireAuthenticatedUserId();

  const [clothesRes, historyRes, laundryRes] = await Promise.all([
    supabase.from("clothes").select("*").eq("user_id", userId),
    supabase
      .from("wear_history")
      .select("id, clothing_id, occasion, worn_at")
      .eq("user_id", userId)
      .order("worn_at", { ascending: false })
      .limit(1000),
    supabase
      .from("laundry_batches")
      .select("id, status")
      .eq("user_id", userId),
  ]);

  if (clothesRes.error) {
    throwArabicServiceError(clothesRes.error, "تعذر حساب إحصائيات الخزانة.");
  }
  if (historyRes.error) {
    throwArabicServiceError(historyRes.error, "تعذر تحميل بيانات سجل الارتداء.");
  }
  if (laundryRes.error) {
    throwArabicServiceError(laundryRes.error, "تعذر تحميل بيانات الغسيل.");
  }

  const clothes = (clothesRes.data ?? []) as ClothingItem[];
  const history = (historyRes.data ?? []) as Array<{
    id: string;
    clothing_id: string;
    occasion: string | null;
    worn_at: string;
  }>;
  const batches = (laundryRes.data ?? []) as Array<{
    id: string;
    status: string;
  }>;

  const totalItems = clothes.length;
  const totalWears = clothes.reduce((sum, item) => sum + item.total_wears, 0);
  const totalWashes = clothes.reduce((sum, item) => sum + item.total_washes, 0);
  const averageWearsPerItem =
    totalItems > 0 ? Math.round((totalWears / totalItems) * 10) / 10 : 0;
  const needsWashSoonCount = clothes.filter((item) =>
    isItemNeedsWashSoon(item)
  ).length;

  const topWorn = [...clothes]
    .sort((a, b) => b.total_wears - a.total_wears || a.name.localeCompare(b.name, "ar"))
    .slice(0, 5);

  const leastWorn = [...clothes]
    .sort((a, b) => a.total_wears - b.total_wears || a.name.localeCompare(b.name, "ar"))
    .slice(0, 5);

  const fourteenDaysAgo = Date.now() - 14 * 24 * 60 * 60 * 1000;
  const notWornRecently = [...clothes]
    .filter((item) => {
      if (item.status === "wearing") return false;
      if (!item.last_worn_at) return true;
      return new Date(item.last_worn_at).getTime() < fourteenDaysAgo;
    })
    .sort((a, b) => {
      if (!a.last_worn_at && !b.last_worn_at) {
        return a.created_at.localeCompare(b.created_at);
      }
      if (!a.last_worn_at) return -1;
      if (!b.last_worn_at) return 1;
      return a.last_worn_at.localeCompare(b.last_worn_at);
    })
    .slice(0, 10);

  const countsByLocation: Record<ClothingLocation, number> = {
    dorm: 0,
    home: 0,
    laundry_bag: 0,
    travel_bag: 0,
  };

  const countsByStatus: Record<ClothingStatus, number> = {
    clean: 0,
    wearing: 0,
    dirty: 0,
    washing: 0,
    drying: 0,
  };

  const typeMap = new Map<ItemType, TypeStatisticEntry>();
  for (const meta of ITEM_TYPES) {
    typeMap.set(meta.value, {
      item_type: meta.value,
      count: 0,
      clean_count: 0,
      total_wears: 0,
      total_washes: 0,
    });
  }

  for (const item of clothes) {
    countsByLocation[item.location] += 1;
    countsByStatus[item.status] += 1;

    const entry = typeMap.get(item.item_type);
    if (entry) {
      entry.count += 1;
      if (item.status === "clean") entry.clean_count += 1;
      entry.total_wears += item.total_wears;
      entry.total_washes += item.total_washes;
    }
  }

  const countsByType = Array.from(typeMap.values()).filter(
    (entry) => entry.count > 0
  );

  const occasionCounts = new Map<string, number>();
  const dayCounts = new Map<string, number>();
  const monthCounts = new Map<string, number>();

  for (const row of history) {
    if (row.occasion) {
      occasionCounts.set(
        row.occasion,
        (occasionCounts.get(row.occasion) ?? 0) + 1
      );
    }
    const d = new Date(row.worn_at);
    if (!Number.isNaN(d.getTime())) {
      const dayKey = getAlgiersDayKey(d);
      const monthKey = getAlgiersMonthKey(d);
      dayCounts.set(dayKey, (dayCounts.get(dayKey) ?? 0) + 1);
      monthCounts.set(monthKey, (monthCounts.get(monthKey) ?? 0) + 1);
    }
  }

  const countsByOccasion = Array.from(occasionCounts.entries())
    .map(([occasion, count]) => ({ occasion, count }))
    .sort((a, b) => b.count - a.count);

  const weeklyActivity: ActivityBucket[] = [];
  const weekdayFormatter = new Intl.DateTimeFormat("ar-DZ", {
    timeZone: DEFAULT_TIMEZONE,
    weekday: "short",
  });
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(Date.now() - offset * 24 * 60 * 60 * 1000);
    const key = getAlgiersDayKey(d);
    weeklyActivity.push({
      key,
      label: weekdayFormatter.format(d),
      wearsCount: dayCounts.get(key) ?? 0,
    });
  }

  const monthlyActivity: ActivityBucket[] = [];
  const monthFormatter = new Intl.DateTimeFormat("ar-DZ", {
    timeZone: DEFAULT_TIMEZONE,
    month: "short",
  });
  const now = new Date();
  for (let offset = 5; offset >= 0; offset -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - offset, 15);
    const key = getAlgiersMonthKey(d);
    monthlyActivity.push({
      key,
      label: monthFormatter.format(d),
      wearsCount: monthCounts.get(key) ?? 0,
    });
  }

  const totalLaundryBatches = batches.length;
  const completedLaundryBatches = batches.filter(
    (b) => b.status === "washed" || b.status === "returned"
  ).length;

  return {
    totalItems,
    totalWears,
    totalWashes,
    averageWearsPerItem,
    needsWashSoonCount,
    topWorn,
    leastWorn,
    notWornRecently,
    countsByType,
    countsByLocation,
    countsByStatus,
    countsByOccasion,
    weeklyActivity,
    monthlyActivity,
    totalLaundryBatches,
    completedLaundryBatches,
  };
}

export const historyService = {
  getWearHistory,
  getActivityLogs,
  getWardrobeStatistics,
};
