// Kassa → «Avans» (0104): avans aniq tovar + aniq manbaga bog'lanadi va faqat o'sha kirimda yechiladi.
// Supabase'ning kerakli qismi soddalashtirib yaratiladi; 0043 (qarz tarkibi), 0049 (kirim qarzi) va 0104 haqiqiy fayllardan.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";

const STUB = `
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
CREATE TYPE public.app_role AS ENUM ('admin','warehouse','supply','cashier','chief_accountant','accountant','worker');
CREATE TYPE public.movement_direction AS ENUM ('in','out');
CREATE TABLE public.user_roles (user_id uuid, role public.app_role);
CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE AS
  $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $$;
CREATE FUNCTION public.has_any_role(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE AS
  $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id) $$;
CREATE TABLE public.profiles (id uuid PRIMARY KEY, full_name text);
CREATE TABLE public.products (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, unit text DEFAULT 'dona');
CREATE TABLE public.orders (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_number text NOT NULL);
CREATE TABLE public.entity_audit (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), entity text, entity_id uuid, action text, old_value jsonb,
  new_value jsonb, actor_id uuid, actor_name text, created_at timestamptz DEFAULT now());
CREATE TABLE public.debts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), counterparty text NOT NULL, purpose text NOT NULL,
  amount numeric NOT NULL DEFAULT 0, currency text NOT NULL DEFAULT 'UZS', status text NOT NULL DEFAULT 'open',
  paid_amount numeric NOT NULL DEFAULT 0, comment text, created_by uuid, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
CREATE TABLE public.cash_expenses (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), amount numeric NOT NULL DEFAULT 0, reason text NOT NULL DEFAULT '',
  recipient_name text, comment text, expense_date timestamptz NOT NULL DEFAULT now(), created_by uuid, created_at timestamptz NOT NULL DEFAULT now(),
  purpose text, currency text DEFAULT 'UZS', exchange_rate numeric DEFAULT 1, total_uzs numeric, payment_type text NOT NULL DEFAULT 'cash',
  debt_id uuid REFERENCES public.debts(id) ON DELETE SET NULL);
CREATE TABLE public.intake_sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), status text NOT NULL DEFAULT 'open',
  started_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz, finalized_at timestamptz, supplier text, created_by uuid);
CREATE TABLE public.intake_items (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), session_id uuid, product_id uuid, product_name text,
  unit text, quantity numeric, unit_price numeric, currency text DEFAULT 'UZS', source text, created_at timestamptz DEFAULT now());
CREATE TABLE public.stock_movements (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), product_id uuid, order_id uuid,
  direction public.movement_direction NOT NULL, quantity numeric, unit_price numeric, currency text DEFAULT 'UZS', recipient_name text,
  source text, created_by uuid, created_at timestamptz NOT NULL DEFAULT now(), intake_session_id uuid, intake_item_id uuid, reconciliation_key uuid);
`;
const MIGRATIONS = ["0043_debt_items.sql", "0049_intake_debt_payment.sql", "0104_supplier_advances.sql"]
  .map((f) => readFileSync(resolve(__dirname, "../../drizzle/migrations/" + f), "utf8"));

const ADMIN = "00000000-0000-0000-0000-00000000000a";
const WAREHOUSE = "00000000-0000-0000-0000-000000000001";

let db: PGlite;
let bolt: string;
let paint: string;

async function q<T = Record<string, any>>(sql: string, params: unknown[] = [], uid = ADMIN): Promise<T[]> {
  await db.query(`SELECT set_config('test.uid', $1, false)`, [uid]);
  return (await db.query<T>(sql, params)).rows;
}
const one = async <T = Record<string, any>>(sql: string, params: unknown[] = [], uid = ADMIN) => (await q<T>(sql, params, uid))[0];

async function advance(product: string, source: string, amount: number, opts: { order?: string; currency?: string } = {}) {
  return (await one<{ id: string }>(
    `SELECT create_supplier_advance($1, $2, $3, $4, 'cash', 12500, $5) AS id`,
    [product, source, amount, opts.currency ?? "UZS", opts.order ?? null])).id;
}

/** Sklad kirimi: nakladnoy + qatorlar → yakunlash (finalize_intake_session soddalashtirilgan ko'rinishi). */
async function intake(lines: { product: string; qty: number; price: number; source: string | null; order?: string; currency?: string }[],
  opts: { supplier?: string; debt?: boolean } = {}) {
  const s = (await one<{ id: string }>(`INSERT INTO intake_sessions(supplier, payment_type) VALUES ($1, $2) RETURNING id`,
    [opts.supplier ?? "Sanjar", opts.debt ? "debt" : "cash"], WAREHOUSE)).id;
  for (const l of lines) {
    const it = (await one<{ id: string }>(
      `INSERT INTO intake_items(session_id, product_id, product_name, unit, quantity, unit_price, currency, source) VALUES ($1,$2,'x','dona',$3,$4,$5,$6) RETURNING id`,
      [s, l.product, l.qty, l.price, l.currency ?? "UZS", l.source], WAREHOUSE)).id;
    await q(`INSERT INTO stock_movements(product_id, order_id, direction, quantity, unit_price, currency, recipient_name, source, intake_session_id, intake_item_id)
             VALUES ($1,$2,'in',$3,$4,$5,$6,$7,$8,$9)`, [l.product, l.order ?? null, l.qty, l.price, l.currency ?? "UZS", opts.supplier ?? "Sanjar", l.source, s, it], WAREHOUSE);
  }
  await q(`UPDATE intake_sessions SET status='finalized', finalized_at=now() WHERE id=$1`, [s], WAREHOUSE);
  return s;
}
const adv = async (id: string) => {
  const r = await one<{ applied_amount: string; status: string }>(`SELECT applied_amount, status FROM supplier_advances WHERE id=$1`, [id]);
  return { applied_amount: Number(r.applied_amount), status: r.status };
};

describe("Kassa → Avans (SQL)", () => {
  beforeEach(async () => {
    db = new PGlite();
    await db.exec(STUB);
    for (const m of MIGRATIONS) await db.exec(m);
    await db.query(`INSERT INTO user_roles VALUES ($1,'admin'), ($2,'warehouse')`, [ADMIN, WAREHOUSE]);
    bolt = (await db.query<{ id: string }>(`INSERT INTO products(name) VALUES ('Bolt M12') RETURNING id`)).rows[0].id;
    paint = (await db.query<{ id: string }>(`INSERT INTO products(name) VALUES ('Kraska') RETURNING id`)).rows[0].id;
    await db.query(`INSERT INTO cash_expenses(amount, reason, purpose) VALUES (1000000, 'Ta''minot', 'supply')`);
  }, 60_000);

  it("avans berilganda kassadan chiqim bo'ladi", async () => {
    const a = await advance(bolt, "Chorsu bozori", 500000);
    const e = await one(`SELECT amount, reason, advance_id FROM cash_expenses WHERE advance_id=$1`, [a]);
    expect(Number(e.amount)).toBe(500000);
    expect(e.reason).toBe("Avans (tovar uchun)");
  });

  it("aynan shu tovar shu manbadan kelsa avansdan yechiladi, ta'minot kassasiga ikkinchi marta yozilmaydi", async () => {
    const a = await advance(bolt, "Chorsu bozori", 500000);
    await intake([{ product: bolt, qty: 100, price: 3000, source: "  chorsu   BOZORI " }]);
    expect(await adv(a)).toMatchObject({ applied_amount: 300000, status: "open" });
    expect((await q(`SELECT * FROM supply_spendings`)).length).toBe(0);
    // Qolgan 200 000 keyingi kirimda; ortiqcha 100 000 ta'minot kassasidan
    await intake([{ product: bolt, qty: 100, price: 3000, source: "Chorsu bozori" }]);
    expect(await adv(a)).toMatchObject({ applied_amount: 500000, status: "closed" });
    const sp = await q<{ total: string }>(`SELECT total FROM supply_spendings`);
    expect(sp.map((r) => Number(r.total))).toEqual([100000]);
  });

  it("xuddi shu tovar boshqa manbadan kelsa avansga tegilmaydi", async () => {
    const a = await advance(bolt, "Chorsu bozori", 500000);
    await intake([{ product: bolt, qty: 100, price: 3000, source: "Abu Saxiy" }, { product: bolt, qty: 1, price: 3000, source: null }]);
    expect(await adv(a)).toMatchObject({ applied_amount: 0, status: "open" });
    expect((await q(`SELECT * FROM supply_spendings`)).length).toBe(2);
  });

  it("boshqa tovar, boshqa valyuta yoki boshqa zakaz avansga tegmaydi", async () => {
    const o1 = (await one<{ id: string }>(`INSERT INTO orders(order_number) VALUES ('SEL1') RETURNING id`)).id;
    const o2 = (await one<{ id: string }>(`INSERT INTO orders(order_number) VALUES ('SEL2') RETURNING id`)).id;
    const a = await advance(bolt, "Chorsu", 500000, { order: o1 });
    await intake([
      { product: paint, qty: 1, price: 1000, source: "Chorsu" },
      { product: bolt, qty: 1, price: 10, source: "Chorsu", currency: "USD", order: o1 },
      { product: bolt, qty: 1, price: 1000, source: "Chorsu", order: o2 },
    ]);
    expect(await adv(a)).toMatchObject({ applied_amount: 0 });
    await intake([{ product: bolt, qty: 1, price: 1000, source: "Chorsu", order: o1 }]);
    expect(await adv(a)).toMatchObject({ applied_amount: 1000 });
  });

  it("Qarz turidagi kirimda avansdan yopilgan qism qarzdan ayiriladi", async () => {
    await advance(bolt, "Chorsu", 200000);
    const s = await intake([{ product: bolt, qty: 100, price: 3000, source: "Chorsu" }], { debt: true });
    const d = await one<{ amount: string }>(`SELECT amount FROM debts WHERE intake_session_id=$1`, [s]);
    expect(Number(d.amount)).toBe(100000);
  });

  it("kirim harakati o'chirilsa avans qayta ochiladi; ishlatilgan avansni bekor qilib bo'lmaydi", async () => {
    const a = await advance(bolt, "Chorsu", 300000);
    const s = await intake([{ product: bolt, qty: 100, price: 3000, source: "Chorsu" }]);
    expect((await adv(a)).status).toBe("closed");
    await expect(q(`SELECT cancel_supplier_advance($1)`, [a])).rejects.toThrow(/bekor qilib bo'lmaydi/);
    await expect(q(`DELETE FROM cash_expenses WHERE advance_id=$1`, [a])).rejects.toThrow(/o'chirib bo'lmaydi/);
    await expect(q(`UPDATE cash_expenses SET amount=1 WHERE advance_id=$1`, [a])).rejects.toThrow(/Avans bo'limida/);
    await q(`DELETE FROM stock_movements WHERE intake_session_id=$1`, [s]);
    expect(await adv(a)).toMatchObject({ applied_amount: 0, status: "open" });
    await q(`SELECT cancel_supplier_advance($1, 'Sotuvchi qaytardi')`, [a]);
    expect((await adv(a)).status).toBe("cancelled");
    expect((await q(`SELECT 1 FROM cash_expenses WHERE advance_id=$1`, [a])).length).toBe(0);
  });

  it("avansni faqat Admin yoki Bosh buxgalter beradi; sverka harakati avansga tegmaydi", async () => {
    await expect(q(`SELECT create_supplier_advance($1, 'Chorsu', 1000)`, [bolt], WAREHOUSE)).rejects.toThrow(/ruxsat/);
    const a = await advance(bolt, "Chorsu", 1000);
    await q(`INSERT INTO stock_movements(product_id, direction, quantity, unit_price, source, intake_item_id, reconciliation_key)
             VALUES ($1,'in',1,1000,'Chorsu',gen_random_uuid(),gen_random_uuid())`, [bolt]);
    expect((await adv(a)).applied_amount).toBe(0);
  });
});
