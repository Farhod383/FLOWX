-- 0107: Zakazga berilgan HAR BIR kunlik topshiriq bosqichni boshlaydi. Sahifa bosqich yubormasa (eski sahifa, matn mos kelmagan) — baza o'zi aniqlaydi.
-- Tartib: topshiriq matni → bosqichga tayinlangan xodim → xodim lavozimi → jarayondagi bosqich → birinchi tugamagan bosqich.
-- Matndagi ish turi bosqichi allaqachon tugagan bo'lsa (qayta ishlash) — boshqa bosqich boshlanmaydi.

-- Ish turi. src/lib/dailyTaskStage.ts dagi KINDS bilan bir xil bo'lsin (testda solishtiriladi).
CREATE OR REPLACE FUNCTION public.work_text_norm(_s text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT trim(regexp_replace(regexp_replace(replace(regexp_replace(lower(coalesce(_s, '')), '[’‘ʻʼ`´]', '''', 'g'), 'w', 'sh'), 'c(?!h)', 'ch', 'g'), '\s+', ' ', 'g'))
$$;
CREATE OR REPLACE FUNCTION public.work_kind(_s text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE
    WHEN n ~ 'chizma|чертеж' THEN 'chizma'
    WHEN n ~ 'obshi' THEN 'obshivka'
    WHEN n ~ 'krask|sepi|gruntov|bo''yo|trafaret|malyar' THEN 'bo''yoq'
    WHEN n ~ 'elektr|osves|osvish|chiroq|gabarit|migalka' THEN 'elektrika'
    WHEN n ~ 'isp[ie]t' THEN 'ispitaniya'
    WHEN n ~ 'svark|obvar|payvand' THEN 'svarka'
    WHEN n ~ 'zag[ao]tov|detal' THEN 'zagatovka'
    WHEN n ~ '[sz]bork|yig''|ustanov' THEN 'zborka' END
  FROM (SELECT public.work_text_norm(_s) AS n) x
$$;
CREATE OR REPLACE FUNCTION public.position_kind(_s text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE
    WHEN n ~ 'k[ao]nstru|ingener|injener' THEN 'chizma'
    WHEN n ~ 'b[ou].?yo' THEN 'bo''yoq'
    WHEN n ~ 'elektr' THEN 'elektrika'
    WHEN n ~ 'payvand|svark|b[ao]lgark' THEN 'svarka'
    WHEN n ~ 'operator|tokar|gip' THEN 'zagatovka'
    WHEN n ~ 'yi.?g|sl[ea][ey]?s[ae]r|sleyser' THEN 'zborka' END
  FROM (SELECT public.work_text_norm(_s) AS n) x
$$;

CREATE OR REPLACE FUNCTION public.suggest_order_stage(_order uuid, _title text, _employee uuid) RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE t text := work_text_norm(_title); k text := work_kind(_title); r uuid; emp record;
BEGIN
  SELECT id INTO r FROM order_stages WHERE order_id = _order AND status::text <> 'completed' AND work_text_norm(name) = t ORDER BY stage_order LIMIT 1;
  IF r IS NOT NULL THEN RETURN r; END IF;
  IF k IS NOT NULL THEN
    SELECT s.id INTO r FROM order_stages s
    CROSS JOIN LATERAL (
      SELECT count(*) AS total, count(*) FILTER (WHERE EXISTS (
        SELECT 1 FROM regexp_split_to_table(t, '[^a-zа-яё'']+') x WHERE length(x) >= 4 AND (starts_with(x, w) OR starts_with(w, x)))) AS shared
      FROM regexp_split_to_table(work_text_norm(s.name), '[^a-zа-яё'']+') w WHERE length(w) >= 4) m
    WHERE s.order_id = _order AND s.status::text <> 'completed' AND work_kind(s.name) = k
    ORDER BY m.shared * 10 - (m.total - m.shared) + CASE WHEN s.status::text = 'in_progress' THEN 0.5 ELSE 0 END DESC, s.stage_order LIMIT 1;
    IF r IS NOT NULL THEN RETURN r; END IF;
    IF EXISTS (SELECT 1 FROM order_stages WHERE order_id = _order AND work_kind(name) = k) THEN RETURN NULL; END IF;
  END IF;
  SELECT work_text_norm(full_name) AS name, position_kind(position) AS kind INTO emp FROM employees WHERE id = _employee;
  SELECT id INTO r FROM order_stages
  WHERE order_id = _order AND status::text <> 'completed'
  ORDER BY (coalesce(emp.name, '') <> '' AND EXISTS (SELECT 1 FROM regexp_split_to_table(coalesce(worker_name, ''), '[,;\n]+') w WHERE work_text_norm(w) = emp.name)) DESC,
    coalesce(work_kind(name) = emp.kind, false) DESC, (status::text = 'in_progress') DESC, stage_order LIMIT 1;
  RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.suggest_order_stage(uuid, text, uuid) FROM PUBLIC, anon;

CREATE OR REPLACE FUNCTION public.daily_task_fill_stage() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.stage_id := suggest_order_stage(NEW.order_id, NEW.task_title, NEW.employee_id);
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_zz_daily_tasks_fill_stage ON public.daily_tasks;
CREATE TRIGGER trg_zz_daily_tasks_fill_stage BEFORE INSERT ON public.daily_tasks
  FOR EACH ROW WHEN (NEW.order_id IS NOT NULL AND NEW.stage_id IS NULL) EXECUTE FUNCTION public.daily_task_fill_stage();

-- Ochiq topshiriq keyin bosqichga bog'lansa ham bosqich boshlanadi
DROP TRIGGER IF EXISTS trg_daily_tasks_start_stage_upd ON public.daily_tasks;
CREATE TRIGGER trg_daily_tasks_start_stage_upd AFTER UPDATE OF stage_id ON public.daily_tasks
  FOR EACH ROW WHEN (NEW.stage_id IS NOT NULL AND NEW.stage_id IS DISTINCT FROM OLD.stage_id AND NEW.status = 'in_progress')
  EXECUTE FUNCTION public.daily_task_start_stage();

-- Avtomatikagacha berilgan, hozir ochiq topshiriqlar
UPDATE public.daily_tasks SET stage_id = public.suggest_order_stage(order_id, task_title, employee_id)
WHERE status = 'in_progress' AND order_id IS NOT NULL AND stage_id IS NULL;
