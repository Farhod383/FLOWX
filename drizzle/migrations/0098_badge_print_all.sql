-- Bejik chiqarish hamma uchun: ERPga kirgan har bir foydalanuvchi faol xodimlar bejigini PDF qila oladi.
-- Faqat o'qish (chop etish uchun). Bejik raqamini o'zgartirish avvalgidek faqat Admin 2 (set_employee_badge).
CREATE OR REPLACE FUNCTION public.get_employee_badges_for_print()
RETURNS TABLE(id uuid, full_name text, "position" text, department text, hire_date date, photo_url text, badge_code text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT e.id, e.full_name::text, e.position::text, e.department::text, e.hire_date::date, e.photo_url::text, e.badge_code::text
  FROM public.employees e
  WHERE auth.uid() IS NOT NULL AND e.status = 'active'
  ORDER BY e.full_name
$$;
REVOKE ALL ON FUNCTION public.get_employee_badges_for_print() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_employee_badges_for_print() TO authenticated, service_role;
