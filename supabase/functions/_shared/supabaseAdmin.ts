import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

export type ItemType =
  | "top"
  | "bottom"
  | "outerwear"
  | "shoes"
  | "underwear"
  | "socks"
  | "accessories"
  | "other";

export type Category =
  | "university"
  | "sport"
  | "dorm"
  | "casual"
  | "sleep"
  | "formal";

export type ClothingLocation = "dorm" | "home" | "laundry_bag" | "travel_bag";
export type ClothingStatus = "clean" | "wearing" | "dirty" | "washing" | "drying";
export type Season = "summer" | "winter" | "spring" | "autumn" | "all_seasons";
export type TravelLocation = "dorm" | "home";
export type LaundryBatchStatus =
  | "packing"
  | "in_bag"
  | "at_home"
  | "washing"
  | "drying"
  | "washed"
  | "returned"
  | "cancelled";

export interface ClothingRow {
  id: string;
  user_id: string;
  name: string;
  image_url: string | null;
  image_path: string | null;
  item_type: ItemType;
  category: Category;
  categories: Category[];
  color: string;
  season: Season;
  location: ClothingLocation;
  status: ClothingStatus;
  wear_count: number;
  max_wears: number;
  total_wears: number;
  total_washes: number;
  last_worn_at: string | null;
  last_washed_at: string | null;
  is_favorite: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface OutfitRow {
  id: string;
  user_id: string;
  name: string;
  occasion: Category;
  is_favorite: boolean;
  created_at: string;
}

export interface OutfitWithItemsRow extends OutfitRow {
  items: ClothingRow[];
}

export interface LaundryBatchRow {
  id: string;
  user_id: string;
  status: LaundryBatchStatus;
  current_location: "dorm" | "in_transit" | "home";
  notes: string | null;
  created_at: string;
  washed_at: string | null;
  returned_at: string | null;
}

export interface LaundryBatchItemRow {
  batch_id: string;
  clothing_id: string;
  previous_location: ClothingLocation;
  item_state: "pending" | "washing" | "drying" | "washed" | "kept_at_home" | "returned_to_dorm";
  washed_at: string | null;
  returned_at: string | null;
  clothes?: ClothingRow | null;
}

export interface TravelSessionRow {
  id: string;
  user_id: string;
  origin: TravelLocation;
  destination: TravelLocation;
  status: "planning" | "packed" | "arrived" | "cancelled";
  planned_date: string | null;
  duration_days: number | null;
  notes: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface TravelItemRow {
  travel_id: string;
  clothing_id: string;
  is_packed: boolean;
  previous_location: ClothingLocation;
  item_role: "dirty_laundry" | "clean_carry" | "keep_at_origin";
  clothes?: ClothingRow | null;
}

export interface UserSettingsRow {
  user_id: string;
  telegram_id: number | null;
  current_location: TravelLocation;
  university_city: string;
  home_city: string;
  daily_reminder_enabled: boolean;
  daily_reminder_time: string;
  laundry_reminder_enabled: boolean;
  low_stock_reminder_enabled: boolean;
  low_stock_threshold: number;
  travel_reminder_enabled: boolean;
  timezone: string;
  theme: "light" | "dark" | "system";
  created_at: string;
  updated_at: string;
}

export interface BotSessionRow {
  chat_id: number;
  user_id: string | null;
  step: string;
  temp_data: Record<string, unknown>;
  expires_at: string | null;
  updated_at: string;
}

export interface ShoppingItemRow {
  id: string;
  user_id: string;
  name: string;
  item_type: ItemType | null;
  priority: "high" | "medium" | "low";
  estimated_price_dzd: number | null;
  notes: string | null;
  is_purchased: boolean;
  purchased_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface WearHistoryRow {
  id: string;
  user_id: string;
  clothing_id: string;
  outfit_id: string | null;
  occasion: string | null;
  worn_at: string;
  removed_at: string | null;
  final_status: "clean" | "dirty" | null;
  notes: string | null;
  clothes?: { name: string; item_type: ItemType } | null;
}

export interface ActivityLogRow {
  id: string;
  user_id: string;
  clothing_id: string | null;
  action_type: string;
  source: "web" | "telegram" | "system";
  summary: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface WardrobeSummary {
  user_id: string;
  settings: UserSettingsRow;
  total_items: number;
  clean_count: number;
  clean_at_dorm: number;
  clean_at_home: number;
  clean_at_current_location: number;
  wearing_count: number;
  dirty_count: number;
  washing_count: number;
  drying_count: number;
  needs_wash_soon_count: number;
  at_dorm_count: number;
  at_home_count: number;
  in_laundry_bag_count: number;
  in_travel_bag_count: number;
  by_type: Partial<Record<ItemType, number>>;
  clean_by_type_at_current_location: Partial<Record<ItemType, number>>;
  low_stock_types: Array<{
    item_type: ItemType;
    clean_at_dorm: number;
    clean_count: number;
    total_count: number;
    threshold: number;
  }>;
  favorites_count: number;
  outfits_count: number;
  active_laundry_batches_count: number;
  active_travel_sessions_count: number;
  unpurchased_shopping_count: number;
  total_wears_sum: number;
  total_washes_sum: number;
  currently_wearing: Array<{
    id: string;
    name: string;
    item_type: ItemType;
    category: Category;
    color: string;
    location: ClothingLocation;
    wear_count: number;
    max_wears: number;
    last_worn_at: string | null;
  }>;
  top_worn_items: Array<{
    id: string;
    name: string;
    item_type: ItemType;
    total_wears: number;
    total_washes: number;
    color: string;
  }>;
}

export interface RpcActionResult {
  ok?: boolean;
  success?: boolean;
  code?: string;
  message?: string;
  warning?: string;
  requires_force?: boolean;
  requires_confirmation?: boolean;
  already_wearing?: boolean;
  already_processed?: boolean;
  idempotent_replay?: boolean;
  already_removed?: boolean;
  already_arrived?: boolean;
  already_cancelled?: boolean;
  reached_max_wears?: boolean;
  max_wears_notice?: string | null;
  worn_count?: number;
  updated_count?: number;
  affected_count?: number;
  washed_count?: number;
  removed_count?: number;
  moved_count?: number;
  restored_count?: number;
  batch_id?: string;
  travel_id?: string;
  travel_status?: string;
  is_packed?: boolean;
  destination?: TravelLocation;
  item?: ClothingRow;
  items?: ClothingRow[];
  batch?: LaundryBatchRow;
  travel_session?: TravelSessionRow;
  warning_items?: Array<{
    id: string;
    name: string;
    reason: string;
    wear_count: number;
    max_wears: number;
  }>;
  [key: string]: unknown;
}

export interface BotEnv {
  supabaseUrl: string;
  supabaseServiceRoleKey: string;
  telegramBotToken: string;
  allowedTelegramId: number;
  telegramWebhookSecret: string;
  ownerUserId: string;
  appUrl: string;
}

export interface ReminderEnv {
  supabaseUrl: string;
  supabaseServiceRoleKey: string;
  telegramBotToken: string;
  allowedTelegramId: number;
  ownerUserId: string;
  reminderCronSecret: string;
  appUrl: string;
}

function requireEnv(name: string): string {
  const value = Deno.env.get(name)?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export function loadBotEnv(): BotEnv {
  const allowedRaw = requireEnv("ALLOWED_TELEGRAM_ID");
  const allowedTelegramId = Number(allowedRaw);
  if (!Number.isSafeInteger(allowedTelegramId) || allowedTelegramId <= 0) {
    throw new Error("Invalid ALLOWED_TELEGRAM_ID");
  }
  return {
    supabaseUrl: requireEnv("SUPABASE_URL"),
    supabaseServiceRoleKey: requireEnv("SUPABASE_SERVICE_ROLE_KEY"),
    telegramBotToken: requireEnv("TELEGRAM_BOT_TOKEN"),
    allowedTelegramId,
    telegramWebhookSecret: requireEnv("TELEGRAM_WEBHOOK_SECRET"),
    ownerUserId: requireEnv("OWNER_USER_ID"),
    appUrl: (Deno.env.get("APP_URL") ?? "").trim().replace(/\/$/, ""),
  };
}

export function loadReminderEnv(): ReminderEnv {
  const allowedRaw = requireEnv("ALLOWED_TELEGRAM_ID");
  const allowedTelegramId = Number(allowedRaw);
  if (!Number.isSafeInteger(allowedTelegramId) || allowedTelegramId <= 0) {
    throw new Error("Invalid ALLOWED_TELEGRAM_ID");
  }
  return {
    supabaseUrl: requireEnv("SUPABASE_URL"),
    supabaseServiceRoleKey: requireEnv("SUPABASE_SERVICE_ROLE_KEY"),
    telegramBotToken: requireEnv("TELEGRAM_BOT_TOKEN"),
    allowedTelegramId,
    ownerUserId: requireEnv("OWNER_USER_ID"),
    reminderCronSecret: requireEnv("REMINDER_CRON_SECRET"),
    appUrl: (Deno.env.get("APP_URL") ?? "").trim().replace(/\/$/, ""),
  };
}

export function createSupabaseAdmin(supabaseUrl: string, serviceRoleKey: string): SupabaseClient {
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const aBytes = enc.encode(a);
  const bBytes = enc.encode(b);
  const maxLen = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < maxLen; i++) {
    const ab = i < aBytes.length ? aBytes[i] : 0;
    const bb = i < bBytes.length ? bBytes[i] : 0;
    diff |= ab ^ bb;
  }
  return diff === 0;
}

export const CLOTHES_BUCKET = "clothes-photos";

export async function claimTelegramUpdate(
  supabase: SupabaseClient,
  updateId: number,
  chatId: number | null,
  actionKey: string,
): Promise<boolean> {
  const { error } = await supabase
    .from("processed_telegram_updates")
    .insert({
      update_id: updateId,
      chat_id: chatId,
      action_key: actionKey,
    });

  if (!error) return true;
  if (error.code === "23505") {
    return false;
  }
  throw new Error(`Failed to record processed update: ${error.message}`);
}

export async function getBotSession(
  supabase: SupabaseClient,
  chatId: number,
): Promise<BotSessionRow | null> {
  const { data, error } = await supabase
    .from("bot_sessions")
    .select("*")
    .eq("chat_id", chatId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to read bot session: ${error.message}`);
  }
  if (!data) return null;
  const session = data as BotSessionRow;
  if (session.expires_at && new Date(session.expires_at).getTime() < Date.now()) {
    await clearBotSession(supabase, chatId);
    return null;
  }
  return session;
}

export async function upsertBotSession(
  supabase: SupabaseClient,
  chatId: number,
  userId: string,
  step: string,
  tempData: Record<string, unknown>,
  ttlMinutes = 60,
): Promise<void> {
  const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000).toISOString();
  const { error } = await supabase
    .from("bot_sessions")
    .upsert(
      {
        chat_id: chatId,
        user_id: userId,
        step,
        temp_data: tempData,
        expires_at: expiresAt,
      },
      { onConflict: "chat_id" },
    );

  if (error) {
    throw new Error(`Failed to upsert bot session: ${error.message}`);
  }
}

export async function clearBotSession(
  supabase: SupabaseClient,
  chatId: number,
): Promise<void> {
  const { error } = await supabase
    .from("bot_sessions")
    .delete()
    .eq("chat_id", chatId);

  if (error) {
    throw new Error(`Failed to clear bot session: ${error.message}`);
  }
}

export async function getOrCreateOwnerSettings(
  supabase: SupabaseClient,
  userId: string,
  telegramId?: number,
): Promise<UserSettingsRow> {
  const { data, error } = await supabase
    .from("user_settings")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to read user settings: ${error.message}`);
  }

  if (data) {
    const row = data as UserSettingsRow;
    if (telegramId && row.telegram_id !== telegramId) {
      const { data: updated } = await supabase
        .from("user_settings")
        .update({ telegram_id: telegramId })
        .eq("user_id", userId)
        .select("*")
        .single();
      if (updated) return updated as UserSettingsRow;
    }
    return row;
  }

  const { data: created, error: insertErr } = await supabase
    .from("user_settings")
    .upsert(
      {
        user_id: userId,
        telegram_id: telegramId ?? null,
      },
      { onConflict: "user_id" },
    )
    .select("*")
    .single();

  if (insertErr || !created) {
    throw new Error(`Failed to initialize user settings: ${insertErr?.message ?? "unknown"}`);
  }
  return created as UserSettingsRow;
}

export async function callRpc<T = RpcActionResult>(
  supabase: SupabaseClient,
  fnName: string,
  params: Record<string, unknown>,
): Promise<T> {
  const { data, error } = await supabase.rpc(fnName, params);
  if (error) {
    throw new Error(`RPC ${fnName} failed: ${error.message}`);
  }
  return data as T;
}

export async function uploadClothingPhoto(
  supabase: SupabaseClient,
  userId: string,
  bytes: Uint8Array,
  contentType: string,
  ext: string,
): Promise<string> {
  const path = `${userId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage
    .from(CLOTHES_BUCKET)
    .upload(path, bytes, {
      contentType,
      upsert: false,
    });

  if (error) {
    throw new Error(`Storage upload failed: ${error.message}`);
  }
  return path;
}

export async function deleteClothingPhoto(
  supabase: SupabaseClient,
  imagePath: string | null | undefined,
): Promise<void> {
  if (!imagePath) return;
  try {
    await supabase.storage.from(CLOTHES_BUCKET).remove([imagePath]);
  } catch {
    // Best-effort cleanup; avoid blocking caller if file already gone
  }
}

export async function getSignedPhotoUrl(
  supabase: SupabaseClient,
  imagePath: string | null | undefined,
  expiresInSeconds = 3600,
): Promise<string | null> {
  if (!imagePath) return null;
  const { data, error } = await supabase.storage
    .from(CLOTHES_BUCKET)
    .createSignedUrl(imagePath, expiresInSeconds);
  if (error || !data?.signedUrl) {
    return null;
  }
  return data.signedUrl;
}

export interface LocalDateTimeParts {
  dateKey: string;
  tomorrowDateKey: string;
  hour: number;
  minute: number;
  totalMinutes: number;
}

export function getLocalDateTimeParts(
  now = new Date(),
  timeZone = "Africa/Algiers",
): LocalDateTimeParts {
  const safeTz = timeZone || "Africa/Algiers";
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: safeTz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  let year = "2026";
  let month = "01";
  let day = "01";
  let hour = 0;
  let minute = 0;

  for (const part of fmt.formatToParts(now)) {
    if (part.type === "year") year = part.value;
    else if (part.type === "month") month = part.value;
    else if (part.type === "day") day = part.value;
    else if (part.type === "hour") hour = Number(part.value) % 24;
    else if (part.type === "minute") minute = Number(part.value);
  }

  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const tFmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: safeTz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  let tYear = year;
  let tMonth = month;
  let tDay = day;
  for (const part of tFmt.formatToParts(tomorrow)) {
    if (part.type === "year") tYear = part.value;
    else if (part.type === "month") tMonth = part.value;
    else if (part.type === "day") tDay = part.value;
  }

  return {
    dateKey: `${year}-${month}-${day}`,
    tomorrowDateKey: `${tYear}-${tMonth}-${tDay}`,
    hour,
    minute,
    totalMinutes: hour * 60 + minute,
  };
}
