import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/types/database";
import type {
  ClothingItem,
  CreateTravelItemInput,
  RpcActionResponse,
  TravelItem,
  TravelLocation,
  TravelSession,
  TravelSessionWithItems,
} from "@/types/wardrobe";
import {
  parseRpcActionResponse,
  requireAuthenticatedUserId,
  throwArabicServiceError,
} from "./serviceUtils";

interface RawTravelSessionRow extends TravelSession {
  travel_items?: Array<
    TravelItem & {
      clothes: ClothingItem | null;
    }
  >;
}

function mapTravelSessionRow(
  row: RawTravelSessionRow
): TravelSessionWithItems {
  const items = (row.travel_items ?? []).map((entry) => ({
    travel_id: entry.travel_id,
    clothing_id: entry.clothing_id,
    is_packed: entry.is_packed,
    previous_location: entry.previous_location,
    item_role: entry.item_role,
    clothing: entry.clothes ?? undefined,
  }));

  return {
    id: row.id,
    user_id: row.user_id,
    origin: row.origin,
    destination: row.destination,
    status: row.status,
    planned_date: row.planned_date,
    duration_days: row.duration_days,
    notes: row.notes,
    created_at: row.created_at,
    completed_at: row.completed_at,
    items,
  };
}

export async function getTravelSessions(): Promise<TravelSessionWithItems[]> {
  const userId = await requireAuthenticatedUserId();

  const { data, error } = await supabase
    .from("travel_sessions")
    .select("*, travel_items(*, clothes(*))")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) {
    throwArabicServiceError(error, "تعذر تحميل رحلات السفر.");
  }

  return ((data ?? []) as unknown as RawTravelSessionRow[]).map(
    mapTravelSessionRow
  );
}

export async function createTravelSession(params: {
  origin: TravelLocation;
  destination: TravelLocation;
  plannedDate?: string | null;
  durationDays?: number | null;
  items?: CreateTravelItemInput[];
  notes?: string | null;
}): Promise<RpcActionResponse> {
  await requireAuthenticatedUserId();

  if (params.origin === params.destination) {
    throw new Error("نقطة الانطلاق والوجهة يجب أن تكونا مختلفتين.");
  }

  const { data, error } = await supabase.rpc("create_travel_session", {
    p_origin: params.origin,
    p_destination: params.destination,
    p_planned_date: params.plannedDate || null,
    p_duration_days:
      typeof params.durationDays === "number" && params.durationDays >= 1
        ? Math.round(params.durationDays)
        : null,
    p_items: (params.items ?? []) as unknown as Json,
    p_notes: params.notes?.trim() || null,
    p_source: "web",
  });

  return parseRpcActionResponse(data, error, {
    fallbackError: "تعذر إنشاء خطة السفر.",
  });
}

export async function toggleTravelItemPacked(params: {
  travelId: string;
  clothingId: string;
  isPacked: boolean;
}): Promise<RpcActionResponse> {
  await requireAuthenticatedUserId();

  const { data, error } = await supabase.rpc("toggle_travel_item_packed", {
    p_travel_id: params.travelId,
    p_clothing_id: params.clothingId,
    p_is_packed: params.isPacked,
    p_source: "web",
  });

  return parseRpcActionResponse(data, error, {
    fallbackError: "تعذر تحديث حالة تجهيز القطعة في الحقيبة.",
  });
}

export async function confirmTravelArrival(
  travelId: string
): Promise<RpcActionResponse> {
  await requireAuthenticatedUserId();

  const { data, error } = await supabase.rpc("confirm_travel_arrival", {
    p_travel_id: travelId,
    p_source: "web",
  });

  return parseRpcActionResponse(data, error, {
    fallbackError: "تعذر تأكيد الوصول ونقل الملابس.",
  });
}

export async function cancelTravelSession(
  travelId: string
): Promise<RpcActionResponse> {
  await requireAuthenticatedUserId();

  const { data, error } = await supabase.rpc("cancel_travel_session", {
    p_travel_id: travelId,
    p_source: "web",
  });

  return parseRpcActionResponse(data, error, {
    fallbackError: "تعذر إلغاء جلسة السفر.",
  });
}

export const travelService = {
  getTravelSessions,
  createTravelSession,
  toggleTravelItemPacked,
  confirmTravelArrival,
  cancelTravelSession,
};
