-- 0109: Snabjeniye nazorat boti uchun faqat o'qiydigan ma'lumot (jadval yaratilmaydi, hech narsa o'zgarmaydi).
--   supply — ta'minot so'rovlari: _from dan beri ochilganlar va hali bajarilmaganlarning hammasi.
--   intake — _from dan beri sklad va metall kirimlari.
--   users  — ERP foydalanuvchilari va _day kuni (Toshkent) ERP'ga necha marta yozuv kiritgani.
-- Kalit 0108 dagi bilan bir xil: Vault bot_staff_key.

CREATE OR REPLACE FUNCTION public.bot_nazorat(_key text, _from date, _day date) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  k text := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'bot_staff_key' LIMIT 1);
  t0 timestamptz := _day::timestamp AT TIME ZONE 'Asia/Tashkent';
  t1 timestamptz := (_day + 1)::timestamp AT TIME ZONE 'Asia/Tashkent';
  src text; acts jsonb := '{}';
BEGIN
  IF length(coalesce(k, '')) < 24 OR _key IS DISTINCT FROM k THEN RAISE EXCEPTION 'Ruxsat yo''q' USING ERRCODE = '42501'; END IF;

  -- Kim yozganini saqlaydigan hamma jadval. Chat va bildirishnoma ish hisoblanmaydi.
  SELECT string_agg(format('SELECT %I AS u, created_at AS t FROM public.%I WHERE created_at >= $1 AND created_at < $2 AND %I IS NOT NULL',
      c.column_name, c.table_name, c.column_name), ' UNION ALL ') INTO src
  FROM information_schema.columns c
  JOIN information_schema.tables b ON b.table_schema = c.table_schema AND b.table_name = c.table_name AND b.table_type = 'BASE TABLE'
  JOIN information_schema.columns d ON d.table_schema = c.table_schema AND d.table_name = c.table_name
    AND d.column_name = 'created_at' AND d.data_type = 'timestamp with time zone'
  WHERE c.table_schema = 'public' AND c.data_type = 'uuid'
    AND c.column_name IN ('created_by', 'actor_id', 'uploaded_by', 'assigned_by', 'issued_by', 'scanned_by', 'received_by')
    AND c.table_name NOT IN ('notifications', 'chat_messages');
  -- Bitta amal bir necha jadvalga yoziladi, shuning uchun bir daqiqadagi yozuvlar bitta hisoblanadi
  IF src IS NOT NULL THEN
    EXECUTE 'SELECT coalesce(jsonb_object_agg(u, n), ''{}'') FROM (SELECT u, count(DISTINCT date_trunc(''minute'', t)) AS n FROM (' || src || ') e GROUP BY u) s'
      INTO acts USING t0, t1;
  END IF;

  RETURN jsonb_build_object(
    'supply', coalesce((SELECT jsonb_agg(jsonb_build_object('id', r.id, 'name', r.product_name, 'qty', r.quantity, 'unit', r.unit,
        'status', CASE WHEN r.status = 'fulfilled' THEN 'fulfilled' ELSE 'pending' END, 'required_date', r.required_date,
        'created_at', r.created_at, 'fulfilled_at', r.fulfilled_at, 'order_number', o.order_number, 'by', p.full_name) ORDER BY r.created_at)
      FROM public.order_supply_requests r
      LEFT JOIN public.orders o ON o.id = r.order_id
      LEFT JOIN public.profiles p ON p.id = r.created_by
      WHERE r.created_at >= _from::timestamp AT TIME ZONE 'Asia/Tashkent' OR r.status <> 'fulfilled'), '[]'),
    -- So'rovsiz, to'g'ridan-to'g'ri kirim qilingan tovarlar (metall alohida jadvalda)
    'intake', coalesce((SELECT jsonb_agg(jsonb_build_object('name', x.name, 'qty', x.qty, 'unit', x.unit, 'created_at', x.at) ORDER BY x.at)
      FROM (SELECT pr.name, m.quantity AS qty, pr.unit, m.created_at AS at FROM public.stock_movements m JOIN public.products pr ON pr.id = m.product_id
              WHERE m.direction = 'in' AND m.created_at >= _from::timestamp AT TIME ZONE 'Asia/Tashkent'
            UNION ALL
            SELECT concat_ws(' ', ms.metal_type, trim_scale(ms.thickness_mm) || 'mm', trim_scale(ms.width_mm) || 'x' || trim_scale(ms.length_mm)), mm.quantity, 'dona', mm.created_at
              FROM public.metal_movements mm JOIN public.metal_stock ms ON ms.id = mm.stock_id
              WHERE mm.direction = 'in' AND mm.created_at >= _from::timestamp AT TIME ZONE 'Asia/Tashkent') x), '[]'),
    'users', coalesce((SELECT jsonb_agg(jsonb_build_object('id', p.id, 'name', p.full_name,
        'roles', (SELECT string_agg(ur.role::text, ', ' ORDER BY ur.role::text) FROM public.user_roles ur WHERE ur.user_id = p.id),
        'acts', coalesce((acts ->> p.id::text)::int, 0)) ORDER BY p.full_name)
      FROM public.profiles p WHERE EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = p.id)), '[]'));
END $$;

REVOKE ALL ON FUNCTION public.bot_nazorat(text, date, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.bot_nazorat(text, date, date) TO anon;
