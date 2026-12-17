-- ====================================================================
-- FILE: rukuniyat_v2_migration.sql
-- PURPOSE: Adds Photo URL & Payment columns to public.rukuniyat_applications
--          plus helpful indexes for fast 1,00,000+ row stats, search & pagination.
-- Safe to run multiple times (idempotent).
-- ====================================================================

ALTER TABLE public.rukuniyat_applications
  ADD COLUMN IF NOT EXISTS photo_url TEXT;

ALTER TABLE public.rukuniyat_applications
  ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'pending';

ALTER TABLE public.rukuniyat_applications
  ADD COLUMN IF NOT EXISTS payment_amount NUMERIC NOT NULL DEFAULT 0;

ALTER TABLE public.rukuniyat_applications
  ADD COLUMN IF NOT EXISTS payment_ref TEXT;

CREATE INDEX IF NOT EXISTS idx_rukuniyat_status
  ON public.rukuniyat_applications (status);

CREATE INDEX IF NOT EXISTS idx_rukuniyat_status_created_at
  ON public.rukuniyat_applications (status, created_at DESC);

NOTIFY pgrst, 'reload schema';
