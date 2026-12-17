-- Cleanup script: removes ONLY the 1,00,000 synthetic dummy Rukuniyat rows
-- seeded on 2026-12-17 (aadhaar prefix '9900', user_id IS NULL).
-- Leaves all real user-submitted records completely untouched.

DELETE FROM public.rukuniyat_applications
WHERE user_id IS NULL
  AND aadhaar LIKE '9900%';

-- Verify remaining count
SELECT COUNT(*) AS remaining_records FROM public.rukuniyat_applications;
