-- ====================================================================
-- FILE: rukuniyat_v4_migration.sql
-- PURPOSE:
--   1. Adds edit_enabled (default FALSE) so users can edit Name/Address/Photo
--      ONLY when Master Admin explicitly grants edit permission.
--   2. Ensures photo_url & payment columns + unique 1-per-user index exist.
--   3. Allows authenticated users to UPDATE their own row ONLY when
--      edit_enabled = true (or complete payment on pending row via backend).
-- Safe to run multiple times (idempotent).
-- ====================================================================

ALTER TABLE public.rukuniyat_applications
  ADD COLUMN IF NOT EXISTS photo_url TEXT,
  ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS payment_amount NUMERIC NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS payment_ref TEXT,
  ADD COLUMN IF NOT EXISTS edit_enabled BOOLEAN NOT NULL DEFAULT FALSE;

-- One registered user = ONE Rukuniyat registration (dummy rows with user_id IS NULL are excluded)
CREATE UNIQUE INDEX IF NOT EXISTS idx_rukuniyat_unique_user_id
  ON public.rukuniyat_applications (user_id)
  WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_rukuniyat_status
  ON public.rukuniyat_applications (status);

CREATE INDEX IF NOT EXISTS idx_rukuniyat_status_created_at
  ON public.rukuniyat_applications (status, created_at DESC);

-- Allow authenticated user to edit their own row ONLY when Master Admin set edit_enabled = true
DROP POLICY IF EXISTS "Users update own rukuniyat when edit enabled" ON public.rukuniyat_applications;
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

-- Optional safety trigger: enforce max 3 requests per user in public.user_requests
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

NOTIFY pgrst, 'reload schema';
