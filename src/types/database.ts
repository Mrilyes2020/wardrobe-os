import type {
  ActionSource,
  ActivityActionType,
  Category,
  ClothingLocation,
  ClothingStatus,
  ItemType,
  LaundryBatchItemState,
  LaundryBatchLocation,
  LaundryBatchStatus,
  LaundryStageAction,
  Occasion,
  Season,
  ShoppingPriority,
  ThemePreference,
  TravelItemRole,
  TravelLocation,
  TravelSessionStatus,
  WearFinalStatus,
} from "./wardrobe";

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      clothes: {
        Row: {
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
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          image_url?: string | null;
          image_path?: string | null;
          item_type: ItemType;
          category?: Category;
          categories?: Category[];
          color?: string;
          season?: Season;
          location?: ClothingLocation;
          status?: ClothingStatus;
          wear_count?: number;
          max_wears?: number;
          total_wears?: number;
          total_washes?: number;
          last_worn_at?: string | null;
          last_washed_at?: string | null;
          is_favorite?: boolean;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          image_url?: string | null;
          image_path?: string | null;
          item_type?: ItemType;
          category?: Category;
          categories?: Category[];
          color?: string;
          season?: Season;
          location?: ClothingLocation;
          status?: ClothingStatus;
          wear_count?: number;
          max_wears?: number;
          total_wears?: number;
          total_washes?: number;
          last_worn_at?: string | null;
          last_washed_at?: string | null;
          is_favorite?: boolean;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      outfits: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          occasion: Occasion;
          is_favorite: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          occasion?: Occasion;
          is_favorite?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          occasion?: Occasion;
          is_favorite?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      outfit_items: {
        Row: {
          outfit_id: string;
          clothing_id: string;
        };
        Insert: {
          outfit_id: string;
          clothing_id: string;
        };
        Update: {
          outfit_id?: string;
          clothing_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "outfit_items_outfit_id_fkey";
            columns: ["outfit_id"];
            isOneToOne: false;
            referencedRelation: "outfits";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "outfit_items_clothing_id_fkey";
            columns: ["clothing_id"];
            isOneToOne: false;
            referencedRelation: "clothes";
            referencedColumns: ["id"];
          }
        ];
      };
      wear_history: {
        Row: {
          id: string;
          user_id: string;
          clothing_id: string;
          outfit_id: string | null;
          occasion: string | null;
          worn_at: string;
          removed_at: string | null;
          final_status: WearFinalStatus | null;
          notes: string | null;
          idempotency_key: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          clothing_id: string;
          outfit_id?: string | null;
          occasion?: string | null;
          worn_at?: string;
          removed_at?: string | null;
          final_status?: WearFinalStatus | null;
          notes?: string | null;
          idempotency_key?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          clothing_id?: string;
          outfit_id?: string | null;
          occasion?: string | null;
          worn_at?: string;
          removed_at?: string | null;
          final_status?: WearFinalStatus | null;
          notes?: string | null;
          idempotency_key?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "wear_history_clothing_id_fkey";
            columns: ["clothing_id"];
            isOneToOne: false;
            referencedRelation: "clothes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "wear_history_outfit_id_fkey";
            columns: ["outfit_id"];
            isOneToOne: false;
            referencedRelation: "outfits";
            referencedColumns: ["id"];
          }
        ];
      };
      laundry_batches: {
        Row: {
          id: string;
          user_id: string;
          status: LaundryBatchStatus;
          current_location: LaundryBatchLocation;
          notes: string | null;
          created_at: string;
          washed_at: string | null;
          returned_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          status?: LaundryBatchStatus;
          current_location?: LaundryBatchLocation;
          notes?: string | null;
          created_at?: string;
          washed_at?: string | null;
          returned_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          status?: LaundryBatchStatus;
          current_location?: LaundryBatchLocation;
          notes?: string | null;
          created_at?: string;
          washed_at?: string | null;
          returned_at?: string | null;
        };
        Relationships: [];
      };
      laundry_batch_items: {
        Row: {
          batch_id: string;
          clothing_id: string;
          previous_location: ClothingLocation;
          item_state: LaundryBatchItemState;
          washed_at: string | null;
          returned_at: string | null;
        };
        Insert: {
          batch_id: string;
          clothing_id: string;
          previous_location: ClothingLocation;
          item_state?: LaundryBatchItemState;
          washed_at?: string | null;
          returned_at?: string | null;
        };
        Update: {
          batch_id?: string;
          clothing_id?: string;
          previous_location?: ClothingLocation;
          item_state?: LaundryBatchItemState;
          washed_at?: string | null;
          returned_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "laundry_batch_items_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "laundry_batches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "laundry_batch_items_clothing_id_fkey";
            columns: ["clothing_id"];
            isOneToOne: false;
            referencedRelation: "clothes";
            referencedColumns: ["id"];
          }
        ];
      };
      travel_sessions: {
        Row: {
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
        };
        Insert: {
          id?: string;
          user_id: string;
          origin: TravelLocation;
          destination: TravelLocation;
          status?: TravelSessionStatus;
          planned_date?: string | null;
          duration_days?: number | null;
          notes?: string | null;
          created_at?: string;
          completed_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          origin?: TravelLocation;
          destination?: TravelLocation;
          status?: TravelSessionStatus;
          planned_date?: string | null;
          duration_days?: number | null;
          notes?: string | null;
          created_at?: string;
          completed_at?: string | null;
        };
        Relationships: [];
      };
      travel_items: {
        Row: {
          travel_id: string;
          clothing_id: string;
          is_packed: boolean;
          previous_location: ClothingLocation;
          item_role: TravelItemRole;
        };
        Insert: {
          travel_id: string;
          clothing_id: string;
          is_packed?: boolean;
          previous_location: ClothingLocation;
          item_role?: TravelItemRole;
        };
        Update: {
          travel_id?: string;
          clothing_id?: string;
          is_packed?: boolean;
          previous_location?: ClothingLocation;
          item_role?: TravelItemRole;
        };
        Relationships: [
          {
            foreignKeyName: "travel_items_travel_id_fkey";
            columns: ["travel_id"];
            isOneToOne: false;
            referencedRelation: "travel_sessions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "travel_items_clothing_id_fkey";
            columns: ["clothing_id"];
            isOneToOne: false;
            referencedRelation: "clothes";
            referencedColumns: ["id"];
          }
        ];
      };
      bot_sessions: {
        Row: {
          chat_id: number;
          user_id: string;
          step: string;
          temp_data: Json;
          expires_at: string | null;
          updated_at: string;
        };
        Insert: {
          chat_id: number;
          user_id: string;
          step?: string;
          temp_data?: Json;
          expires_at?: string | null;
          updated_at?: string;
        };
        Update: {
          chat_id?: number;
          user_id?: string;
          step?: string;
          temp_data?: Json;
          expires_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_settings: {
        Row: {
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
        };
        Insert: {
          user_id: string;
          telegram_id?: number | null;
          current_location?: TravelLocation;
          university_city?: string;
          home_city?: string;
          daily_reminder_enabled?: boolean;
          daily_reminder_time?: string;
          laundry_reminder_enabled?: boolean;
          low_stock_reminder_enabled?: boolean;
          low_stock_threshold?: number;
          travel_reminder_enabled?: boolean;
          timezone?: string;
          theme?: ThemePreference;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          telegram_id?: number | null;
          current_location?: TravelLocation;
          university_city?: string;
          home_city?: string;
          daily_reminder_enabled?: boolean;
          daily_reminder_time?: string;
          laundry_reminder_enabled?: boolean;
          low_stock_reminder_enabled?: boolean;
          low_stock_threshold?: number;
          travel_reminder_enabled?: boolean;
          timezone?: string;
          theme?: ThemePreference;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      shopping_list: {
        Row: {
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
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          item_type?: ItemType | null;
          priority?: ShoppingPriority;
          estimated_price_dzd?: number | null;
          notes?: string | null;
          is_purchased?: boolean;
          purchased_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          item_type?: ItemType | null;
          priority?: ShoppingPriority;
          estimated_price_dzd?: number | null;
          notes?: string | null;
          is_purchased?: boolean;
          purchased_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      processed_telegram_updates: {
        Row: {
          update_id: number;
          chat_id: number | null;
          action_key: string | null;
          processed_at: string;
        };
        Insert: {
          update_id: number;
          chat_id?: number | null;
          action_key?: string | null;
          processed_at?: string;
        };
        Update: {
          update_id?: number;
          chat_id?: number | null;
          action_key?: string | null;
          processed_at?: string;
        };
        Relationships: [];
      };
      reminder_logs: {
        Row: {
          id: string;
          user_id: string;
          reminder_type: string;
          reminder_key: string;
          sent_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          reminder_type: string;
          reminder_key: string;
          sent_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          reminder_type?: string;
          reminder_key?: string;
          sent_at?: string;
        };
        Relationships: [];
      };
      activity_logs: {
        Row: {
          id: string;
          user_id: string;
          clothing_id: string | null;
          action_type: ActivityActionType;
          source: ActionSource;
          summary: string;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          clothing_id?: string | null;
          action_type: ActivityActionType;
          source?: ActionSource;
          summary: string;
          metadata?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          clothing_id?: string | null;
          action_type?: ActivityActionType;
          source?: ActionSource;
          summary?: string;
          metadata?: Json;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "activity_logs_clothing_id_fkey";
            columns: ["clothing_id"];
            isOneToOne: false;
            referencedRelation: "clothes";
            referencedColumns: ["id"];
          }
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      wear_clothing_item: {
        Args: {
          p_clothing_id: string;
          p_occasion?: string | null;
          p_outfit_id?: string | null;
          p_force?: boolean;
          p_source?: string;
          p_idempotency_key?: string | null;
          p_user_id?: string | null;
        };
        Returns: Json;
      };
      wear_outfit: {
        Args: {
          p_clothing_ids: string[];
          p_occasion?: string | null;
          p_outfit_id?: string | null;
          p_force?: boolean;
          p_source?: string;
          p_user_id?: string | null;
        };
        Returns: Json;
      };
      remove_worn_item: {
        Args: {
          p_clothing_id: string;
          p_final_status: string;
          p_notes?: string | null;
          p_source?: string;
          p_user_id?: string | null;
        };
        Returns: Json;
      };
      remove_all_worn_items: {
        Args: {
          p_items: Json;
          p_source?: string;
          p_user_id?: string | null;
        };
        Returns: Json;
      };
      create_laundry_batch: {
        Args: {
          p_clothing_ids: string[];
          p_notes?: string | null;
          p_source?: string;
          p_user_id?: string | null;
        };
        Returns: Json;
      };
      update_laundry_batch_stage: {
        Args: {
          p_batch_id: string;
          p_action: LaundryStageAction | string;
          p_clothing_ids?: string[] | null;
          p_source?: string;
          p_user_id?: string | null;
        };
        Returns: Json;
      };
      create_travel_session: {
        Args: {
          p_origin: string;
          p_destination: string;
          p_planned_date?: string | null;
          p_duration_days?: number | null;
          p_items?: Json;
          p_notes?: string | null;
          p_source?: string;
          p_user_id?: string | null;
        };
        Returns: Json;
      };
      toggle_travel_item_packed: {
        Args: {
          p_travel_id: string;
          p_clothing_id: string;
          p_is_packed: boolean;
          p_source?: string;
          p_user_id?: string | null;
        };
        Returns: Json;
      };
      confirm_travel_arrival: {
        Args: {
          p_travel_id: string;
          p_source?: string;
          p_user_id?: string | null;
        };
        Returns: Json;
      };
      cancel_travel_session: {
        Args: {
          p_travel_id: string;
          p_source?: string;
          p_user_id?: string | null;
        };
        Returns: Json;
      };
      get_wardrobe_summary: {
        Args: {
          p_user_id?: string | null;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
}

export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];

export type TablesInsert<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Insert"];

export type TablesUpdate<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Update"];
