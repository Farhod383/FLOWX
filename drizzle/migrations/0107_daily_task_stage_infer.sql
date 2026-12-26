-- 0107: Zakazga berilgan HAR BIR kunlik topshiriq bosqichni boshlaydi. Sahifa bosqich yubormasa (eski sahifa, matn mos kelmagan) — baza o'zi aniqlaydi.
-- Tartib: topshiriq matnidagi ish turi (zakazda bunday bosqich bo'lmasa — yaqini: svarka → zborka, chistka → svarka → zborka);
-- matndan bilinmasa — bosqichga tayinlangan xodim → xodim lavozimi → jarayondagi bosqich. Hech biri bo'lmasa taxmin qilinmaydi, faqat zakaz boshlanadi.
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
    WHEN n ~ 'chistka' THEN 'chistka'
    WHEN n ~ '[sz]bork|yig''|ustanov|rezink|zamok' THEN 'zborka' END
  FROM (SELECT public.work_text_norm(_s) AS n) x
$$;
CREATE OR REPLACE FUNCTION public.position_kind(_s text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE
    WHEN n ~ 'k[ao]nstru|ingener|injener' THEN 'chizma'
    WHEN n ~ 'b[ou].?yo' THEN 'bo''yoq'
    WHEN n ~ 'elektr' THEN 'elektrika'
    WHEN n ~ 'payvand|svark' THEN 'svarka'
    WHEN n ~ 'b[ao]lgark' THEN 'chistka'
    WHEN n ~ 'operator|tokar|gip' THEN 'zagatovka'
    WHEN n ~ 'yi.?g|sl[ea][ey]?s[ae]r|sleyser' THEN 'zborka' END
  FROM (SELECT public.work_text_norm(_s) AS n) x
$$;

-- Berilgan ish turidagi eng mos bosqich. found_kind = zakazda shu turdagi bosqich bor (tugagan bo'lsa ham).
CREATE OR REPLACE FUNCTION public.order_stage_by_kind(_order uuid, _kind text, _title text, OUT stage uuid, OUT found_kind boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE t text := work_text_norm(_title); k text; chain text[];
BEGIN
  found_kind := false;
  chain := CASE _kind WHEN 'chistka' THEN ARRAY['chistka', 'svarka', 'zborka'] WHEN 'svarka' THEN ARRAY['svarka', 'zborka']
    WHEN 'obshivka' THEN ARRAY['obshivka', 'zborka'] ELSE ARRAY[_kind] END;
  FOREACH k IN ARRAY chain LOOP
    IF k IS NULL OR NOT EXISTS (SELECT 1 FROM order_stages WHERE order_id = _order AND work_kind(name) = k) THEN CONTINUE; END IF;
    found_kind := true;
    SELECT s.id INTO stage FROM order_stages s
    CROSS JOIN LATERAL (
      SELECT count(*) AS total, count(*) FILTER (WHERE EXISTS (
        SELECT 1 FROM regexp_split_to_table(t, '[^a-zа-яё'']+') x WHERE length(x) >= 4 AND (starts_with(x, w) OR starts_with(w, x)))) AS shared
      FROM regexp_split_to_table(work_text_norm(s.name), '[^a-zа-яё'']+') w WHERE length(w) >= 4) m
    WHERE s.order_id = _order AND s.status::text <> 'completed' AND work_kind(s.name) = k
    ORDER BY m.shared * 10 - (m.total - m.shared) + CASE WHEN s.status::text = 'in_progress' THEN 0.5 ELSE 0 END DESC, s.stage_order LIMIT 1;
    RETURN; -- shu tur topildi (tugagan bo'lsa stage NULL: qayta ishlash boshqa bosqichni boshlamaydi)
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.order_stage_by_kind(uuid, text, text) FROM PUBLIC, anon;

CREATE OR REPLACE FUNCTION public.suggest_order_stage(_order uuid, _title text, _employee uuid) RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE t text := work_text_norm(_title); r uuid; emp record;
BEGIN
  SELECT id INTO r FROM order_stages WHERE order_id = _order AND status::text <> 'completed' AND work_text_norm(name) = t ORDER BY stage_order LIMIT 1;
  IF r IS NOT NULL THEN RETURN r; END IF;
  IF work_kind(_title) IS NOT NULL THEN RETURN (order_stage_by_kind(_order, work_kind(_title), _title)).stage; END IF;
  SELECT work_text_norm(full_name) AS name, position_kind(position) AS kind INTO emp FROM employees WHERE id = _employee;
  SELECT id INTO r FROM order_stages WHERE order_id = _order AND status::text <> 'completed' AND coalesce(emp.name, '') <> ''
    AND EXISTS (SELECT 1 FROM regexp_split_to_table(coalesce(worker_name, ''), '[,;\n]+') w WHERE work_text_norm(w) = emp.name)
  ORDER BY (status::text = 'in_progress') DESC, stage_order LIMIT 1;
  IF r IS NOT NULL THEN RETURN r; END IF;
  IF emp.kind IS NOT NULL THEN r := (order_stage_by_kind(_order, emp.kind, _title)).stage; END IF;
  IF r IS NOT NULL THEN RETURN r; END IF;
  SELECT id INTO r FROM order_stages WHERE order_id = _order AND status::text = 'in_progress' ORDER BY stage_order LIMIT 1;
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

-- Bosqichi aniqlanmagan topshiriqda ham zakaz «Jarayonda» bo'ladi
CREATE OR REPLACE FUNCTION public.daily_task_start_order() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE orders SET status = 'in_progress', updated_at = now() WHERE id = NEW.order_id AND status = 'pending';
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS trg_daily_tasks_start_order ON public.daily_tasks;
CREATE TRIGGER trg_daily_tasks_start_order AFTER INSERT ON public.daily_tasks
  FOR EACH ROW WHEN (NEW.order_id IS NOT NULL AND NEW.stage_id IS NULL) EXECUTE FUNCTION public.daily_task_start_order();

-- Bosqich boshlanmasdan oldin qo'yilgan OTK belgisi boshlanganda olinadi — aks holda OTK tugagan ishni tasdiqlay olmaydi.
-- («zy»: rol tekshiruvidan keyin, 0106 dagi zz triggeridan oldin.)
CREATE OR REPLACE FUNCTION public.order_stage_start_qc_reset() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO audit_log (actor_id, action, entity, order_id, stage_id, details)
  VALUES (auth.uid(), 'OTK qayta ochildi', 'stage', NEW.order_id, NEW.id, NEW.name || ' · Avtomatik: bosqich endi boshlandi, oldingi OTK belgisi ' || coalesce(OLD.otk_checked_at::text, ''));
  NEW.qc_passed := NULL;
  NEW.otk_checked_at := NULL;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_zy_stage_start_qc_reset ON public.order_stages;
CREATE TRIGGER trg_zy_stage_start_qc_reset BEFORE UPDATE ON public.order_stages
  FOR EACH ROW WHEN (OLD.status = 'pending' AND NEW.status = 'in_progress' AND OLD.qc_passed IS TRUE AND NEW.qc_passed IS TRUE)
  EXECUTE FUNCTION public.order_stage_start_qc_reset();

-- Avtomatikagacha boshlangan va OTK o'tkazgan, lekin tugatilmagan bosqichlar tugatiladi (eski holat entity_audit'da)
INSERT INTO public.entity_audit (entity, entity_id, action, old_value, actor_name)
SELECT 'order_stages', id, 'stage_otk_finish_0107', to_jsonb(s), '0107' FROM public.order_stages s WHERE status::text = 'in_progress' AND qc_passed;
WITH done AS (
  UPDATE public.order_stages SET status = 'completed', finished_at = greatest(otk_checked_at, started_at) WHERE status::text = 'in_progress' AND qc_passed RETURNING id, order_id
)
INSERT INTO public.audit_log (action, entity, order_id, stage_id, details)
SELECT 'Bosqich tugatildi', 'stage', order_id, id, 'Avtomatik (0107): OTK oldin tasdiqlagan' FROM done;
UPDATE public.daily_tasks t SET status = 'closed', progress = 100 FROM public.order_stages s
WHERE s.id = t.stage_id AND s.status::text = 'completed' AND s.qc_passed AND t.status = 'in_progress';
WITH done AS (
  UPDATE public.orders o SET status = 'completed', updated_at = now()
  WHERE o.id IN (SELECT (old_value->>'order_id')::uuid FROM public.entity_audit WHERE action = 'stage_otk_finish_0107')
    AND o.status::text NOT IN ('completed', 'cancelled')
    AND NOT EXISTS (SELECT 1 FROM public.order_stages s WHERE s.order_id = o.id AND s.status::text <> 'completed')
  RETURNING id, order_number
)
INSERT INTO public.audit_log (action, entity, order_id, details) SELECT 'Zakaz tugatildi', 'order', id, order_number || ' · Avtomatik (0107)' FROM done;

-- Avtomatikagacha berilgan, hozir ochiq topshiriqlar
UPDATE public.daily_tasks SET stage_id = public.suggest_order_stage(order_id, task_title, employee_id)
WHERE status = 'in_progress' AND order_id IS NOT NULL AND stage_id IS NULL;
UPDATE public.orders SET status = 'in_progress', updated_at = now()
WHERE status = 'pending' AND id IN (SELECT order_id FROM public.daily_tasks WHERE status = 'in_progress');
