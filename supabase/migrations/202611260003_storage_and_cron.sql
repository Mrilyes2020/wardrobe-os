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
