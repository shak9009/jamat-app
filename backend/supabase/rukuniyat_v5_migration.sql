-- ====================================================================
-- FILE: rukuniyat_v5_migration.sql
-- PURPOSE:
--   1. Adds Masjid linkage (masjid_id, masjid_name) so every Musalli
--      registers under their Masjid.
--   2. Adds offline payment audit fields (paid_by, paid_at) so Masjid Admin
--      (for their assigned masjid) or Master Admin marks offline cash PAID.
--   3. Lets Masjid Admin view & mark PAID ONLY for their own assigned Masjid.
--   4. Safe for existing 1,00,000 dummy rows (idempotent).
-- ====================================================================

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

CREATE INDEX IF NOT EXISTS idx_rukuniyat_masjid_id
  ON public.rukuniyat_applications (masjid_id, created_at DESC);

-- One registered user = ONE Rukuniyat registration (dummy rows with user_id IS NULL are excluded)
CREATE UNIQUE INDEX IF NOT EXISTS idx_rukuniyat_unique_user_id
  ON public.rukuniyat_applications (user_id)
  WHERE user_id IS NOT NULL;

-- Strict SELECT: user sees own row, Masjid Admin sees ONLY their assigned Masjid rows, Master Admin sees all
DROP POLICY IF EXISTS "Users read own rukuniyat, master admin reads all" ON public.rukuniyat_applications;
DROP POLICY IF EXISTS "Rukuniyat read own, masjid admin own masjid, master admin all" ON public.rukuniyat_applications;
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

-- Allow Masjid Admin to mark offline payment PAID ONLY for their own assigned Masjid
DROP POLICY IF EXISTS "Masjid admin marks own masjid paid" ON public.rukuniyat_applications;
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

NOTIFY pgrst, 'reload schema';
