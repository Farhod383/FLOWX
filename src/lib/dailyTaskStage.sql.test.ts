// 0106: kunlik topshiriq ↔ bosqich triggerlari haqiqiy Postgres (PGlite) ichida.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { workKind } from "./dailyTaskStage";
import { beforeEach, describe, expect, it } from "vitest";

const STUB = `
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
CREATE TYPE public.app_role AS ENUM ('admin','marketing','manager','otk');
CREATE TYPE public.order_status AS ENUM ('pending','in_progress','completed','delayed','cancelled');
CREATE TYPE public.stage_status AS ENUM ('pending','in_progress','completed');
CREATE TABLE public.user_roles (user_id uuid, role public.app_role);
CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE AS
  $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $$;
CREATE TABLE public.profiles (id uuid, full_name text);
CREATE TABLE public.employees (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text, status text, position text);
CREATE TABLE public.daily_task_employee_aliases (alias_id uuid, canonical_id uuid);
CREATE TABLE public.orders (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_number text, status public.order_status NOT NULL DEFAULT 'pending', updated_at timestamptz DEFAULT now());
CREATE TABLE public.order_stages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid REFERENCES public.orders(id), name text, stage_order int,
  status public.stage_status NOT NULL DEFAULT 'pending', worker_id uuid, worker_name text, started_at timestamptz, finished_at timestamptz,
  qc_required boolean DEFAULT true, qc_passed boolean, otk_comment text, otk_checked_at timestamptz);
CREATE TABLE public.entity_audit (id uuid DEFAULT gen_random_uuid(), entity text, entity_id uuid, action text, old_value jsonb, actor_name text);
CREATE TABLE public.audit_log (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_id uuid, actor_name text, action text NOT NULL, entity text, order_id uuid, stage_id uuid, details text);
`;
const mig = (f: string) => readFileSync(resolve(__dirname, "../../drizzle/migrations/" + f), "utf8");
const lock = mig("0058_sverka_final_stock_daily_task_lock.sql");
const guardFn = lock.slice(lock.indexOf("CREATE OR REPLACE FUNCTION public.daily_tasks_guard()"));
const U = { manager: "00000000-0000-0000-0000-000000000001", otk: "00000000-0000-0000-0000-000000000002", admin: "00000000-0000-0000-0000-000000000003" };

let db: PGlite, order: string, s1: string, s2: string, ali: string, vali: string;
const as = async (who: keyof typeof U, sql: string, p: unknown[] = []) => {
  await db.query(`SELECT set_config('test.uid', $1, false)`, [U[who]]);
  return (await db.query<any>(sql, p)).rows;
};
const stage = async (id: string) => (await as("admin", "SELECT * FROM order_stages WHERE id = $1", [id]))[0];
const orderStatus = async () => (await as("admin", "SELECT status FROM orders WHERE id = $1", [order]))[0].status;
const task = (who: keyof typeof U, emp: string, st: string | null) =>
  as(who, "INSERT INTO daily_tasks(employee_id, order_id, task_title, stage_id) VALUES ($1,$2,'Ish',$3) RETURNING *", [emp, order, st]);
const pass = (id: string, v = true, who: keyof typeof U = "otk") => as(who, "UPDATE order_stages SET qc_passed=$2, otk_checked_at=CASE WHEN $2 THEN now() END WHERE id=$1", [id, v]);

beforeEach(async () => {
  db = new PGlite();
  await db.exec(STUB);
  await db.exec(mig("0031_daily_tasks.sql"));
  await db.exec(guardFn);
  await db.exec(mig("0100_daily_tasks_non_order.sql"));
  await db.exec(readFileSync(resolve(__dirname, "../../supabase/migrations/20260606074319_8ab56907-f576-4a09-92a8-0f2947d0ea74.sql"), "utf8"));
  await db.exec(mig("0106_daily_task_stage_auto.sql"));
  await db.exec(mig("0106_daily_task_stage_auto.sql")); // qayta qo'llash xavfsiz
  await db.exec(mig("0107_daily_task_stage_infer.sql"));
  await db.exec(mig("0107_daily_task_stage_infer.sql"));
  for (const [r, id] of Object.entries(U)) await db.query("INSERT INTO user_roles VALUES ($1, $2::app_role)", [id, r]);
  order = (await db.query<any>("INSERT INTO orders(order_number) VALUES ('SEL0136') RETURNING id")).rows[0].id;
  const st = async (n: string, i: number, w: string | null) => (await db.query<any>("INSERT INTO order_stages(order_id,name,stage_order,worker_name) VALUES ($1,$2,$3,$4) RETURNING id", [order, n, i, w])).rows[0].id;
  s1 = await st("Zborka", 1, "Xo’ja  ALI"); s2 = await st("Svarka", 2, null);
  const e = async (n: string) => (await db.query<any>("INSERT INTO employees(full_name,status) VALUES ($1,'active') RETURNING id", [n])).rows[0].id;
  ali = await e("Xo'ja Ali"); vali = await e("Karimov Vali");
}, 60_000);

describe("0106 kunlik topshiriq ↔ bosqich", () => {
  it("topshiriq berilsa bosqich va zakaz boshlanadi, xodim takrorlanmasdan qo'shiladi", async () => {
    await task("manager", ali, s1);
    expect(await stage(s1)).toMatchObject({ status: "in_progress", worker_name: "Xo’ja  ALI" });
    expect((await stage(s1)).started_at).toBeTruthy();
    await task("otk", vali, s1);
    expect((await stage(s1)).worker_name).toBe("Xo’ja  ALI, Karimov Vali");
    expect((await stage(s2)).status).toBe("pending");
    expect(await orderStatus()).toBe("in_progress");
    expect(await as("admin", "SELECT 1 FROM audit_log WHERE action='Bosqich boshlandi'")).toHaveLength(1);
  });
  it("begona bosqich rad etiladi", async () => {
    const o2 = (await as("admin", "INSERT INTO orders(order_number) VALUES ('X') RETURNING id"))[0].id;
    await expect(as("manager", "INSERT INTO daily_tasks(employee_id, order_id, task_title, stage_id) VALUES ($1,$2,'Ish',$3)", [vali, o2, s1])).rejects.toThrow(/tegishli emas/);
  });
  it("nachalnik topshiriqni yopsa bosqich tugamaydi", async () => {
    const [t] = await task("manager", ali, s1);
    await as("manager", "UPDATE daily_tasks SET status='closed', progress=70 WHERE id=$1", [t.id]);
    expect((await stage(s1)).status).toBe("in_progress");
  });
  it("OTK tasdiqlasa bosqich tugaydi va topshiriq yopiladi; oxirgisida zakaz tugaydi", async () => {
    await task("manager", ali, s1); await task("manager", vali, s2);
    await pass(s1);
    expect(await stage(s1)).toMatchObject({ status: "completed", qc_passed: true });
    expect((await as("admin", "SELECT status, progress FROM daily_tasks WHERE stage_id=$1", [s1]))[0]).toEqual({ status: "closed", progress: 100 });
    expect((await as("admin", "SELECT status FROM daily_tasks WHERE stage_id=$1", [s2]))[0].status).toBe("in_progress");
    expect(await orderStatus()).toBe("in_progress");
    await pass(s2);
    expect(await orderStatus()).toBe("completed");
  });
  it("tasdiq qaytarilsa bosqich va zakaz yana jarayonda; qo'lda tugatilgani o'zgarmaydi", async () => {
    await task("manager", ali, s1); await as("manager", "UPDATE order_stages SET status='completed', finished_at=now() WHERE id=$1", [s2]);
    await pass(s1); expect(await orderStatus()).toBe("completed");
    await pass(s1, false, "admin");
    expect(await stage(s1)).toMatchObject({ status: "in_progress", finished_at: null });
    expect(await orderStatus()).toBe("in_progress");
    await as("admin", "UPDATE order_stages SET qc_passed=true, otk_checked_at=now() WHERE id=$1", [s2]);
    await pass(s2, false, "admin");
    expect((await stage(s2)).status).toBe("completed");
  });
  it("rol cheklovi saqlanadi", async () => {
    await task("manager", ali, s1);
    await expect(as("otk", "UPDATE order_stages SET status='completed' WHERE id=$1", [s1])).rejects.toThrow(/Nachalnik/);
    await expect(pass(s1, true, "manager")).rejects.toThrow(/OTK/);
  });
  const give = async (title: string, emp = ali) => (await as("manager", "INSERT INTO daily_tasks(employee_id, order_id, task_title) VALUES ($1,$2,$3) RETURNING stage_id", [emp, order, title]))[0].stage_id;
  it("bosqich yuborilmasa matndan aniqlanadi va boshlanadi", async () => {
    expect(await give("Tom obvarka")).toBe(s2);
    expect((await stage(s2)).status).toBe("in_progress"); expect((await stage(s1)).status).toBe("pending");
    expect(await orderStatus()).toBe("in_progress");
  });
  it("matn mos kelmasa: tayinlangan xodim, keyin lavozim, keyin jarayondagi bosqich; aks holda faqat zakaz", async () => {
    const y = (await db.query<any>("INSERT INTO employees(full_name,status) VALUES ('Boyoqchi','active') RETURNING id")).rows[0].id;
    expect(await give("Butka sepiw", y)).toBeNull(); // kraska bosqichi yo'q
    expect(await orderStatus()).toBe("in_progress"); expect((await stage(s1)).status).toBe("pending");
    expect(await give("Yon tomonlari", ali)).toBe(s1);
    await db.query("UPDATE employees SET position='Payvandchi' WHERE id=$1", [vali]);
    expect(await give("110", vali)).toBe(s2);
    const x = (await db.query<any>("INSERT INTO employees(full_name,status) VALUES ('Yangi','active') RETURNING id")).rows[0].id;
    expect(await give("Supurgi", x)).toBe(s1);
  });
  it("ish turi bosqichi tugagan bo'lsa boshqasi boshlanmaydi; zakazsiz topshiriq bog'lanmaydi", async () => {
    await as("admin", "UPDATE order_stages SET status='completed' WHERE id=$1", [s1]);
    expect(await give("Sborkasi")).toBeNull(); expect((await stage(s2)).status).toBe("pending");
    expect((await as("manager", "INSERT INTO daily_tasks(employee_id, work_type, task_title) VALUES ($1,'Boshqa','Tozalash') RETURNING stage_id", [vali]))[0].stage_id).toBeNull();
  });
  it("avval ochilgan topshiriqlar ham bosqichni boshlaydi", async () => {
    await db.exec("ALTER TABLE daily_tasks DISABLE TRIGGER trg_zz_daily_tasks_fill_stage");
    await give("Obvarkasi"); expect((await stage(s2)).status).toBe("pending");
    await db.exec(mig("0107_daily_task_stage_infer.sql"));
    expect((await stage(s2)).status).toBe("in_progress");
  });
  it("zakazda chistka/svarka bosqichi bo'lmasa yaqini olinadi", async () => {
    expect(await give("Zacistka")).toBe(s2);
    await db.query("DELETE FROM daily_tasks"); await db.query("DELETE FROM order_stages WHERE id=$1", [s2]);
    expect(await give("Obvarkasi")).toBe(s1);
  });
  it("oldindan qo'yilgan OTK belgisi boshlanganda olinadi, keyin OTK tasdiqlasa tugaydi", async () => {
    await as("admin", "UPDATE order_stages SET qc_passed=true, otk_checked_at=now() WHERE id=$1", [s1]);
    await as("manager", "UPDATE order_stages SET status='in_progress', started_at=now() WHERE id=$1", [s1]);
    expect(await stage(s1)).toMatchObject({ status: "in_progress", qc_passed: null });
    await pass(s1); expect((await stage(s1)).status).toBe("completed");
  });
  it("avval boshlangan va OTK o'tgan bosqichlar tugatiladi, zakaz ham", async () => {
    await db.exec("ALTER TABLE order_stages DISABLE TRIGGER USER");
    await db.query("UPDATE order_stages SET status='in_progress', started_at=now(), qc_passed=true, otk_checked_at=now()");
    await db.exec("ALTER TABLE order_stages ENABLE TRIGGER USER");
    await db.exec(mig("0107_daily_task_stage_infer.sql"));
    expect((await stage(s1)).status).toBe("completed"); expect(await orderStatus()).toBe("completed");
  });
  it("ish turi TS va SQL da bir xil", async () => {
    for (const t of ["Cizmasi", "Butka sepiw", "Obwivkalari germetika", "Tom obvarka", "Detallari", "Sborkasi", "Ewik ustanovka", "Suv bilan ispitaniya", "Gabarit chiroqlari", "Yon tomonlari", "Yig’iw", "Osviweniya", "Zacistka"])
      expect([t, (await db.query<any>("SELECT work_kind($1) k", [t])).rows[0].k]).toEqual([t, workKind(t)]);
  });
});
