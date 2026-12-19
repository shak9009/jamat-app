-- ====================================================================
-- FILE: rukuniyat_v3_migration.sql
-- PURPOSE: Enforces ONE Rukuniyat registration per authenticated user account.
-- Safe for existing 1,00,000 dummy rows (where user_id IS NULL).
-- Also ensures photo_url & payment columns exist.
-- ====================================================================

ALTER TABLE public.rukuniyat_applications
  ADD COLUMN IF NOT EXISTS photo_url TEXT,
  ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'paid',
  ADD COLUMN IF NOT EXISTS payment_amount NUMERIC NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS payment_ref TEXT;

-- One registered user = ONE Rukuniyat registration (dummy rows with user_id IS NULL are excluded)
CREATE UNIQUE INDEX IF NOT EXISTS idx_rukuniyat_unique_user_id
  ON public.rukuniyat_applications (user_id)
  WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_rukuniyat_status
  ON public.rukuniyat_applications (status);

CREATE INDEX IF NOT EXISTS idx_rukuniyat_status_created_at
  ON public.rukuniyat_applications (status, created_at DESC);

NOTIFY pgrst, 'reload schema';
