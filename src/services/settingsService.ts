import { supabase } from "@/integrations/supabase/client";
import { ALGERIAN_CONTEXT_DEFAULTS } from "@/lib/constants";
import type { UserSettings } from "@/types/wardrobe";
import {
  logWebActivity,
  requireAuthenticatedUserId,
  throwArabicServiceError,
} from "./serviceUtils";

export type UpdateUserSettingsInput = Partial<
  Omit<UserSettings, "user_id" | "created_at" | "updated_at">
>;
export type UpsertUserSettingsInput = UpdateUserSettingsInput;

function buildFallbackSettings(userId: string): UserSettings {
  const now = new Date().toISOString();
  return {
    user_id: userId,
    telegram_id: null,
    current_location: "dorm",
    university_city: ALGERIAN_CONTEXT_DEFAULTS.universityCity,
    home_city: ALGERIAN_CONTEXT_DEFAULTS.homeCity,
    daily_reminder_enabled: true,
    daily_reminder_time: "22:00:00",
    laundry_reminder_enabled: true,
    low_stock_reminder_enabled: true,
    low_stock_threshold: ALGERIAN_CONTEXT_DEFAULTS.lowStockThreshold,
    travel_reminder_enabled: true,
    timezone: ALGERIAN_CONTEXT_DEFAULTS.timezone,
    theme: "system",
    created_at: now,
    updated_at: now,
  };
}

export async function getUserSettings(): Promise<UserSettings> {
  const userId = await requireAuthenticatedUserId();

  const { data, error } = await supabase
    .from("user_settings")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throwArabicServiceError(error, "تعذر تحميل إعدادات الحساب.");
  }

  if (data) {
    return data as UserSettings;
  }

  const { data: created, error: createError } = await supabase
    .from("user_settings")
    .upsert({ user_id: userId }, { onConflict: "user_id" })
    .select("*")
    .single();

  if (createError || !created) {
    return buildFallbackSettings(userId);
  }

  return created as UserSettings;
}

export async function upsertUserSettings(
  updates: UpdateUserSettingsInput
): Promise<UserSettings> {
  const userId = await requireAuthenticatedUserId();

  const payload: Record<string, unknown> = {
    user_id: userId,
  };

  if (updates.telegram_id !== undefined) {
    payload.telegram_id = updates.telegram_id;
  }
  if (updates.current_location !== undefined) {
    payload.current_location = updates.current_location;
  }
  if (updates.university_city !== undefined) {
    payload.university_city =
      updates.university_city.trim() ||
      ALGERIAN_CONTEXT_DEFAULTS.universityCity;
  }
  if (updates.home_city !== undefined) {
    payload.home_city =
      updates.home_city.trim() || ALGERIAN_CONTEXT_DEFAULTS.homeCity;
  }
  if (updates.daily_reminder_enabled !== undefined) {
    payload.daily_reminder_enabled = updates.daily_reminder_enabled;
  }
  if (updates.daily_reminder_time !== undefined) {
    payload.daily_reminder_time = updates.daily_reminder_time;
  }
  if (updates.laundry_reminder_enabled !== undefined) {
    payload.laundry_reminder_enabled = updates.laundry_reminder_enabled;
  }
  if (updates.low_stock_reminder_enabled !== undefined) {
    payload.low_stock_reminder_enabled = updates.low_stock_reminder_enabled;
  }
  if (updates.low_stock_threshold !== undefined) {
    payload.low_stock_threshold = Math.max(
      1,
      Math.round(updates.low_stock_threshold)
    );
  }
  if (updates.travel_reminder_enabled !== undefined) {
    payload.travel_reminder_enabled = updates.travel_reminder_enabled;
  }
  if (updates.timezone !== undefined) {
    payload.timezone =
      updates.timezone.trim() || ALGERIAN_CONTEXT_DEFAULTS.timezone;
  }
  if (updates.theme !== undefined) {
    payload.theme = updates.theme;
  }

  const { data, error } = await supabase
    .from("user_settings")
    .upsert(payload as { user_id: string }, { onConflict: "user_id" })
    .select("*")
    .single();

  if (error || !data) {
    throwArabicServiceError(error, "تعذر حفظ الإعدادات.");
  }

  await logWebActivity({
    userId,
    actionType: "settings_change",
    summary: "تم تحديث إعدادات التطبيق",
    metadata: updates as Record<string, unknown>,
  });

  return data as UserSettings;
}

export const settingsService = {
  getUserSettings,
  upsertUserSettings,
};
