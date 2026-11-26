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

export type Occasion = Category;

export type ClothingLocation =
  | "dorm"
  | "home"
  | "laundry_bag"
  | "travel_bag";

export type ClothingStatus =
  | "clean"
  | "wearing"
  | "dirty"
  | "washing"
  | "drying";

export type Season =
  | "summer"
  | "winter"
  | "spring"
  | "autumn"
  | "all_seasons";

export type WearFinalStatus = "clean" | "dirty";

export type LaundryBatchStatus =
  | "packing"
  | "in_bag"
  | "at_home"
  | "washing"
  | "drying"
  | "washed"
  | "returned"
  | "cancelled";

export type LaundryBatchLocation = "dorm" | "in_transit" | "home";

export type LaundryBatchItemState =
  | "pending"
  | "washing"
  | "drying"
  | "washed"
  | "kept_at_home"
  | "returned_to_dorm";

export type LaundryStageAction =
  | "arrived_home"
  | "start_washing"
  | "mark_drying"
  | "finish_washing"
  | "return_to_dorm"
  | "washed_and_returned";

export type TravelLocation = "dorm" | "home";

export type TravelSessionStatus =
  | "planning"
  | "packed"
  | "arrived"
  | "cancelled";

export type TravelItemRole =
  | "dirty_laundry"
  | "clean_carry"
  | "keep_at_origin";

export type ActionSource = "web" | "telegram" | "system";

export type ShoppingPriority = "high" | "medium" | "low";

export type ThemePreference = "light" | "dark" | "system";

export type ActivityActionType =
  | "wear"
  | "remove"
  | "status_change"
  | "location_change"
  | "add"
  | "update"
  | "delete"
  | "laundry"
  | "travel"
  | "outfit_wear"
  | "settings_change";

export type ItemDisplayBadgeState =
  | "clean"
  | "needs_wash_soon"
  | "dirty"
  | "at_home"
  | "wearing"
  | "washing"
  | "drying";

export interface ClothingItem {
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

export interface WearHistoryEntry {
  id: string;
  user_id: string;
  clothing_id: string;
  outfit_id: string | null;
  occasion: Occasion | string | null;
  worn_at: string;
  removed_at: string | null;
  final_status: WearFinalStatus | null;
  notes: string | null;
  idempotency_key: string | null;
}

export interface Outfit {
  id: string;
  user_id: string;
  name: string;
  occasion: Occasion;
  is_favorite: boolean;
  created_at: string;
}

export interface OutfitItem {
  outfit_id: string;
  clothing_id: string;
}

export interface OutfitWithItems extends Outfit {
  items: ClothingItem[];
}

export interface LaundryBatch {
  id: string;
  user_id: string;
  status: LaundryBatchStatus;
  current_location: LaundryBatchLocation;
  notes: string | null;
  created_at: string;
  washed_at: string | null;
  returned_at: string | null;
}

export interface LaundryBatchItem {
  batch_id: string;
  clothing_id: string;
  previous_location: ClothingLocation;
  item_state: LaundryBatchItemState;
  washed_at: string | null;
  returned_at: string | null;
}

export interface LaundryBatchWithItems extends LaundryBatch {
  items: Array<LaundryBatchItem & { clothing?: ClothingItem }>;
}

export interface TravelSession {
  id: string;
  user_id: string;
  origin: TravelLocation;
  destination: TravelLocation;
  status: TravelSessionStatus;
  planned_date: string | null;
  duration_days: number | null;
  notes: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface TravelItem {
  travel_id: string;
  clothing_id: string;
  is_packed: boolean;
  previous_location: ClothingLocation;
  item_role: TravelItemRole;
}

export interface TravelSessionWithItems extends TravelSession {
  items: Array<TravelItem & { clothing?: ClothingItem }>;
}

export interface BotSession {
  chat_id: number;
  user_id: string;
  step: string;
  temp_data: Record<string, unknown>;
  expires_at: string | null;
  updated_at: string;
}

export interface UserSettings {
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
  theme: ThemePreference;
  created_at: string;
  updated_at: string;
}

export interface ShoppingItem {
  id: string;
  user_id: string;
  name: string;
  item_type: ItemType | null;
  priority: ShoppingPriority;
  estimated_price_dzd: number | null;
  notes: string | null;
  is_purchased: boolean;
  purchased_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ActivityLog {
  id: string;
  user_id: string;
  clothing_id: string | null;
  action_type: ActivityActionType;
  source: ActionSource;
  summary: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface LowStockTypeEntry {
  item_type: ItemType;
  clean_count: number;
  total_count: number;
}

export interface CurrentlyWearingSummaryItem {
  id: string;
  name: string;
  item_type: ItemType;
  category: Category;
  color: string;
  location: ClothingLocation;
  wear_count: number;
  max_wears: number;
  last_worn_at: string | null;
  image_path: string | null;
  image_url: string | null;
}

export interface TopWornSummaryItem {
  id: string;
  name: string;
  item_type: ItemType;
  total_wears: number;
  total_washes: number;
  color: string;
}

export interface WardrobeSummary {
  user_id: string;
  settings: Partial<UserSettings>;
  total_items: number;
  by_status: Record<ClothingStatus, number>;
  by_location: Record<ClothingLocation, number>;
  needs_wash_soon_count: number;
  clean_at_current_location: number;
  clean_at_dorm: number;
  clean_at_home: number;
  clean_by_type_at_current_location: Partial<Record<ItemType, number>>;
  low_stock_types: LowStockTypeEntry[];
  favorites_count: number;
  outfits_count: number;
  active_laundry_batches_count: number;
  active_travel_sessions_count: number;
  unpurchased_shopping_count: number;
  total_wears_sum: number;
  total_washes_sum: number;
  currently_wearing: CurrentlyWearingSummaryItem[];
  top_worn_items: TopWornSummaryItem[];
}

// =============================================================================
// RPC Parameter & Response Types (matching 202611260002_rpc_functions.sql)
// =============================================================================

export interface WearClothingItemParams {
  p_clothing_id: string;
  p_occasion?: Occasion | null;
  p_outfit_id?: string | null;
  p_force?: boolean;
  p_source?: ActionSource;
  p_idempotency_key?: string | null;
  p_user_id?: string | null;
}

export interface WearOutfitParams {
  p_clothing_ids: string[];
  p_occasion?: Occasion | null;
  p_outfit_id?: string | null;
  p_force?: boolean;
  p_source?: ActionSource;
  p_user_id?: string | null;
}

export interface RemoveWornItemParams {
  p_clothing_id: string;
  p_final_status: WearFinalStatus;
  p_notes?: string | null;
  p_source?: ActionSource;
  p_user_id?: string | null;
}

export interface RemoveAllWornItemInput {
  clothing_id: string;
  final_status: WearFinalStatus;
  notes?: string | null;
}

export interface RemoveAllWornItemsParams {
  p_items: RemoveAllWornItemInput[];
  p_source?: ActionSource;
  p_user_id?: string | null;
}

export interface CreateLaundryBatchParams {
  p_clothing_ids: string[];
  p_notes?: string | null;
  p_source?: ActionSource;
  p_user_id?: string | null;
}

export interface UpdateLaundryBatchStageParams {
  p_batch_id: string;
  p_action: LaundryStageAction;
  p_clothing_ids?: string[] | null;
  p_source?: ActionSource;
  p_user_id?: string | null;
}

export interface CreateTravelItemInput {
  clothing_id: string;
  item_role: TravelItemRole;
  is_packed?: boolean;
}

export interface CreateTravelSessionParams {
  p_origin: TravelLocation;
  p_destination: TravelLocation;
  p_planned_date?: string | null;
  p_duration_days?: number | null;
  p_items?: CreateTravelItemInput[];
  p_notes?: string | null;
  p_source?: ActionSource;
  p_user_id?: string | null;
}

export interface ToggleTravelItemPackedParams {
  p_travel_id: string;
  p_clothing_id: string;
  p_is_packed: boolean;
  p_source?: ActionSource;
  p_user_id?: string | null;
}

export interface ConfirmTravelArrivalParams {
  p_travel_id: string;
  p_source?: ActionSource;
  p_user_id?: string | null;
}

export interface CancelTravelSessionParams {
  p_travel_id: string;
  p_source?: ActionSource;
  p_user_id?: string | null;
}

export interface GetWardrobeSummaryParams {
  p_user_id?: string | null;
}

export interface OutfitWarningItem {
  id: string;
  name: string;
  reason: string;
  status: ClothingStatus;
  location: ClothingLocation;
  wear_count: number;
  max_wears: number;
}

export interface RpcActionResponse {
  ok: boolean;
  code?: string;
  message?: string;
  requires_confirmation?: boolean;
  warning_items?: OutfitWarningItem[];
  warning_max_wears_reached?: boolean;
  reached_max_wears?: boolean;
  max_wears_notice?: string | null;
  already_wearing?: boolean;
  already_processed?: boolean;
  already_removed?: boolean;
  already_arrived?: boolean;
  already_cancelled?: boolean;
  idempotent_replay?: boolean;
  incremented?: boolean;
  wear_history_id?: string;
  wear_count?: number;
  max_wears?: number;
  final_status?: WearFinalStatus;
  item?: ClothingItem;
  items?: ClothingItem[];
  batch?: LaundryBatch;
  travel_session?: TravelSession;
  worn_count?: number;
  skipped_already_wearing_count?: number;
  skipped_ids?: string[];
  removed_count?: number;
  reached_max_wears_ids?: string[];
  item_count?: number;
  clothing_ids?: string[];
  affected_count?: number;
  washed_count?: number;
  affected_ids?: string[];
  washed_ids?: string[];
  is_packed?: boolean;
  travel_status?: TravelSessionStatus;
  moved_count?: number;
  restored_count?: number;
  destination?: TravelLocation;
  [key: string]: unknown;
}
