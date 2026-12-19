-- 0101: Kunlik topshiriqlarda faqat o'sha kuni davomat botida bejigi skanerlangan xodimlar.
-- Bot skanlari botning alohida Supabase loyihasida (davomat_events, «at» = Toshkent vaqti).
-- ERP ularni sinxron http kengaytmasi bilan o'qiydi; manzil va service_role kaliti Vault'da:
--   select vault.create_secret('https://<bot-loyiha>.supabase.co', 'davomat_bot_url');
--   select vault.create_secret('<bot service_role kaliti>', 'davomat_bot_key');
-- Kalit hech qachon brauzerga chiqmaydi: funksiya faqat xodim id larini qaytaradi.
CREATE EXTENSION IF NOT EXISTS http WITH SCHEMA extensions;

CREATE OR REPLACE FUNCTION public.daily_task_scanned_employees(_day date)
RETURNS SETOF uuid LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE
  u text := rtrim((SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'davomat_bot_url' LIMIT 1), '/');
  k text := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'davomat_bot_key' LIMIT 1);
  r extensions.http_response;
  codes text[];
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  IF u IS NULL OR k IS NULL THEN RAISE EXCEPTION 'davomat_bot_not_configured'; END IF;
  SELECT * INTO r FROM extensions.http((
    'GET',
    u || '/rest/v1/davomat_events?select=code&at=gte.' || _day || 'T00:00:00&at=lt.' || (_day + 1) || 'T00:00:00&limit=10000',
    ARRAY[extensions.http_header('apikey', k), extensions.http_header('Authorization', 'Bearer ' || k)],
    NULL, NULL)::extensions.http_request);
  IF r.status <> 200 THEN RAISE EXCEPTION 'davomat_bot_http_%', r.status; END IF;
  SELECT coalesce(array_agg(DISTINCT public.normalize_employee_badge(x->>'code')), '{}')
    INTO codes FROM jsonb_array_elements(r.content::jsonb) x;
  RETURN QUERY
    SELECT e.id FROM public.employees e
    WHERE e.badge_code = ANY(codes)
       OR EXISTS (SELECT 1 FROM public.employee_badge_aliases a WHERE a.employee_id = e.id AND a.code = ANY(codes));
END $$;

REVOKE ALL ON FUNCTION public.daily_task_scanned_employees(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.daily_task_scanned_employees(date) TO authenticated;
