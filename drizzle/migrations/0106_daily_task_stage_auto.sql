-- 0106: Kunlik topshiriq ↔ zakaz bosqichi avtomatikasi (bazaning o'zida).
-- • Topshiriq bosqichga bog'lab berilsa (daily_tasks.stage_id): bosqich «Jarayonda» bo'ladi, xodim bosqich ishchilariga qo'shiladi, zakaz ham boshlanadi.
-- • OTK bosqichni tasdiqlasa: bosqich tugaydi, unga bog'langan ochiq topshiriqlar yopiladi; hamma bosqich tugagan bo'lsa zakaz ham tugaydi.
-- • OTK tasdig'i qaytarib olinsa va bosqichni OTK tugatgan bo'lsa: bosqich (va zakaz) yana «Jarayonda».
-- Topshiriqning nachalnik tomonidan yopilishi (kun oxiri, foiz bilan) bosqichni TUGATMAYDI — faqat OTK.

ALTER TABLE public.daily_tasks ADD COLUMN IF NOT EXISTS stage_id uuid REFERENCES public.order_stages(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS daily_tasks_stage_idx ON public.daily_tasks(stage_id) WHERE stage_id IS NOT NULL;

-- Rol tekshiruvi: avvalgidek, faqat pastdagi avtomatika (mcity.stage_auto) o'tkaziladi
CREATE OR REPLACE FUNCTION public.enforce_stage_role_separation() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  is_admin boolean := public.has_role(uid, 'admin');
  is_otk boolean := public.has_role(uid, 'otk');
  is_manager boolean := public.has_role(uid, 'manager');
  is_marketing boolean := public.has_role(uid, 'marketing');
  qc_changed boolean := (COALESCE(NEW.qc_passed, false) IS DISTINCT FROM COALESCE(OLD.qc_passed, false))
                        OR (COALESCE(NEW.otk_comment, '') IS DISTINCT FROM COALESCE(OLD.otk_comment, ''))
                        OR (NEW.otk_checked_at IS DISTINCT FROM OLD.otk_checked_at);
  prod_changed boolean := (NEW.status IS DISTINCT FROM OLD.status)
                          OR (NEW.started_at IS DISTINCT FROM OLD.started_at)
                          OR (NEW.finished_at IS DISTINCT FROM OLD.finished_at)
                          OR (COALESCE(NEW.worker_name, '') IS DISTINCT FROM COALESCE(OLD.worker_name, ''))
                          OR (NEW.worker_id IS DISTINCT FROM OLD.worker_id);
BEGIN
  IF uid IS NULL OR current_setting('mcity.stage_auto', true) = '1' THEN RETURN NEW; END IF;
  IF qc_changed AND NOT (is_admin OR is_otk) THEN
    RAISE EXCEPTION 'Faqat OTK yoki Admin sifat nazoratini o''zgartira oladi';
  END IF;
  IF prod_changed AND NOT (is_admin OR is_manager OR is_marketing) THEN
    RAISE EXCEPTION 'Faqat Nachalnik yoki Admin ishlab chiqarish bosqichini o''zgartira oladi';
  END IF;
  RETURN NEW;
END $$;

-- 1) Topshiriq berildi → bosqich va zakaz boshlanadi
CREATE OR REPLACE FUNCTION public.daily_task_start_stage() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE st record; emp text; workers text;
BEGIN
  SELECT * INTO st FROM order_stages WHERE id = NEW.stage_id AND order_id = NEW.order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Tanlangan bosqich bu zakazga tegishli emas.' USING ERRCODE = '23514'; END IF;
  IF st.status::text = 'completed' THEN RETURN NEW; END IF;
  SELECT trim(full_name) INTO emp FROM employees WHERE id = NEW.employee_id;
  workers := coalesce(st.worker_name, '');
  IF coalesce(emp, '') <> '' AND NOT EXISTS (
    SELECT 1 FROM regexp_split_to_table(workers, '[,;\n]+') w
    WHERE lower(regexp_replace(translate(trim(w), '’‘ʻʼ`´', ''''''''''''''), '\s+', ' ', 'g')) = lower(regexp_replace(translate(emp, '’‘ʻʼ`´', ''''''''''''''), '\s+', ' ', 'g'))
  ) THEN
    workers := CASE WHEN trim(workers) = '' THEN emp ELSE workers || ', ' || emp END;
  END IF;
  PERFORM set_config('mcity.stage_auto', '1', true);
  UPDATE order_stages SET worker_name = nullif(workers, ''), status = 'in_progress', started_at = coalesce(started_at, now()) WHERE id = st.id;
  PERFORM set_config('mcity.stage_auto', '', true);
  IF st.status::text <> 'in_progress' THEN
    INSERT INTO audit_log (actor_id, actor_name, action, entity, order_id, stage_id, details)
    VALUES (auth.uid(), NEW.assigned_by_name, 'Bosqich boshlandi', 'stage', NEW.order_id, st.id, st.name || ' · Avtomatik: kunlik topshiriq · ' || coalesce(emp, ''));
  END IF;
  UPDATE orders SET status = 'in_progress', updated_at = now() WHERE id = NEW.order_id AND status = 'pending';
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_daily_tasks_start_stage ON public.daily_tasks;
CREATE TRIGGER trg_daily_tasks_start_stage AFTER INSERT ON public.daily_tasks
  FOR EACH ROW WHEN (NEW.stage_id IS NOT NULL) EXECUTE FUNCTION public.daily_task_start_stage();

-- 2) OTK tasdiqladi → bosqich tugaydi. Nomi «zz»: rol tekshiruvi (trg_enforce_…) dan keyin ishlaydi.
CREATE OR REPLACE FUNCTION public.order_stage_otk_finish() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN RETURN NEW; END IF; -- holat qo'lda o'zgartirilgan
  IF NEW.qc_passed IS TRUE AND OLD.qc_passed IS NOT TRUE AND OLD.status::text = 'in_progress' THEN
    NEW.status := 'completed';
    NEW.otk_checked_at := now();
    NEW.finished_at := NEW.otk_checked_at;
    NEW.started_at := coalesce(NEW.started_at, now());
  ELSIF NEW.qc_passed IS NOT TRUE AND OLD.qc_passed IS TRUE AND OLD.status::text = 'completed' AND OLD.finished_at = OLD.otk_checked_at THEN
    NEW.status := 'in_progress';
    NEW.finished_at := NULL;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_zz_stage_otk_finish ON public.order_stages;
CREATE TRIGGER trg_zz_stage_otk_finish BEFORE UPDATE ON public.order_stages
  FOR EACH ROW WHEN (OLD.qc_passed IS DISTINCT FROM NEW.qc_passed) EXECUTE FUNCTION public.order_stage_otk_finish();

-- 3) Bosqich OTK orqali tugadi/qaytdi → topshiriqlar va zakaz
CREATE OR REPLACE FUNCTION public.order_stage_otk_after() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE who text; no text;
BEGIN
  SELECT full_name INTO who FROM profiles WHERE id = auth.uid();
  PERFORM 1 FROM orders WHERE id = NEW.order_id FOR UPDATE; -- ikki bosqich bir vaqtda tugasa ham zakaz to'g'ri hisoblanadi
  IF NEW.status::text = 'completed' THEN
    UPDATE daily_tasks SET status = 'closed', progress = 100 WHERE stage_id = NEW.id AND status = 'in_progress';
    INSERT INTO audit_log (actor_id, actor_name, action, entity, order_id, stage_id, details)
    VALUES (auth.uid(), who, 'Bosqich tugatildi', 'stage', NEW.order_id, NEW.id, NEW.name || ' · Avtomatik: OTK tasdiqladi');
    IF NOT EXISTS (SELECT 1 FROM order_stages WHERE order_id = NEW.order_id AND status::text <> 'completed') THEN
      UPDATE orders SET status = 'completed', updated_at = now() WHERE id = NEW.order_id AND status::text NOT IN ('completed', 'cancelled') RETURNING order_number INTO no;
      IF no IS NOT NULL THEN
        INSERT INTO audit_log (actor_id, actor_name, action, entity, order_id, details) VALUES (auth.uid(), who, 'Zakaz tugatildi', 'order', NEW.order_id, no || ' · Avtomatik: OTK oxirgi bosqichni tasdiqladi');
      END IF;
    END IF;
  ELSE
    UPDATE orders SET status = 'in_progress', updated_at = now() WHERE id = NEW.order_id AND status = 'completed';
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS trg_stage_otk_after ON public.order_stages;
CREATE TRIGGER trg_stage_otk_after AFTER UPDATE ON public.order_stages
  FOR EACH ROW WHEN (OLD.qc_passed IS DISTINCT FROM NEW.qc_passed AND OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public.order_stage_otk_after();
