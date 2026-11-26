import { supabase } from "@/integrations/supabase/client";
import {
  parseRpcActionResponse,
  requireAuthenticatedUserId,
  throwArabicServiceError,
} from "@/services/serviceUtils";
import type {
  ClothingItem,
  LaundryBatch,
  LaundryBatchItem,
  LaundryBatchWithItems,
  LaundryStageAction,
  RpcActionResponse,
} from "@/types/wardrobe";

interface RawLaundryBatchItem extends LaundryBatchItem {
  clothes?: ClothingItem | null;
}

interface RawLaundryBatchRow extends LaundryBatch {
  laundry_batch_items?: RawLaundryBatchItem[];
}

function mapLaundryBatch(row: RawLaundryBatchRow): LaundryBatchWithItems {
  const items = (row.laundry_batch_items ?? []).map((entry) => ({
    batch_id: entry.batch_id,
    clothing_id: entry.clothing_id,
    previous_location: entry.previous_location,
    item_state: entry.item_state,
    washed_at: entry.washed_at,
    returned_at: entry.returned_at,
    clothing: entry.clothes ?? undefined,
  }));

  return {
    id: row.id,
    user_id: row.user_id,
    status: row.status,
    current_location: row.current_location,
    notes: row.notes,
    created_at: row.created_at,
    washed_at: row.washed_at,
    returned_at: row.returned_at,
    items,
  };
}

export async function getLaundryBatches(): Promise<LaundryBatchWithItems[]> {
  const userId = await requireAuthenticatedUserId();

  const { data, error } = await supabase
    .from("laundry_batches")
    .select(
      "*, laundry_batch_items(batch_id, clothing_id, previous_location, item_state, washed_at, returned_at, clothes(*))"
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) {
    throwArabicServiceError(error, "تعذر تحميل دفعات الغسيل.");
  }

  return ((data ?? []) as unknown as RawLaundryBatchRow[]).map(mapLaundryBatch);
}

export async function createLaundryBatch(params: {
  clothingIds: string[];
  notes?: string | null;
}): Promise<RpcActionResponse> {
  await requireAuthenticatedUserId();

  const uniqueIds = Array.from(new Set(params.clothingIds.filter(Boolean)));
  if (uniqueIds.length === 0) {
    throw new Error("يجب اختيار قطعة واحدة على الأقل لإنشاء دفعة الغسيل.");
  }

  const { data, error } = await supabase.rpc("create_laundry_batch", {
    p_clothing_ids: uniqueIds,
    p_notes: params.notes?.trim() || null,
    p_source: "web",
  });

  return parseRpcActionResponse(data, error, {
    fallbackError: "تعذر إنشاء دفعة الغسيل.",
  });
}

export async function updateLaundryBatchStage(params: {
  batchId: string;
  action: LaundryStageAction;
  clothingIds?: string[] | null;
}): Promise<RpcActionResponse> {
  await requireAuthenticatedUserId();

  const filteredIds =
    params.clothingIds && params.clothingIds.length > 0
      ? Array.from(new Set(params.clothingIds.filter(Boolean)))
      : null;

  const { data, error } = await supabase.rpc("update_laundry_batch_stage", {
    p_batch_id: params.batchId,
    p_action: params.action,
    p_clothing_ids: filteredIds,
    p_source: "web",
  });

  return parseRpcActionResponse(data, error, {
    fallbackError: "تعذر تحديث مرحلة دفعة الغسيل.",
  });
}

export const laundryService = {
  getLaundryBatches,
  createLaundryBatch,
  updateLaundryBatchStage,
};
