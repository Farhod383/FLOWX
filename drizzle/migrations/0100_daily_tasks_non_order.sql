-- Kunlik topshiriq zakazga doir bo'lmasligi ham mumkin (tozalash, yuk tushirish, uskuna ta'miri ...).
-- Zakazsiz topshiriqda work_type (ish turi) majburiy.
ALTER TABLE public.daily_tasks ALTER COLUMN order_id DROP NOT NULL;
ALTER TABLE public.daily_tasks ADD COLUMN IF NOT EXISTS work_type text;
DO $$ BEGIN
  ALTER TABLE public.daily_tasks ADD CONSTRAINT daily_tasks_order_or_type_chk CHECK (order_id IS NOT NULL OR work_type IS NOT NULL);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
