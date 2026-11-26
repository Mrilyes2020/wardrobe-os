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
