// 0108 migratsiyasini PGlite ichida tekshiradi; 1C, Vault va pg_cron soxta.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { similarity } from "./onecStaff";

const ADMIN = "00000000-0000-0000-0000-00000000000a", WORKER = "00000000-0000-0000-0000-000000000006";
const KEY = "k".repeat(32);
const STUB = `
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
CREATE SCHEMA auth; CREATE SCHEMA vault; CREATE SCHEMA cron;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
CREATE TYPE public.app_role AS ENUM ('admin','hr','worker');
CREATE TABLE public.user_roles (user_id uuid, role public.app_role);
CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE AS
  $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $$;
CREATE TABLE vault.decrypted_secrets (name text, decrypted_secret text);
CREATE TABLE cron.job (jobname text);
CREATE FUNCTION cron.schedule(a text, b text, c text) RETURNS void LANGUAGE sql AS $$ INSERT INTO cron.job VALUES (a) $$;
CREATE FUNCTION cron.unschedule(a text) RETURNS void LANGUAGE sql AS $$ DELETE FROM cron.job WHERE jobname = a $$;
CREATE SEQUENCE public.bseq START 200;
CREATE TABLE public.employees (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text NOT NULL, position text NOT NULL DEFAULT '',
  department text NOT NULL DEFAULT '', status text NOT NULL DEFAULT 'active', hire_date date, badge_code text UNIQUE DEFAULT 'MCT' || lpad(nextval('public.bseq')::text, 5, '0'));
CREATE TABLE public.entity_audit (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), entity text, entity_id uuid, action text, old_value jsonb, new_value jsonb, actor_id uuid);
CREATE TABLE public.notifications (type text, title text, body text, link text, entity text, entity_id uuid, recipient_roles text[]);
CREATE TABLE public.fake_resp (j jsonb, err text);
CREATE FUNCTION public.onec__q(VARIADIC kv text[]) RETURNS text LANGUAGE sql AS $$ SELECT '' $$;
CREATE FUNCTION public.onec__get(_e text, _q text) RETURNS bigint LANGUAGE sql AS $$ SELECT 1::bigint $$;
CREATE FUNCTION public.onec__resp(_id bigint) RETURNS jsonb LANGUAGE plpgsql AS $$ DECLARE r record; BEGIN SELECT * INTO r FROM fake_resp; IF r.err IS NOT NULL THEN RAISE EXCEPTION '%', r.err; END IF; RETURN r.j; END $$;
`;
let db: PGlite;
const as = (u: string) => db.query(`SELECT set_config('test.uid', $1, false)`, [u]);
const p = (ref: string, name: string, extra = {}) => ({ Ref_Key: ref, Code: ref, Description: name, IsFolder: false, DeletionMark: false, Недействителен: false, ВАрхиве: false, ...extra });
const sync = async (rows: unknown[] | null, err: string | null = null) => {
  await db.query("DELETE FROM fake_resp"); await db.query("INSERT INTO fake_resp VALUES ($1, $2)", [rows && JSON.stringify({ value: rows }), err]);
  await db.query("SELECT onec_staff_refresh()");
  return (await db.query<{ o: any }>("SELECT onec_staff_overview() o")).rows[0].o;
};
const ref = async (name: string) => (await db.query<{ onec_ref: string | null }>("SELECT onec_ref FROM employees WHERE full_name = $1", [name])).rows[0].onec_ref;

beforeEach(async () => {
  db = new PGlite();
  await db.exec(STUB);
  const sql = readFileSync(resolve(__dirname, "../../drizzle/migrations/0108_onec_staff_sync.sql"), "utf8");
  await db.exec(sql); await db.exec(sql); // qayta qo'llash xavfsiz
  await db.exec(`INSERT INTO user_roles VALUES ('${ADMIN}', 'admin'), ('${WORKER}', 'worker');
    INSERT INTO employees(full_name, badge_code, status) VALUES ('Yo''ldoshov Xushnud', 'MCT00014', 'active'), ('Tojiyev Tolib', 'MCT00006', 'active'), ('Eski Odam', 'MCT00019', 'inactive');`);
  await as(ADMIN);
}, 60000);

describe("0108 onec_staff", () => {
  it("aynan bir xil ismni bog'laydi, o'xshashini qo'lda qoldiradi; papka, e-mail va o'chirilganlarni olmaydi", async () => {
    const o = await sync([p("g", "ВРЕМЕННО", { IsFolder: true }), p("a", "YO‘LDOSHOV XUSHNUD SHARIF O‘G‘LI"), p("b", "TOJIYEV TOLIBJON (ВРЕМ)"), p("m", "a@b.uz"), p("d", "Ketgan Odam", { DeletionMark: true })]);
    expect(o.error).toBeNull();
    expect(o.linked).toBe(1);
    expect(await ref("Yo'ldoshov Xushnud")).toBe("a");
    expect(o.onec.map((x: any) => x.ref)).toEqual(["b"]);
    expect(o.erp.map((x: any) => x.name)).toEqual(["Tojiyev Tolib"]);
  });
  it("bir xil ismli ikki kishini o'zi bog'lamaydi", async () => {
    const o = await sync([p("a", "YO‘LDOSHOV XUSHNUD A"), p("b", "YO‘LDOSHOV XUSHNUD B")]);
    expect(o.linked).toBe(0);
  });
  it("qo'lda bog'lash va yangi ochish; ikki marta bo'lmaydi", async () => {
    const o = await sync([p("b", "TOJIYEV TOLIBJON (ВРЕМ)"), p("c", "O‘SKANOV AVAZ (ВРЕМ)")]);
    await db.query("SELECT onec_staff_link('b', $1)", [o.erp.find((x: any) => x.name === "Tojiyev Tolib").id]);
    const code = (await db.query<{ c: string }>("SELECT onec_staff_create('c') c")).rows[0].c;
    expect(code).toMatch(/^MCT\d{5}$/);
    expect(await ref("O'skanov Avaz")).toBe("c");
    await expect(db.query("SELECT onec_staff_create('c')")).rejects.toThrow(/allaqachon/);
  });
  it("1C xatosi yoki bo'sh javob eski ro'yxatni buzmaydi", async () => {
    await sync([p("a", "YO‘LDOSHOV XUSHNUD")]);
    expect((await sync(null, "1C 401: parol")).error).toContain("401");
    const o = await sync([]);
    expect(o.error).toContain("bo'sh");
    expect(o.gone).toEqual([]);
  });
  it("1C'dan yo'qolgan xodim ko'rsatiladi, lekin ERP'da bo'shatilmaydi", async () => {
    await sync([p("a", "YO‘LDOSHOV XUSHNUD"), p("b", "X Y")]);
    const o = await sync([p("b", "X Y")]);
    expect(o.gone.map((x: any) => x.code)).toEqual(["MCT00014"]);
    expect((await db.query("SELECT 1 FROM employees WHERE status = 'active'")).rows).toHaveLength(2);
  });
  it("birinchi olishda hech kim o'zi ochilmaydi; keyingi yangi ishchi bejik oladi va HR'ga xabar boradi", async () => {
    let o = await sync([p("a", "YO‘LDOSHOV XUSHNUD"), p("c", "AYTMATOV ALIBEK (ВРЕМ)")]);
    expect(o.onec.map((x: any) => x.ref)).toEqual(["c"]);
    const rows = [p("a", "YO‘LDOSHOV XUSHNUD"), p("c", "AYTMATOV ALIBEK (ВРЕМ)"), p("n", "KARIMBERDIYEV BOBUR ALISHER O‘G‘LI")];
    o = await sync(rows);
    expect(o.onec.map((x: any) => x.ref)).toEqual(["c"]);
    expect(await ref("Karimberdiyev Bobur")).toBe("n");
    const m = (await db.query<{ body: string; recipient_roles: string[] }>("SELECT * FROM notifications")).rows;
    expect(m).toHaveLength(1);
    expect(m[0].body).toMatch(/MCT\d{5}/);
    await sync(rows); // takror olishda ikkinchi marta ochilmaydi
    expect((await db.query("SELECT 1 FROM employees WHERE onec_ref = 'n'")).rows).toHaveLength(1);
    expect((await db.query("SELECT 1 FROM notifications")).rows).toHaveLength(1);
  });
  it("yangi kiritilgan ism mavjudga (bo'shaganga ham) o'xshasa yoki to'liq bo'lmasa HR'ni kutadi; 1C'da tuzatilsa ochiladi", async () => {
    await sync([p("a", "YO‘LDOSHOV XUSHNUD")]);
    const o = await sync([p("a", "YO‘LDOSHOV XUSHNUD"), p("t", "TOJIYEV TOLIBJON X"), p("e", "ESKI ODAMJON"), p("q", "QURBANBAYEV (ВРЕМ)")]);
    const note = Object.fromEntries(o.onec.map((x: any) => [x.ref, x.note]));
    expect(note.t).toContain("Tojiyev Tolib (MCT00006)");
    expect(note.e).toContain("MCT00019");
    expect(note.q).toContain("to'liq");
    expect((await db.query("SELECT 1 FROM employees")).rows).toHaveLength(3);
    await sync([p("a", "YO‘LDOSHOV XUSHNUD"), p("t", "TOJIYEV TOLIBJON X"), p("e", "ESKI ODAMJON"), p("q", "QURBANBAYEV SHERALI")]);
    expect(await ref("Qurbanbayev Sherali")).toBe("q");
  });
  it("birdan 10 dan ko'p yangi kelsa hech kim o'zi ochilmaydi", async () => {
    await sync([p("a", "YO‘LDOSHOV XUSHNUD")]);
    const names = ["Bobur", "Komil", "Zafar", "Lola", "Jasur", "Timur", "Sevara", "Murod", "Gulnoza", "Farrux", "Diyor"];
    const o = await sync([p("a", "YO‘LDOSHOV XUSHNUD"), ...names.map((x, i) => p(`n${i}`, `${x}ov${"abcdefghijk"[i].repeat(1)}xz ${x}`))]);
    expect(o.onec).toHaveLength(11);
    expect(o.linked).toBe(1);
  });
  it("bazadagi o'xshashlik ekrandagisi bilan bir xil", async () => {
    for (const [a, b] of [["YULDASHEV BILOLXO‘JA SAID", "Yoldashev Bilolxoʻja"], ["MAVZUROV XUSAN", "Mavzurov Xasan"], ["TURABOV XUSNIDDINBEK X", "Turobov Xusniddin"], ["AYTMATOV ALIBEK (ВРЕМ)", "Alibayev Bibit"]])
      expect(Number((await db.query<{ s: string }>("SELECT onec_staff__sim($1, $2) s", [a, b])).rows[0].s)).toBeCloseTo(similarity(a, b), 6);
  });
  it("ruxsatlar: ishchi ko'ra olmaydi; bot kaliti bo'lmasa yopiq", async () => {
    await as(WORKER);
    await expect(db.query("SELECT onec_staff_overview()")).rejects.toThrow(/Ruxsat/);
    await expect(db.query("SELECT bot_staff_list($1)", [KEY])).rejects.toThrow(/Ruxsat/);
    await expect(db.query("SELECT bot_staff_list(NULL)")).rejects.toThrow(/Ruxsat/);
    await db.query("INSERT INTO vault.decrypted_secrets VALUES ('bot_staff_key', $1)", [KEY]);
    await expect(db.query("SELECT bot_staff_list('x')")).rejects.toThrow(/Ruxsat/);
    const l = (await db.query<{ l: any[] }>("SELECT bot_staff_list($1) l", [KEY])).rows[0].l;
    expect(l.map((x) => [x.code, x.active])).toEqual([["MCT00006", true], ["MCT00014", true], ["MCT00019", false]]);
    expect(Object.keys(l[0]).sort()).toEqual(["active", "code", "department", "full_name", "position"]);
  });
});
