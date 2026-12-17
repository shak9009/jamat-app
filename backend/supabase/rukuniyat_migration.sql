-- ====================================================================
-- FILE: rukuniyat_migration.sql
-- PURPOSE: Adds Buy Rukuniyat (رکنیت خریدنا) applications table and
--          default disabled ("Coming Soon") config in app_settings.
-- Safe to run multiple times (idempotent).
-- ====================================================================

-- 1. Seed default disabled ("Coming Soon") configuration in app_settings
INSERT INTO public.app_settings (id, value)
VALUES (
  'rukuniyat_config',
  '{"enabled": false, "title": "Buy Rukuniyat", "fee": 0, "note": "Coming Soon"}'::jsonb
)
ON CONFLICT (id) DO NOTHING;

-- 2. Create Rukuniyat applications table
CREATE TABLE IF NOT EXISTS public.rukuniyat_applications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  aadhaar TEXT NOT NULL,
  door_no TEXT NOT NULL,
  area TEXT NOT NULL,
  photo_url TEXT,
  payment_status TEXT NOT NULL DEFAULT 'pending',
  payment_amount NUMERIC NOT NULL DEFAULT 0,
  payment_ref TEXT,
  status TEXT NOT NULL DEFAULT 'pending', -- pending, verified, approved, rejected
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rukuniyat_created_at
  ON public.rukuniyat_applications (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_rukuniyat_status
  ON public.rukuniyat_applications (status);

CREATE INDEX IF NOT EXISTS idx_rukuniyat_status_created_at
  ON public.rukuniyat_applications (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_rukuniyat_user_id
  ON public.rukuniyat_applications (user_id);

-- 3. Enable Row Level Security
ALTER TABLE public.rukuniyat_applications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own rukuniyat, admins read all" ON public.rukuniyat_applications;
DROP POLICY IF EXISTS "Users read own rukuniyat, master admin reads all" ON public.rukuniyat_applications;
DROP POLICY IF EXISTS "Users insert rukuniyat when enabled" ON public.rukuniyat_applications;
DROP POLICY IF EXISTS "Master admin updates rukuniyat" ON public.rukuniyat_applications;
DROP POLICY IF EXISTS "Master admin deletes rukuniyat" ON public.rukuniyat_applications;

-- Users can view ONLY their own submissions; ONLY Master Admin can view all
CREATE POLICY "Users read own rukuniyat, master admin reads all"
  ON public.rukuniyat_applications
  FOR SELECT
  USING (
    user_id::text = auth.uid()::text
    OR EXISTS (
      SELECT 1 FROM public.users
      WHERE id::text = auth.uid()::text
        AND role = 'master_admin'
    )
  );

-- Authenticated users can submit only when Master Admin has enabled Buy Rukuniyat
CREATE POLICY "Users insert rukuniyat when enabled"
  ON public.rukuniyat_applications
  FOR INSERT
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND (user_id IS NULL OR user_id::text = auth.uid()::text)
    AND EXISTS (
      SELECT 1 FROM public.app_settings
      WHERE id = 'rukuniyat_config'
        AND COALESCE((value->>'enabled')::boolean, false) = true
    )
  );

-- Only Master Admin can update or delete applications
CREATE POLICY "Master admin updates rukuniyat"
  ON public.rukuniyat_applications
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.users
      WHERE id::text = auth.uid()::text
        AND role = 'master_admin'
    )
  );

CREATE POLICY "Master admin deletes rukuniyat"
  ON public.rukuniyat_applications
  FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.users
      WHERE id::text = auth.uid()::text
        AND role = 'master_admin'
    )
  );

-- Refresh PostgREST schema cache
NOTIFY pgrst, 'reload schema';
