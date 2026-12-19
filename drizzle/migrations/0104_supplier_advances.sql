-- Kassa → «Avans»: hali kelmagan tovar uchun oldindan to'lov (0104).
--
-- * Avans aniq tovarga (product_id) va aniq manbaga (source — tovar qayerdan/kimdan olinadi) bog'lanadi;
--   ixtiyoriy ravishda zakazga ham (order_id). To'lov paytida asosiy kassadan oddiy chiqim (cash_expenses) bo'lib chiqadi.
-- * Sklad kirimi yakunlanganda (stock_movements, direction='in', intake_item_id bor) — xuddi shu tovar, xuddi shu manba
--   (va avansda zakaz bo'lsa — xuddi shu zakaz) va bir xil valyuta bo'lsa, tovar summasi avansdan yechiladi (FIFO).
--   Boshqa manbadan kelgan xuddi shu tovar avansga tegmaydi.
-- * Avansdan yopilgan qism Ta'minot kassalaridan (supply_spendings/supply2_spendings) ikkinchi marta ayirilmaydi,
--   «Qarz» turidagi kirimda esa qarz summasidan ayiriladi («Avansdan yopildi» qatori).
-- * Sverka (reconciliation_key) harakatlari avansga tegmaydi.

-- Manba nomini solishtirish uchun: katta-kichik harf va ortiqcha bo'sh joylar hisobga olinmaydi.
CREATE OR REPLACE FUNCTION public.advance_source_key(_s text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$ SELECT nullif(lower(regexp_replace(btrim(coalesce(_s, '')), '\s+', ' ', 'g')), '') $$;

CREATE TABLE public.supplier_advances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id),
  product_name text NOT NULL,
  source text NOT NULL,
  source_key text GENERATED ALWAYS AS (public.advance_source_key(source)) STORED,
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  quantity numeric,
  amount numeric NOT NULL,
  currency text NOT NULL DEFAULT 'UZS',
  payment_type text NOT NULL DEFAULT 'cash',
  applied_amount numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'open',
  comment text,
  cash_expense_id uuid,
  paid_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  created_by uuid,
  created_by_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT supplier_advance_amount CHECK (amount > 0 AND amount::text NOT IN ('NaN','Infinity','-Infinity')),
  CONSTRAINT supplier_advance_qty CHECK (quantity IS NULL OR quantity > 0),
  CONSTRAINT supplier_advance_currency CHECK (currency IN ('UZS','USD')),
  CONSTRAINT supplier_advance_pt CHECK (payment_type IN ('cash','transfer','corporate_card')),
  CONSTRAINT supplier_advance_status CHECK (status IN ('open','closed','cancelled')),
  CONSTRAINT supplier_advance_source CHECK (public.advance_source_key(source) IS NOT NULL),
  CONSTRAINT supplier_advance_applied CHECK (applied_amount >= 0 AND applied_amount <= amount)
);
CREATE INDEX supplier_advances_match ON public.supplier_advances(product_id, source_key, currency) WHERE status = 'open';

-- Avansning qaysi kirim harakatiga qancha ishlatilgani.
CREATE TABLE public.supplier_advance_uses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  advance_id uuid NOT NULL REFERENCES public.supplier_advances(id) ON DELETE CASCADE,
  stock_movement_id uuid NOT NULL REFERENCES public.stock_movements(id) ON DELETE CASCADE,
  intake_session_id uuid,
  amount numeric NOT NULL CHECK (amount > 0),
  currency text NOT NULL CHECK (currency IN ('UZS','USD')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (advance_id, stock_movement_id)
);
CREATE INDEX supplier_advance_uses_movement ON public.supplier_advance_uses(stock_movement_id);
CREATE INDEX supplier_advance_uses_session ON public.supplier_advance_uses(intake_session_id);

ALTER TABLE public.supplier_advances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_advance_uses ENABLE ROW LEVEL SECURITY;
-- Yozish faqat quyidagi SECURITY DEFINER funksiyalar orqali; o'qish kassa/sklad bilan ishlaydiganlarga.
CREATE POLICY supplier_advances_read ON public.supplier_advances FOR SELECT TO authenticated USING (
  public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'chief_accountant') OR public.has_role(auth.uid(),'accountant')
  OR public.has_role(auth.uid(),'cashier') OR public.has_role(auth.uid(),'warehouse') OR public.has_role(auth.uid(),'supply'));
CREATE POLICY supplier_advance_uses_read ON public.supplier_advance_uses FOR SELECT TO authenticated USING (
  public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'chief_accountant') OR public.has_role(auth.uid(),'accountant')
  OR public.has_role(auth.uid(),'cashier') OR public.has_role(auth.uid(),'warehouse') OR public.has_role(auth.uid(),'supply'));
GRANT SELECT ON public.supplier_advances, public.supplier_advance_uses TO authenticated;
GRANT ALL ON public.supplier_advances, public.supplier_advance_uses TO service_role;

ALTER TABLE public.cash_expenses ADD COLUMN IF NOT EXISTS advance_id uuid REFERENCES public.supplier_advances(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS cash_expenses_advance_uidx ON public.cash_expenses(advance_id) WHERE advance_id IS NOT NULL;
ALTER TABLE public.debt_items ADD COLUMN IF NOT EXISTS advance_adjust boolean NOT NULL DEFAULT false;

-- ---------------------------------------------------------------------------------------------
-- Avans berish: avans + asosiy kassadan chiqim bitta tranzaksiyada (kassa balansi triggeri tekshiradi).
CREATE OR REPLACE FUNCTION public.create_supplier_advance(
  _product_id uuid, _source text, _amount numeric, _currency text DEFAULT 'UZS', _payment_type text DEFAULT 'cash',
  _exchange_rate numeric DEFAULT 1, _order_id uuid DEFAULT NULL, _quantity numeric DEFAULT NULL, _comment text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p record; a_id uuid; e_id uuid; rate numeric; actor text; order_no text;
BEGIN
  IF auth.uid() IS NULL OR NOT (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'chief_accountant')) THEN
    RAISE EXCEPTION 'Avans berishga ruxsat yo''q' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT id, name INTO p FROM public.products WHERE id = _product_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Tovarni tanlang'; END IF;
  IF public.advance_source_key(_source) IS NULL THEN RAISE EXCEPTION 'Manbani (qayerdan olinadi) kiriting'; END IF;
  IF _amount IS NULL OR _amount <= 0 OR _amount::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Summa 0 dan katta bo''lishi kerak'; END IF;
  IF coalesce(_currency,'') NOT IN ('UZS','USD') THEN RAISE EXCEPTION 'Valyuta UZS yoki USD bo''lishi kerak'; END IF;
  IF coalesce(_payment_type,'') NOT IN ('cash','transfer','corporate_card') THEN RAISE EXCEPTION 'To''lov turi noto''g''ri'; END IF;
  IF _quantity IS NOT NULL AND _quantity <= 0 THEN RAISE EXCEPTION 'Miqdor 0 dan katta bo''lishi kerak'; END IF;
  rate := CASE WHEN _currency = 'UZS' THEN 1 ELSE _exchange_rate END;
  IF rate IS NULL OR rate <= 0 THEN RAISE EXCEPTION '1 % uchun kursni kiriting', _currency; END IF;
  IF _order_id IS NOT NULL THEN
    SELECT order_number INTO order_no FROM public.orders WHERE id = _order_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Zakaz topilmadi'; END IF;
  END IF;
  SELECT full_name INTO actor FROM public.profiles WHERE id = auth.uid();

  INSERT INTO public.supplier_advances (product_id, product_name, source, order_id, quantity, amount, currency, payment_type, comment, created_by, created_by_name)
  VALUES (p.id, p.name, btrim(_source), _order_id, _quantity, _amount, _currency, _payment_type, nullif(btrim(coalesce(_comment,'')), ''), auth.uid(), actor)
  RETURNING id INTO a_id;

  INSERT INTO public.cash_expenses (amount, currency, exchange_rate, total_uzs, reason, payment_type, recipient_name, comment, created_by, advance_id)
  VALUES (_amount, _currency, rate, round(_amount * rate, 2), 'Avans (tovar uchun)', _payment_type, btrim(_source),
          concat_ws(' · ', 'Avans: ' || p.name, 'manba: ' || btrim(_source), CASE WHEN order_no IS NOT NULL THEN 'zakaz ' || order_no END,
                    nullif(btrim(coalesce(_comment,'')), '')),
          auth.uid(), a_id)
  RETURNING id INTO e_id;
  UPDATE public.supplier_advances SET cash_expense_id = e_id WHERE id = a_id;

  INSERT INTO public.entity_audit (entity, entity_id, action, new_value, actor_id, actor_name)
  VALUES ('supplier_advances', a_id, 'Avans berildi',
          jsonb_build_object('product', p.name, 'source', btrim(_source), 'amount', _amount, 'currency', _currency, 'order_id', _order_id), auth.uid(), actor);
  RETURN a_id;
END $$;

-- Bekor qilish (faqat Admin, faqat hali ishlatilmagan avans): kassa chiqimi o'chadi — pul kassaga qaytadi.
CREATE OR REPLACE FUNCTION public.cancel_supplier_advance(_id uuid, _reason text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.supplier_advances%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') THEN
    RAISE EXCEPTION 'Avansni faqat Admin bekor qila oladi' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO a FROM public.supplier_advances WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Avans topilmadi'; END IF;
  IF a.status = 'cancelled' THEN RETURN; END IF;
  IF a.applied_amount > 0 OR EXISTS (SELECT 1 FROM public.supplier_advance_uses WHERE advance_id = _id) THEN
    RAISE EXCEPTION 'Avansdan tovar uchun yechilgan — bekor qilib bo''lmaydi';
  END IF;
  UPDATE public.supplier_advances SET status = 'cancelled', closed_at = now(),
    comment = concat_ws(' · ', comment, 'Bekor qilindi' || coalesce(': ' || nullif(btrim(_reason), ''), '')) WHERE id = _id;
  DELETE FROM public.cash_expenses WHERE advance_id = _id;
  INSERT INTO public.entity_audit (entity, entity_id, action, old_value, actor_id, actor_name)
  VALUES ('supplier_advances', _id, 'Avans bekor qilindi', to_jsonb(a), auth.uid(), (SELECT full_name FROM public.profiles WHERE id = auth.uid()));
END $$;

REVOKE ALL ON FUNCTION public.create_supplier_advance(uuid,text,numeric,text,text,numeric,uuid,numeric,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_supplier_advance(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_supplier_advance(uuid,text,numeric,text,text,numeric,uuid,numeric,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_supplier_advance(uuid,text) TO authenticated;

-- Avansga bog'langan kassa chiqimi: summasi/valyutasi faqat avans orqali; o'chirilsa avans bekor bo'ladi (ishlatilmagan bo'lsa).
CREATE OR REPLACE FUNCTION public.trg_cash_expense_advance_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.advance_id IS NOT NULL THEN
      IF EXISTS (SELECT 1 FROM public.supplier_advance_uses WHERE advance_id = OLD.advance_id) THEN
        RAISE EXCEPTION 'Bu chiqim avans — undan tovar uchun yechilgan, o''chirib bo''lmaydi';
      END IF;
      UPDATE public.supplier_advances SET status = 'cancelled', closed_at = coalesce(closed_at, now())
        WHERE id = OLD.advance_id AND status <> 'cancelled';
    END IF;
    RETURN OLD;
  END IF;
  IF OLD.advance_id IS NOT NULL AND (NEW.advance_id IS DISTINCT FROM OLD.advance_id OR NEW.amount IS DISTINCT FROM OLD.amount
      OR NEW.currency IS DISTINCT FROM OLD.currency OR NEW.payment_type IS DISTINCT FROM OLD.payment_type) THEN
    RAISE EXCEPTION 'Bu chiqim avans — summani Kassa → Avans bo''limida boshqaring';
  END IF;
  IF OLD.advance_id IS NULL AND NEW.advance_id IS NOT NULL THEN
    RAISE EXCEPTION 'Avans faqat Kassa → Avans bo''limidan beriladi';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_cash_expense_advance_guard BEFORE UPDATE OR DELETE ON public.cash_expenses
  FOR EACH ROW EXECUTE FUNCTION public.trg_cash_expense_advance_guard();

-- ---------------------------------------------------------------------------------------------
-- «Qarz» turidagi kirimda avansdan yopilgan qism qarzdan ayiriladi (valyuta bo'yicha bitta manfiy qator).
CREATE OR REPLACE FUNCTION public.sync_intake_advance_debt(_session_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d_id uuid;
BEGIN
  IF _session_id IS NULL THEN RETURN; END IF;
  SELECT id INTO d_id FROM public.debts WHERE intake_session_id = _session_id;
  IF d_id IS NULL THEN RETURN; END IF;
  DELETE FROM public.debt_items WHERE debt_id = d_id AND advance_adjust;
  INSERT INTO public.debt_items (debt_id, item_name, quantity, unit_price, currency, sort_order, advance_adjust)
  SELECT d_id, 'Avansdan yopildi', 1, -sum(u.amount), u.currency, 100000, true
    FROM public.supplier_advance_uses u WHERE u.intake_session_id = _session_id GROUP BY u.currency;
END $$;

-- Avans qoldig'i va holati ishlatilishlardan qayta hisoblanadi (harakat o'chirilsa avans qayta ochiladi).
CREATE OR REPLACE FUNCTION public.trg_supplier_advance_uses_sync() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a_id uuid := coalesce(NEW.advance_id, OLD.advance_id); used numeric;
BEGIN
  SELECT coalesce(sum(amount), 0) INTO used FROM public.supplier_advance_uses WHERE advance_id = a_id;
  UPDATE public.supplier_advances SET applied_amount = used,
    status = CASE WHEN status = 'cancelled' THEN status WHEN used >= amount THEN 'closed' ELSE 'open' END,
    closed_at = CASE WHEN status = 'cancelled' THEN closed_at WHEN used >= amount THEN coalesce(closed_at, now()) ELSE NULL END
  WHERE id = a_id;
  PERFORM public.sync_intake_advance_debt(coalesce(NEW.intake_session_id, OLD.intake_session_id));
  RETURN NULL;
END $$;
CREATE TRIGGER trg_supplier_advance_uses_sync AFTER INSERT OR DELETE ON public.supplier_advance_uses
  FOR EACH ROW EXECUTE FUNCTION public.trg_supplier_advance_uses_sync();

-- Sklad kirimi: aynan shu tovar + aynan shu manba (+ zakaz, agar avansda ko'rsatilgan bo'lsa) → avansdan yechish.
CREATE OR REPLACE FUNCTION public.trg_stock_movement_apply_advance() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a record; left_amt numeric; take numeric; cur text;
BEGIN
  IF NEW.direction <> 'in' OR NEW.intake_item_id IS NULL OR NEW.product_id IS NULL OR NEW.reconciliation_key IS NOT NULL
     OR public.advance_source_key(NEW.source) IS NULL THEN
    RETURN NULL;
  END IF;
  left_amt := round(coalesce(NEW.quantity, 0) * coalesce(NEW.unit_price, 0), 2);
  IF left_amt <= 0 THEN RETURN NULL; END IF;
  cur := upper(coalesce(NEW.currency, 'UZS'));
  FOR a IN
    SELECT id, amount, applied_amount FROM public.supplier_advances
     WHERE status = 'open' AND product_id = NEW.product_id AND currency = cur
       AND source_key = public.advance_source_key(NEW.source)
       AND (order_id IS NULL OR order_id IS NOT DISTINCT FROM NEW.order_id)
     ORDER BY (order_id IS NULL), paid_at, created_at
     FOR UPDATE
  LOOP
    take := least(left_amt, a.amount - a.applied_amount);
    CONTINUE WHEN take <= 0;
    INSERT INTO public.supplier_advance_uses (advance_id, stock_movement_id, intake_session_id, amount, currency)
    VALUES (a.id, NEW.id, NEW.intake_session_id, take, cur);
    left_amt := left_amt - take;
    EXIT WHEN left_amt <= 0;
  END LOOP;
  RETURN NULL;
END $$;
CREATE TRIGGER trg_stock_movement_apply_advance AFTER INSERT ON public.stock_movements
  FOR EACH ROW EXECUTE FUNCTION public.trg_stock_movement_apply_advance();

-- Qarz yaratilgandan keyin (trg_intake_session_debt_upd dan so'ng — trigger nomi alifbo bo'yicha keyin) tuzatish qatori qo'yiladi.
CREATE OR REPLACE FUNCTION public.trg_intake_session_zadvance() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'finalized' THEN PERFORM public.sync_intake_advance_debt(NEW.id); END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER trg_intake_session_zadvance AFTER INSERT OR UPDATE ON public.intake_sessions
  FOR EACH ROW EXECUTE FUNCTION public.trg_intake_session_zadvance();

-- ---------------------------------------------------------------------------------------------
-- Ta'minot kassalari: avansdan yopilgan qism ikkinchi marta ayirilmaydi (ustunlar o'zgarmaydi).
CREATE OR REPLACE VIEW public.supply_spendings WITH (security_invoker=true) AS
SELECT m.id AS stock_movement_id,m.created_at,coalesce(p.name,ii.product_name) AS product_name,m.quantity,coalesce(p.unit,ii.unit) AS unit,m.unit_price,round(m.quantity*m.unit_price,2)-coalesce(adv.amount,0) AS total,upper(coalesce(m.currency,'UZS')) AS currency,m.recipient_name AS brought_by,m.source,m.order_id,o.order_number,m.created_by
FROM public.stock_movements m LEFT JOIN public.products p ON p.id=m.product_id LEFT JOIN public.intake_items ii ON ii.id=m.intake_item_id LEFT JOIN public.orders o ON o.id=m.order_id LEFT JOIN public.intake_sessions s ON s.id=m.intake_session_id
LEFT JOIN (SELECT stock_movement_id, sum(amount) AS amount FROM public.supplier_advance_uses GROUP BY stock_movement_id) adv ON adv.stock_movement_id=m.id
WHERE m.direction='in' AND lower(btrim(coalesce(m.recipient_name,'')))=ANY(ARRAY['sanjar','санжар']) AND m.created_at>=(SELECT min(coalesce(e.expense_date,e.created_at)) FROM public.cash_expenses e WHERE e.purpose='supply') AND coalesce(s.payment_type,'cash')<>'debt' AND m.reconciliation_key IS NULL
  AND round(m.quantity*m.unit_price,2)-coalesce(adv.amount,0) > 0;
CREATE OR REPLACE VIEW public.supply2_spendings WITH (security_invoker=true) AS
SELECT m.id AS stock_movement_id,m.created_at,coalesce(p.name,ii.product_name) AS product_name,m.quantity,coalesce(p.unit,ii.unit) AS unit,m.unit_price,round(m.quantity*m.unit_price,2)-coalesce(adv.amount,0) AS total,upper(coalesce(m.currency,'UZS')) AS currency,m.recipient_name AS brought_by,m.source,m.order_id,o.order_number,m.created_by
FROM public.stock_movements m LEFT JOIN public.products p ON p.id=m.product_id LEFT JOIN public.intake_items ii ON ii.id=m.intake_item_id LEFT JOIN public.orders o ON o.id=m.order_id LEFT JOIN public.intake_sessions s ON s.id=m.intake_session_id
LEFT JOIN (SELECT stock_movement_id, sum(amount) AS amount FROM public.supplier_advance_uses GROUP BY stock_movement_id) adv ON adv.stock_movement_id=m.id
WHERE m.direction='in' AND lower(btrim(coalesce(m.recipient_name,'')))=ANY(ARRAY['shovkat','шовкат','shavkat','шавкат']) AND coalesce(s.payment_type,'cash')<>'debt' AND m.reconciliation_key IS NULL
  AND round(m.quantity*m.unit_price,2)-coalesce(adv.amount,0) > 0;
