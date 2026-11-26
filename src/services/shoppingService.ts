import { supabase } from "@/integrations/supabase/client";
import type { TablesUpdate } from "@/types/database";
import type {
  ItemType,
  ShoppingItem,
  ShoppingPriority,
} from "@/types/wardrobe";
import {
  requireAuthenticatedUserId,
  throwArabicServiceError,
} from "./serviceUtils";

const PRIORITY_RANK: Record<ShoppingPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

export interface CreateShoppingItemInput {
  name: string;
  item_type?: ItemType | null;
  priority?: ShoppingPriority;
  estimated_price_dzd?: number | null;
  notes?: string | null;
}

export interface UpdateShoppingItemInput {
  name?: string;
  item_type?: ItemType | null;
  priority?: ShoppingPriority;
  estimated_price_dzd?: number | null;
  notes?: string | null;
  is_purchased?: boolean;
}

export async function getShoppingItems(): Promise<ShoppingItem[]> {
  const userId = await requireAuthenticatedUserId();

  const { data, error } = await supabase
    .from("shopping_list")
    .select("*")
    .eq("user_id", userId)
    .order("is_purchased", { ascending: true })
    .order("created_at", { ascending: false });

  if (error) {
    throwArabicServiceError(error, "تعذر تحميل قائمة المشتريات.");
  }

  const items = (data ?? []) as ShoppingItem[];
  return items.sort((a, b) => {
    if (a.is_purchased !== b.is_purchased) {
      return a.is_purchased ? 1 : -1;
    }
    const prioDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (prioDiff !== 0) return prioDiff;
    return b.created_at.localeCompare(a.created_at);
  });
}

export async function createShoppingItem(
  input: CreateShoppingItemInput
): Promise<ShoppingItem> {
  const userId = await requireAuthenticatedUserId();
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error("يرجى إدخال اسم القطعة المطلوب شراؤها.");
  }

  const price =
    input.estimated_price_dzd !== undefined && input.estimated_price_dzd !== null
      ? Math.max(0, Math.round(input.estimated_price_dzd))
      : null;

  const { data, error } = await supabase
    .from("shopping_list")
    .insert({
      user_id: userId,
      name: trimmedName,
      item_type: input.item_type ?? "other",
      priority: input.priority ?? "medium",
      estimated_price_dzd: price,
      notes: input.notes?.trim() || null,
    })
    .select("*")
    .single();

  if (error || !data) {
    throwArabicServiceError(error, "تعذر إضافة العنصر إلى قائمة المشتريات.");
  }

  return data as ShoppingItem;
}

export async function updateShoppingItem(
  id: string,
  updates: UpdateShoppingItemInput
): Promise<ShoppingItem> {
  const userId = await requireAuthenticatedUserId();
  const payload: TablesUpdate<"shopping_list"> = {};

  if (updates.name !== undefined) {
    const trimmed = updates.name.trim();
    if (!trimmed) {
      throw new Error("اسم العنصر لا يمكن أن يكون فارغاً.");
    }
    payload.name = trimmed;
  }
  if (updates.item_type !== undefined) payload.item_type = updates.item_type;
  if (updates.priority !== undefined) payload.priority = updates.priority;
  if (updates.estimated_price_dzd !== undefined) {
    payload.estimated_price_dzd =
      updates.estimated_price_dzd !== null
        ? Math.max(0, Math.round(updates.estimated_price_dzd))
        : null;
  }
  if (updates.notes !== undefined) {
    payload.notes = updates.notes?.trim() || null;
  }
  if (updates.is_purchased !== undefined) {
    payload.is_purchased = updates.is_purchased;
    payload.purchased_at = updates.is_purchased
      ? new Date().toISOString()
      : null;
  }

  const { data, error } = await supabase
    .from("shopping_list")
    .update(payload)
    .eq("id", id)
    .eq("user_id", userId)
    .select("*")
    .single();

  if (error || !data) {
    throwArabicServiceError(error, "تعذر تحديث عنصر المشتريات.");
  }

  return data as ShoppingItem;
}

export async function togglePurchased(
  id: string,
  isPurchased: boolean
): Promise<ShoppingItem> {
  return updateShoppingItem(id, { is_purchased: isPurchased });
}

export async function deleteShoppingItem(id: string): Promise<void> {
  const userId = await requireAuthenticatedUserId();

  const { error } = await supabase
    .from("shopping_list")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);

  if (error) {
    throwArabicServiceError(error, "تعذر حذف العنصر من قائمة المشتريات.");
  }
}

export const shoppingService = {
  getShoppingItems,
  createShoppingItem,
  updateShoppingItem,
  togglePurchased,
  deleteShoppingItem,
};
