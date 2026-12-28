-- 0108: Xodimlar ro'yxatida 1C UNF (УК, Clobus 77249) asosiy.
--   1C «Сотрудники» → onec_staff (nusxa, faqat o'qiladi) → ERP xodimiga bog'lanadi (employees.onec_ref) →
--   davomat boti ro'yxatni ERP'dan oladi (bot_staff_list). 1C'ga hech narsa yozilmaydi, maosh olinmaydi.
--   Birinchi olishda 1C'da bo'lganlar avtomatik OCHILMAYDI (baseline): faqat bog'lanadi yoki HR'da qo'lda ochiladi.
--   Undan keyin 1C'ga kiritilgan yangi ishchi ERP'da o'zi ochilib, bejik kodini oladi; ismi o'xshashi bo'lsa HR tasdig'ini kutadi.
-- Vault: clobus_uk_user / clobus_uk_password (1C), bot_staff_key (bot kaliti) — admin o'zi kiritadi.

ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS onec_ref text;
CREATE UNIQUE INDEX IF NOT EXISTS employees_onec_ref_key ON public.employees(onec_ref) WHERE onec_ref IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.onec_staff (
  ref text PRIMARY KEY,
  code text,
  name text NOT NULL,
  in_onec boolean NOT NULL DEFAULT true,  -- false: 1C'da o'chirilgan, arxivda yoki ro'yxatdan yo'qolgan
  baseline boolean NOT NULL DEFAULT false, -- birinchi olishda bor edi: avtomatik ochilmaydi
  note text,                              -- nega avtomatik ochilmadi
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.onec_staff_sync (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  request_id bigint, requested_at timestamptz, finished_at timestamptz, total int, error text
);
INSERT INTO public.onec_staff_sync(id) VALUES (true) ON CONFLICT DO NOTHING;
ALTER TABLE public.onec_staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.onec_staff_sync ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.onec_staff, public.onec_staff_sync FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.onec_staff__can() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'hr'))
$$;

-- «YO‘LDOSHOV XUSHNUD SHARIF O‘G‘LI» → «yoldoshov xushnud»: faqat familiya va ism, tutuq belgilarisiz
CREATE OR REPLACE FUNCTION public.onec_staff__key(_n text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT array_to_string((regexp_split_to_array(btrim(regexp_replace(regexp_replace(lower(coalesce(_n, '')), '\(.*?\)', ' ', 'g'), '[''`‘’ʻʼ]', '', 'g')), '\s+'))[1:2], ' ')
$$;

-- Ism o'xshashligi 0..1 (Yo'ldashev/Yuldashev, Xusniddin/Husniddin). src/lib/onecStaff.ts similarity bilan bir xil.
CREATE OR REPLACE FUNCTION public.onec_staff__norm(_n text) RETURNS text LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE s text; m text[];
BEGIN
  s := btrim(regexp_replace(translate(lower(coalesce(_n, '')), '‘’ʻʼ`', ''''''''''''), '\(.*?\)', ' ', 'g'));
  s := array_to_string((regexp_split_to_array(s, '\s+'))[1:2], ' ');
  FOREACH m SLICE 1 IN ARRAY ARRAY[['yo''','yu'],['ye','e'],['yo','yu'],['''',''],['x','h'],['q','k'],['o','a'],['dj','j'],['iy','i'],['ya','a'],['e','i']] LOOP
    s := replace(s, m[1], m[2]);
  END LOOP;
  RETURN regexp_replace(s, '(.)\1', '\1', 'g');
END $$;

CREATE OR REPLACE FUNCTION public.onec_staff__sim(_a text, _b text) RETURNS numeric LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE a text := public.onec_staff__norm(_a); b text := public.onec_staff__norm(_b); prev int[]; cur int[]; la int := length(a); lb int := length(b);
BEGIN
  IF la = 0 OR lb = 0 THEN RETURN 0; END IF;
  SELECT array_agg(i ORDER BY i) INTO prev FROM generate_series(0, lb) i;
  FOR i IN 1 .. la LOOP
    cur := ARRAY[i];
    FOR j IN 1 .. lb LOOP
      cur := cur || least(prev[j + 1] + 1, cur[j] + 1, prev[j] + CASE WHEN substr(a, i, 1) = substr(b, j, 1) THEN 0 ELSE 1 END);
    END LOOP;
    prev := cur;
  END LOOP;
  RETURN 1 - prev[lb + 1]::numeric / greatest(la, lb);
END $$;

CREATE OR REPLACE FUNCTION public.onec_staff__start() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.onec_staff_sync WHERE request_id IS NOT NULL AND requested_at > now() - interval '3 minutes') THEN RETURN; END IF;
  UPDATE public.onec_staff_sync SET requested_at = now(),
    request_id = public.onec__get('Catalog_Сотрудники', public.onec__q('$select', 'Ref_Key,Code,Description,IsFolder,DeletionMark,Недействителен,ВАрхиве'));
EXCEPTION WHEN others THEN
  UPDATE public.onec_staff_sync SET error = SQLERRM, request_id = NULL, requested_at = now();
END $$;

-- Javob kelgan bo'lsa yozadi. Bo'sh yoki xato javob eski ro'yxatni buzmaydi.
CREATE OR REPLACE FUNCTION public.onec_staff__finish() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s record; d jsonb; n int; first_run boolean;
BEGIN
  SELECT * INTO s FROM public.onec_staff_sync FOR UPDATE;
  IF s.request_id IS NULL THEN RETURN; END IF;
  BEGIN
    d := public.onec__resp(s.request_id);
    IF d IS NULL THEN
      IF s.requested_at < now() - interval '10 minutes' THEN RAISE EXCEPTION '1C javob bermadi (vaqt tugadi)'; END IF;
      RETURN;
    END IF;
    CREATE TEMP TABLE _st ON COMMIT DROP AS
      SELECT x ->> 'Ref_Key' AS ref, x ->> 'Code' AS code, btrim(x ->> 'Description') AS name,
        NOT (coalesce((x ->> 'DeletionMark')::boolean, false) OR coalesce((x ->> 'Недействителен')::boolean, false) OR coalesce((x ->> 'ВАрхиве')::boolean, false)) AS ok
      FROM jsonb_array_elements(d -> 'value') x
      WHERE NOT coalesce((x ->> 'IsFolder')::boolean, false) AND coalesce(btrim(x ->> 'Description'), '') NOT IN ('') AND x ->> 'Description' NOT LIKE '%@%';
    SELECT count(*) INTO n FROM _st;
    IF n = 0 THEN RAISE EXCEPTION '1C bo''sh ro''yxat qaytardi'; END IF;
    first_run := NOT EXISTS (SELECT 1 FROM public.onec_staff);
    INSERT INTO public.onec_staff(ref, code, name, in_onec, baseline) SELECT ref, code, name, ok, first_run FROM _st
      ON CONFLICT (ref) DO UPDATE SET note = CASE WHEN onec_staff.name = excluded.name THEN onec_staff.note END, code = excluded.code, name = excluded.name, in_onec = excluded.in_onec, updated_at = now();
    UPDATE public.onec_staff o SET in_onec = false, updated_at = now() WHERE in_onec AND NOT EXISTS (SELECT 1 FROM _st WHERE _st.ref = o.ref);
    DROP TABLE _st;
    -- Familiya+ism aynan bir xil va ikkala tomonda ham yagona bo'lsa — o'zi bog'lanadi; qolgani HR'da qo'lda
    UPDATE public.employees e SET onec_ref = m.ref FROM (
      SELECT min(o.ref) AS ref, (array_agg(p.id))[1] AS id
      FROM public.onec_staff o JOIN public.employees p ON public.onec_staff__key(p.full_name) = public.onec_staff__key(o.name) AND p.status = 'active'
      WHERE o.in_onec AND public.onec_staff__key(o.name) LIKE '% %'
      GROUP BY public.onec_staff__key(o.name) HAVING count(*) = 1
    ) m WHERE e.id = m.id AND e.onec_ref IS NULL AND NOT EXISTS (SELECT 1 FROM public.employees z WHERE z.onec_ref = m.ref);
    PERFORM public.onec_staff__auto_create();
    UPDATE public.onec_staff_sync SET request_id = NULL, finished_at = now(), total = n, error = NULL;
  EXCEPTION WHEN others THEN
    UPDATE public.onec_staff_sync SET request_id = NULL, error = SQLERRM;
  END;
END $$;

-- HR oynasi: yangilash va ko'rish
CREATE OR REPLACE FUNCTION public.onec_staff_refresh() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.onec_staff__can() THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
  PERFORM public.onec_staff__start();
END $$;

CREATE OR REPLACE FUNCTION public.onec_staff_overview() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.onec_staff__can() THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
  PERFORM public.onec_staff__finish();
  RETURN (SELECT jsonb_build_object('pending', request_id IS NOT NULL, 'finished_at', finished_at, 'total', total, 'error', error,
    'linked', (SELECT count(*) FROM public.employees WHERE onec_ref IS NOT NULL),
    'onec', coalesce((SELECT jsonb_agg(jsonb_build_object('ref', o.ref, 'name', o.name, 'note', o.note) ORDER BY o.name) FROM public.onec_staff o
       WHERE o.in_onec AND NOT EXISTS (SELECT 1 FROM public.employees e WHERE e.onec_ref = o.ref)), '[]'),
    'erp', coalesce((SELECT jsonb_agg(jsonb_build_object('id', e.id, 'name', e.full_name, 'code', e.badge_code) ORDER BY e.full_name) FROM public.employees e
       WHERE e.status = 'active' AND e.onec_ref IS NULL), '[]'),
    'gone', coalesce((SELECT jsonb_agg(jsonb_build_object('id', e.id, 'name', e.full_name, 'code', e.badge_code) ORDER BY e.full_name) FROM public.employees e
       JOIN public.onec_staff o ON o.ref = e.onec_ref WHERE e.status = 'active' AND NOT o.in_onec), '[]')) FROM public.onec_staff_sync);
END $$;

CREATE OR REPLACE FUNCTION public.onec_staff_link(_ref text, _employee_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.onec_staff__can() THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.onec_staff WHERE ref = _ref AND in_onec) THEN RAISE EXCEPTION '1C xodimi topilmadi'; END IF;
  IF EXISTS (SELECT 1 FROM public.employees WHERE onec_ref = _ref) THEN RAISE EXCEPTION 'Bu 1C xodimi allaqachon bog''langan'; END IF;
  UPDATE public.employees SET onec_ref = _ref WHERE id = _employee_id AND onec_ref IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'ERP xodimi topilmadi yoki allaqachon bog''langan'; END IF;
  INSERT INTO public.entity_audit(entity, entity_id, action, new_value, actor_id)
    VALUES ('employee', _employee_id, '1C UNF xodimiga bog''landi', jsonb_build_object('onec_ref', _ref), auth.uid());
END $$;

-- 1C xodimini ERP'da ochish; bejik kodini employee_badge_guard beradi
CREATE OR REPLACE FUNCTION public.onec_staff__create(_ref text, _auto boolean) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o record; w text[]; fio text; new_id uuid; c text;
BEGIN
  SELECT * INTO o FROM public.onec_staff WHERE ref = _ref AND in_onec;
  IF NOT FOUND THEN RAISE EXCEPTION '1C xodimi topilmadi'; END IF;
  IF EXISTS (SELECT 1 FROM public.employees WHERE onec_ref = _ref) THEN RAISE EXCEPTION 'Bu 1C xodimi allaqachon bog''langan'; END IF;
  w := regexp_split_to_array(btrim(regexp_replace(translate(o.name, '‘’ʻʼ`', ''''''''''''), '\(.*?\)', ' ', 'g')), '\s+');
  fio := concat_ws(' ', upper(left(w[1], 1)) || lower(substr(w[1], 2)), upper(left(w[2], 1)) || lower(substr(w[2], 2)));
  INSERT INTO public.employees(full_name, position, department, status, hire_date, onec_ref)
    VALUES (fio, '', '', 'active', (now() AT TIME ZONE 'Asia/Tashkent')::date, _ref) RETURNING id, badge_code INTO new_id, c;
  INSERT INTO public.entity_audit(entity, entity_id, action, new_value, actor_id)
    VALUES ('employee', new_id, CASE WHEN _auto THEN '1C UNF''dan avtomatik qo''shildi' ELSE '1C UNF''dan qo''shildi' END,
      jsonb_build_object('onec_ref', _ref, 'badge_code', c), auth.uid());
  IF _auto THEN
    INSERT INTO public.notifications(type, title, body, link, entity, entity_id, recipient_roles)
      VALUES ('info', 'Yangi xodim — ' || fio, '1C UNF''dan qo''shildi, bejik kodi ' || c || '. Lavozim va bo''limini kiriting, bejigini chop eting.',
        '/hr', 'employee', new_id, ARRAY['hr', 'admin']);
  END IF;
  RETURN c;
END $$;

CREATE OR REPLACE FUNCTION public.onec_staff_create(_ref text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.onec_staff__can() THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
  RETURN public.onec_staff__create(_ref, false);
END $$;

-- 1C'ga keyin kiritilganlar: o'xshash ism bo'lmasa o'zi ochiladi, bo'lsa sababi yozilib HR'ni kutadi
CREATE OR REPLACE FUNCTION public.onec_staff__auto_create() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o record; near record; many boolean;
BEGIN
  SELECT count(*) > 10 INTO many FROM public.onec_staff x WHERE x.in_onec AND NOT x.baseline AND x.note IS NULL
    AND NOT EXISTS (SELECT 1 FROM public.employees e WHERE e.onec_ref = x.ref);
  FOR o IN SELECT * FROM public.onec_staff x WHERE x.in_onec AND NOT x.baseline AND x.note IS NULL
      AND NOT EXISTS (SELECT 1 FROM public.employees e WHERE e.onec_ref = x.ref) ORDER BY x.name LOOP
    SELECT e.full_name, e.badge_code INTO near FROM public.employees e
      WHERE public.onec_staff__sim(e.full_name, o.name) >= 0.75 ORDER BY public.onec_staff__sim(e.full_name, o.name) DESC LIMIT 1;
    IF FOUND THEN
      UPDATE public.onec_staff SET note = 'O''xshash xodim bor: ' || near.full_name || ' (' || near.badge_code || ')' WHERE ref = o.ref;
    ELSIF public.onec_staff__key(o.name) NOT LIKE '% %' THEN
      UPDATE public.onec_staff SET note = '1C''da familiya va ism to''liq yozilmagan' WHERE ref = o.ref;
    ELSIF many THEN
      UPDATE public.onec_staff SET note = 'Birdan ko''p yangi xodim keldi, tekshirib oching' WHERE ref = o.ref;
    ELSE
      BEGIN
        PERFORM public.onec_staff__create(o.ref, true);
      EXCEPTION WHEN others THEN
        UPDATE public.onec_staff SET note = left(SQLERRM, 200) WHERE ref = o.ref;
      END;
    END IF;
  END LOOP;
END $$;

-- Davomat boti uchun: kod, ism, lavozim, bo'lim, faolmi. Kalit Vault'da bo'lmasa — yopiq.
CREATE OR REPLACE FUNCTION public.bot_staff_list(_key text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE k text := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'bot_staff_key' LIMIT 1);
BEGIN
  IF length(coalesce(k, '')) < 24 OR _key IS DISTINCT FROM k THEN RAISE EXCEPTION 'Ruxsat yo''q' USING ERRCODE = '42501'; END IF;
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('code', badge_code, 'full_name', full_name, 'position', nullif(position, ''),
    'department', nullif(department, ''), 'active', status = 'active') ORDER BY badge_code) FROM public.employees WHERE badge_code IS NOT NULL), '[]');
END $$;

-- 1C har 5 daqiqada so'raladi, javob har daqiqada yig'iladi
DO $$ BEGIN
  PERFORM cron.unschedule(jobname) FROM cron.job WHERE jobname IN ('onec_staff_start', 'onec_staff_finish');
  PERFORM cron.schedule('onec_staff_start', '*/5 * * * *', 'SELECT public.onec_staff__start()');
  PERFORM cron.schedule('onec_staff_finish', '* * * * *', 'SELECT public.onec_staff__finish()');
END $$;

REVOKE ALL ON FUNCTION public.onec_staff__can(), public.onec_staff__start(), public.onec_staff__finish(),
  public.onec_staff__create(text, boolean), public.onec_staff__auto_create() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.onec_staff_refresh(), public.onec_staff_overview(), public.onec_staff_link(text, uuid), public.onec_staff_create(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.onec_staff_refresh(), public.onec_staff_overview(), public.onec_staff_link(text, uuid), public.onec_staff_create(text) TO authenticated;
REVOKE ALL ON FUNCTION public.bot_staff_list(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.bot_staff_list(text) TO anon;
