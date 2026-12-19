-- ====================================================================
-- FILE: rukuniyat_migration.sql (MASTER SINGLE FILE — ALWAYS RUN THIS!)
-- PURPOSE: Complete, idempotent SQL migration for Rukuniyat & User Requests.
--          Safe to run multiple times on BOTH a fresh database AND an
--          existing database with 1,00,000+ dummy rows.
-- ====================================================================

-- 1. Seed default disabled ("Coming Soon") configuration in app_settings
INSERT INTO public.app_settings (id, value)
VALUES (
  'rukuniyat_config',
  '{"enabled": false, "schedule_enabled": false, "start_at": null, "end_at": null, "title": "Buy Rukuniyat", "fee": 100, "note": "Coming Soon"}'::jsonb
)
ON CONFLICT (id) DO NOTHING;

-- 2. Create Rukuniyat applications table (fresh install)
CREATE TABLE IF NOT EXISTS public.rukuniyat_applications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  aadhaar TEXT NOT NULL,
  door_no TEXT NOT NULL,
  area TEXT NOT NULL,
  photo_url TEXT,
  masjid_id UUID REFERENCES public.masjids(id) ON DELETE SET NULL,
  masjid_name TEXT,
  payment_status TEXT NOT NULL DEFAULT 'pending', -- pending | paid
  payment_amount NUMERIC NOT NULL DEFAULT 100,
  payment_ref TEXT,
  paid_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  paid_at TIMESTAMP WITH TIME ZONE,
  edit_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'pending', -- pending | approved | rejected
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. Ensure all columns exist on existing databases (safe upgrades)
ALTER TABLE public.rukuniyat_applications
  ADD COLUMN IF NOT EXISTS photo_url TEXT,
  ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS payment_amount NUMERIC NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS payment_ref TEXT,
  ADD COLUMN IF NOT EXISTS edit_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS masjid_id UUID REFERENCES public.masjids(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS masjid_name TEXT,
  ADD COLUMN IF NOT EXISTS paid_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMP WITH TIME ZONE;

-- 4. Indexes for fast 1,00,000+ row queries, stats, Masjid filtering & 1-per-user rule
CREATE INDEX IF NOT EXISTS idx_rukuniyat_created_at
  ON public.rukuniyat_applications (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_rukuniyat_status
  ON public.rukuniyat_applications (status);

CREATE INDEX IF NOT EXISTS idx_rukuniyat_status_created_at
  ON public.rukuniyat_applications (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_rukuniyat_user_id
  ON public.rukuniyat_applications (user_id);

CREATE INDEX IF NOT EXISTS idx_rukuniyat_masjid_id
  ON public.rukuniyat_applications (masjid_id, created_at DESC);

-- One registered user = ONE Rukuniyat registration (dummy rows with user_id IS NULL are excluded)
CREATE UNIQUE INDEX IF NOT EXISTS idx_rukuniyat_unique_user_id
  ON public.rukuniyat_applications (user_id)
  WHERE user_id IS NOT NULL;

-- 5. Row Level Security (RLS)
ALTER TABLE public.rukuniyat_applications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own rukuniyat, admins read all" ON public.rukuniyat_applications;
DROP POLICY IF EXISTS "Users read own rukuniyat, master admin reads all" ON public.rukuniyat_applications;
DROP POLICY IF EXISTS "Rukuniyat read own, masjid admin own masjid, master admin all" ON public.rukuniyat_applications;
DROP POLICY IF EXISTS "Users insert rukuniyat when enabled" ON public.rukuniyat_applications;
DROP POLICY IF EXISTS "Users update own rukuniyat when edit enabled" ON public.rukuniyat_applications;
DROP POLICY IF EXISTS "Masjid admin marks own masjid paid" ON public.rukuniyat_applications;
DROP POLICY IF EXISTS "Master admin updates rukuniyat" ON public.rukuniyat_applications;
DROP POLICY IF EXISTS "Master admin deletes rukuniyat" ON public.rukuniyat_applications;

-- SELECT: User sees own row, Masjid Admin sees ONLY their assigned Masjid, Master Admin sees all
CREATE POLICY "Rukuniyat read own, masjid admin own masjid, master admin all"
  ON public.rukuniyat_applications
  FOR SELECT
  USING (
    user_id::text = auth.uid()::text
    OR EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id::text = auth.uid()::text
        AND u.role = 'master_admin'
    )
    OR EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id::text = auth.uid()::text
        AND u.role = 'admin'
        AND u.assigned_masjid_id IS NOT NULL
        AND u.assigned_masjid_id = rukuniyat_applications.masjid_id
    )
  );

-- INSERT: Authenticated users can register when Master Admin has enabled Buy Rukuniyat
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

-- UPDATE (User): Allowed ONLY when Master Admin set edit_enabled = true
CREATE POLICY "Users update own rukuniyat when edit enabled"
  ON public.rukuniyat_applications
  FOR UPDATE
  USING (
    user_id::text = auth.uid()::text
    AND COALESCE(edit_enabled, false) = true
  )
  WITH CHECK (
    user_id::text = auth.uid()::text
  );

-- UPDATE (Masjid Admin): Mark offline fee PAID ONLY for their own assigned Masjid
CREATE POLICY "Masjid admin marks own masjid paid"
  ON public.rukuniyat_applications
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id::text = auth.uid()::text
        AND u.role = 'admin'
        AND u.assigned_masjid_id IS NOT NULL
        AND u.assigned_masjid_id = rukuniyat_applications.masjid_id
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id::text = auth.uid()::text
        AND u.role = 'admin'
        AND u.assigned_masjid_id IS NOT NULL
        AND u.assigned_masjid_id = rukuniyat_applications.masjid_id
    )
  );

-- UPDATE (Master Admin): Full update access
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

-- DELETE (Master Admin): Full delete access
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

-- 6. Max 3 submitted requests per user trigger (public.user_requests)
CREATE OR REPLACE FUNCTION public.enforce_max_three_user_requests()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.user_id IS NOT NULL THEN
    IF (SELECT COUNT(*) FROM public.user_requests WHERE user_id = NEW.user_id) >= 3 THEN
      RAISE EXCEPTION 'Maximum limit reached: each user can submit up to 3 requests only.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_max_three_user_requests ON public.user_requests;
CREATE TRIGGER trg_max_three_user_requests
  BEFORE INSERT ON public.user_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_max_three_user_requests();

-- 7. Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
