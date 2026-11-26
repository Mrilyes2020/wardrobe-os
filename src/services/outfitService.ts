import { supabase } from "@/integrations/supabase/client";
import {
  logWebActivity,
  requireAuthenticatedUserId,
  throwArabicServiceError,
} from "@/services/serviceUtils";
import type {
  ClothingItem,
  Occasion,
  Outfit,
  OutfitWithItems,
} from "@/types/wardrobe";

export interface CreateOutfitInput {
  name: string;
  occasion: Occasion;
  clothingIds: string[];
  isFavorite?: boolean;
}

interface RawOutfitRow extends Outfit {
  outfit_items?: Array<{
    clothing_id: string;
    clothes: ClothingItem | null;
  }>;
}

function mapOutfitRow(row: RawOutfitRow): OutfitWithItems {
  const items = (row.outfit_items ?? [])
    .map((entry) => entry.clothes)
    .filter((item): item is ClothingItem => Boolean(item));

  return {
    id: row.id,
    user_id: row.user_id,
    name: row.name,
    occasion: row.occasion,
    is_favorite: row.is_favorite,
    created_at: row.created_at,
    items,
  };
}

export async function getOutfits(filters?: {
  occasion?: Occasion | "all";
  favoriteOnly?: boolean;
}): Promise<OutfitWithItems[]> {
  const userId = await requireAuthenticatedUserId();

  let query = supabase
    .from("outfits")
    .select("*, outfit_items(clothing_id, clothes(*))")
    .eq("user_id", userId)
    .order("is_favorite", { ascending: false })
    .order("created_at", { ascending: false });

  if (filters?.occasion && filters.occasion !== "all") {
    query = query.eq("occasion", filters.occasion);
  }
  if (filters?.favoriteOnly) {
    query = query.eq("is_favorite", true);
  }

  const { data, error } = await query;
  if (error) {
    throwArabicServiceError(error, "تعذر تحميل الأطقم المحفوظة.");
  }

  return ((data ?? []) as unknown as RawOutfitRow[]).map(mapOutfitRow);
}

export async function createOutfit(
  input: CreateOutfitInput
): Promise<OutfitWithItems> {
  const userId = await requireAuthenticatedUserId();
  const trimmedName = input.name.trim();
  const uniqueClothingIds = Array.from(
    new Set(input.clothingIds.filter(Boolean))
  );

  if (!trimmedName) {
    throw new Error("يرجى إدخال اسم للطقم.");
  }
  if (uniqueClothingIds.length === 0) {
    throw new Error("يرجى اختيار قطعة واحدة على الأقل داخل الطقم.");
  }

  const { data: outfit, error: outfitError } = await supabase
    .from("outfits")
    .insert({
      user_id: userId,
      name: trimmedName,
      occasion: input.occasion,
      is_favorite: Boolean(input.isFavorite),
    })
    .select("*")
    .single();

  if (outfitError || !outfit) {
    throwArabicServiceError(outfitError, "تعذر حفظ الطقم الجديد.");
  }

  const linkRows = uniqueClothingIds.map((clothingId) => ({
    outfit_id: outfit.id,
    clothing_id: clothingId,
  }));

  const { error: itemsError } = await supabase
    .from("outfit_items")
    .insert(linkRows);

  if (itemsError) {
    await supabase
      .from("outfits")
      .delete()
      .eq("id", outfit.id)
      .eq("user_id", userId);
    throwArabicServiceError(itemsError, "تعذر ربط القطع بالطقم.");
  }

  const { data: fullRow, error: fetchError } = await supabase
    .from("outfits")
    .select("*, outfit_items(clothing_id, clothes(*))")
    .eq("id", outfit.id)
    .eq("user_id", userId)
    .single();

  const mapped =
    fetchError || !fullRow
      ? { ...outfit, items: [] }
      : mapOutfitRow(fullRow as unknown as RawOutfitRow);

  await logWebActivity({
    userId,
    actionType: "add",
    summary: `تم حفظ طقم جديد: ${mapped.name}`,
    metadata: {
      outfit_id: mapped.id,
      occasion: mapped.occasion,
      item_count: mapped.items.length,
    },
  });

  return mapped;
}

export async function toggleOutfitFavorite(
  outfitId: string,
  isFavorite: boolean
): Promise<Outfit> {
  const userId = await requireAuthenticatedUserId();

  const { data, error } = await supabase
    .from("outfits")
    .update({ is_favorite: isFavorite })
    .eq("id", outfitId)
    .eq("user_id", userId)
    .select("*")
    .single();

  if (error || !data) {
    throwArabicServiceError(error, "تعذر تحديث مفضلة الطقم.");
  }

  return data;
}

export async function deleteOutfit(outfitId: string): Promise<void> {
  const userId = await requireAuthenticatedUserId();

  const { error } = await supabase
    .from("outfits")
    .delete()
    .eq("id", outfitId)
    .eq("user_id", userId);

  if (error) {
    throwArabicServiceError(error, "تعذر حذف الطقم.");
  }

  await logWebActivity({
    userId,
    actionType: "delete",
    summary: "تم حذف طقم محفوظ",
    metadata: { outfit_id: outfitId },
  });
}

export const outfitService = {
  getOutfits,
  createOutfit,
  toggleOutfitFavorite,
  deleteOutfit,
};
