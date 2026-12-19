-- 0103: Kassa chiqimi Ta'minot kassasiga faqat sabab «Ta'minot…» bo'lsa yoki aniq tanlansa o'tadi.
-- Xato: «Ta'minotga berish» tugmasi bilan ochilib, sababi boshqasiga o'zgartirilgan chiqim ham Ta'minotga kirim bo'lib qolardi
-- (masalan 27.11 dagi «B блок қурилиш» 500$). «Ta`minot 2 …» kabi sabablar Ta'minot 2 o'rniga 1-ga tushardi.
CREATE OR REPLACE FUNCTION public.set_cash_expense_supply_purpose()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r text := regexp_replace(lower(btrim(translate(coalesce(NEW.reason,''), '’`ʼ‘', ''''''''''))), '\s+', ' ', 'g');
BEGIN
  IF r ~ '^(ta''?minot|ta minot|таъминот|таминот) ?2' THEN
    NEW.purpose := 'supply2';
  ELSIF r ~ '^(ta''?minot|ta minot|таъминот|таминот)( |$)' THEN
    NEW.purpose := 'supply';
  END IF;
  RETURN NEW;
END $$;

-- Ma'lumotni tuzatish (eski qiymat entity_audit da saqlanadi)
INSERT INTO public.entity_audit(entity, entity_id, action, old_value, new_value, actor_id)
SELECT 'cash_expenses', id, 'purpose_fix', jsonb_build_object('purpose', purpose), jsonb_build_object('purpose', NULL, 'reason', reason), auth.uid()
FROM public.cash_expenses WHERE id = 'c15eab72-d5c9-49f0-b522-56dff59909f3' AND purpose IS NOT NULL;
UPDATE public.cash_expenses SET purpose = NULL WHERE id = 'c15eab72-d5c9-49f0-b522-56dff59909f3';   -- B блок қурилиш 500$

INSERT INTO public.entity_audit(entity, entity_id, action, old_value, new_value, actor_id)
SELECT 'cash_expenses', id, 'purpose_fix', jsonb_build_object('purpose', purpose), jsonb_build_object('purpose', 'supply2', 'reason', reason), auth.uid()
FROM public.cash_expenses WHERE id = '2aab981f-33ad-423a-89be-8be5c4bfb705' AND purpose IS DISTINCT FROM 'supply2';
UPDATE public.cash_expenses SET reason = reason WHERE id = '2aab981f-33ad-423a-89be-8be5c4bfb705';  -- «Ta`minot 2 Shovkat» → trigger supply2

-- 26.10 «Gidravlika shlank mikserga Shovkat aka» 590 000 so'm — Shovkatga (Ta'minot 2) berilgan, 1-da turgan edi.
INSERT INTO public.entity_audit(entity, entity_id, action, old_value, new_value, actor_id)
SELECT 'cash_expenses', id, 'purpose_fix', jsonb_build_object('purpose', purpose, 'reason', reason), jsonb_build_object('purpose', 'supply2', 'reason', 'Ta''minot 2'), auth.uid()
FROM public.cash_expenses WHERE id = '37d56d95-be25-41c5-b953-ed9d577c69a2' AND purpose IS DISTINCT FROM 'supply2';
UPDATE public.cash_expenses SET reason = 'Ta''minot 2' WHERE id = '37d56d95-be25-41c5-b953-ed9d577c69a2';
