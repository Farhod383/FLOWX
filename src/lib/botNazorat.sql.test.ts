// 0109 migratsiyasini PGlite ichida tekshiradi; Vault soxta.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

const A = "00000000-0000-0000-0000-00000000000a", B = "00000000-0000-0000-0000-00000000000b", C = "00000000-0000-0000-0000-00000000000c";
const KEY = "k".repeat(32);
let db: PGlite;
const call = async (key = KEY) => (await db.query<{ r: any }>("SELECT bot_nazorat($1, '2026-12-27', '2026-12-28') r", [key])).rows[0].r;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE SCHEMA vault;
    CREATE TABLE vault.decrypted_secrets (name text, decrypted_secret text);
    INSERT INTO vault.decrypted_secrets VALUES ('bot_staff_key', '${KEY}');
    CREATE TYPE public.app_role AS ENUM ('admin','supply','warehouse');
    CREATE TABLE profiles (id uuid, full_name text); CREATE TABLE user_roles (user_id uuid, role app_role);
    CREATE TABLE orders (id uuid, order_number text);
    CREATE TABLE order_supply_requests (id uuid DEFAULT gen_random_uuid(), order_id uuid, product_name text, quantity numeric, unit text, status text,
      required_date date, fulfilled_at timestamptz, created_by uuid, created_at timestamptz);
    CREATE TABLE products (id int, name text, unit text); INSERT INTO products VALUES (1, 'Краска 201', 'dona');
    CREATE TABLE stock_movements (product_id int, direction text, quantity numeric, created_at timestamptz);
    INSERT INTO stock_movements VALUES (1, 'in', 180, '2026-12-28 05:00+00'), (1, 'out', 5, '2026-12-28 05:00+00'), (1, 'in', 9, '2026-12-01 05:00+00');
    CREATE TABLE metal_stock (id int, metal_type text, length_mm numeric, width_mm numeric, thickness_mm numeric); INSERT INTO metal_stock VALUES (1, 'List', 6000, 1500, 4.0);
    CREATE TABLE metal_movements (stock_id int, direction text, quantity numeric, created_at timestamptz); INSERT INTO metal_movements VALUES (1, 'in', 3, '2026-12-28 06:00+00');
    CREATE TABLE audit_log (actor_id uuid, created_at timestamptz); CREATE TABLE notifications (created_by uuid, created_at timestamptz);
    CREATE TABLE boshqa (created_by text, created_at timestamptz);
    INSERT INTO profiles VALUES ('${A}', 'Aliyev Ali'), ('${B}', 'Baratov Bek'), ('${C}', 'Rolsiz Odam');
    INSERT INTO user_roles VALUES ('${A}', 'supply'), ('${A}', 'warehouse'), ('${B}', 'warehouse');
    INSERT INTO order_supply_requests(product_name, quantity, unit, status, created_by, created_at) VALUES
      ('Kraska', 5, 'kg', 'pending', '${A}', '2026-12-28 05:00:10+00'), ('Eski ochiq', 1, 'dona', 'pending', '${B}', '2026-11-01 05:00+00'),
      ('Eski yopiq', 1, 'dona', 'fulfilled', '${B}', '2026-11-01 05:00+00');
    INSERT INTO audit_log VALUES ('${A}', '2026-12-28 05:00:12+00'), ('${A}', '2026-12-28 09:00+00'), ('${A}', '2026-12-28 19:30+00'), ('${B}', '2026-12-27 18:00+00');
    INSERT INTO notifications VALUES ('${B}', '2026-12-28 06:00+00');`);
  const sql = readFileSync(resolve(__dirname, "../../drizzle/migrations/0109_bot_nazorat.sql"), "utf8");
  await db.exec(sql); await db.exec(sql);
}, 60000);

describe("0109 bot_nazorat", () => {
  it("kalitsiz yopiq", async () => { await expect(call("x")).rejects.toThrow(/Ruxsat/); });
  it("yangi va hali bajarilmagan so'rovlarni beradi", async () => {
    expect((await call()).supply.map((x: any) => x.name)).toEqual(["Eski ochiq", "Kraska"]);
  });
  it("sklad va metall kirimini beradi, chiqim va eskisini emas", async () => {
    expect((await call()).intake.map((x: any) => [x.name, x.qty])).toEqual([["Краска 201", 180], ["List 4mm 1500x6000", 3]]);
  });
  it("faollik Toshkent kuni bo'yicha, bir daqiqadagi yozuvlar bitta, bildirishnoma hisobga kirmaydi", async () => {
    expect((await call()).users.map((x: any) => [x.name, x.roles, x.acts])).toEqual([["Aliyev Ali", "supply, warehouse", 2], ["Baratov Bek", "warehouse", 0]]);
  });
});
