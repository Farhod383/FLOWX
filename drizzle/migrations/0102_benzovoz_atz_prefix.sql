-- 0102: Benzovozlar ATZ seriyasida (KDM emas). Nomida «benzovoz/benzavoz/бензовоз» bo'lsa prefiks ATZ.
CREATE OR REPLACE FUNCTION public.order_prefix(_name text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
 SELECT CASE
 WHEN n ~ '(selnometal|сельнометал)' THEN 'SEL'
 WHEN n ~ '(parm|парм)' THEN 'PARM'
 WHEN n ~ '(^|[^[:alnum:]])(kis|кис)([^[:alnum:]]|$)|kislotovoz|кислотовоз' THEN 'KIS'
 WHEN n ~ '(^|[^[:alnum:]])(asm|асм)([^[:alnum:]]|$)|assenizator|asseniz|ассениз' THEN 'ASM'
 WHEN n ~ '(^|[^[:alnum:]])(atz|атз)([^[:alnum:]]|$)|avtotopliv|автотоплив|benz[oa]v|бензов' THEN 'ATZ'
 WHEN n ~ '(^|[^[:alnum:]])(pro|про)([^[:alnum:]]|$)|promtovar|промтовар' THEN 'PRO'
 WHEN n ~ '(^|[^[:alnum:]])(izo|изо)([^[:alnum:]]|$)|izoterm|изотерм' THEN 'IZO'
 WHEN n ~ '(^|[^[:alnum:]])(mus|мус)([^[:alnum:]]|$)|musravoz|musorovoz|мусоровоз' THEN 'MUS'
 WHEN n ~ '(mikser|miksir|миксер)' THEN 'MIK'
 WHEN n ~ '(kmu|кму|kran[[:space:]-]*manipul|кран[[:space:]-]*манипул)' THEN 'KMU'
 ELSE 'KDM' END
 FROM (SELECT lower(regexp_replace(coalesce(_name,''), '[’''ʼ`]', '', 'g')) n) s
$$;

-- Mavjud benzovoz zakazlari: raqam o'zgarmaydi, faqat prefiks (KDM0057 → ATZ0057). Umumiy seriya, to'qnashuv yo'q.
DO $$
DECLARE r record; nn text;
BEGIN
  FOR r IN SELECT id, order_number FROM public.orders
           WHERE order_number ~ '^KDM[0-9]{4,}$' AND public.order_prefix(product_name) = 'ATZ' FOR UPDATE LOOP
    nn := 'ATZ' || substring(r.order_number from 4);
    IF EXISTS (SELECT 1 FROM public.orders WHERE order_number = nn) THEN RAISE EXCEPTION 'band: %', nn; END IF;
    UPDATE public.orders SET order_number = nn WHERE id = r.id;
    UPDATE public.business_trips SET order_number = nn WHERE order_number = r.order_number;
    INSERT INTO public.order_number_history(order_id, old_number, new_number, changed_by) VALUES (r.id, r.order_number, nn, auth.uid());
    INSERT INTO public.audit_log(actor_id, action, entity, order_id, details) VALUES (auth.uid(), 'order.renumber', 'order', r.id, r.order_number || ' → ' || nn);
  END LOOP;
END $$;
