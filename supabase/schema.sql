-- =============================================================================
-- Wardrobe OS (خزانتي الذكية) - Consolidated Idempotent Database Schema
-- Generated directly from:
--   1. supabase/migrations/202611260001_initial_schema.sql
--   2. supabase/migrations/202611260002_rpc_functions.sql
--   3. supabase/migrations/202611260003_storage_and_cron.sql
-- =============================================================================
-- =============================================================================
-- Wardrobe OS - Initial Database Schema, Indexes, Triggers, and RLS
-- Migration: 202611260001_initial_schema.sql
-- Context: Algerian university student living in Boumerdes dorm and returning
--          home to Bou Saada every 2-4 weeks for laundry.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Tables & Strict CHECK Constraints / Foreign Keys
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.clothes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
  image_url TEXT,
  image_path TEXT,
  item_type TEXT NOT NULL CHECK (
    item_type IN (
      'top',
      'bottom',
      'outerwear',
      'shoes',
      'underwear',
      'socks',
      'accessories',
      'other'
    )
  ),
  category TEXT NOT NULL DEFAULT 'casual' CHECK (
    category IN ('university', 'sport', 'dorm', 'casual', 'sleep', 'formal')
  ),
  categories TEXT[] NOT NULL DEFAULT ARRAY['casual']::text[],
  color TEXT NOT NULL DEFAULT 'black' CHECK (char_length(trim(color)) > 0),
  season TEXT NOT NULL DEFAULT 'all_seasons' CHECK (
    season IN ('summer', 'winter', 'spring', 'autumn', 'all_seasons')
  ),
  location TEXT NOT NULL DEFAULT 'dorm' CHECK (
    location IN ('dorm', 'home', 'laundry_bag', 'travel_bag')
  ),
  status TEXT NOT NULL DEFAULT 'clean' CHECK (
    status IN ('clean', 'wearing', 'dirty', 'washing', 'drying')
  ),
  wear_count INT NOT NULL DEFAULT 0 CHECK (wear_count >= 0),
  max_wears INT NOT NULL DEFAULT 1 CHECK (max_wears >= 1),
  total_wears INT NOT NULL DEFAULT 0 CHECK (total_wears >= 0),
  total_washes INT NOT NULL DEFAULT 0 CHECK (total_washes >= 0),
  last_worn_at TIMESTAMPTZ,
  last_washed_at TIMESTAMPTZ,
  is_favorite BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT clothes_categories_valid CHECK (
    coalesce(array_length(categories, 1), 0) >= 1
    AND array_position(categories, NULL) IS NULL
    AND categories <@ ARRAY['university', 'sport', 'dorm', 'casual', 'sleep', 'formal']::text[]
  )
);

CREATE TABLE IF NOT EXISTS public.outfits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
  occasion TEXT NOT NULL DEFAULT 'casual' CHECK (
    occasion IN ('university', 'sport', 'dorm', 'casual', 'sleep', 'formal')
  ),
  is_favorite BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.outfit_items (
  outfit_id UUID NOT NULL REFERENCES public.outfits(id) ON DELETE CASCADE,
  clothing_id UUID NOT NULL REFERENCES public.clothes(id) ON DELETE CASCADE,
  PRIMARY KEY (outfit_id, clothing_id)
);

CREATE TABLE IF NOT EXISTS public.wear_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  clothing_id UUID NOT NULL REFERENCES public.clothes(id) ON DELETE CASCADE,
  outfit_id UUID REFERENCES public.outfits(id) ON DELETE SET NULL,
  occasion TEXT CHECK (
    occasion IS NULL
    OR occasion IN ('university', 'sport', 'dorm', 'casual', 'sleep', 'formal')
  ),
  worn_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  removed_at TIMESTAMPTZ,
  final_status TEXT CHECK (
    final_status IS NULL
    OR final_status IN ('clean', 'dirty')
  ),
  notes TEXT,
  idempotency_key TEXT
);

CREATE TABLE IF NOT EXISTS public.laundry_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'in_bag' CHECK (
    status IN (
      'packing',
      'in_bag',
      'at_home',
      'washing',
      'drying',
      'washed',
      'returned',
      'cancelled'
    )
  ),
  current_location TEXT NOT NULL DEFAULT 'dorm' CHECK (
    current_location IN ('dorm', 'in_transit', 'home')
  ),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  washed_at TIMESTAMPTZ,
  returned_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.laundry_batch_items (
  batch_id UUID NOT NULL REFERENCES public.laundry_batches(id) ON DELETE CASCADE,
  clothing_id UUID NOT NULL REFERENCES public.clothes(id) ON DELETE CASCADE,
  previous_location TEXT NOT NULL CHECK (
    previous_location IN ('dorm', 'home', 'laundry_bag', 'travel_bag')
  ),
  item_state TEXT NOT NULL DEFAULT 'pending' CHECK (
    item_state IN (
      'pending',
      'washing',
      'drying',
      'washed',
      'kept_at_home',
      'returned_to_dorm'
    )
  ),
  washed_at TIMESTAMPTZ,
  returned_at TIMESTAMPTZ,
  PRIMARY KEY (batch_id, clothing_id)
);

CREATE TABLE IF NOT EXISTS public.travel_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  origin TEXT NOT NULL CHECK (origin IN ('dorm', 'home')),
  destination TEXT NOT NULL CHECK (destination IN ('dorm', 'home')),
  status TEXT NOT NULL DEFAULT 'planning' CHECK (
    status IN ('planning', 'packed', 'arrived', 'cancelled')
  ),
  planned_date DATE,
  duration_days INT CHECK (duration_days IS NULL OR duration_days >= 1),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  CONSTRAINT travel_sessions_origin_destination_diff CHECK (origin <> destination)
);

CREATE TABLE IF NOT EXISTS public.travel_items (
  travel_id UUID NOT NULL REFERENCES public.travel_sessions(id) ON DELETE CASCADE,
  clothing_id UUID NOT NULL REFERENCES public.clothes(id) ON DELETE CASCADE,
  is_packed BOOLEAN NOT NULL DEFAULT FALSE,
  previous_location TEXT NOT NULL CHECK (
    previous_location IN ('dorm', 'home', 'laundry_bag', 'travel_bag')
  ),
  item_role TEXT NOT NULL DEFAULT 'clean_carry' CHECK (
    item_role IN ('dirty_laundry', 'clean_carry', 'keep_at_origin')
  ),
  PRIMARY KEY (travel_id, clothing_id)
);

CREATE TABLE IF NOT EXISTS public.bot_sessions (
  chat_id BIGINT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  step TEXT NOT NULL DEFAULT 'idle',
  temp_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  expires_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.user_settings (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  telegram_id BIGINT UNIQUE,
  current_location TEXT NOT NULL DEFAULT 'dorm' CHECK (
    current_location IN ('dorm', 'home')
  ),
  university_city TEXT NOT NULL DEFAULT 'Boumerdes',
  home_city TEXT NOT NULL DEFAULT 'Bou Saada',
  daily_reminder_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  daily_reminder_time TIME NOT NULL DEFAULT '22:00:00',
  laundry_reminder_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  low_stock_reminder_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  low_stock_threshold INT NOT NULL DEFAULT 3 CHECK (low_stock_threshold >= 1),
  travel_reminder_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  timezone TEXT NOT NULL DEFAULT 'Africa/Algiers',
  theme TEXT NOT NULL DEFAULT 'system' CHECK (theme IN ('light', 'dark', 'system')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.shopping_list (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
  item_type TEXT DEFAULT 'other' CHECK (
    item_type IS NULL
    OR item_type IN (
      'top',
      'bottom',
      'outerwear',
      'shoes',
      'underwear',
      'socks',
      'accessories',
      'other'
    )
  ),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('high', 'medium', 'low')),
  estimated_price_dzd INT CHECK (estimated_price_dzd IS NULL OR estimated_price_dzd >= 0),
  notes TEXT,
  is_purchased BOOLEAN NOT NULL DEFAULT FALSE,
  purchased_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.processed_telegram_updates (
  update_id BIGINT PRIMARY KEY,
  chat_id BIGINT,
  action_key TEXT,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.reminder_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reminder_type TEXT NOT NULL,
  reminder_key TEXT NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT reminder_logs_unique_per_key UNIQUE (user_id, reminder_type, reminder_key)
);

CREATE TABLE IF NOT EXISTS public.activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  clothing_id UUID REFERENCES public.clothes(id) ON DELETE SET NULL,
  action_type TEXT NOT NULL CHECK (
    action_type IN (
      'wear',
      'remove',
      'status_change',
      'location_change',
      'add',
      'update',
      'delete',
      'laundry',
      'travel',
      'outfit_wear',
      'settings_change'
    )
  ),
  source TEXT NOT NULL DEFAULT 'web' CHECK (source IN ('web', 'telegram', 'system')),
  summary TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 2. Performance Indexes
-- -----------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_clothes_user_id ON public.clothes (user_id);
CREATE INDEX IF NOT EXISTS idx_clothes_user_status ON public.clothes (user_id, status);
CREATE INDEX IF NOT EXISTS idx_clothes_user_location ON public.clothes (user_id, location);
CREATE INDEX IF NOT EXISTS idx_clothes_user_type ON public.clothes (user_id, item_type);
CREATE INDEX IF NOT EXISTS idx_clothes_user_category ON public.clothes (user_id, category);
CREATE INDEX IF NOT EXISTS idx_clothes_categories_gin ON public.clothes USING GIN (categories);
CREATE INDEX IF NOT EXISTS idx_clothes_user_favorite ON public.clothes (user_id, is_favorite) WHERE is_favorite = TRUE;

CREATE INDEX IF NOT EXISTS idx_outfits_user_id ON public.outfits (user_id);
CREATE INDEX IF NOT EXISTS idx_outfits_user_occasion ON public.outfits (user_id, occasion);
CREATE INDEX IF NOT EXISTS idx_outfit_items_clothing_id ON public.outfit_items (clothing_id);

CREATE INDEX IF NOT EXISTS idx_wear_history_user_worn ON public.wear_history (user_id, worn_at DESC);
CREATE INDEX IF NOT EXISTS idx_wear_history_clothing_worn ON public.wear_history (clothing_id, worn_at DESC);
CREATE INDEX IF NOT EXISTS idx_wear_history_open ON public.wear_history (user_id, clothing_id) WHERE removed_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_wear_history_idempotency
  ON public.wear_history (user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_laundry_batches_user_created ON public.laundry_batches (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_laundry_batches_user_status ON public.laundry_batches (user_id, status);
CREATE INDEX IF NOT EXISTS idx_laundry_batch_items_clothing ON public.laundry_batch_items (clothing_id);
CREATE INDEX IF NOT EXISTS idx_laundry_batch_items_state ON public.laundry_batch_items (batch_id, item_state);

CREATE INDEX IF NOT EXISTS idx_travel_sessions_user_created ON public.travel_sessions (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_travel_sessions_user_status ON public.travel_sessions (user_id, status);
CREATE INDEX IF NOT EXISTS idx_travel_items_clothing ON public.travel_items (clothing_id);
CREATE INDEX IF NOT EXISTS idx_travel_items_packed ON public.travel_items (travel_id, is_packed);

CREATE INDEX IF NOT EXISTS idx_bot_sessions_user_id ON public.bot_sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_bot_sessions_expires_at ON public.bot_sessions (expires_at) WHERE expires_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_shopping_list_user_state ON public.shopping_list (user_id, is_purchased, priority);

CREATE INDEX IF NOT EXISTS idx_processed_telegram_updates_processed_at ON public.processed_telegram_updates (processed_at DESC);
CREATE INDEX IF NOT EXISTS idx_reminder_logs_user_sent ON public.reminder_logs (user_id, sent_at DESC);

CREATE INDEX IF NOT EXISTS idx_activity_logs_user_created ON public.activity_logs (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_clothing ON public.activity_logs (clothing_id) WHERE clothing_id IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 3. Trigger Functions & Triggers
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_clothes_updated_at ON public.clothes;
CREATE TRIGGER trg_clothes_updated_at
  BEFORE UPDATE ON public.clothes
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_user_settings_updated_at ON public.user_settings;
CREATE TRIGGER trg_user_settings_updated_at
  BEFORE UPDATE ON public.user_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_shopping_list_updated_at ON public.shopping_list;
CREATE TRIGGER trg_shopping_list_updated_at
  BEFORE UPDATE ON public.shopping_list
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_bot_sessions_updated_at ON public.bot_sessions;
CREATE TRIGGER trg_bot_sessions_updated_at
  BEFORE UPDATE ON public.bot_sessions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.user_settings (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Idempotent backfill for any pre-existing auth.users rows
INSERT INTO public.user_settings (user_id)
SELECT id FROM auth.users
ON CONFLICT (user_id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 4. Row Level Security (RLS) on EVERY Table
-- -----------------------------------------------------------------------------

ALTER TABLE public.clothes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outfits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outfit_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wear_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.laundry_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.laundry_batch_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.travel_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.travel_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bot_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shopping_list ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.processed_telegram_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reminder_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- clothes
DROP POLICY IF EXISTS clothes_owner_all ON public.clothes;
CREATE POLICY clothes_owner_all ON public.clothes
  FOR ALL
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- outfits
DROP POLICY IF EXISTS outfits_owner_all ON public.outfits;
CREATE POLICY outfits_owner_all ON public.outfits
  FOR ALL
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- outfit_items (must own parent outfit AND clothing item)
DROP POLICY IF EXISTS outfit_items_owner_select ON public.outfit_items;
CREATE POLICY outfit_items_owner_select ON public.outfit_items
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.outfits o
      WHERE o.id = outfit_id AND o.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS outfit_items_owner_insert ON public.outfit_items;
CREATE POLICY outfit_items_owner_insert ON public.outfit_items
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.outfits o
      WHERE o.id = outfit_id AND o.user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.clothes c
      WHERE c.id = clothing_id AND c.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS outfit_items_owner_update ON public.outfit_items;
CREATE POLICY outfit_items_owner_update ON public.outfit_items
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.outfits o
      WHERE o.id = outfit_id AND o.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.outfits o
      WHERE o.id = outfit_id AND o.user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.clothes c
      WHERE c.id = clothing_id AND c.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS outfit_items_owner_delete ON public.outfit_items;
CREATE POLICY outfit_items_owner_delete ON public.outfit_items
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.outfits o
      WHERE o.id = outfit_id AND o.user_id = auth.uid()
    )
  );

-- wear_history
DROP POLICY IF EXISTS wear_history_owner_all ON public.wear_history;
CREATE POLICY wear_history_owner_all ON public.wear_history
  FOR ALL
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- laundry_batches
DROP POLICY IF EXISTS laundry_batches_owner_all ON public.laundry_batches;
CREATE POLICY laundry_batches_owner_all ON public.laundry_batches
  FOR ALL
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- laundry_batch_items
DROP POLICY IF EXISTS laundry_batch_items_owner_select ON public.laundry_batch_items;
CREATE POLICY laundry_batch_items_owner_select ON public.laundry_batch_items
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.laundry_batches b
      WHERE b.id = batch_id AND b.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS laundry_batch_items_owner_insert ON public.laundry_batch_items;
CREATE POLICY laundry_batch_items_owner_insert ON public.laundry_batch_items
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.laundry_batches b
      WHERE b.id = batch_id AND b.user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.clothes c
      WHERE c.id = clothing_id AND c.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS laundry_batch_items_owner_update ON public.laundry_batch_items;
CREATE POLICY laundry_batch_items_owner_update ON public.laundry_batch_items
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.laundry_batches b
      WHERE b.id = batch_id AND b.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.laundry_batches b
      WHERE b.id = batch_id AND b.user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.clothes c
      WHERE c.id = clothing_id AND c.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS laundry_batch_items_owner_delete ON public.laundry_batch_items;
CREATE POLICY laundry_batch_items_owner_delete ON public.laundry_batch_items
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.laundry_batches b
      WHERE b.id = batch_id AND b.user_id = auth.uid()
    )
  );

-- travel_sessions
DROP POLICY IF EXISTS travel_sessions_owner_all ON public.travel_sessions;
CREATE POLICY travel_sessions_owner_all ON public.travel_sessions
  FOR ALL
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- travel_items
DROP POLICY IF EXISTS travel_items_owner_select ON public.travel_items;
CREATE POLICY travel_items_owner_select ON public.travel_items
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.travel_sessions t
      WHERE t.id = travel_id AND t.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS travel_items_owner_insert ON public.travel_items;
CREATE POLICY travel_items_owner_insert ON public.travel_items
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.travel_sessions t
      WHERE t.id = travel_id AND t.user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.clothes c
      WHERE c.id = clothing_id AND c.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS travel_items_owner_update ON public.travel_items;
CREATE POLICY travel_items_owner_update ON public.travel_items
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.travel_sessions t
      WHERE t.id = travel_id AND t.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.travel_sessions t
      WHERE t.id = travel_id AND t.user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.clothes c
      WHERE c.id = clothing_id AND c.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS travel_items_owner_delete ON public.travel_items;
CREATE POLICY travel_items_owner_delete ON public.travel_items
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.travel_sessions t
      WHERE t.id = travel_id AND t.user_id = auth.uid()
    )
  );

-- user_settings
DROP POLICY IF EXISTS user_settings_owner_all ON public.user_settings;
CREATE POLICY user_settings_owner_all ON public.user_settings
  FOR ALL
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- shopping_list
DROP POLICY IF EXISTS shopping_list_owner_all ON public.shopping_list;
CREATE POLICY shopping_list_owner_all ON public.shopping_list
  FOR ALL
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- activity_logs
DROP POLICY IF EXISTS activity_logs_owner_all ON public.activity_logs;
CREATE POLICY activity_logs_owner_all ON public.activity_logs
  FOR ALL
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- bot_sessions: service_role + owning authenticated user
DROP POLICY IF EXISTS bot_sessions_owner_or_service ON public.bot_sessions;
CREATE POLICY bot_sessions_owner_or_service ON public.bot_sessions
  FOR ALL
  TO authenticated, service_role
  USING (auth.role() = 'service_role' OR (auth.uid() IS NOT NULL AND user_id = auth.uid()))
  WITH CHECK (auth.role() = 'service_role' OR (auth.uid() IS NOT NULL AND user_id = auth.uid()));

-- reminder_logs: owner can view own history, service_role manages writes
DROP POLICY IF EXISTS reminder_logs_owner_select ON public.reminder_logs;
CREATE POLICY reminder_logs_owner_select ON public.reminder_logs
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS reminder_logs_service_all ON public.reminder_logs;
CREATE POLICY reminder_logs_service_all ON public.reminder_logs
  FOR ALL
  TO service_role
  USING (TRUE)
  WITH CHECK (TRUE);

-- processed_telegram_updates: strictly locked to service_role only
DROP POLICY IF EXISTS processed_telegram_updates_service_only ON public.processed_telegram_updates;
CREATE POLICY processed_telegram_updates_service_only ON public.processed_telegram_updates
  FOR ALL
  TO service_role
  USING (TRUE)
  WITH CHECK (TRUE);

REVOKE ALL ON public.processed_telegram_updates FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.processed_telegram_updates TO service_role;

-- =============================================================================
-- Wardrobe OS - Atomic PostgreSQL RPC Functions (Shared by Web & Telegram Bot)
-- Migration: 202611260002_rpc_functions.sql
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Internal Security Helper: _resolve_actor_user_id
-- Uses auth.uid() when authenticated (forbidding mismatch with p_user_id),
-- and permits p_user_id ONLY when auth.role() = 'service_role'.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._resolve_actor_user_id(p_user_id UUID DEFAULT NULL)
RETURNS UUID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT := COALESCE(auth.role(), '');
  v_uid UUID := auth.uid();
BEGIN
  IF v_role = 'service_role' THEN
    IF p_user_id IS NULL THEN
      RAISE EXCEPTION 'p_user_id is required when invoked with service_role'
        USING ERRCODE = '22023';
    END IF;
    RETURN p_user_id;
  END IF;

  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: authentication required'
      USING ERRCODE = '42501';
  END IF;

  IF p_user_id IS NOT NULL AND p_user_id <> v_uid THEN
    RAISE EXCEPTION 'Forbidden: user_id mismatch'
      USING ERRCODE = '42501';
  END IF;

  RETURN v_uid;
END;
$$;

REVOKE ALL ON FUNCTION public._resolve_actor_user_id(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._resolve_actor_user_id(UUID) TO service_role;

-- -----------------------------------------------------------------------------
-- 1. wear_clothing_item
-- Locks row, prevents double increment when already wearing or idempotency key
-- seen, enforces max_wears/dirty warning unless p_force = true, increments
-- wear_count & total_wears, records wear_history & activity_logs.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.wear_clothing_item(
  p_clothing_id UUID,
  p_occasion TEXT DEFAULT NULL,
  p_outfit_id UUID DEFAULT NULL,
  p_force BOOLEAN DEFAULT FALSE,
  p_source TEXT DEFAULT 'web',
  p_idempotency_key TEXT DEFAULT NULL,
  p_user_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := public._resolve_actor_user_id(p_user_id);
  v_source TEXT := COALESCE(NULLIF(trim(p_source), ''), 'web');
  v_idem_key TEXT := NULLIF(trim(p_idempotency_key), '');
  v_item public.clothes%ROWTYPE;
  v_updated public.clothes%ROWTYPE;
  v_existing_wh public.wear_history%ROWTYPE;
  v_history_id UUID;
  v_occasion TEXT;
  v_warning_code TEXT;
  v_warning_msg TEXT;
BEGIN
  IF v_source NOT IN ('web', 'telegram', 'system') THEN
    RAISE EXCEPTION 'Invalid source: %', v_source USING ERRCODE = '22023';
  END IF;

  IF p_occasion IS NOT NULL AND p_occasion NOT IN ('university', 'sport', 'dorm', 'casual', 'sleep', 'formal') THEN
    RAISE EXCEPTION 'Invalid occasion: %', p_occasion USING ERRCODE = '22023';
  END IF;

  IF p_outfit_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.outfits o WHERE o.id = p_outfit_id AND o.user_id = v_user_id
    ) THEN
      RETURN jsonb_build_object(
        'ok', FALSE,
        'success', FALSE,
        'code', 'OUTFIT_NOT_FOUND',
        'message', 'Outfit not found'
      );
    END IF;
  END IF;

  SELECT * INTO v_item
  FROM public.clothes c
  WHERE c.id = p_clothing_id
    AND c.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'success', FALSE,
      'code', 'NOT_FOUND',
      'message', 'Clothing item not found'
    );
  END IF;

  IF v_idem_key IS NOT NULL THEN
    SELECT * INTO v_existing_wh
    FROM public.wear_history wh
    WHERE wh.user_id = v_user_id
      AND wh.idempotency_key = v_idem_key;

    IF FOUND THEN
      RETURN jsonb_build_object(
        'ok', TRUE,
        'success', TRUE,
        'already_processed', TRUE,
        'idempotent_replay', TRUE,
        'already_wearing', (v_item.status = 'wearing'),
        'incremented', FALSE,
        'wear_history_id', v_existing_wh.id,
        'item', to_jsonb(v_item)
      );
    END IF;
  END IF;

  IF v_item.status = 'wearing' THEN
    RETURN jsonb_build_object(
      'ok', TRUE,
      'success', TRUE,
      'already_wearing', TRUE,
      'incremented', FALSE,
      'code', 'ALREADY_WEARING',
      'message', 'Item is already being worn',
      'warning', 'Ù‡Ø°Ù‡ Ø§Ù„Ù‚Ø·Ø¹Ø© Ù…Ø³Ø¬Ù„Ø© ÙƒÙ…Ù„Ø¨ÙˆØ³Ø© Ø­Ø§Ù„ÙŠØ§Ù‹',
      'item', to_jsonb(v_item)
    );
  END IF;

  IF NOT COALESCE(p_force, FALSE) THEN
    IF v_item.status IN ('washing', 'drying') THEN
      v_warning_code := 'ITEM_IN_LAUNDRY';
      v_warning_msg := 'Ù‡Ø°Ù‡ Ø§Ù„Ù‚Ø·Ø¹Ø© Ù‚ÙŠØ¯ Ø§Ù„ØºØ³ÙŠÙ„ Ø£Ùˆ Ø§Ù„ØªØ¬ÙÙŠÙ Ø­Ø§Ù„ÙŠØ§Ù‹';
    ELSIF v_item.status = 'dirty' THEN
      v_warning_code := 'ITEM_DIRTY';
      v_warning_msg := 'Ù‡Ø°Ù‡ Ø§Ù„Ù‚Ø·Ø¹Ø© Ù…ØªØ³Ø®Ø© ÙˆØªØ­ØªØ§Ø¬ Ø¥Ù„Ù‰ ØºØ³ÙŠÙ„';
    ELSIF v_item.location = 'laundry_bag' THEN
      v_warning_code := 'IN_LAUNDRY_BAG';
      v_warning_msg := 'Ù‡Ø°Ù‡ Ø§Ù„Ù‚Ø·Ø¹Ø© Ù…ÙˆØ¬ÙˆØ¯Ø© Ø­Ø§Ù„ÙŠØ§Ù‹ ÙÙŠ Ø­Ù‚ÙŠØ¨Ø© Ø§Ù„ØºØ³ÙŠÙ„';
    ELSIF v_item.wear_count >= v_item.max_wears THEN
      v_warning_code := 'MAX_WEARS_REACHED';
      v_warning_msg := format('ÙˆØµÙ„Øª Ø§Ù„Ù‚Ø·Ø¹Ø© Ù„Ù„Ø­Ø¯ Ø§Ù„Ø£Ù‚ØµÙ‰ Ù„Ù„Ø¨Ø³ (%s/%s)', v_item.wear_count, v_item.max_wears);
    END IF;

    IF v_warning_code IS NOT NULL THEN
      RETURN jsonb_build_object(
        'ok', FALSE,
        'success', FALSE,
        'requires_force', TRUE,
        'requires_confirmation', TRUE,
        'code', v_warning_code,
        'message', v_warning_msg,
        'warning', v_warning_msg,
        'wear_count', v_item.wear_count,
        'max_wears', v_item.max_wears,
        'item', to_jsonb(v_item)
      );
    END IF;
  END IF;

  v_occasion := COALESCE(p_occasion, v_item.category);

  UPDATE public.clothes
  SET status = 'wearing',
      wear_count = wear_count + 1,
      total_wears = total_wears + 1,
      last_worn_at = NOW()
  WHERE id = p_clothing_id
    AND user_id = v_user_id
  RETURNING * INTO v_updated;

  INSERT INTO public.wear_history (
    user_id,
    clothing_id,
    outfit_id,
    occasion,
    worn_at,
    idempotency_key
  )
  VALUES (
    v_user_id,
    p_clothing_id,
    p_outfit_id,
    v_occasion,
    NOW(),
    v_idem_key
  )
  RETURNING id INTO v_history_id;

  INSERT INTO public.activity_logs (
    user_id,
    clothing_id,
    action_type,
    source,
    summary,
    metadata
  )
  VALUES (
    v_user_id,
    p_clothing_id,
    'wear',
    v_source,
    format('ØªÙ… Ù„Ø¨Ø³ %s', v_updated.name),
    jsonb_build_object(
      'occasion', v_occasion,
      'outfit_id', p_outfit_id,
      'wear_count', v_updated.wear_count,
      'max_wears', v_updated.max_wears,
      'forced', COALESCE(p_force, FALSE)
    )
  );

  RETURN jsonb_build_object(
    'ok', TRUE,
    'success', TRUE,
    'already_wearing', FALSE,
    'incremented', TRUE,
    'updated_count', 1,
    'warning_max_wears_reached', (v_updated.wear_count >= v_updated.max_wears),
    'warning', CASE WHEN v_updated.wear_count >= v_updated.max_wears THEN 'ÙˆØµÙ„Øª Ø§Ù„Ù‚Ø·Ø¹Ø© Ù„Ù„Ø­Ø¯ Ø§Ù„Ø£Ù‚ØµÙ‰ Ù„Ù„Ø¨Ø³ â€” ÙŠÙÙ†ØµØ­ Ø¨ØºØ³Ù„Ù‡Ø§ Ø¨Ø¹Ø¯ Ø§Ù„Ø®Ù„Ø¹' ELSE NULL END,
    'wear_history_id', v_history_id,
    'item', to_jsonb(v_updated)
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. wear_outfit
-- Atomic transaction for wearing a full outfit. Checks all items under FOR UPDATE
-- locks before mutating any row. Skips items already wearing without double count.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.wear_outfit(
  p_clothing_ids UUID[],
  p_occasion TEXT DEFAULT NULL,
  p_outfit_id UUID DEFAULT NULL,
  p_force BOOLEAN DEFAULT FALSE,
  p_source TEXT DEFAULT 'web',
  p_user_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := public._resolve_actor_user_id(p_user_id);
  v_source TEXT := COALESCE(NULLIF(trim(p_source), ''), 'web');
  v_ids UUID[];
  v_outfit public.outfits%ROWTYPE;
  v_item public.clothes%ROWTYPE;
  v_updated public.clothes%ROWTYPE;
  v_found_count INT := 0;
  v_warnings JSONB := '[]'::jsonb;
  v_worn_items JSONB := '[]'::jsonb;
  v_skipped_ids UUID[] := ARRAY[]::UUID[];
  v_occasion TEXT;
  v_warn_reason TEXT;
BEGIN
  IF v_source NOT IN ('web', 'telegram', 'system') THEN
    RAISE EXCEPTION 'Invalid source: %', v_source USING ERRCODE = '22023';
  END IF;

  IF p_occasion IS NOT NULL AND p_occasion NOT IN ('university', 'sport', 'dorm', 'casual', 'sleep', 'formal') THEN
    RAISE EXCEPTION 'Invalid occasion: %', p_occasion USING ERRCODE = '22023';
  END IF;

  IF p_outfit_id IS NOT NULL THEN
    SELECT * INTO v_outfit
    FROM public.outfits o
    WHERE o.id = p_outfit_id AND o.user_id = v_user_id;

    IF NOT FOUND THEN
      RETURN jsonb_build_object(
        'ok', FALSE,
        'success', FALSE,
        'code', 'OUTFIT_NOT_FOUND',
        'message', 'Outfit not found'
      );
    END IF;
  END IF;

  SELECT ARRAY(
    SELECT DISTINCT x
    FROM unnest(COALESCE(p_clothing_ids, ARRAY[]::UUID[])) AS x
    WHERE x IS NOT NULL
  ) INTO v_ids;

  IF coalesce(array_length(v_ids, 1), 0) = 0 AND p_outfit_id IS NOT NULL THEN
    SELECT ARRAY(
      SELECT DISTINCT oi.clothing_id
      FROM public.outfit_items oi
      WHERE oi.outfit_id = p_outfit_id
    ) INTO v_ids;
  END IF;

  IF coalesce(array_length(v_ids, 1), 0) = 0 THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'success', FALSE,
      'code', 'EMPTY_OUTFIT',
      'message', 'No clothing items specified'
    );
  END IF;

  FOR v_item IN
    SELECT c.*
    FROM public.clothes c
    WHERE c.user_id = v_user_id
      AND c.id = ANY(v_ids)
    ORDER BY c.id
    FOR UPDATE
  LOOP
    v_found_count := v_found_count + 1;

    IF NOT COALESCE(p_force, FALSE) AND v_item.status <> 'wearing' THEN
      v_warn_reason := NULL;
      IF v_item.status IN ('washing', 'drying') THEN
        v_warn_reason := 'ITEM_IN_LAUNDRY';
      ELSIF v_item.status = 'dirty' THEN
        v_warn_reason := 'ITEM_DIRTY';
      ELSIF v_item.location = 'laundry_bag' THEN
        v_warn_reason := 'IN_LAUNDRY_BAG';
      ELSIF v_item.wear_count >= v_item.max_wears THEN
        v_warn_reason := 'MAX_WEARS_REACHED';
      END IF;

      IF v_warn_reason IS NOT NULL THEN
        v_warnings := v_warnings || jsonb_build_array(
          jsonb_build_object(
            'id', v_item.id,
            'name', v_item.name,
            'reason', v_warn_reason,
            'status', v_item.status,
            'location', v_item.location,
            'wear_count', v_item.wear_count,
            'max_wears', v_item.max_wears
          )
        );
      END IF;
    END IF;
  END LOOP;

  IF v_found_count <> array_length(v_ids, 1) THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'success', FALSE,
      'code', 'ITEMS_NOT_FOUND',
      'message', 'One or more clothing items were not found'
    );
  END IF;

  IF jsonb_array_length(v_warnings) > 0 THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'success', FALSE,
      'requires_force', TRUE,
      'requires_confirmation', TRUE,
      'code', 'OUTFIT_CONFIRMATION_REQUIRED',
      'message', 'One or more outfit items require confirmation',
      'warning', format('ØªÙˆØ¬Ø¯ %s Ù‚Ø·Ø¹Ø© ØªØ­ØªØ§Ø¬ ØªØ£ÙƒÙŠØ¯ Ù‚Ø¨Ù„ Ø§Ù„Ù„Ø¨Ø³', jsonb_array_length(v_warnings)),
      'warning_items', v_warnings
    );
  END IF;

  FOR v_item IN
    SELECT c.*
    FROM public.clothes c
    WHERE c.user_id = v_user_id
      AND c.id = ANY(v_ids)
    ORDER BY c.id
  LOOP
    IF v_item.status = 'wearing' THEN
      v_skipped_ids := array_append(v_skipped_ids, v_item.id);
    ELSE
      v_occasion := COALESCE(p_occasion, v_outfit.occasion, v_item.category);

      UPDATE public.clothes
      SET status = 'wearing',
          wear_count = wear_count + 1,
          total_wears = total_wears + 1,
          last_worn_at = NOW()
      WHERE id = v_item.id
        AND user_id = v_user_id
      RETURNING * INTO v_updated;

      INSERT INTO public.wear_history (
        user_id,
        clothing_id,
        outfit_id,
        occasion,
        worn_at
      )
      VALUES (
        v_user_id,
        v_item.id,
        p_outfit_id,
        v_occasion,
        NOW()
      );

      v_worn_items := v_worn_items || jsonb_build_array(to_jsonb(v_updated));
    END IF;
  END LOOP;

  INSERT INTO public.activity_logs (
    user_id,
    clothing_id,
    action_type,
    source,
    summary,
    metadata
  )
  VALUES (
    v_user_id,
    NULL,
    'outfit_wear',
    v_source,
    CASE
      WHEN v_outfit.id IS NOT NULL THEN format('ØªÙ… Ù„Ø¨Ø³ Ø§Ù„Ø·Ù‚Ù…: %s (%s Ù‚Ø·Ø¹Ø©)', v_outfit.name, jsonb_array_length(v_worn_items))
      ELSE format('ØªÙ… Ù„Ø¨Ø³ Ø·Ù‚Ù… Ù…ÙƒÙˆÙ† Ù…Ù† %s Ù‚Ø·Ø¹Ø©', jsonb_array_length(v_worn_items))
    END,
    jsonb_build_object(
      'outfit_id', p_outfit_id,
      'occasion', COALESCE(p_occasion, v_outfit.occasion),
      'worn_count', jsonb_array_length(v_worn_items),
      'skipped_ids', to_jsonb(v_skipped_ids),
      'clothing_ids', to_jsonb(v_ids),
      'forced', COALESCE(p_force, FALSE)
    )
  );

  RETURN jsonb_build_object(
    'ok', TRUE,
    'success', TRUE,
    'worn_count', jsonb_array_length(v_worn_items),
    'updated_count', jsonb_array_length(v_worn_items),
    'skipped_already_wearing_count', COALESCE(array_length(v_skipped_ids, 1), 0),
    'skipped_ids', to_jsonb(v_skipped_ids),
    'items', v_worn_items
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. remove_worn_item
-- Supports 'clean' or 'dirty'. Keeps wear_count unchanged, notes when
-- wear_count >= max_wears on 'clean', and closes open wear_history row(s).
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.remove_worn_item(
  p_clothing_id UUID,
  p_final_status TEXT,
  p_notes TEXT DEFAULT NULL,
  p_source TEXT DEFAULT 'web',
  p_user_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := public._resolve_actor_user_id(p_user_id);
  v_source TEXT := COALESCE(NULLIF(trim(p_source), ''), 'web');
  v_notes TEXT := NULLIF(trim(p_notes), '');
  v_item public.clothes%ROWTYPE;
  v_updated public.clothes%ROWTYPE;
  v_has_open_history BOOLEAN := FALSE;
  v_reached_max_wears BOOLEAN := FALSE;
  v_notice TEXT := NULL;
BEGIN
  IF p_final_status NOT IN ('clean', 'dirty') THEN
    RAISE EXCEPTION 'Invalid final_status (must be clean or dirty): %', p_final_status
      USING ERRCODE = '22023';
  END IF;

  IF v_source NOT IN ('web', 'telegram', 'system') THEN
    RAISE EXCEPTION 'Invalid source: %', v_source USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_item
  FROM public.clothes c
  WHERE c.id = p_clothing_id
    AND c.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'success', FALSE,
      'code', 'NOT_FOUND',
      'message', 'Clothing item not found'
    );
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.wear_history wh
    WHERE wh.user_id = v_user_id
      AND wh.clothing_id = p_clothing_id
      AND wh.removed_at IS NULL
  ) INTO v_has_open_history;

  IF v_item.status = p_final_status AND NOT v_has_open_history THEN
    RETURN jsonb_build_object(
      'ok', TRUE,
      'success', TRUE,
      'already_removed', TRUE,
      'updated_count', 0,
      'final_status', v_item.status,
      'reached_max_wears', (v_item.wear_count >= v_item.max_wears),
      'item', to_jsonb(v_item)
    );
  END IF;

  UPDATE public.clothes
  SET status = p_final_status
  WHERE id = p_clothing_id
    AND user_id = v_user_id
  RETURNING * INTO v_updated;

  v_reached_max_wears := (v_updated.wear_count >= v_updated.max_wears);
  IF p_final_status = 'clean' AND v_reached_max_wears THEN
    v_notice := 'ÙˆØµÙ„Øª Ø§Ù„Ù‚Ø·Ø¹Ø© Ù„Ù„Ø­Ø¯ Ø§Ù„Ø£Ù‚ØµÙ‰ Ù„Ù„Ø¨Ø³ â€” ÙŠÙÙ†ØµØ­ Ø¨ØºØ³Ù„Ù‡Ø§ Ù‚Ø±ÙŠØ¨Ø§Ù‹';
  END IF;

  UPDATE public.wear_history
  SET removed_at = NOW(),
      final_status = p_final_status,
      notes = COALESCE(v_notes, notes)
  WHERE user_id = v_user_id
    AND clothing_id = p_clothing_id
    AND removed_at IS NULL;

  INSERT INTO public.activity_logs (
    user_id,
    clothing_id,
    action_type,
    source,
    summary,
    metadata
  )
  VALUES (
    v_user_id,
    p_clothing_id,
    CASE WHEN v_item.status = 'wearing' OR v_has_open_history THEN 'remove' ELSE 'status_change' END,
    v_source,
    format(
      'ØªÙ… Ø®Ù„Ø¹ %s (%s)',
      v_updated.name,
      CASE WHEN p_final_status = 'clean' THEN 'Ù†Ø¸ÙŠÙ' ELSE 'Ù…ØªØ³Ø®' END
    ),
    jsonb_build_object(
      'final_status', p_final_status,
      'wear_count', v_updated.wear_count,
      'max_wears', v_updated.max_wears,
      'reached_max_wears', v_reached_max_wears,
      'notes', v_notes
    )
  );

  RETURN jsonb_build_object(
    'ok', TRUE,
    'success', TRUE,
    'already_removed', FALSE,
    'updated_count', 1,
    'final_status', p_final_status,
    'reached_max_wears', v_reached_max_wears,
    'max_wears_notice', v_notice,
    'warning', v_notice,
    'item', to_jsonb(v_updated)
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. remove_all_worn_items
-- Atomically removes multiple worn items given JSONB array:
-- [{"clothing_id": UUID, "final_status": "clean"|"dirty", "notes": TEXT?}]
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.remove_all_worn_items(
  p_items JSONB,
  p_source TEXT DEFAULT 'web',
  p_user_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := public._resolve_actor_user_id(p_user_id);
  v_source TEXT := COALESCE(NULLIF(trim(p_source), ''), 'web');
  v_rec RECORD;
  v_result JSONB;
  v_results JSONB := '[]'::jsonb;
  v_reached_ids UUID[] := ARRAY[]::UUID[];
  v_removed_count INT := 0;
BEGIN
  IF v_source NOT IN ('web', 'telegram', 'system') THEN
    RAISE EXCEPTION 'Invalid source: %', v_source USING ERRCODE = '22023';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'p_items must be a JSON array' USING ERRCODE = '22023';
  END IF;

  IF jsonb_array_length(p_items) = 0 THEN
    RETURN jsonb_build_object(
      'ok', TRUE,
      'success', TRUE,
      'removed_count', 0,
      'updated_count', 0,
      'items', '[]'::jsonb,
      'reached_max_wears_ids', '[]'::jsonb
    );
  END IF;

  FOR v_rec IN
    SELECT DISTINCT ON (cid)
      cid AS clothing_id,
      fstatus AS final_status,
      n_text AS notes
    FROM (
      SELECT
        COALESCE((elem->>'clothing_id')::UUID, (elem->>'id')::UUID) AS cid,
        COALESCE(NULLIF(trim(elem->>'final_status'), ''), 'clean') AS fstatus,
        NULLIF(trim(elem->>'notes'), '') AS n_text
      FROM jsonb_array_elements(p_items) AS elem
    ) parsed
    WHERE cid IS NOT NULL
    ORDER BY cid
  LOOP
    v_result := public.remove_worn_item(
      v_rec.clothing_id,
      v_rec.final_status,
      v_rec.notes,
      v_source,
      CASE WHEN COALESCE(auth.role(), '') = 'service_role' THEN v_user_id ELSE NULL END
    );

    IF NOT COALESCE((v_result->>'ok')::BOOLEAN, FALSE) THEN
      RAISE EXCEPTION 'Failed removing item %: %', v_rec.clothing_id, COALESCE(v_result->>'message', 'Unknown error');
    END IF;

    v_results := v_results || jsonb_build_array(v_result->'item');
    v_removed_count := v_removed_count + 1;

    IF COALESCE((v_result->>'reached_max_wears')::BOOLEAN, FALSE) THEN
      v_reached_ids := array_append(v_reached_ids, v_rec.clothing_id);
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'success', TRUE,
    'removed_count', v_removed_count,
    'updated_count', v_removed_count,
    'items', v_results,
    'reached_max_wears_ids', to_jsonb(v_reached_ids)
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. create_laundry_batch
-- Creates batch, preserves previous_location, moves ONLY selected items to
-- 'laundry_bag'. Never touches unselected items or permanent home clothes.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_laundry_batch(
  p_clothing_ids UUID[],
  p_notes TEXT DEFAULT NULL,
  p_source TEXT DEFAULT 'web',
  p_user_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := public._resolve_actor_user_id(p_user_id);
  v_source TEXT := COALESCE(NULLIF(trim(p_source), ''), 'web');
  v_ids UUID[];
  v_item public.clothes%ROWTYPE;
  v_found_count INT := 0;
  v_user_loc TEXT := 'dorm';
  v_batch public.laundry_batches%ROWTYPE;
BEGIN
  IF v_source NOT IN ('web', 'telegram', 'system') THEN
    RAISE EXCEPTION 'Invalid source: %', v_source USING ERRCODE = '22023';
  END IF;

  SELECT ARRAY(
    SELECT DISTINCT x
    FROM unnest(COALESCE(p_clothing_ids, ARRAY[]::UUID[])) AS x
    WHERE x IS NOT NULL
  ) INTO v_ids;

  IF coalesce(array_length(v_ids, 1), 0) = 0 THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'success', FALSE,
      'code', 'EMPTY_BATCH',
      'message', 'At least one clothing item must be selected'
    );
  END IF;

  SELECT COALESCE(us.current_location, 'dorm') INTO v_user_loc
  FROM public.user_settings us
  WHERE us.user_id = v_user_id;
  v_user_loc := COALESCE(v_user_loc, 'dorm');

  FOR v_item IN
    SELECT c.*
    FROM public.clothes c
    WHERE c.user_id = v_user_id
      AND c.id = ANY(v_ids)
    ORDER BY c.id
    FOR UPDATE
  LOOP
    v_found_count := v_found_count + 1;

    IF EXISTS (
      SELECT 1
      FROM public.laundry_batch_items lbi
      JOIN public.laundry_batches lb ON lb.id = lbi.batch_id
      WHERE lbi.clothing_id = v_item.id
        AND lb.user_id = v_user_id
        AND lb.status NOT IN ('returned', 'cancelled')
        AND lbi.item_state NOT IN ('kept_at_home', 'returned_to_dorm')
    ) THEN
      RETURN jsonb_build_object(
        'ok', FALSE,
        'success', FALSE,
        'code', 'ITEM_ALREADY_IN_ACTIVE_BATCH',
        'message', format('Item %s is already in an active laundry batch', v_item.name),
        'clothing_id', v_item.id
      );
    END IF;
  END LOOP;

  IF v_found_count <> array_length(v_ids, 1) THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'success', FALSE,
      'code', 'ITEMS_NOT_FOUND',
      'message', 'One or more clothing items were not found'
    );
  END IF;

  INSERT INTO public.laundry_batches (
    user_id,
    status,
    current_location,
    notes
  )
  VALUES (
    v_user_id,
    'in_bag',
    v_user_loc,
    NULLIF(trim(p_notes), '')
  )
  RETURNING * INTO v_batch;

  INSERT INTO public.laundry_batch_items (
    batch_id,
    clothing_id,
    previous_location,
    item_state
  )
  SELECT
    v_batch.id,
    c.id,
    c.location,
    'pending'
  FROM public.clothes c
  WHERE c.user_id = v_user_id
    AND c.id = ANY(v_ids)
  ORDER BY c.id;

  UPDATE public.wear_history
  SET removed_at = NOW(),
      final_status = 'dirty'
  WHERE user_id = v_user_id
    AND clothing_id = ANY(v_ids)
    AND removed_at IS NULL;

  UPDATE public.clothes
  SET location = 'laundry_bag',
      status = CASE WHEN status = 'wearing' THEN 'dirty' ELSE status END
  WHERE user_id = v_user_id
    AND id = ANY(v_ids);

  INSERT INTO public.activity_logs (
    user_id,
    clothing_id,
    action_type,
    source,
    summary,
    metadata
  )
  VALUES (
    v_user_id,
    NULL,
    'laundry',
    v_source,
    format('ØªÙ… Ø¥Ù†Ø´Ø§Ø¡ Ø¯ÙØ¹Ø© ØºØ³ÙŠÙ„ (%s Ù‚Ø·Ø¹Ø©)', v_found_count),
    jsonb_build_object(
      'batch_id', v_batch.id,
      'item_count', v_found_count,
      'clothing_ids', to_jsonb(v_ids),
      'notes', NULLIF(trim(p_notes), '')
    )
  );

  RETURN jsonb_build_object(
    'ok', TRUE,
    'success', TRUE,
    'batch_id', v_batch.id,
    'batch', to_jsonb(v_batch),
    'item_count', v_found_count,
    'updated_count', v_found_count,
    'clothing_ids', to_jsonb(v_ids)
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 6. update_laundry_batch_stage
-- Actions: 'arrived_home', 'start_washing', 'mark_drying', 'finish_washing',
--          'return_to_dorm', 'washed_and_returned'
-- Strictly NEVER modifies items permanently stored at home or unselected items.
-- Resets wear_count = 0, total_washes += 1, last_washed_at = NOW() ONLY on
-- actually washed items (guarding against double wash increment).
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_laundry_batch_stage(
  p_batch_id UUID,
  p_action TEXT,
  p_clothing_ids UUID[] DEFAULT NULL,
  p_source TEXT DEFAULT 'web',
  p_user_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := public._resolve_actor_user_id(p_user_id);
  v_source TEXT := COALESCE(NULLIF(trim(p_source), ''), 'web');
  v_batch public.laundry_batches%ROWTYPE;
  v_updated_batch public.laundry_batches%ROWTYPE;
  v_selected_ids UUID[];
  v_has_filter BOOLEAN := FALSE;
  v_affected_ids UUID[] := ARRAY[]::UUID[];
  v_washed_ids UUID[] := ARRAY[]::UUID[];
  v_remaining_unwashed INT := 0;
  v_remaining_unreturned INT := 0;
  v_new_batch_status TEXT;
  v_new_batch_loc TEXT;
  v_new_washed_at TIMESTAMPTZ;
  v_new_returned_at TIMESTAMPTZ;
BEGIN
  IF v_source NOT IN ('web', 'telegram', 'system') THEN
    RAISE EXCEPTION 'Invalid source: %', v_source USING ERRCODE = '22023';
  END IF;

  IF p_action NOT IN (
    'arrived_home',
    'start_washing',
    'mark_drying',
    'finish_washing',
    'return_to_dorm',
    'washed_and_returned'
  ) THEN
    RAISE EXCEPTION 'Invalid laundry batch action: %', p_action USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_batch
  FROM public.laundry_batches b
  WHERE b.id = p_batch_id
    AND b.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'success', FALSE,
      'code', 'NOT_FOUND',
      'message', 'Laundry batch not found'
    );
  END IF;

  IF v_batch.status = 'cancelled' THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'success', FALSE,
      'code', 'BATCH_CANCELLED',
      'message', 'Cannot update a cancelled laundry batch'
    );
  END IF;

  IF p_clothing_ids IS NOT NULL THEN
    SELECT ARRAY(
      SELECT DISTINCT x
      FROM unnest(p_clothing_ids) AS x
      WHERE x IS NOT NULL
    ) INTO v_selected_ids;

    IF coalesce(array_length(v_selected_ids, 1), 0) = 0 THEN
      RETURN jsonb_build_object(
        'ok', FALSE,
        'success', FALSE,
        'code', 'NO_ITEMS_SELECTED',
        'message', 'p_clothing_ids cannot be empty when specified'
      );
    END IF;
    v_has_filter := TRUE;
  END IF;

  PERFORM 1
  FROM public.laundry_batch_items lbi
  JOIN public.clothes c ON c.id = lbi.clothing_id
  WHERE lbi.batch_id = p_batch_id
    AND c.user_id = v_user_id
    AND (NOT v_has_filter OR lbi.clothing_id = ANY(v_selected_ids))
  ORDER BY lbi.clothing_id
  FOR UPDATE;

  IF p_action = 'arrived_home' THEN
    SELECT ARRAY(
      SELECT lbi.clothing_id
      FROM public.laundry_batch_items lbi
      WHERE lbi.batch_id = p_batch_id
        AND lbi.item_state = 'pending'
        AND (NOT v_has_filter OR lbi.clothing_id = ANY(v_selected_ids))
    ) INTO v_affected_ids;

    IF coalesce(array_length(v_affected_ids, 1), 0) > 0 THEN
      UPDATE public.clothes
      SET location = 'home'
      WHERE user_id = v_user_id
        AND id = ANY(v_affected_ids);
    END IF;

    v_new_batch_status := 'at_home';
    v_new_batch_loc := 'home';

  ELSIF p_action = 'start_washing' THEN
    SELECT ARRAY(
      SELECT lbi.clothing_id
      FROM public.laundry_batch_items lbi
      WHERE lbi.batch_id = p_batch_id
        AND lbi.item_state = 'pending'
        AND (NOT v_has_filter OR lbi.clothing_id = ANY(v_selected_ids))
    ) INTO v_affected_ids;

    IF coalesce(array_length(v_affected_ids, 1), 0) > 0 THEN
      UPDATE public.laundry_batch_items
      SET item_state = 'washing'
      WHERE batch_id = p_batch_id
        AND clothing_id = ANY(v_affected_ids);

      UPDATE public.clothes
      SET status = 'washing',
          location = 'home'
      WHERE user_id = v_user_id
        AND id = ANY(v_affected_ids);
    END IF;

    v_new_batch_status := 'washing';
    v_new_batch_loc := 'home';

  ELSIF p_action = 'mark_drying' THEN
    SELECT ARRAY(
      SELECT lbi.clothing_id
      FROM public.laundry_batch_items lbi
      WHERE lbi.batch_id = p_batch_id
        AND lbi.item_state IN ('pending', 'washing')
        AND (NOT v_has_filter OR lbi.clothing_id = ANY(v_selected_ids))
    ) INTO v_affected_ids;

    IF coalesce(array_length(v_affected_ids, 1), 0) > 0 THEN
      UPDATE public.laundry_batch_items
      SET item_state = 'drying'
      WHERE batch_id = p_batch_id
        AND clothing_id = ANY(v_affected_ids);

      UPDATE public.clothes
      SET status = 'drying',
          location = 'home'
      WHERE user_id = v_user_id
        AND id = ANY(v_affected_ids);
    END IF;

    v_new_batch_status := 'drying';
    v_new_batch_loc := 'home';

  ELSIF p_action = 'finish_washing' THEN
    SELECT ARRAY(
      SELECT lbi.clothing_id
      FROM public.laundry_batch_items lbi
      WHERE lbi.batch_id = p_batch_id
        AND lbi.item_state IN ('pending', 'washing', 'drying')
        AND lbi.washed_at IS NULL
        AND (NOT v_has_filter OR lbi.clothing_id = ANY(v_selected_ids))
    ) INTO v_washed_ids;

    v_affected_ids := v_washed_ids;

    IF coalesce(array_length(v_washed_ids, 1), 0) > 0 THEN
      UPDATE public.laundry_batch_items
      SET item_state = 'washed',
          washed_at = NOW()
      WHERE batch_id = p_batch_id
        AND clothing_id = ANY(v_washed_ids);

      UPDATE public.clothes
      SET status = 'clean',
          location = 'home',
          wear_count = 0,
          total_washes = total_washes + 1,
          last_washed_at = NOW()
      WHERE user_id = v_user_id
        AND id = ANY(v_washed_ids);
    END IF;

    SELECT COUNT(*) INTO v_remaining_unwashed
    FROM public.laundry_batch_items lbi
    WHERE lbi.batch_id = p_batch_id
      AND lbi.item_state IN ('pending', 'washing', 'drying');

    v_new_batch_loc := 'home';
    IF v_remaining_unwashed = 0 THEN
      v_new_batch_status := 'washed';
      v_new_washed_at := COALESCE(v_batch.washed_at, NOW());
    ELSE
      v_new_batch_status := v_batch.status;
    END IF;

  ELSIF p_action = 'return_to_dorm' THEN
    SELECT ARRAY(
      SELECT lbi.clothing_id
      FROM public.laundry_batch_items lbi
      WHERE lbi.batch_id = p_batch_id
        AND lbi.item_state <> 'returned_to_dorm'
        AND (
          (v_has_filter AND lbi.clothing_id = ANY(v_selected_ids))
          OR (
            NOT v_has_filter
            AND lbi.item_state <> 'kept_at_home'
            AND lbi.previous_location <> 'home'
          )
        )
    ) INTO v_affected_ids;

    IF coalesce(array_length(v_affected_ids, 1), 0) > 0 THEN
      UPDATE public.laundry_batch_items
      SET item_state = 'returned_to_dorm',
          returned_at = NOW()
      WHERE batch_id = p_batch_id
        AND clothing_id = ANY(v_affected_ids);

      UPDATE public.clothes
      SET location = 'dorm'
      WHERE user_id = v_user_id
        AND id = ANY(v_affected_ids);
    END IF;

    SELECT COUNT(*) INTO v_remaining_unreturned
    FROM public.laundry_batch_items lbi
    WHERE lbi.batch_id = p_batch_id
      AND lbi.item_state NOT IN ('returned_to_dorm', 'kept_at_home')
      AND lbi.previous_location <> 'home';

    IF v_remaining_unreturned = 0 THEN
      v_new_batch_status := 'returned';
      v_new_batch_loc := 'dorm';
      v_new_returned_at := COALESCE(v_batch.returned_at, NOW());
    ELSE
      v_new_batch_status := v_batch.status;
      v_new_batch_loc := v_batch.current_location;
    END IF;

  ELSIF p_action = 'washed_and_returned' THEN
    SELECT ARRAY(
      SELECT lbi.clothing_id
      FROM public.laundry_batch_items lbi
      WHERE lbi.batch_id = p_batch_id
        AND lbi.item_state <> 'returned_to_dorm'
        AND (
          (v_has_filter AND lbi.clothing_id = ANY(v_selected_ids))
          OR (
            NOT v_has_filter
            AND lbi.item_state <> 'kept_at_home'
            AND lbi.previous_location <> 'home'
          )
        )
    ) INTO v_affected_ids;

    SELECT ARRAY(
      SELECT lbi.clothing_id
      FROM public.laundry_batch_items lbi
      WHERE lbi.batch_id = p_batch_id
        AND lbi.clothing_id = ANY(COALESCE(v_affected_ids, ARRAY[]::UUID[]))
        AND lbi.washed_at IS NULL
        AND lbi.item_state IN ('pending', 'washing', 'drying')
    ) INTO v_washed_ids;

    IF coalesce(array_length(v_washed_ids, 1), 0) > 0 THEN
      UPDATE public.clothes
      SET status = 'clean',
          wear_count = 0,
          total_washes = total_washes + 1,
          last_washed_at = NOW()
      WHERE user_id = v_user_id
        AND id = ANY(v_washed_ids);
    END IF;

    IF coalesce(array_length(v_affected_ids, 1), 0) > 0 THEN
      UPDATE public.laundry_batch_items
      SET item_state = 'returned_to_dorm',
          washed_at = COALESCE(washed_at, NOW()),
          returned_at = NOW()
      WHERE batch_id = p_batch_id
        AND clothing_id = ANY(v_affected_ids);

      UPDATE public.clothes
      SET location = 'dorm'
      WHERE user_id = v_user_id
        AND id = ANY(v_affected_ids);
    END IF;

    SELECT COUNT(*) INTO v_remaining_unreturned
    FROM public.laundry_batch_items lbi
    WHERE lbi.batch_id = p_batch_id
      AND lbi.item_state NOT IN ('returned_to_dorm', 'kept_at_home')
      AND lbi.previous_location <> 'home';

    IF v_remaining_unreturned = 0 THEN
      v_new_batch_status := 'returned';
      v_new_batch_loc := 'dorm';
      v_new_washed_at := COALESCE(v_batch.washed_at, NOW());
      v_new_returned_at := COALESCE(v_batch.returned_at, NOW());
    ELSE
      v_new_batch_status := v_batch.status;
      v_new_batch_loc := v_batch.current_location;
    END IF;
  END IF;

  UPDATE public.laundry_batches
  SET status = COALESCE(v_new_batch_status, status),
      current_location = COALESCE(v_new_batch_loc, current_location),
      washed_at = COALESCE(v_new_washed_at, washed_at),
      returned_at = COALESCE(v_new_returned_at, returned_at)
  WHERE id = p_batch_id
    AND user_id = v_user_id
  RETURNING * INTO v_updated_batch;

  INSERT INTO public.activity_logs (
    user_id,
    clothing_id,
    action_type,
    source,
    summary,
    metadata
  )
  VALUES (
    v_user_id,
    NULL,
    'laundry',
    v_source,
    format('ØªØ­Ø¯ÙŠØ« Ø¯ÙØ¹Ø© Ø§Ù„ØºØ³ÙŠÙ„ (%s): %s Ù‚Ø·Ø¹Ø©', p_action, COALESCE(array_length(v_affected_ids, 1), 0)),
    jsonb_build_object(
      'batch_id', p_batch_id,
      'action', p_action,
      'affected_count', COALESCE(array_length(v_affected_ids, 1), 0),
      'washed_count', COALESCE(array_length(v_washed_ids, 1), 0),
      'affected_ids', to_jsonb(COALESCE(v_affected_ids, ARRAY[]::UUID[])),
      'washed_ids', to_jsonb(COALESCE(v_washed_ids, ARRAY[]::UUID[]))
    )
  );

  RETURN jsonb_build_object(
    'ok', TRUE,
    'success', TRUE,
    'batch_id', p_batch_id,
    'action', p_action,
    'affected_count', COALESCE(array_length(v_affected_ids, 1), 0),
    'updated_count', COALESCE(array_length(v_affected_ids, 1), 0),
    'washed_count', COALESCE(array_length(v_washed_ids, 1), 0),
    'affected_ids', to_jsonb(COALESCE(v_affected_ids, ARRAY[]::UUID[])),
    'washed_ids', to_jsonb(COALESCE(v_washed_ids, ARRAY[]::UUID[])),
    'batch', to_jsonb(v_updated_batch)
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 7. create_travel_session
-- Creates travel session between 'dorm' and 'home' (must differ).
-- p_items JSONB: [{"clothing_id": UUID, "item_role": ..., "is_packed": bool}]
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_travel_session(
  p_origin TEXT,
  p_destination TEXT,
  p_planned_date DATE DEFAULT NULL,
  p_duration_days INTEGER DEFAULT NULL,
  p_items JSONB DEFAULT '[]'::jsonb,
  p_notes TEXT DEFAULT NULL,
  p_source TEXT DEFAULT 'web',
  p_user_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := public._resolve_actor_user_id(p_user_id);
  v_source TEXT := COALESCE(NULLIF(trim(p_source), ''), 'web');
  v_session public.travel_sessions%ROWTYPE;
  v_item_ids UUID[];
  v_found_count INT := 0;
  v_item_count INT := 0;
  v_packed_ids UUID[] := ARRAY[]::UUID[];
  v_packable_count INT := 0;
  v_packed_count INT := 0;
  v_rec RECORD;
BEGIN
  IF v_source NOT IN ('web', 'telegram', 'system') THEN
    RAISE EXCEPTION 'Invalid source: %', v_source USING ERRCODE = '22023';
  END IF;

  IF p_origin NOT IN ('dorm', 'home') OR p_destination NOT IN ('dorm', 'home') THEN
    RAISE EXCEPTION 'origin and destination must be dorm or home' USING ERRCODE = '22023';
  END IF;

  IF p_origin = p_destination THEN
    RAISE EXCEPTION 'origin and destination must be different' USING ERRCODE = '22023';
  END IF;

  IF p_duration_days IS NOT NULL AND p_duration_days < 1 THEN
    RAISE EXCEPTION 'duration_days must be >= 1' USING ERRCODE = '22023';
  END IF;

  IF p_items IS NOT NULL AND jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'p_items must be a JSON array' USING ERRCODE = '22023';
  END IF;

  IF p_items IS NOT NULL AND jsonb_array_length(p_items) > 0 THEN
    SELECT ARRAY(
      SELECT DISTINCT COALESCE((elem->>'clothing_id')::UUID, (elem->>'id')::UUID)
      FROM jsonb_array_elements(p_items) AS elem
      WHERE COALESCE((elem->>'clothing_id')::UUID, (elem->>'id')::UUID) IS NOT NULL
    ) INTO v_item_ids;

    IF coalesce(array_length(v_item_ids, 1), 0) > 0 THEN
      PERFORM 1
      FROM public.clothes c
      WHERE c.user_id = v_user_id
        AND c.id = ANY(v_item_ids)
      ORDER BY c.id
      FOR UPDATE;

      SELECT COUNT(*) INTO v_found_count
      FROM public.clothes c
      WHERE c.user_id = v_user_id
        AND c.id = ANY(v_item_ids);

      IF v_found_count <> array_length(v_item_ids, 1) THEN
        RETURN jsonb_build_object(
          'ok', FALSE,
          'success', FALSE,
          'code', 'ITEMS_NOT_FOUND',
          'message', 'One or more clothing items were not found'
        );
      END IF;
    END IF;
  END IF;

  INSERT INTO public.travel_sessions (
    user_id,
    origin,
    destination,
    status,
    planned_date,
    duration_days,
    notes
  )
  VALUES (
    v_user_id,
    p_origin,
    p_destination,
    'planning',
    p_planned_date,
    p_duration_days,
    NULLIF(trim(p_notes), '')
  )
  RETURNING * INTO v_session;

  IF coalesce(array_length(v_item_ids, 1), 0) > 0 THEN
    FOR v_rec IN
      SELECT DISTINCT ON (cid)
        cid AS clothing_id,
        role AS item_role,
        packed AS is_packed
      FROM (
        SELECT
          COALESCE((elem->>'clothing_id')::UUID, (elem->>'id')::UUID) AS cid,
          COALESCE(NULLIF(trim(elem->>'item_role'), ''), 'clean_carry') AS role,
          COALESCE((elem->>'is_packed')::BOOLEAN, FALSE) AS packed
        FROM jsonb_array_elements(p_items) AS elem
      ) parsed
      WHERE cid IS NOT NULL
      ORDER BY cid
    LOOP
      IF v_rec.item_role NOT IN ('dirty_laundry', 'clean_carry', 'keep_at_origin') THEN
        RAISE EXCEPTION 'Invalid item_role: %', v_rec.item_role USING ERRCODE = '22023';
      END IF;

      INSERT INTO public.travel_items (
        travel_id,
        clothing_id,
        is_packed,
        previous_location,
        item_role
      )
      SELECT
        v_session.id,
        c.id,
        CASE WHEN v_rec.item_role = 'keep_at_origin' THEN FALSE ELSE v_rec.is_packed END,
        c.location,
        v_rec.item_role
      FROM public.clothes c
      WHERE c.id = v_rec.clothing_id
        AND c.user_id = v_user_id;

      v_item_count := v_item_count + 1;

      IF v_rec.item_role <> 'keep_at_origin' THEN
        v_packable_count := v_packable_count + 1;
        IF v_rec.is_packed THEN
          v_packed_count := v_packed_count + 1;
          v_packed_ids := array_append(v_packed_ids, v_rec.clothing_id);
        END IF;
      END IF;
    END LOOP;

    IF coalesce(array_length(v_packed_ids, 1), 0) > 0 THEN
      UPDATE public.clothes
      SET location = 'travel_bag'
      WHERE user_id = v_user_id
        AND id = ANY(v_packed_ids);
    END IF;

    IF v_packable_count > 0 AND v_packed_count = v_packable_count THEN
      UPDATE public.travel_sessions
      SET status = 'packed'
      WHERE id = v_session.id
      RETURNING * INTO v_session;
    END IF;
  END IF;

  INSERT INTO public.activity_logs (
    user_id,
    clothing_id,
    action_type,
    source,
    summary,
    metadata
  )
  VALUES (
    v_user_id,
    NULL,
    'travel',
    v_source,
    format('ØªÙ… Ø¥Ù†Ø´Ø§Ø¡ Ø±Ø­Ù„Ø© Ù…Ù† %s Ø¥Ù„Ù‰ %s (%s Ù‚Ø·Ø¹Ø©)', p_origin, p_destination, v_item_count),
    jsonb_build_object(
      'travel_id', v_session.id,
      'origin', p_origin,
      'destination', p_destination,
      'item_count', v_item_count,
      'planned_date', p_planned_date,
      'duration_days', p_duration_days
    )
  );

  RETURN jsonb_build_object(
    'ok', TRUE,
    'success', TRUE,
    'travel_id', v_session.id,
    'travel_session', to_jsonb(v_session),
    'item_count', v_item_count,
    'updated_count', v_item_count
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 8. toggle_travel_item_packed
-- Moves packed item to 'travel_bag' or restores previous_location when unpacked.
-- Does NOT change final origin/home/dorm until confirm_travel_arrival!
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.toggle_travel_item_packed(
  p_travel_id UUID,
  p_clothing_id UUID,
  p_is_packed BOOLEAN,
  p_source TEXT DEFAULT 'web',
  p_user_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := public._resolve_actor_user_id(p_user_id);
  v_source TEXT := COALESCE(NULLIF(trim(p_source), ''), 'web');
  v_session public.travel_sessions%ROWTYPE;
  v_titem public.travel_items%ROWTYPE;
  v_updated_cloth public.clothes%ROWTYPE;
  v_unpacked_remaining INT := 0;
  v_packable_total INT := 0;
  v_new_status TEXT;
BEGIN
  IF v_source NOT IN ('web', 'telegram', 'system') THEN
    RAISE EXCEPTION 'Invalid source: %', v_source USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_session
  FROM public.travel_sessions ts
  WHERE ts.id = p_travel_id
    AND ts.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'success', FALSE,
      'code', 'NOT_FOUND',
      'message', 'Travel session not found'
    );
  END IF;

  IF v_session.status IN ('arrived', 'cancelled') THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'success', FALSE,
      'code', 'SESSION_CLOSED',
      'message', 'Cannot modify items in a completed or cancelled travel session'
    );
  END IF;

  SELECT * INTO v_titem
  FROM public.travel_items ti
  WHERE ti.travel_id = p_travel_id
    AND ti.clothing_id = p_clothing_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'success', FALSE,
      'code', 'ITEM_NOT_FOUND',
      'message', 'Travel item not found in this session'
    );
  END IF;

  PERFORM 1
  FROM public.clothes c
  WHERE c.id = p_clothing_id
    AND c.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'success', FALSE,
      'code', 'CLOTHING_NOT_FOUND',
      'message', 'Clothing item not found'
    );
  END IF;

  IF v_titem.item_role = 'keep_at_origin' AND p_is_packed THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'success', FALSE,
      'code', 'KEEP_AT_ORIGIN',
      'message', 'Items marked keep_at_origin cannot be packed into travel bag'
    );
  END IF;

  UPDATE public.travel_items
  SET is_packed = p_is_packed
  WHERE travel_id = p_travel_id
    AND clothing_id = p_clothing_id;

  UPDATE public.clothes
  SET location = CASE
    WHEN p_is_packed THEN 'travel_bag'
    ELSE v_titem.previous_location
  END
  WHERE id = p_clothing_id
    AND user_id = v_user_id
  RETURNING * INTO v_updated_cloth;

  SELECT
    COUNT(*) FILTER (WHERE item_role <> 'keep_at_origin'),
    COUNT(*) FILTER (WHERE item_role <> 'keep_at_origin' AND NOT is_packed)
  INTO v_packable_total, v_unpacked_remaining
  FROM public.travel_items
  WHERE travel_id = p_travel_id;

  v_new_status := CASE
    WHEN v_packable_total > 0 AND v_unpacked_remaining = 0 THEN 'packed'
    ELSE 'planning'
  END;

  UPDATE public.travel_sessions
  SET status = v_new_status
  WHERE id = p_travel_id
    AND user_id = v_user_id;

  INSERT INTO public.activity_logs (
    user_id,
    clothing_id,
    action_type,
    source,
    summary,
    metadata
  )
  VALUES (
    v_user_id,
    p_clothing_id,
    'travel',
    v_source,
    CASE
      WHEN p_is_packed THEN format('ØªÙ… ÙˆØ¶Ø¹ %s ÙÙŠ Ø­Ù‚ÙŠØ¨Ø© Ø§Ù„Ø³ÙØ±', v_updated_cloth.name)
      ELSE format('ØªÙ… Ø¥Ø®Ø±Ø§Ø¬ %s Ù…Ù† Ø­Ù‚ÙŠØ¨Ø© Ø§Ù„Ø³ÙØ±', v_updated_cloth.name)
    END,
    jsonb_build_object(
      'travel_id', p_travel_id,
      'is_packed', p_is_packed,
      'new_location', v_updated_cloth.location,
      'travel_status', v_new_status
    )
  );

  RETURN jsonb_build_object(
    'ok', TRUE,
    'success', TRUE,
    'travel_id', p_travel_id,
    'is_packed', p_is_packed,
    'travel_status', v_new_status,
    'updated_count', 1,
    'item', to_jsonb(v_updated_cloth)
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 9. confirm_travel_arrival
-- Moves packed items to destination, leaves unpacked/keep_at_origin untouched,
-- updates user_settings.current_location, sets status 'arrived'.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.confirm_travel_arrival(
  p_travel_id UUID,
  p_source TEXT DEFAULT 'web',
  p_user_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := public._resolve_actor_user_id(p_user_id);
  v_source TEXT := COALESCE(NULLIF(trim(p_source), ''), 'web');
  v_session public.travel_sessions%ROWTYPE;
  v_updated_session public.travel_sessions%ROWTYPE;
  v_packed_ids UUID[];
  v_moved_count INT := 0;
BEGIN
  IF v_source NOT IN ('web', 'telegram', 'system') THEN
    RAISE EXCEPTION 'Invalid source: %', v_source USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_session
  FROM public.travel_sessions ts
  WHERE ts.id = p_travel_id
    AND ts.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'success', FALSE,
      'code', 'NOT_FOUND',
      'message', 'Travel session not found'
    );
  END IF;

  IF v_session.status = 'arrived' THEN
    RETURN jsonb_build_object(
      'ok', TRUE,
      'success', TRUE,
      'travel_id', p_travel_id,
      'already_arrived', TRUE,
      'updated_count', 0,
      'travel_session', to_jsonb(v_session)
    );
  END IF;

  IF v_session.status = 'cancelled' THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'success', FALSE,
      'code', 'SESSION_CANCELLED',
      'message', 'Cannot confirm arrival for a cancelled travel session'
    );
  END IF;

  SELECT ARRAY(
    SELECT ti.clothing_id
    FROM public.travel_items ti
    WHERE ti.travel_id = p_travel_id
      AND ti.is_packed = TRUE
      AND ti.item_role <> 'keep_at_origin'
    ORDER BY ti.clothing_id
  ) INTO v_packed_ids;

  IF coalesce(array_length(v_packed_ids, 1), 0) > 0 THEN
    PERFORM 1
    FROM public.clothes c
    WHERE c.user_id = v_user_id
      AND c.id = ANY(v_packed_ids)
    ORDER BY c.id
    FOR UPDATE;

    UPDATE public.clothes
    SET location = v_session.destination
    WHERE user_id = v_user_id
      AND id = ANY(v_packed_ids);

    GET DIAGNOSTICS v_moved_count = ROW_COUNT;
  END IF;

  INSERT INTO public.user_settings (user_id, current_location)
  VALUES (v_user_id, v_session.destination)
  ON CONFLICT (user_id) DO UPDATE
  SET current_location = EXCLUDED.current_location;

  UPDATE public.travel_sessions
  SET status = 'arrived',
      completed_at = NOW()
  WHERE id = p_travel_id
    AND user_id = v_user_id
  RETURNING * INTO v_updated_session;

  INSERT INTO public.activity_logs (
    user_id,
    clothing_id,
    action_type,
    source,
    summary,
    metadata
  )
  VALUES (
    v_user_id,
    NULL,
    'travel',
    v_source,
    format('ØªÙ… ØªØ£ÙƒÙŠØ¯ Ø§Ù„ÙˆØµÙˆÙ„ Ø¥Ù„Ù‰ %s (%s Ù‚Ø·Ø¹Ø©)', v_session.destination, v_moved_count),
    jsonb_build_object(
      'travel_id', p_travel_id,
      'origin', v_session.origin,
      'destination', v_session.destination,
      'moved_count', v_moved_count,
      'moved_ids', to_jsonb(COALESCE(v_packed_ids, ARRAY[]::UUID[]))
    )
  );

  RETURN jsonb_build_object(
    'ok', TRUE,
    'success', TRUE,
    'travel_id', p_travel_id,
    'already_arrived', FALSE,
    'moved_count', v_moved_count,
    'updated_count', v_moved_count,
    'destination', v_session.destination,
    'travel_session', to_jsonb(v_updated_session)
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 10. cancel_travel_session
-- Restores all items in the travel session to their previous_location.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cancel_travel_session(
  p_travel_id UUID,
  p_source TEXT DEFAULT 'web',
  p_user_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := public._resolve_actor_user_id(p_user_id);
  v_source TEXT := COALESCE(NULLIF(trim(p_source), ''), 'web');
  v_session public.travel_sessions%ROWTYPE;
  v_updated_session public.travel_sessions%ROWTYPE;
  v_restored_count INT := 0;
BEGIN
  IF v_source NOT IN ('web', 'telegram', 'system') THEN
    RAISE EXCEPTION 'Invalid source: %', v_source USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_session
  FROM public.travel_sessions ts
  WHERE ts.id = p_travel_id
    AND ts.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'success', FALSE,
      'code', 'NOT_FOUND',
      'message', 'Travel session not found'
    );
  END IF;

  IF v_session.status = 'arrived' THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'success', FALSE,
      'code', 'ALREADY_ARRIVED',
      'message', 'Cannot cancel a travel session that has already arrived'
    );
  END IF;

  IF v_session.status = 'cancelled' THEN
    RETURN jsonb_build_object(
      'ok', TRUE,
      'success', TRUE,
      'travel_id', p_travel_id,
      'already_cancelled', TRUE,
      'updated_count', 0,
      'travel_session', to_jsonb(v_session)
    );
  END IF;

  PERFORM 1
  FROM public.travel_items ti
  JOIN public.clothes c ON c.id = ti.clothing_id
  WHERE ti.travel_id = p_travel_id
    AND c.user_id = v_user_id
  ORDER BY c.id
  FOR UPDATE;

  UPDATE public.clothes c
  SET location = ti.previous_location
  FROM public.travel_items ti
  WHERE ti.travel_id = p_travel_id
    AND ti.clothing_id = c.id
    AND c.user_id = v_user_id;

  GET DIAGNOSTICS v_restored_count = ROW_COUNT;

  UPDATE public.travel_items
  SET is_packed = FALSE
  WHERE travel_id = p_travel_id;

  UPDATE public.travel_sessions
  SET status = 'cancelled',
      completed_at = NOW()
  WHERE id = p_travel_id
    AND user_id = v_user_id
  RETURNING * INTO v_updated_session;

  INSERT INTO public.activity_logs (
    user_id,
    clothing_id,
    action_type,
    source,
    summary,
    metadata
  )
  VALUES (
    v_user_id,
    NULL,
    'travel',
    v_source,
    format('ØªÙ… Ø¥Ù„ØºØ§Ø¡ Ø¬Ù„Ø³Ø© Ø§Ù„Ø³ÙØ± ÙˆØ¥Ø±Ø¬Ø§Ø¹ %s Ù‚Ø·Ø¹Ø© Ù„Ù…ÙˆØ§Ù‚Ø¹Ù‡Ø§', v_restored_count),
    jsonb_build_object(
      'travel_id', p_travel_id,
      'restored_count', v_restored_count
    )
  );

  RETURN jsonb_build_object(
    'ok', TRUE,
    'success', TRUE,
    'travel_id', p_travel_id,
    'already_cancelled', FALSE,
    'restored_count', v_restored_count,
    'updated_count', v_restored_count,
    'travel_session', to_jsonb(v_updated_session)
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 11. get_wardrobe_summary
-- Returns real aggregated wardrobe counts, stock levels, active workflows,
-- currently worn items, top worn items, and user_settings.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_wardrobe_summary(
  p_user_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := public._resolve_actor_user_id(p_user_id);
  v_settings public.user_settings%ROWTYPE;
  v_settings_json JSONB;
  v_current_location TEXT;
  v_threshold INT;
  v_counts RECORD;
  v_by_type JSONB;
  v_clean_by_type JSONB;
  v_low_stock JSONB;
  v_wearing_items JSONB;
  v_top_worn JSONB;
  v_active_batches INT := 0;
  v_active_travels INT := 0;
  v_unpurchased_shopping INT := 0;
  v_outfits_count INT := 0;
BEGIN
  SELECT * INTO v_settings
  FROM public.user_settings us
  WHERE us.user_id = v_user_id;

  IF FOUND THEN
    v_settings_json := to_jsonb(v_settings);
    v_current_location := v_settings.current_location;
    v_threshold := v_settings.low_stock_threshold;
  ELSE
    v_current_location := 'dorm';
    v_threshold := 3;
    v_settings_json := jsonb_build_object(
      'user_id', v_user_id,
      'current_location', 'dorm',
      'university_city', 'Boumerdes',
      'home_city', 'Bou Saada',
      'daily_reminder_enabled', TRUE,
      'daily_reminder_time', '22:00:00',
      'laundry_reminder_enabled', TRUE,
      'low_stock_reminder_enabled', TRUE,
      'low_stock_threshold', 3,
      'travel_reminder_enabled', TRUE,
      'timezone', 'Africa/Algiers',
      'theme', 'system'
    );
  END IF;

  SELECT
    COUNT(*)::INT AS total_items,
    COUNT(*) FILTER (WHERE status = 'clean')::INT AS clean_count,
    COUNT(*) FILTER (WHERE status = 'wearing')::INT AS wearing_count,
    COUNT(*) FILTER (WHERE status = 'dirty')::INT AS dirty_count,
    COUNT(*) FILTER (WHERE status = 'washing')::INT AS washing_count,
    COUNT(*) FILTER (WHERE status = 'drying')::INT AS drying_count,
    COUNT(*) FILTER (WHERE location = 'dorm')::INT AS dorm_count,
    COUNT(*) FILTER (WHERE location = 'home')::INT AS home_count,
    COUNT(*) FILTER (WHERE location = 'laundry_bag')::INT AS laundry_bag_count,
    COUNT(*) FILTER (WHERE location = 'travel_bag')::INT AS travel_bag_count,
    COUNT(*) FILTER (WHERE status = 'clean' AND wear_count >= max_wears)::INT AS needs_wash_soon_count,
    COUNT(*) FILTER (WHERE status = 'clean' AND location = v_current_location)::INT AS clean_at_current_location,
    COUNT(*) FILTER (WHERE status = 'clean' AND location = 'dorm')::INT AS clean_at_dorm,
    COUNT(*) FILTER (WHERE status = 'clean' AND location = 'home')::INT AS clean_at_home,
    COUNT(*) FILTER (WHERE is_favorite = TRUE)::INT AS favorites_count,
    COALESCE(SUM(total_wears), 0)::INT AS total_wears_sum,
    COALESCE(SUM(total_washes), 0)::INT AS total_washes_sum
  INTO v_counts
  FROM public.clothes c
  WHERE c.user_id = v_user_id;

  SELECT
    COALESCE(jsonb_object_agg(t.item_type, t.total_cnt), '{}'::jsonb),
    COALESCE(jsonb_object_agg(t.item_type, t.clean_cnt), '{}'::jsonb)
  INTO v_by_type, v_clean_by_type
  FROM (
    SELECT
      c.item_type,
      COUNT(*)::INT AS total_cnt,
      COUNT(*) FILTER (WHERE c.status = 'clean' AND c.location = v_current_location)::INT AS clean_cnt
    FROM public.clothes c
    WHERE c.user_id = v_user_id
    GROUP BY c.item_type
  ) t;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'item_type', t.item_type,
        'clean_at_dorm', t.clean_dorm_cnt,
        'clean_count', t.clean_cnt,
        'total_count', t.total_cnt,
        'threshold', v_threshold
      )
      ORDER BY t.clean_cnt ASC, t.item_type
    ),
    '[]'::jsonb
  ) INTO v_low_stock
  FROM (
    SELECT
      c.item_type,
      COUNT(*) FILTER (WHERE c.status = 'clean' AND c.location = 'dorm')::INT AS clean_dorm_cnt,
      COUNT(*) FILTER (WHERE c.status = 'clean' AND c.location = v_current_location)::INT AS clean_cnt,
      COUNT(*)::INT AS total_cnt
    FROM public.clothes c
    WHERE c.user_id = v_user_id
    GROUP BY c.item_type
    HAVING COUNT(*) FILTER (WHERE c.status = 'clean' AND c.location = v_current_location) <= v_threshold
  ) t;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', c.id,
        'name', c.name,
        'item_type', c.item_type,
        'category', c.category,
        'color', c.color,
        'location', c.location,
        'wear_count', c.wear_count,
        'max_wears', c.max_wears,
        'last_worn_at', c.last_worn_at,
        'image_path', c.image_path,
        'image_url', c.image_url
      )
      ORDER BY c.last_worn_at DESC NULLS LAST, c.name
    ),
    '[]'::jsonb
  ) INTO v_wearing_items
  FROM public.clothes c
  WHERE c.user_id = v_user_id
    AND c.status = 'wearing';

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', t.id,
        'name', t.name,
        'item_type', t.item_type,
        'total_wears', t.total_wears,
        'total_washes', t.total_washes,
        'color', t.color
      )
    ),
    '[]'::jsonb
  ) INTO v_top_worn
  FROM (
    SELECT c.id, c.name, c.item_type, c.total_wears, c.total_washes, c.color
    FROM public.clothes c
    WHERE c.user_id = v_user_id
    ORDER BY c.total_wears DESC, c.name ASC
    LIMIT 5
  ) t;

  SELECT COUNT(*)::INT INTO v_active_batches
  FROM public.laundry_batches lb
  WHERE lb.user_id = v_user_id
    AND lb.status NOT IN ('returned', 'cancelled');

  SELECT COUNT(*)::INT INTO v_active_travels
  FROM public.travel_sessions ts
  WHERE ts.user_id = v_user_id
    AND ts.status IN ('planning', 'packed');

  SELECT COUNT(*)::INT INTO v_unpurchased_shopping
  FROM public.shopping_list sl
  WHERE sl.user_id = v_user_id
    AND sl.is_purchased = FALSE;

  SELECT COUNT(*)::INT INTO v_outfits_count
  FROM public.outfits o
  WHERE o.user_id = v_user_id;

  RETURN jsonb_build_object(
    'user_id', v_user_id,
    'settings', v_settings_json,
    'total_items', v_counts.total_items,
    'clean_count', v_counts.clean_count,
    'clean_at_dorm', v_counts.clean_at_dorm,
    'clean_at_home', v_counts.clean_at_home,
    'clean_at_current_location', v_counts.clean_at_current_location,
    'wearing_count', v_counts.wearing_count,
    'dirty_count', v_counts.dirty_count,
    'washing_count', v_counts.washing_count,
    'drying_count', v_counts.drying_count,
    'needs_wash_soon_count', v_counts.needs_wash_soon_count,
    'at_dorm_count', v_counts.dorm_count,
    'at_home_count', v_counts.home_count,
    'in_laundry_bag_count', v_counts.laundry_bag_count,
    'in_travel_bag_count', v_counts.travel_bag_count,
    'by_status', jsonb_build_object(
      'clean', v_counts.clean_count,
      'wearing', v_counts.wearing_count,
      'dirty', v_counts.dirty_count,
      'washing', v_counts.washing_count,
      'drying', v_counts.drying_count
    ),
    'by_location', jsonb_build_object(
      'dorm', v_counts.dorm_count,
      'home', v_counts.home_count,
      'laundry_bag', v_counts.laundry_bag_count,
      'travel_bag', v_counts.travel_bag_count
    ),
    'by_type', v_by_type,
    'clean_by_type_at_current_location', v_clean_by_type,
    'low_stock_types', v_low_stock,
    'favorites_count', v_counts.favorites_count,
    'outfits_count', v_outfits_count,
    'active_laundry_batches', v_active_batches,
    'active_laundry_batches_count', v_active_batches,
    'active_travel_sessions', v_active_travels,
    'active_travel_sessions_count', v_active_travels,
    'shopping_pending_count', v_unpurchased_shopping,
    'unpurchased_shopping_count', v_unpurchased_shopping,
    'total_wears_sum', v_counts.total_wears_sum,
    'total_washes_sum', v_counts.total_washes_sum,
    'currently_wearing', v_wearing_items,
    'top_worn_items', v_top_worn
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- Function Execution Grants
-- -----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.wear_clothing_item(UUID, TEXT, UUID, BOOLEAN, TEXT, TEXT, UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.wear_outfit(UUID[], TEXT, UUID, BOOLEAN, TEXT, UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.remove_worn_item(UUID, TEXT, TEXT, TEXT, UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.remove_all_worn_items(JSONB, TEXT, UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_laundry_batch(UUID[], TEXT, TEXT, UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.update_laundry_batch_stage(UUID, TEXT, UUID[], TEXT, UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_travel_session(TEXT, TEXT, DATE, INTEGER, JSONB, TEXT, TEXT, UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.toggle_travel_item_packed(UUID, UUID, BOOLEAN, TEXT, UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.confirm_travel_arrival(UUID, TEXT, UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_travel_session(UUID, TEXT, UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_wardrobe_summary(UUID) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.wear_clothing_item(UUID, TEXT, UUID, BOOLEAN, TEXT, TEXT, UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.wear_outfit(UUID[], TEXT, UUID, BOOLEAN, TEXT, UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.remove_worn_item(UUID, TEXT, TEXT, TEXT, UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.remove_all_worn_items(JSONB, TEXT, UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_laundry_batch(UUID[], TEXT, TEXT, UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_laundry_batch_stage(UUID, TEXT, UUID[], TEXT, UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_travel_session(TEXT, TEXT, DATE, INTEGER, JSONB, TEXT, TEXT, UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.toggle_travel_item_packed(UUID, UUID, BOOLEAN, TEXT, UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.confirm_travel_arrival(UUID, TEXT, UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.cancel_travel_session(UUID, TEXT, UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_wardrobe_summary(UUID) TO authenticated, service_role;

-- =============================================================================
-- Wardrobe OS - Storage Bucket, Storage Policies, Realtime Publication & Cron
-- Migration: 202611260003_storage_and_cron.sql
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Private Storage Bucket: clothes-photos
--    Supports image/jpeg, image/png, image/webp (max 5 MiB)
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'clothes-photos',
  'clothes-photos',
  FALSE,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Storage RLS Policies: ONLY owning authenticated user (<uid>/<file>) & service_role
DROP POLICY IF EXISTS clothes_photos_select_owner ON storage.objects;
CREATE POLICY clothes_photos_select_owner ON storage.objects
  FOR SELECT
  TO authenticated, service_role
  USING (
    bucket_id = 'clothes-photos'
    AND (
      auth.role() = 'service_role'
      OR (
        auth.uid() IS NOT NULL
        AND (storage.foldername(name))[1] = auth.uid()::text
      )
    )
  );

DROP POLICY IF EXISTS clothes_photos_insert_owner ON storage.objects;
CREATE POLICY clothes_photos_insert_owner ON storage.objects
  FOR INSERT
  TO authenticated, service_role
  WITH CHECK (
    bucket_id = 'clothes-photos'
    AND (
      auth.role() = 'service_role'
      OR (
        auth.uid() IS NOT NULL
        AND (storage.foldername(name))[1] = auth.uid()::text
      )
    )
  );

DROP POLICY IF EXISTS clothes_photos_update_owner ON storage.objects;
CREATE POLICY clothes_photos_update_owner ON storage.objects
  FOR UPDATE
  TO authenticated, service_role
  USING (
    bucket_id = 'clothes-photos'
    AND (
      auth.role() = 'service_role'
      OR (
        auth.uid() IS NOT NULL
        AND (storage.foldername(name))[1] = auth.uid()::text
      )
    )
  )
  WITH CHECK (
    bucket_id = 'clothes-photos'
    AND (
      auth.role() = 'service_role'
      OR (
        auth.uid() IS NOT NULL
        AND (storage.foldername(name))[1] = auth.uid()::text
      )
    )
  );

DROP POLICY IF EXISTS clothes_photos_delete_owner ON storage.objects;
CREATE POLICY clothes_photos_delete_owner ON storage.objects
  FOR DELETE
  TO authenticated, service_role
  USING (
    bucket_id = 'clothes-photos'
    AND (
      auth.role() = 'service_role'
      OR (
        auth.uid() IS NOT NULL
        AND (storage.foldername(name))[1] = auth.uid()::text
      )
    )
  );

-- -----------------------------------------------------------------------------
-- 2. Realtime Publication on Key Tables (Idempotent)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_table TEXT;
  v_tables TEXT[] := ARRAY[
    'clothes',
    'laundry_batches',
    'laundry_batch_items',
    'travel_sessions',
    'travel_items',
    'user_settings',
    'activity_logs',
    'shopping_list',
    'outfits',
    'outfit_items'
  ];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH v_table IN ARRAY v_tables
    LOOP
      IF NOT EXISTS (
        SELECT 1
        FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = v_table
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_table);
      END IF;
    END LOOP;
  END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. Housekeeping & Reminder Cron Helpers
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cleanup_bot_and_webhook_state()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted_sessions INT := 0;
  v_deleted_updates INT := 0;
BEGIN
  DELETE FROM public.bot_sessions
  WHERE expires_at IS NOT NULL
    AND expires_at < NOW() - INTERVAL '1 day';
  GET DIAGNOSTICS v_deleted_sessions = ROW_COUNT;

  DELETE FROM public.processed_telegram_updates
  WHERE processed_at < NOW() - INTERVAL '14 days';
  GET DIAGNOSTICS v_deleted_updates = ROW_COUNT;

  RETURN jsonb_build_object(
    'deleted_bot_sessions', v_deleted_sessions,
    'deleted_processed_updates', v_deleted_updates,
    'cleaned_at', NOW()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.cleanup_bot_and_webhook_state() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_bot_and_webhook_state() TO service_role;

-- Helper for service_role to register/update the send-reminders pg_cron job
CREATE OR REPLACE FUNCTION public.configure_wardrobe_reminder_cron(
  p_edge_function_url TEXT,
  p_cron_secret TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_job_id BIGINT;
  v_sql TEXT;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' AND current_user NOT IN ('postgres', 'supabase_admin') THEN
    RAISE EXCEPTION 'Forbidden: service_role required' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron')
     OR NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'net') THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'code', 'EXTENSIONS_UNAVAILABLE',
      'message', 'pg_cron and pg_net extensions must be enabled first'
    );
  END IF;

  PERFORM cron.unschedule(jobid)
  FROM cron.job
  WHERE jobname = 'wardrobe-os-send-reminders';

  v_sql := format(
    $cmd$
    SELECT net.http_post(
      url := %L,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', %L
      ),
      body := jsonb_build_object('trigger', 'pg_cron', 'triggered_at', NOW())
    );
    $cmd$,
    p_edge_function_url,
    p_cron_secret
  );

  SELECT cron.schedule('wardrobe-os-send-reminders', '*/15 * * * *', v_sql) INTO v_job_id;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'job_id', v_job_id,
    'schedule', '*/15 * * * *',
    'url', p_edge_function_url
  );
END;
$$;

REVOKE ALL ON FUNCTION public.configure_wardrobe_reminder_cron(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.configure_wardrobe_reminder_cron(TEXT, TEXT) TO service_role;

-- Attempt optional pg_cron / pg_net registration safely without breaking environments
-- where extensions are disabled or require dashboard activation.
DO $$
DECLARE
  v_vault_url TEXT;
  v_vault_secret TEXT;
BEGIN
  BEGIN
    CREATE EXTENSION IF NOT EXISTS pg_cron;
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'pg_cron extension not enabled automatically: %', SQLERRM;
  END;

  BEGIN
    CREATE EXTENSION IF NOT EXISTS pg_net;
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'pg_net extension not enabled automatically: %', SQLERRM;
  END;

  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron') THEN
    PERFORM cron.unschedule(jobid)
    FROM cron.job
    WHERE jobname = 'wardrobe-os-state-cleanup';

    PERFORM cron.schedule(
      'wardrobe-os-state-cleanup',
      '15 3 * * *',
      'SELECT public.cleanup_bot_and_webhook_state();'
    );

    -- Auto-register send-reminders job if Vault secrets are configured
    IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'vault')
       AND EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'net') THEN
      BEGIN
        EXECUTE $q$
          SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'wardrobe_send_reminders_url' LIMIT 1
        $q$ INTO v_vault_url;

        EXECUTE $q$
          SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'wardrobe_reminder_cron_secret' LIMIT 1
        $q$ INTO v_vault_secret;

        IF v_vault_url IS NOT NULL AND v_vault_secret IS NOT NULL THEN
          PERFORM public.configure_wardrobe_reminder_cron(v_vault_url, v_vault_secret);
        END IF;
      EXCEPTION WHEN OTHERS THEN
        RAISE NOTICE 'Vault lookup skipped: %', SQLERRM;
      END;
    END IF;
  END IF;
END;
$$;
