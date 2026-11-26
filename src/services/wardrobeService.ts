import { supabase } from "@/integrations/supabase/client";
import { RECOMMENDED_MAX_WEARS } from "@/lib/constants";
import { isItemNeedsWashSoon } from "@/lib/utils";
import type {
  Category,
  ClothingItem,
  ClothingLocation,
  ClothingStatus,
  ItemType,
  Occasion,
  RemoveAllWornItemInput,
  RpcActionResponse,
  Season,
  WardrobeSummary,
  WearFinalStatus,
} from "@/types/wardrobe";
import type { Json, TablesUpdate } from "@/types/database";
import {
  logWebActivity,
  parseRpcActionResponse,
  requireAuthenticatedUserId,
  throwArabicServiceError,
} from "./serviceUtils";
import { storageService } from "./storageService";

export interface ClothesFilters {
  search?: string;
  itemType?: ItemType | "all";
  category?: Category | "all";
  location?: ClothingLocation | "all";
  status?: ClothingStatus | "all";
  season?: Season | "all";
  color?: string | "all";
  favoriteOnly?: boolean;
  needsWashSoonOnly?: boolean;
}

export interface CreateClothingItemInput {
  name: string;
  item_type: ItemType;
  category?: Category;
  categories?: Category[];
  color?: string;
  season?: Season;
  location?: ClothingLocation;
  status?: ClothingStatus;
  max_wears?: number;
  wear_count?: number;
  is_favorite?: boolean;
  notes?: string | null;
  image_path?: string | null;
  image_url?: string | null;
  imageFile?: File | null;
}

export interface UpdateClothingItemInput {
  name?: string;
  item_type?: ItemType;
  category?: Category;
  categories?: Category[];
  color?: string;
  season?: Season;
  location?: ClothingLocation;
  status?: ClothingStatus;
  max_wears?: number;
  wear_count?: number;
  is_favorite?: boolean;
  notes?: string | null;
  image_path?: string | null;
  image_url?: string | null;
  imageFile?: File | null;
  removeImage?: boolean;
}

function normalizeCategories(
  categories?: Category[],
  fallbackCategory?: Category
): { category: Category; categories: Category[] } {
  const unique = Array.from(
    new Set(
      (categories ?? []).filter((c): c is Category => Boolean(c))
    )
  );
  if (unique.length > 0) {
    return {
      category: fallbackCategory && unique.includes(fallbackCategory)
        ? fallbackCategory
        : unique[0],
      categories: unique,
    };
  }
  const single = fallbackCategory ?? "casual";
  return { category: single, categories: [single] };
}

export async function getClothes(
  filters?: ClothesFilters
): Promise<ClothingItem[]> {
  const userId = await requireAuthenticatedUserId();

  let query = supabase
    .from("clothes")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (filters?.itemType && filters.itemType !== "all") {
    query = query.eq("item_type", filters.itemType);
  }
  if (filters?.location && filters.location !== "all") {
    query = query.eq("location", filters.location);
  }
  if (filters?.status && filters.status !== "all") {
    query = query.eq("status", filters.status);
  }
  if (filters?.season && filters.season !== "all") {
    query = query.eq("season", filters.season);
  }
  if (filters?.color && filters.color !== "all") {
    query = query.eq("color", filters.color);
  }
  if (filters?.favoriteOnly) {
    query = query.eq("is_favorite", true);
  }

  const { data, error } = await query;
  if (error) {
    throwArabicServiceError(error, "تعذر تحميل قائمة الملابس.");
  }

  let items = (data ?? []) as ClothingItem[];

  if (filters?.category && filters.category !== "all") {
    const targetCategory = filters.category;
    items = items.filter(
      (item) =>
        item.category === targetCategory ||
        (Array.isArray(item.categories) &&
          item.categories.includes(targetCategory))
    );
  }

  if (filters?.needsWashSoonOnly) {
    items = items.filter((item) => isItemNeedsWashSoon(item));
  }

  if (filters?.search?.trim()) {
    const q = filters.search.trim().toLowerCase();
    items = items.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.color.toLowerCase().includes(q) ||
        (item.notes ?? "").toLowerCase().includes(q)
    );
  }

  return items;
}

export async function getClothingById(
  id: string
): Promise<ClothingItem | null> {
  const userId = await requireAuthenticatedUserId();

  const { data, error } = await supabase
    .from("clothes")
    .select("*")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throwArabicServiceError(error, "تعذر تحميل تفاصيل القطعة.");
  }

  return (data as ClothingItem | null) ?? null;
}

export async function createClothingItem(
  input: CreateClothingItemInput
): Promise<ClothingItem> {
  const userId = await requireAuthenticatedUserId();
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error("يرجى إدخال اسم القطعة.");
  }

  let uploadedPath: string | null = input.image_path ?? null;

  if (input.imageFile) {
    const uploaded = await storageService.uploadClothingImage(
      input.imageFile,
      userId
    );
    uploadedPath = uploaded.path;
  }

  const { category, categories } = normalizeCategories(
    input.categories,
    input.category
  );

  const defaultMaxWears = RECOMMENDED_MAX_WEARS[input.item_type] ?? 2;
  const maxWears =
    typeof input.max_wears === "number" && input.max_wears >= 1
      ? Math.round(input.max_wears)
      : defaultMaxWears;

  const { data, error } = await supabase
    .from("clothes")
    .insert({
      user_id: userId,
      name: trimmedName,
      item_type: input.item_type,
      category,
      categories,
      color: input.color?.trim() || "black",
      season: input.season ?? "all_seasons",
      location: input.location ?? "dorm",
      status: input.status ?? "clean",
      wear_count: Math.max(0, input.wear_count ?? 0),
      max_wears: maxWears,
      is_favorite: Boolean(input.is_favorite),
      notes: input.notes?.trim() || null,
      image_path: uploadedPath,
      image_url: input.image_url ?? null,
    })
    .select("*")
    .single();

  if (error || !data) {
    if (input.imageFile && uploadedPath) {
      await storageService.removeClothingImage(uploadedPath);
    }
    throwArabicServiceError(error, "تعذر إضافة القطعة الجديدة.");
  }

  const created = data as ClothingItem;

  await logWebActivity({
    userId,
    clothingId: created.id,
    actionType: "add",
    summary: `تمت إضافة ${created.name}`,
    metadata: {
      item_type: created.item_type,
      location: created.location,
      category: created.category,
    },
  });

  return created;
}

export async function updateClothingItem(
  id: string,
  input: UpdateClothingItemInput
): Promise<ClothingItem> {
  const userId = await requireAuthenticatedUserId();

  let previousImagePath: string | null = null;
  let newUploadedPath: string | null = null;

  if (input.imageFile || input.removeImage) {
    const existing = await getClothingById(id);
    if (!existing) {
      throw new Error("القطعة المطلوبة غير موجودة.");
    }
    previousImagePath = existing.image_path;
  }

  if (input.imageFile) {
    const uploaded = await storageService.uploadClothingImage(
      input.imageFile,
      userId
    );
    newUploadedPath = uploaded.path;
  }

  const updatePayload: TablesUpdate<"clothes"> = {};

  if (input.name !== undefined) {
    const trimmed = input.name.trim();
    if (!trimmed) {
      throw new Error("اسم القطعة لا يمكن أن يكون فارغاً.");
    }
    updatePayload.name = trimmed;
  }
  if (input.item_type !== undefined) updatePayload.item_type = input.item_type;
  if (input.categories !== undefined || input.category !== undefined) {
    const normalized = normalizeCategories(input.categories, input.category);
    updatePayload.category = normalized.category;
    updatePayload.categories = normalized.categories;
  }
  if (input.color !== undefined) {
    updatePayload.color = input.color.trim() || "black";
  }
  if (input.season !== undefined) updatePayload.season = input.season;
  if (input.location !== undefined) updatePayload.location = input.location;
  if (input.status !== undefined) updatePayload.status = input.status;
  if (input.max_wears !== undefined) {
    updatePayload.max_wears = Math.max(1, Math.round(input.max_wears));
  }
  if (input.wear_count !== undefined) {
    updatePayload.wear_count = Math.max(0, Math.round(input.wear_count));
  }
  if (input.is_favorite !== undefined) {
    updatePayload.is_favorite = input.is_favorite;
  }
  if (input.notes !== undefined) {
    updatePayload.notes = input.notes?.trim() || null;
  }

  if (newUploadedPath) {
    updatePayload.image_path = newUploadedPath;
    updatePayload.image_url = null;
  } else if (input.removeImage) {
    updatePayload.image_path = null;
    updatePayload.image_url = null;
  } else {
    if (input.image_path !== undefined) updatePayload.image_path = input.image_path;
    if (input.image_url !== undefined) updatePayload.image_url = input.image_url;
  }

  const { data, error } = await supabase
    .from("clothes")
    .update(updatePayload)
    .eq("id", id)
    .eq("user_id", userId)
    .select("*")
    .single();

  if (error || !data) {
    if (newUploadedPath) {
      await storageService.removeClothingImage(newUploadedPath);
    }
    throwArabicServiceError(error, "تعذر تحديث بيانات القطعة.");
  }

  if (
    previousImagePath &&
    (input.removeImage || (newUploadedPath && newUploadedPath !== previousImagePath))
  ) {
    await storageService.removeClothingImage(previousImagePath);
  }

  const updated = data as ClothingItem;

  await logWebActivity({
    userId,
    clothingId: updated.id,
    actionType: "update",
    summary: `تم تحديث ${updated.name}`,
    metadata: {
      updated_fields: Object.keys(updatePayload),
    },
  });

  return updated;
}

export async function deleteClothingItem(id: string): Promise<void> {
  const userId = await requireAuthenticatedUserId();
  const existing = await getClothingById(id);

  const { error } = await supabase
    .from("clothes")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);

  if (error) {
    throwArabicServiceError(error, "تعذر حذف القطعة.");
  }

  if (existing?.image_path) {
    await storageService.removeClothingImage(existing.image_path);
  }

  await logWebActivity({
    userId,
    clothingId: null,
    actionType: "delete",
    summary: existing ? `تم حذف ${existing.name}` : "تم حذف قطعة من الخزانة",
    metadata: {
      deleted_clothing_id: id,
      name: existing?.name ?? null,
    },
  });
}

export async function bulkUpdateClothes(
  ids: string[],
  updates: Partial<
    Pick<
      ClothingItem,
      "location" | "status" | "category" | "categories" | "season" | "is_favorite"
    >
  >
): Promise<ClothingItem[]> {
  const userId = await requireAuthenticatedUserId();
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  if (uniqueIds.length === 0) return [];

  const payload: TablesUpdate<"clothes"> = { ...updates };
  if (updates.categories !== undefined || updates.category !== undefined) {
    const normalized = normalizeCategories(updates.categories, updates.category);
    payload.category = normalized.category;
    payload.categories = normalized.categories;
  }

  const { data, error } = await supabase
    .from("clothes")
    .update(payload)
    .eq("user_id", userId)
    .in("id", uniqueIds)
    .select("*");

  if (error) {
    throwArabicServiceError(error, "تعذر تنفيذ التحديث الجماعي للقطع.");
  }

  const updatedItems = (data ?? []) as ClothingItem[];

  await logWebActivity({
    userId,
    actionType: "update",
    summary: `تم تحديث ${updatedItems.length} قطعة دفعة واحدة`,
    metadata: {
      clothing_ids: uniqueIds,
      updates: payload,
    },
  });

  return updatedItems;
}

export async function getWardrobeSummary(): Promise<WardrobeSummary> {
  await requireAuthenticatedUserId();

  const { data, error } = await supabase.rpc("get_wardrobe_summary");
  if (error || !data || typeof data !== "object" || Array.isArray(data)) {
    throwArabicServiceError(error, "تعذر تحميل ملخص الخزانة.");
  }

  return data as unknown as WardrobeSummary;
}

export async function wearClothingItem(params: {
  clothingId: string;
  occasion?: Occasion | null;
  outfitId?: string | null;
  force?: boolean;
  idempotencyKey?: string | null;
}): Promise<RpcActionResponse> {
  await requireAuthenticatedUserId();

  const { data, error } = await supabase.rpc("wear_clothing_item", {
    p_clothing_id: params.clothingId,
    p_occasion: params.occasion ?? null,
    p_outfit_id: params.outfitId ?? null,
    p_force: Boolean(params.force),
    p_source: "web",
    p_idempotency_key: params.idempotencyKey ?? null,
  });

  return parseRpcActionResponse(data, error, {
    fallbackError: "تعذر تسجيل ارتداء القطعة.",
    allowConfirmationRequired: true,
  });
}

export async function wearOutfit(params: {
  clothingIds: string[];
  occasion?: Occasion | null;
  outfitId?: string | null;
  force?: boolean;
}): Promise<RpcActionResponse> {
  await requireAuthenticatedUserId();

  const uniqueIds = Array.from(new Set(params.clothingIds.filter(Boolean)));
  if (uniqueIds.length === 0 && !params.outfitId) {
    throw new Error("يجب اختيار قطعة واحدة على الأقل للارتداء.");
  }

  const { data, error } = await supabase.rpc("wear_outfit", {
    p_clothing_ids: uniqueIds,
    p_occasion: params.occasion ?? null,
    p_outfit_id: params.outfitId ?? null,
    p_force: Boolean(params.force),
    p_source: "web",
  });

  return parseRpcActionResponse(data, error, {
    fallbackError: "تعذر تسجيل ارتداء الطقم.",
    allowConfirmationRequired: true,
  });
}

export async function removeWornItem(params: {
  clothingId: string;
  finalStatus: WearFinalStatus;
  notes?: string | null;
}): Promise<RpcActionResponse> {
  await requireAuthenticatedUserId();

  const { data, error } = await supabase.rpc("remove_worn_item", {
    p_clothing_id: params.clothingId,
    p_final_status: params.finalStatus,
    p_notes: params.notes ?? null,
    p_source: "web",
  });

  return parseRpcActionResponse(data, error, {
    fallbackError: "تعذر تسجيل خلع القطعة.",
  });
}

export async function removeAllWornItems(
  items: RemoveAllWornItemInput[]
): Promise<RpcActionResponse> {
  await requireAuthenticatedUserId();

  const { data, error } = await supabase.rpc("remove_all_worn_items", {
    p_items: items as unknown as Json,
    p_source: "web",
  });

  return parseRpcActionResponse(data, error, {
    fallbackError: "تعذر تسجيل خلع الملابس الحالية.",
  });
}

export const wardrobeService = {
  getClothes,
  getClothingById,
  createClothingItem,
  updateClothingItem,
  deleteClothingItem,
  bulkUpdateClothes,
  getWardrobeSummary,
  wearClothingItem,
  wearOutfit,
  removeWornItem,
  removeAllWornItems,
};
