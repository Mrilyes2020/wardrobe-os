import { supabase } from "@/integrations/supabase/client";
import {
  exportClothesToCsv,
  exportLaundryHistoryToCsv,
  exportWardrobeToJson,
  exportWearHistoryToCsv,
  parseAndDeduplicateBackupJson,
  type WardrobeBackupPayload,
} from "@/lib/backup";
import type {
  ClothingItem,
  LaundryBatch,
  LaundryBatchItem,
  Outfit,
  OutfitItem,
  ShoppingItem,
  TravelItem,
  TravelSession,
  UserSettings,
  WearHistoryEntry,
} from "@/types/wardrobe";
import {
  logWebActivity,
  requireAuthenticatedUserId,
  throwArabicServiceError,
} from "./serviceUtils";
import { getClothes } from "./wardrobeService";

export interface ExportBackupResult {
  payload: Omit<
    WardrobeBackupPayload,
    "version" | "exportedAt" | "appName" | "noteAr"
  >;
  jsonContent: string;
  clothesCsv: string;
  wearHistoryCsv: string;
  laundryHistoryCsv: string;
}

export interface RestoreBackupResult {
  createdCount: number;
  updatedCount: number;
  skippedDuplicatesCount: number;
  summaryAr: string;
}

export async function exportBackupData(): Promise<ExportBackupResult> {
  const userId = await requireAuthenticatedUserId();

  const [
    clothesRes,
    outfitsRes,
    wearHistoryRes,
    laundryBatchesRes,
    travelSessionsRes,
    shoppingRes,
    settingsRes,
  ] = await Promise.all([
    supabase
      .from("clothes")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: true }),
    supabase
      .from("outfits")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: true }),
    supabase
      .from("wear_history")
      .select("*")
      .eq("user_id", userId)
      .order("worn_at", { ascending: false }),
    supabase
      .from("laundry_batches")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    supabase
      .from("travel_sessions")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    supabase
      .from("shopping_list")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    supabase
      .from("user_settings")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  const errors = [
    clothesRes.error,
    outfitsRes.error,
    wearHistoryRes.error,
    laundryBatchesRes.error,
    travelSessionsRes.error,
    shoppingRes.error,
    settingsRes.error,
  ].filter(Boolean);

  if (errors.length > 0) {
    throwArabicServiceError(errors[0], "تعذر تصدير بيانات النسخة الاحتياطية.");
  }

  const clothes = (clothesRes.data ?? []) as ClothingItem[];
  const outfits = (outfitsRes.data ?? []) as Outfit[];
  const wearHistory = (wearHistoryRes.data ?? []) as WearHistoryEntry[];
  const laundryBatches = (laundryBatchesRes.data ?? []) as LaundryBatch[];
  const travelSessions = (travelSessionsRes.data ?? []) as TravelSession[];
  const shoppingList = (shoppingRes.data ?? []) as ShoppingItem[];
  const settings = (settingsRes.data as UserSettings | null) ?? null;

  const outfitIds = outfits.map((o) => o.id);
  const batchIds = laundryBatches.map((b) => b.id);
  const travelIds = travelSessions.map((t) => t.id);

  const [outfitItemsRes, laundryItemsRes, travelItemsRes] = await Promise.all([
    outfitIds.length > 0
      ? supabase.from("outfit_items").select("*").in("outfit_id", outfitIds)
      : Promise.resolve({ data: [], error: null }),
    batchIds.length > 0
      ? supabase.from("laundry_batch_items").select("*").in("batch_id", batchIds)
      : Promise.resolve({ data: [], error: null }),
    travelIds.length > 0
      ? supabase.from("travel_items").select("*").in("travel_id", travelIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const outfitItems = (outfitItemsRes.data ?? []) as OutfitItem[];
  const laundryBatchItems = (laundryItemsRes.data ?? []) as LaundryBatchItem[];
  const travelItems = (travelItemsRes.data ?? []) as TravelItem[];

  const payload: ExportBackupResult["payload"] = {
    clothes,
    outfits,
    outfitItems,
    wearHistory,
    laundryBatches,
    laundryBatchItems,
    travelSessions,
    travelItems,
    shoppingList,
    settings,
  };

  const clothesMap = new Map<string, ClothingItem>(
    clothes.map((item) => [item.id, item])
  );

  return {
    payload,
    jsonContent: exportWardrobeToJson(payload),
    clothesCsv: exportClothesToCsv(clothes),
    wearHistoryCsv: exportWearHistoryToCsv(wearHistory, clothesMap),
    laundryHistoryCsv: exportLaundryHistoryToCsv(laundryBatches),
  };
}

export async function restoreClothesFromBackup(
  rawJson: string
): Promise<RestoreBackupResult> {
  const userId = await requireAuthenticatedUserId();
  const existingClothes = await getClothes();

  const parsed = parseAndDeduplicateBackupJson(rawJson, existingClothes);
  if (!parsed.valid) {
    throw new Error(parsed.error ?? "ملف النسخة الاحتياطية غير صالح.");
  }

  let createdCount = 0;
  let updatedCount = 0;

  if (parsed.toCreate.length > 0) {
    const rowsToInsert = parsed.toCreate.map((item) => ({
      user_id: userId,
      name: item.name,
      image_url: null,
      image_path: null,
      item_type: item.item_type,
      category: item.category,
      categories:
        item.categories.length > 0 ? item.categories : [item.category],
      color: item.color,
      season: item.season,
      location: item.location,
      status: item.status,
      wear_count: item.wear_count,
      max_wears: Math.max(1, item.max_wears),
      total_wears: item.total_wears,
      total_washes: item.total_washes,
      last_worn_at: item.last_worn_at,
      last_washed_at: item.last_washed_at,
      is_favorite: item.is_favorite,
      notes: item.notes,
    }));

    const { data: inserted, error: insertError } = await supabase
      .from("clothes")
      .insert(rowsToInsert)
      .select("id");

    if (insertError) {
      throwArabicServiceError(
        insertError,
        "تعذر استيراد القطع الجديدة من النسخة الاحتياطية."
      );
    }

    createdCount = inserted?.length ?? rowsToInsert.length;
  }

  for (const entry of parsed.toUpdate) {
    const { error: updateError } = await supabase
      .from("clothes")
      .update({
        ...entry.updates,
        categories:
          entry.updates.categories && entry.updates.categories.length > 0
            ? entry.updates.categories
            : entry.updates.category
              ? [entry.updates.category]
              : undefined,
      })
      .eq("id", entry.id)
      .eq("user_id", userId);

    if (updateError) {
      throwArabicServiceError(
        updateError,
        "تعذر تحديث بعض القطع أثناء استعادة النسخة الاحتياطية."
      );
    }

    updatedCount += 1;
  }

  const summaryAr = `تمت استعادة النسخة الاحتياطية بنجاح: إضافة ${createdCount} قطعة، تحديث ${updatedCount} قطعة، وتخطي ${parsed.skippedDuplicatesCount} قطعة مكررة.`;

  await logWebActivity({
    userId,
    actionType: "add",
    summary: summaryAr,
    metadata: {
      created_count: createdCount,
      updated_count: updatedCount,
      skipped_duplicates_count: parsed.skippedDuplicatesCount,
    },
  });

  return {
    createdCount,
    updatedCount,
    skippedDuplicatesCount: parsed.skippedDuplicatesCount,
    summaryAr,
  };
}

export const backupService = {
  exportBackupData,
  restoreClothesFromBackup,
};
