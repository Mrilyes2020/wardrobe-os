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
      'warning', 'هذه القطعة مسجلة كملبوسة حالياً',
      'item', to_jsonb(v_item)
    );
  END IF;

  IF NOT COALESCE(p_force, FALSE) THEN
    IF v_item.status IN ('washing', 'drying') THEN
      v_warning_code := 'ITEM_IN_LAUNDRY';
      v_warning_msg := 'هذه القطعة قيد الغسيل أو التجفيف حالياً';
    ELSIF v_item.status = 'dirty' THEN
      v_warning_code := 'ITEM_DIRTY';
      v_warning_msg := 'هذه القطعة متسخة وتحتاج إلى غسيل';
    ELSIF v_item.location = 'laundry_bag' THEN
      v_warning_code := 'IN_LAUNDRY_BAG';
      v_warning_msg := 'هذه القطعة موجودة حالياً في حقيبة الغسيل';
    ELSIF v_item.wear_count >= v_item.max_wears THEN
      v_warning_code := 'MAX_WEARS_REACHED';
      v_warning_msg := format('وصلت القطعة للحد الأقصى للبس (%s/%s)', v_item.wear_count, v_item.max_wears);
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
    format('تم لبس %s', v_updated.name),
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
    'warning', CASE WHEN v_updated.wear_count >= v_updated.max_wears THEN 'وصلت القطعة للحد الأقصى للبس — يُنصح بغسلها بعد الخلع' ELSE NULL END,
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
      'warning', format('توجد %s قطعة تحتاج تأكيد قبل اللبس', jsonb_array_length(v_warnings)),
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
      WHEN v_outfit.id IS NOT NULL THEN format('تم لبس الطقم: %s (%s قطعة)', v_outfit.name, jsonb_array_length(v_worn_items))
      ELSE format('تم لبس طقم مكون من %s قطعة', jsonb_array_length(v_worn_items))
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
    v_notice := 'وصلت القطعة للحد الأقصى للبس — يُنصح بغسلها قريباً';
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
      'تم خلع %s (%s)',
      v_updated.name,
      CASE WHEN p_final_status = 'clean' THEN 'نظيف' ELSE 'متسخ' END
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
    format('تم إنشاء دفعة غسيل (%s قطعة)', v_found_count),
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
    format('تحديث دفعة الغسيل (%s): %s قطعة', p_action, COALESCE(array_length(v_affected_ids, 1), 0)),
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
    format('تم إنشاء رحلة من %s إلى %s (%s قطعة)', p_origin, p_destination, v_item_count),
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
      WHEN p_is_packed THEN format('تم وضع %s في حقيبة السفر', v_updated_cloth.name)
      ELSE format('تم إخراج %s من حقيبة السفر', v_updated_cloth.name)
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
    format('تم تأكيد الوصول إلى %s (%s قطعة)', v_session.destination, v_moved_count),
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
    format('تم إلغاء جلسة السفر وإرجاع %s قطعة لمواقعها', v_restored_count),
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
