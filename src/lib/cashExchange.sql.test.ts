import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, expect, it } from "vitest";

const read = (f: string) => readFileSync(resolve(__dirname, "../../drizzle/migrations", f), "utf8");
let db: PGlite;

const balance = async () => {
  const { rows } = await db.query<{ usd: string; uzs: string }>(
    "select public.cash_available('USD','cash') usd, public.cash_available('UZS','cash') uzs");
  return { usd: Number(rows[0].usd), uzs: Number(rows[0].uzs) };
};

beforeAll(async () => {
  db = new PGlite();
  const row = `id uuid primary key default gen_random_uuid(), amount numeric, currency text, exchange_rate numeric,
    total_uzs numeric, payment_type text, comment text, created_by uuid, created_at timestamptz default now()`;
  await db.exec(`
    create role authenticated;
    create schema auth;
    create function auth.uid() returns uuid language sql as $$ select '00000000-0000-4000-8000-000000000001'::uuid $$;
    create table public.user_roles(user_id uuid, role text);
    create function public.has_role(_u uuid, _r text) returns boolean language sql as $$ select exists(select 1 from public.user_roles where user_id=_u and role=_r) $$;
    insert into public.user_roles values (auth.uid(), 'chief_accountant');
    create table public.cash_expenses(${row}, reason text, recipient_name text);
    create table public.cash_incomes(${row}, source text);
    create table public.cash_expense_reasons(name text unique, sort_order int);
  `);
  await db.exec(read("0022_cash_balance_guards_and_exchange.sql"));
  // Amaldagi (oxirgi) cash_exchange — 0040 dan; faylning qolgan qismi RLS.
  const m = read("0040_kassa_only_chief_accountant.sql").match(/CREATE OR REPLACE FUNCTION public\.cash_exchange[\s\S]*?\$function\$;/);
  await db.exec(m![0]);
  await db.exec(`
    create trigger guard before insert or update on public.cash_expenses for each row execute function public.enforce_nonnegative_cash_balance();
    insert into public.cash_incomes(amount,currency,payment_type) values (5000,'USD','cash'),(24240000,'UZS','cash');
  `);
}, 60_000);

const exchange = (from: string, amount: number, to: string, rate: number) =>
  db.query("select public.cash_exchange($1,'cash',$2,$3,'cash',$4,'test','Test')", [from, amount, to, rate]);

it("dollar → so'm: dollar kamayadi, so'm ko'payadi", async () => {
  await exchange("USD", 1000, "UZS", 12120);
  expect(await balance()).toEqual({ usd: 4000, uzs: 36360000 });
});

it("so'm → dollar: so'm kamayadi, dollar ko'payadi", async () => {
  await exchange("UZS", 24240000, "USD", 12120);
  expect(await balance()).toEqual({ usd: 6000, uzs: 12120000 });
});

it("mablag' yetmasa hech qaysi tomoni yozilmaydi", async () => {
  await expect(exchange("USD", 9999, "UZS", 12120)).rejects.toThrow(/yetarli emas/);
  expect(await balance()).toEqual({ usd: 6000, uzs: 12120000 });
});
