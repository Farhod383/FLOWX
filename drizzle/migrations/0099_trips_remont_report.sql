-- Kamandirovka va remont birlashtirildi:
--   trip_type: 'remont' (ta'mir uchun) | 'boshqa' (boshqa maqsadda)
--   repair_place (faqat remont): 'safar' (mijoz oldiga borildi) | 'ishxona' (mijoz zavodga olib keldi)
--   report: yopishdagi hisobot (424-son Nizom 6-shakl asosida, tanlanadigan javoblar)
ALTER TABLE public.business_trips
  ADD COLUMN IF NOT EXISTS trip_type text NOT NULL DEFAULT 'boshqa',
  ADD COLUMN IF NOT EXISTS repair_place text,
  ADD COLUMN IF NOT EXISTS order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS order_number text,
  ADD COLUMN IF NOT EXISTS vehicle text,
  ADD COLUMN IF NOT EXISTS client_name text,
  ADD COLUMN IF NOT EXISTS client_phone text,
  ADD COLUMN IF NOT EXISTS claim_no text,
  ADD COLUMN IF NOT EXISTS reason text,
  ADD COLUMN IF NOT EXISTS problem text,
  ADD COLUMN IF NOT EXISTS report jsonb,
  ADD COLUMN IF NOT EXISTS closed_at timestamptz,
  ADD COLUMN IF NOT EXISTS closed_by uuid;

DO $$ BEGIN
  ALTER TABLE public.business_trips ADD CONSTRAINT business_trips_type_chk CHECK (trip_type IN ('remont','boshqa'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.business_trips ADD CONSTRAINT business_trips_place_chk CHECK (
    (trip_type = 'remont' AND repair_place IN ('safar','ishxona')) OR (trip_type = 'boshqa' AND repair_place IS NULL));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.business_trips ADD CONSTRAINT business_trips_reason_chk CHECK (
    reason IS NULL OR reason IN ('kafolat','montaj','profilaktika','boshqa'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
-- Yopilgan safar hisobotsiz bo'lmasin (yangi yopilganlar uchun; eski 'closed' yozuvlar yo'q)
DO $$ BEGIN
  ALTER TABLE public.business_trips ADD CONSTRAINT business_trips_closed_report_chk CHECK (
    status <> 'closed' OR report IS NOT NULL);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Remont avval Nachalnik (manager) bo'limi edi — endi u ham boshqaradi
CREATE OR REPLACE FUNCTION public.can_manage_trips(_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(_user_id, 'admin'::public.app_role)
      OR public.has_role(_user_id, 'cashier'::public.app_role)
      OR public.has_role(_user_id, 'manager'::public.app_role)
$$;
