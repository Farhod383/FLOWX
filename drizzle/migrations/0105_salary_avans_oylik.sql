-- Xodimlarga to'lov: avans va oylik alohida turda, «qaysi oy uchun» bilan (0105).
--
-- 1C:УК (Clobus) dagi kabi: har bir ish haqi to'lovi — aniq xodimga, aniq turda (avans / oylik / bonus)
-- va aniq hisob davri uchun («Регистрационный период» — oyning 1-kuni). To'lov qaysi kuni berilgani
-- (expense_date) va qaysi oy uchun berilgani (salary_period) alohida: dekabr oyligi yanvarda berilsa ham
-- dekabrga yoziladi — 1C «Расчеты с персоналом» bilan bir xil.
--
-- * cash_expenses.salary_kind (0615 dan bor) endi faqat: salary | advance | bonus | penalty | other.
-- * cash_expenses.salary_period — hisob davri (oyning 1-kuni). Tur berilsa va davr berilmasa —
--   to'lov sanasining oyi olinadi.
-- * Tur berilgan to'lov xodimga bog'langan bo'lishi shart (recipient_id).
-- * YANGI chiqim «Ish haqi» / «Oylik» sababi bilan kiritilsa, xodim va tur majburiy (eski yozuvlar o'zgarmaydi;
--   ularni HR → «Avans / Oylik» bo'limida admin yoki bosh buxgalter xodimga bog'laydi).
-- * Tovar uchun avans (0104, «Avans (tovar uchun)») bu yerga kirmaydi — u xodim to'lovi emas.

ALTER TABLE public.cash_expenses ADD COLUMN IF NOT EXISTS salary_period date;
COMMENT ON COLUMN public.cash_expenses.salary_period IS 'Ish haqi to''lovi qaysi oy uchun (oyning 1-kuni) — 1C Регистрационный период';

-- Eski noma'lum qiymatlar «other» bo'ladi (bo'sh qatorlar NULL bo'lib qoladi).
UPDATE public.cash_expenses SET salary_kind = NULL WHERE salary_kind IS NOT NULL AND btrim(salary_kind) = '';
UPDATE public.cash_expenses SET salary_kind = 'other'
 WHERE salary_kind IS NOT NULL AND salary_kind NOT IN ('salary','advance','bonus','penalty','other');
UPDATE public.cash_expenses SET salary_period = date_trunc('month', expense_date AT TIME ZONE 'Asia/Tashkent')::date
 WHERE salary_kind IS NOT NULL AND salary_period IS NULL;

ALTER TABLE public.cash_expenses DROP CONSTRAINT IF EXISTS cash_expenses_salary_kind_chk;
ALTER TABLE public.cash_expenses ADD CONSTRAINT cash_expenses_salary_kind_chk
  CHECK (salary_kind IS NULL OR salary_kind IN ('salary','advance','bonus','penalty','other'));
ALTER TABLE public.cash_expenses DROP CONSTRAINT IF EXISTS cash_expenses_salary_period_chk;
ALTER TABLE public.cash_expenses ADD CONSTRAINT cash_expenses_salary_period_chk
  CHECK (salary_period IS NULL OR (salary_kind IS NOT NULL AND salary_period = date_trunc('month', salary_period)::date));

CREATE INDEX IF NOT EXISTS idx_cash_expenses_salary_emp_period
  ON public.cash_expenses (recipient_id, salary_period) WHERE salary_kind IS NOT NULL;

-- Sabab ish haqiga oidmi (frontend src/lib/salary.ts isSalaryReason bilan bir xil).
CREATE OR REPLACE FUNCTION public.is_salary_reason(_reason text) RETURNS boolean
LANGUAGE sql IMMUTABLE AS $$
  SELECT coalesce(lower(_reason), '') ~ '(ish haqi|ish xaqi|oylik|зарплат|заработн)'
$$;

CREATE OR REPLACE FUNCTION public.cash_expense_salary_check() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.salary_kind IS NOT NULL AND btrim(NEW.salary_kind) = '' THEN NEW.salary_kind := NULL; END IF;
  IF NEW.salary_kind IS NULL THEN
    NEW.salary_period := NULL;
    -- Yangi ish haqi chiqimi (yoki sababi ish haqiga o'zgartirilgan chiqim) turisiz saqlanmaydi.
    IF public.is_salary_reason(NEW.reason)
       AND (TG_OP = 'INSERT' OR NOT public.is_salary_reason(OLD.reason)) THEN
      RAISE EXCEPTION 'Ish haqi chiqimida xodim va to''lov turi (avans / oylik) majburiy';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.recipient_id IS NULL THEN
    RAISE EXCEPTION 'Avans / oylik to''lovi xodimga bog''lanishi shart';
  END IF;
  NEW.salary_period := date_trunc('month', coalesce(NEW.salary_period::timestamp,
                                                    coalesce(NEW.expense_date, now()) AT TIME ZONE 'Asia/Tashkent'))::date;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_cash_expense_salary_check ON public.cash_expenses;
CREATE TRIGGER trg_cash_expense_salary_check BEFORE INSERT OR UPDATE ON public.cash_expenses
  FOR EACH ROW EXECUTE FUNCTION public.cash_expense_salary_check();
