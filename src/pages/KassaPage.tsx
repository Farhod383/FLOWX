import { useEffect, useMemo, useState } from "react";
import { expensePurpose, kassaFromReason, type ExpenseKassa } from "@/lib/expensePurpose";
import { isCurrencyExchange } from "@/lib/currencyExchange";
import { supabase } from "@/integrations/supabase/client";
import { ensureOnline } from "@/components/OnlineGuard";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Wallet, Plus, Minus, MoreHorizontal, ChevronLeft, ChevronRight, ArrowDownCircle, ArrowUpCircle, Edit2, Trash2, Search, FileBarChart, Truck, Download } from "lucide-react";
import { useAuth } from "@/auth/AuthContext";
import { useI18n, useLocalize } from "@/i18n/context";
import { toast } from "sonner";
import { logAudit } from "@/types/erp";
import { notify } from "@/lib/notify";
import { fmtKassaAmount, fmtNum, fmtDateTime24, fmtDate } from "@/lib/format";
import KassaOverview from "@/components/kassa/KassaOverview";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import ReasonOpsDialog from "@/components/kassa/ReasonOpsDialog";
import SupplyFinancePage from "@/pages/SupplyFinancePage";
import { useEmployees, refreshEmployees } from "@/hooks/useEmployees";
import { currentUserName, displayUser } from "@/lib/userNames";
import { useFocusEntity } from "@/notifications/FocusHighlighter";
import DebtItemsDialog from "@/components/kassa/DebtItemsDialog";
import { createReloader } from "@/lib/realtimeReload";
import SearchableSelect from "@/components/SearchableSelect";
import { PAYABLE_SALARY_KINDS, SALARY_KIND_LABELS, isSalaryKind, isSalaryReason, monthKey, monthLabel as salaryMonthLabel, periodDate } from "@/lib/salary";

const PAYMENT_TYPES = ["cash", "transfer", "corporate_card"] as const;
type PaymentType = typeof PAYMENT_TYPES[number] | "other";

// Locale-aware payment-type labels. Legacy `card` rows are surfaced under
// `corporate_card` since that is what they always represented in practice.
const PAYMENT_LABELS: Record<string, Record<string, string>> = {
  uz:  { cash: "Naqd pul",   corporate_card: "Korporativ karta", transfer: "Bank o'tkazma", other: "Boshqa" },
  uzc: { cash: "Нақд пул",   corporate_card: "Корпоратив карта", transfer: "Банк ўтказма",  other: "Бошқа" },
  ru:  { cash: "Наличные",   corporate_card: "Корпоративная карта", transfer: "Банк. перевод", other: "Другое" },
};
const normalizePT = (pt: unknown): PaymentType => {
  const v = String(pt ?? "cash");
  if (v === "card") return "corporate_card";
  return (PAYMENT_TYPES as readonly string[]).includes(v) ? (v as PaymentType) : "other";
};

// Kassada faqat ikkita valyuta yuritiladi.
const CURRENCIES = ["UZS", "USD"];
const CURRENCY_LABELS: Record<string, string> = { UZS: "UZS (So'm)", USD: "USD (Dollar)" };
// Chiqim sabablarining boshlang'ich ro'yxati (DB bo'sh bo'lsa ishlatiladi).
const DEFAULT_REASONS = [
  "Oshxona", "Prochi", "Dastavka", "Hisobot", "Qurilish materiallari",
  "Zavod", "Usta haqi", "Ish haqi (avans)", "Rahbariyat", "Zakaz uchun", "Zapchast", "Ta'minot",
];

type CurForm = { currency: string; exchange_rate: number };
const defaultCur: CurForm = { currency: "UZS", exchange_rate: 1 };

// --- Davr (oy) yordamchilari ---
const MONTH_NAMES_UZ = ["Yanvar","Fevral","Mart","Aprel","May","Iyun","Iyul","Avgust","Sentabr","Oktabr","Noyabr","Dekabr"];
function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function monthBounds(ym: string): { from: string; to: string } {
  const [y, m] = ym.split("-").map(Number);
  const last = new Date(y, m, 0).getDate();
  return { from: `${ym}-01`, to: `${ym}-${String(last).padStart(2, "0")}` };
}
function monthLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return `${MONTH_NAMES_UZ[m - 1]} ${y}`;
}

export default function KassaPage() {
  const { user, hasRole, profile, roles } = useAuth() as any;
  const { t, locale } = useI18n();
  const localize = useLocalize();
  const k = (t as any).kassa ?? {};
  const ptLabel = (pt: unknown) => PAYMENT_LABELS[locale]?.[normalizePT(pt)] ?? PAYMENT_LABELS.uz[normalizePT(pt)];
  const [expenses, setExpenses] = useState<any[]>([]);
  const [incomes, setIncomes] = useState<any[]>([]);
  const [mainReset, setMainReset] = useState(0);
  const { employees, allEmployees } = useEmployees({ activeOnly: true });
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"income" | "expense" | "report" | "debt" | "supply" | "supply2">("income");
  const focusEntity = useFocusEntity();
  useEffect(() => {
    if (focusEntity === "cash_expense") setTab("expense");
    else if (focusEntity === "cash_income") setTab("income");
  }, [focusEntity]);
  // Qarz bo'limi
  const [debts, setDebts] = useState<any[]>([]);
  const [debtOpen, setDebtOpen] = useState(false);
  const [debtEditId, setDebtEditId] = useState<string | null>(null);
  const [debtForm, setDebtForm] = useState({ counterparty: "", purpose: "", amount: 0, currency: "UZS", due_date: "", comment: "" });
  const [debtDelete, setDebtDelete] = useState<any>(null);
  const [debtItems, setDebtItems] = useState<any>(null);
  const [reasons, setReasons] = useState<string[]>(DEFAULT_REASONS);
  const [newReasonOpen, setNewReasonOpen] = useState(false);
  const [newReason, setNewReason] = useState("");
  const [reportMonth, setReportMonth] = useState<string>(() => currentMonth());
  const [empSearch, setEmpSearch] = useState("");
  const [empStatusFilter, setEmpStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [empDeptFilter, setEmpDeptFilter] = useState("all");
  const [empOpen, setEmpOpen] = useState(false);
  const [empEditId, setEmpEditId] = useState<string | null>(null);
  const [empForm, setEmpForm] = useState({ full_name: "", position: "", department: "", phone: "", salary: 0, hire_date: new Date().toISOString().slice(0,10), leave_date: "", status: "active" });
  const [filterFrom, setFilterFrom] = useState(() => monthBounds(currentMonth()).from);
  const [filterTo, setFilterTo] = useState(() => monthBounds(currentMonth()).to);
  const [searchQ, setSearchQ] = useState("");
  // Tanlangan oy — faqat sana oralig'i to'liq bir oyni qamrasa ko'rsatiladi.
  const selectedMonth = useMemo(() => {
    if (!filterFrom || !filterTo) return "";
    const ym = filterFrom.slice(0, 7);
    const b = monthBounds(ym);
    return b.from === filterFrom && b.to === filterTo ? ym : "";
  }, [filterFrom, filterTo]);

  // expense form
  const [openExp, setOpenExp] = useState(false);
  const [expEditId, setExpEditId] = useState<string | null>(null);
  const [expOrig, setExpOrig] = useState<any>(null);
  const [expForm, setExpForm] = useState({ amount: 0, reason: "", recipient_id: "", recipient_manual: "", comment: "", currency: "UZS", exchange_rate: 1, payment_type: "cash" as PaymentType, salary_kind: "" as string, salary_period: "", kassa: "" as ExpenseKassa, debt_id: "" });
  const [recipientMode, setRecipientMode] = useState<"employee" | "manual">("employee");
  const [empDetailId, setEmpDetailId] = useState<string | null>(null);

  // income form
  const [openInc, setOpenInc] = useState(false);
  const [openFx, setOpenFx] = useState(false);
  const [fx, setFx] = useState({ from_cur: "USD", from_pt: "cash", to_pt: "cash", amount: "", rate: "", comment: "" });
  const [incEditId, setIncEditId] = useState<string | null>(null);
  const [incOrig, setIncOrig] = useState<any>(null);
  const [incForm, setIncForm] = useState({ amount: 0, source: "", payment_type: "cash", comment: "", currency: "UZS", exchange_rate: 1 });
  const [incFile, setIncFile] = useState<File | null>(null);
  const [incDelete, setIncDelete] = useState<any>(null);

  const actorName = profile?.full_name || currentUserName(user);

  // Oxirgi valyuta kirimidagi kurs (valyuta bo'yicha) — chiqimda avtomatik qo'llanadi.
  const lastRateByCur = useMemo(() => {
    const map: Record<string, number> = {};
    const sorted = [...incomes].sort(
      (a: any, b: any) => new Date(b.income_date ?? b.created_at).getTime() - new Date(a.income_date ?? a.created_at).getTime()
    );
    for (const i of sorted as any[]) {
      const cur = i.currency ?? "UZS";
      if (cur === "UZS") continue;
      const r = Number(i.exchange_rate) || 0;
      if (r > 0 && !map[cur]) map[cur] = r;
    }
    return map;
  }, [incomes]);
  const expRate = expForm.currency === "UZS" ? 1 : (lastRateByCur[expForm.currency] ?? 0);

  const loadReasons = async () => {
    const { data } = await (supabase.from as any)("cash_expense_reasons")
      .select("name,sort_order").order("sort_order", { ascending: true }).order("name", { ascending: true });
    const list = ((data ?? []) as any[]).map((r) => String(r.name)).filter(Boolean);
    if (list.length) setReasons(list);
  };

  const loadDebts = async () => {
    const [{ data }, { data: pays }] = await Promise.all([
      (supabase.from as any)("debts").select("*").order("created_at", { ascending: false }),
      (supabase.from as any)("cash_expenses").select("debt_id,amount,currency").not("debt_id", "is", null),
    ]);
    // To'lovlar valyuta bo'yicha alohida (UZS/USD aralashtirilmaydi)
    const paidMap: Record<string, { UZS: number; USD: number }> = {};
    ((pays ?? []) as any[]).forEach((p) => {
      const m = (paidMap[p.debt_id] ??= { UZS: 0, USD: 0 });
      m[(p.currency === "USD" ? "USD" : "UZS")] += Number(p.amount) || 0;
    });
    setDebts(((data ?? []) as any[]).map((d) => ({ ...d, paid_uzs: paidMap[d.id]?.UZS ?? 0, paid_usd: paidMap[d.id]?.USD ?? 0 })));
  };

  const load = async (silent = false) => {
    // Realtime yangilanishda ekran bo'shatilmaydi (pirillamaslik uchun) — eski ma'lumot turadi.
    if (!silent) setLoading(true);
    const [{ data: exp }, { data: inc }, { data: rs }] = await Promise.all([
      supabase.from("cash_expenses").select("*, recipient:employees(full_name)").order("expense_date", { ascending: false }),
      (supabase.from as any)("cash_incomes").select("*").order("income_date", { ascending: false }),
      (supabase.from as any)("cash_resets").select("reset_at").eq("kassa", "main").order("reset_at", { ascending: false }).limit(1),
    ]);
    setMainReset(rs?.[0]?.reset_at ? new Date(rs[0].reset_at).getTime() : 0);
    setExpenses(exp ?? []);
    setIncomes(inc ?? []);
    loadDebts();
    setLoading(false);
  };
  useEffect(() => {
    load();
    loadReasons();
    const reload = createReloader(() => load(true), 1000); // bir nechta o'zgarish — bitta yangilash
    // Tezlik: butun kassani qayta yuklash o'rniga faqat o'zgargan bitta yozuvni almashtiramiz.
    const sortDesc = (key: string) => (a: any, b: any) => String(b[key] ?? "").localeCompare(String(a[key] ?? ""));
    const patchIncome = (payload: any) => {
      if (payload.eventType === "DELETE") { setIncomes((prev: any[]) => prev.filter((r) => r.id !== payload.old?.id)); return; }
      const row = payload.new;
      if (!row?.id) { reload.schedule(); return; }
      setIncomes((prev: any[]) => [row, ...prev.filter((r) => r.id !== row.id)].sort(sortDesc("income_date")));
    };
    const patchExpense = async (payload: any) => {
      if (payload.eventType === "DELETE") { setExpenses((prev: any[]) => prev.filter((r) => r.id !== payload.old?.id)); return; }
      const id = payload.new?.id;
      if (!id) { reload.schedule(); return; }
      const { data, error } = await supabase.from("cash_expenses").select("*, recipient:employees(full_name)").eq("id", id).maybeSingle();
      if (error) { reload.schedule(); return; }
      setExpenses((prev: any[]) => {
        const rest = prev.filter((r) => r.id !== id);
        return data ? [data, ...rest].sort(sortDesc("expense_date")) : rest;
      });
    };
    const channel = supabase
      .channel("kassa-currency-totals")
      .on("postgres_changes", { event: "*", schema: "public", table: "cash_incomes" }, patchIncome)
      .on("postgres_changes", { event: "*", schema: "public", table: "cash_expenses" }, (p: any) => { void patchExpense(p); })
      .subscribe();
    return () => { reload.cancel(); supabase.removeChannel(channel); };
  }, []);

  // Joriy davr: oxirgi nolga tushirishdan keyin yaratilgan operatsiyalar (eski tarix saqlanadi, balansga qo'shilmaydi).
  const balIncomes = useMemo(() => incomes.filter((r: any) => new Date(r.created_at).getTime() >= mainReset), [incomes, mainReset]);
  const balExpenses = useMemo(() => expenses.filter((r: any) => new Date(r.created_at).getTime() >= mainReset), [expenses, mainReset]);
  const canManage = hasRole(["chief_accountant", "admin"]);
  // Glavniy buxgalter (chief accountant) and admin can manage users / cashiers.
  const isAdmin = roles.includes("admin");
  const canManageUsers = roles.includes("admin") || roles.includes("chief_accountant");
  const fmt = (n: number) => fmtNum(n);
  const fmtCash = (n: number, currency?: string | null) => fmtKassaAmount(n, currency);
  const computeUzs = (amount: number, currency: string, rate: number) =>
    currency === "UZS" ? Number(amount) || 0 : (Number(amount) || 0) * (Number(rate) || 0);

  const resetEmpForm = () => setEmpForm({ full_name: "", position: "", department: "", phone: "", salary: 0, hire_date: new Date().toISOString().slice(0,10), leave_date: "", status: "active" });

  const diffSummary = (oldR: any, newR: any, fields: string[]) =>
    fields
      .filter((f) => String(oldR?.[f] ?? "") !== String(newR?.[f] ?? ""))
      .map((f) => `${f}: ${oldR?.[f] ?? "—"} → ${newR?.[f] ?? "—"}`)
      .join("; ");

  const saveEmployee = async () => {
    if (!empForm.full_name.trim()) { toast.error(k.fillFields ?? "Maydonlarni to'ldiring"); return; }
    const payload: any = {
      full_name: empForm.full_name.trim(),
      position: empForm.position.trim(),
      department: empForm.department.trim(),
      phone: empForm.phone.trim() || null,
      salary: Number(empForm.salary) || 0,
      hire_date: empForm.hire_date,
      leave_date: empForm.leave_date || null,
      status: empForm.status,
    };
    if (empEditId) {
      const orig = allEmployees.find((x) => x.id === empEditId);
      const { error } = await supabase.from("employees").update(payload).eq("id", empEditId);
      refreshEmployees();
      if (error) { toast.error(error.message); return; }
      const summary = diffSummary(orig, payload, ["full_name", "position", "department", "phone", "salary", "hire_date", "leave_date", "status"]);
      await logAudit(supabase, { actor_id: user?.id, actor_name: actorName, action: "kassa.employee.update", entity: "employees", details: `${payload.full_name}: ${summary || "no changes"}` });
    } else {
      const { error } = await supabase.from("employees").insert(payload);
      refreshEmployees();
      if (error) { toast.error(error.message); return; }
      await logAudit(supabase, { actor_id: user?.id, actor_name: actorName, action: "kassa.employee.create", entity: "employees", details: `Created: ${payload.full_name}` });
    }
    toast.success(k.saved ?? "Saqlandi");
    setEmpOpen(false); setEmpEditId(null); resetEmpForm(); load();
  };

  const openEditEmp = (e: any) => {
    setEmpForm({
      full_name: e.full_name, position: e.position, department: e.department,
      phone: e.phone ?? "", salary: e.salary ?? 0,
      hire_date: e.hire_date, leave_date: e.leave_date ?? "", status: e.status,
    });
    setEmpEditId(e.id);
    setEmpOpen(true);
  };

  const toggleEmpStatus = async (e: any) => {
    const newStatus = e.status === "active" ? "inactive" : "active";
    const { error } = await supabase.from("employees").update({ status: newStatus, leave_date: newStatus === "inactive" ? new Date().toISOString().slice(0,10) : null }).eq("id", e.id);
    refreshEmployees();
    if (error) { toast.error(error.message); return; }
    await logAudit(supabase, { actor_id: user?.id, actor_name: actorName, action: "kassa.employee.status", entity: "employees", details: `${e.full_name}: status ${e.status} → ${newStatus}` });
    toast.success(k.saved ?? "Saqlandi"); load();
  };

  const departments = useMemo(() => Array.from(new Set(allEmployees.map(e => e.department).filter(Boolean))), [allEmployees]);
  const filteredEmps = useMemo(() => allEmployees.filter(e => {
    if (empStatusFilter !== "all" && e.status !== empStatusFilter) return false;
    if (empDeptFilter !== "all" && e.department !== empDeptFilter) return false;
    const s = empSearch.trim().toLowerCase();
    if (s && !`${e.full_name} ${e.position} ${e.department} ${e.phone ?? ""}`.toLowerCase().includes(s)) return false;
    return true;
  }), [allEmployees, empSearch, empStatusFilter, empDeptFilter]);

  const inRange = (d: string) => {
    const t = new Date(d).getTime();
    if (filterFrom && t < new Date(filterFrom).getTime()) return false;
    if (filterTo && t > new Date(filterTo).getTime() + 86400000) return false;
    return true;
  };
  const matchSearch = (row: any, type: "income" | "expense") => {
    const s = searchQ.trim().toLowerCase();
    if (!s) return true;
    const hay = type === "income"
      ? `${row.source ?? ""} ${row.amount ?? ""} ${row.total_uzs ?? ""} ${row.comment ?? ""} ${row.payment_type ?? ""} ${row.currency ?? ""} kirim income`
      : `${row.recipient_name ?? row.recipient?.full_name ?? ""} ${row.reason ?? ""} ${row.amount ?? ""} ${row.total_uzs ?? ""} ${row.comment ?? ""} ${row.currency ?? ""} ${row.payment_type ?? ""} ${ptLabel(row.payment_type)} chiqim expense`;
    return hay.toLowerCase().includes(s);
  };
  const fExp = useMemo(() => expenses.filter(e => inRange(e.expense_date) && matchSearch(e, "expense")), [expenses, filterFrom, filterTo, searchQ]);
  const fInc = useMemo(() => incomes.filter(i => inRange(i.income_date) && matchSearch(i, "income")), [incomes, filterFrom, filterTo, searchQ]);

  const normalizeCurrency = (currency: unknown) => {
    const code = String(currency ?? "UZS").trim().toUpperCase();
    return code || "UZS";
  };
  const sumByCurrency = (rows: any[], filterPT?: (pt: PaymentType) => boolean) => {
    const m: Record<string, number> = {};
    for (const r of rows) {
      if (filterPT && !filterPT(normalizePT(r.payment_type))) continue;
      const c = normalizeCurrency(r.currency);
      m[c] = (m[c] || 0) + (Number(r.amount) || 0);
    }
    return m;
  };
  // Period-scoped totals — respect the date-range + search filter shown below.
  const incByCur = useMemo(() => sumByCurrency(fInc), [fInc]);
  const expByCur = useMemo(() => sumByCurrency(fExp), [fExp]);
  const balByCur = useMemo(() => {
    const m: Record<string, number> = { ...incByCur };
    for (const [c, v] of Object.entries(expByCur)) m[c] = (m[c] || 0) - v;
    return m;
  }, [incByCur, expByCur]);
  // Oy boshidagi qoldiq (ixtiyoriy to'lov turi bo'yicha): oydan oldingi barcha kirim − chiqim
  const openingFor = (ym: string, pt?: PaymentType): Record<string, number> => {
    if (!ym) return {};
    const start = new Date(`${monthBounds(ym).from}T00:00:00`).getTime();
    const m: Record<string, number> = {};
    for (const i of balIncomes) {
      if (pt && normalizePT(i.payment_type) !== pt) continue;
      if (new Date(i.income_date).getTime() < start) {
        const c = normalizeCurrency(i.currency); m[c] = (m[c] || 0) + (Number(i.amount) || 0);
      }
    }
    for (const e of balExpenses) {
      if (pt && normalizePT(e.payment_type) !== pt) continue;
      if (new Date(e.expense_date).getTime() < start) {
        const c = normalizeCurrency(e.currency); m[c] = (m[c] || 0) - (Number(e.amount) || 0);
      }
    }
    return m;
  };
  // Qoldiq = oy boshidagi qoldiq + kirim − chiqim (oy tanlanmagan bo'lsa boshlang'ich 0)
  const withOpening = (opening: Record<string, number>, inc: Record<string, number>, out: Record<string, number>) => {
    const m: Record<string, number> = { ...opening };
    for (const [c, v] of Object.entries(inc)) m[c] = (m[c] || 0) + v;
    for (const [c, v] of Object.entries(out)) m[c] = (m[c] || 0) - v;
    return m;
  };
  // Cash only (excludes corporate card and other electronic payments).
  const cashIn   = useMemo(() => sumByCurrency(fInc,  pt => pt === "cash"), [fInc]);
  const cashOut  = useMemo(() => sumByCurrency(fExp, pt => pt === "cash"), [fExp]);
  const cashBal  = useMemo(
    () => withOpening(selectedMonth ? openingFor(selectedMonth, "cash") : {}, cashIn, cashOut),
    [cashIn, cashOut, selectedMonth, incomes, expenses],
  );
  // Corporate card only.
  const cardIn   = useMemo(() => sumByCurrency(fInc,  pt => pt === "corporate_card"), [fInc]);
  const cardOut  = useMemo(() => sumByCurrency(fExp, pt => pt === "corporate_card"), [fExp]);
  const cardBal  = useMemo(
    () => withOpening(selectedMonth ? openingFor(selectedMonth, "corporate_card") : {}, cardIn, cardOut),
    [cardIn, cardOut, selectedMonth, incomes, expenses],
  );

  const CUR_SYMBOL: Record<string, string> = { UZS: "so'm", USD: "$", EUR: "€", RUB: "₽", CNY: "¥", KZT: "₸", TRY: "₺", GBP: "£", AED: "د.إ", INR: "₹", JPY: "¥", KRW: "₩", CHF: "Fr", CAD: "C$", AUD: "A$" };
  const currencyRank = (code: string) => {
    const idx = CURRENCIES.indexOf(code);
    return idx === -1 ? CURRENCIES.length : idx;
  };
  const allCurList = (m: Record<string, number>) => {
    // Show only currencies with non-zero activity in the current filter window.
    const entries = Object.entries(m)
      .map(([c, v]) => [c, Number(v) || 0] as [string, number])
      .filter(([, v]) => Math.abs(v) > 0.0001);
    entries.sort((a, b) => currencyRank(a[0]) - currencyRank(b[0]));
    return entries;
  };
  const renderCurrencies = (m: Record<string, number>, tone: "balance" | "in" | "out") => {
    const items = allCurList(m);
    if (items.length === 0) {
      return <div className="text-xl font-bold font-mono leading-tight tabular-nums text-muted-foreground">0 <span className="text-xs font-sans">so'm</span></div>;
    }
    return (
      <div className="space-y-1.5">
        {items.map(([c, v]) => {
          const color = tone === "in" ? "text-status-green" : tone === "out" ? "text-status-red" : v < 0 ? "text-status-red" : "text-status-green";
          return (
            <div key={c} className={`text-xl font-bold font-mono leading-tight tabular-nums ${color}`}>
              {fmtCash(v, c)} <span className="text-xs text-muted-foreground font-sans">{CUR_SYMBOL[c] ?? c}</span>
            </div>
          );
        })}
      </div>
    );
  };

  // --- Oylik qoldiq: oldingi oy yakuni keyingi oyning boshlang'ich qoldig'i ---
  const openingByCur = (ym: string): Record<string, number> => openingFor(ym);

  // Tanlangan oy uchun boshlang'ich qoldiq (butun davr tanlansa — 0).
  const openingBal = useMemo(() => (selectedMonth ? openingByCur(selectedMonth) : {}), [selectedMonth, incomes, expenses]);
  // Yakuniy qoldiq = boshlang'ich + kirim − chiqim
  const closingBal = useMemo(() => {
    const m: Record<string, number> = { ...openingBal };
    for (const [c, v] of Object.entries(incByCur)) m[c] = (m[c] || 0) + v;
    for (const [c, v] of Object.entries(expByCur)) m[c] = (m[c] || 0) - v;
    return m;
  }, [openingBal, incByCur, expByCur]);

  // --- Hisobot (tanlangan oy) ---
  const [reasonOpen, setReasonOpen] = useState<string | null>(null);
  const report = useMemo(() => {
    const b = monthBounds(reportMonth);
    const from = new Date(`${b.from}T00:00:00`).getTime();
    const to = new Date(`${b.to}T23:59:59`).getTime();
    const inRows = incomes.filter((i) => { const t = new Date(i.income_date).getTime(); return t >= from && t <= to; });
    const exRows = expenses.filter((e) => { const t = new Date(e.expense_date).getTime(); return t >= from && t <= to; });
    const opening = openingByCur(reportMonth);
    const totalIn: Record<string, number> = {};
    const totalOut: Record<string, number> = {};
    for (const i of inRows) { const c = normalizeCurrency(i.currency); totalIn[c] = (totalIn[c] || 0) + (Number(i.amount) || 0); }
    for (const e of exRows) { const c = normalizeCurrency(e.currency); totalOut[c] = (totalOut[c] || 0) + (Number(e.amount) || 0); }
    const closing: Record<string, number> = { ...opening };
    for (const [c, v] of Object.entries(totalIn)) closing[c] = (closing[c] || 0) + v;
    for (const [c, v] of Object.entries(totalOut)) closing[c] = (closing[c] || 0) - v;
    const groups: Record<string, { reason: string; byCur: Record<string, number>; count: number }> = {};
    for (const e of exRows) {
      const key = (e.reason ?? "—").trim() || "—";
      const c = normalizeCurrency(e.currency);
      groups[key] ??= { reason: key, byCur: {}, count: 0 };
      groups[key].byCur[c] = (groups[key].byCur[c] || 0) + (Number(e.amount) || 0);
      groups[key].count += 1;
    }
    return {
      inRows: [...inRows].sort((a, b2) => new Date(b2.income_date).getTime() - new Date(a.income_date).getTime()),
      exRows: [...exRows].sort((a, b2) => new Date(b2.expense_date).getTime() - new Date(a.expense_date).getTime()),
      opening, totalIn, totalOut, closing,
      groups: Object.values(groups).sort((a, b2) => b2.count - a.count),
    };
  }, [incomes, expenses, reportMonth]);

  const curLine = (m: Record<string, number>) => {
    const items = Object.entries(m).filter(([, v]) => Math.abs(Number(v) || 0) > 0.0001);
    if (!items.length) return "0 so'm";
    return items.map(([c, v]) => `${fmtCash(Number(v), c)} ${CUR_SYMBOL[c] ?? c}`).join(" · ");
  };

  const downloadReport = () => {
    const esc = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines: string[] = [];
    lines.push(esc(`Kassa hisoboti — ${monthLabel(reportMonth)}`));
    lines.push("");
    lines.push([esc("Boshlang'ich qoldiq"), esc(curLine(report.opening))].join(";"));
    lines.push([esc("Jami kirim"), esc(curLine(report.totalIn))].join(";"));
    lines.push([esc("Jami chiqim"), esc(curLine(report.totalOut))].join(";"));
    lines.push([esc("Yakuniy qoldiq"), esc(curLine(report.closing))].join(";"));
    lines.push("");
    lines.push([esc("KIRIMLAR")].join(";"));
    lines.push(["Sana va vaqt", "Manba", "Summa", "Valyuta", "Izoh"].map(esc).join(";"));
    for (const i of report.inRows) lines.push([fmtDateTime24(i.income_date), i.source ?? "", fmtCash(Number(i.amount), i.currency), normalizeCurrency(i.currency), i.comment ?? ""].map(esc).join(";"));
    lines.push("");
    lines.push([esc("CHIQIMLAR")].join(";"));
    lines.push(["Sana va vaqt", "Sabab", "Summa", "Valyuta", "Kurs", "UZS jami", "Izoh"].map(esc).join(";"));
    for (const e of report.exRows) {
      const c = normalizeCurrency(e.currency);
      lines.push([fmtDateTime24(e.expense_date), e.reason ?? "", fmtCash(Number(e.amount), e.currency), c, c === "UZS" ? "—" : fmt(Number(e.exchange_rate ?? 1)), fmt(Number(e.total_uzs || e.amount)), e.comment ?? ""].map(esc).join(";"));
    }
    lines.push("");
    lines.push([esc("SABAB BO'YICHA GURUHLAR")].join(";"));
    lines.push(["Sabab", "Soni", "Jami"].map(esc).join(";"));
    for (const g of report.groups) lines.push([g.reason, String(g.count), curLine(g.byCur)].map(esc).join(";"));
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `kassa-hisobot-${reportMonth}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const addReason = async () => {
    const name = newReason.trim();
    if (!name) return;
    const { error } = await (supabase.from as any)("cash_expense_reasons").insert({ name, sort_order: 200, created_by: user?.id });
    if (error && !String(error.message).includes("duplicate")) { toast.error(error.message); return; }
    await loadReasons();
    setExpForm((f) => ({ ...f, reason: name, kassa: kassaFromReason(name) }));
    setNewReason(""); setNewReasonOpen(false);
    toast.success("Tur qo'shildi");
  };


  // Qarz bo'yicha to'langan summani real chiqimlardan qayta hisoblash.
  const recalcDebt = async (debtId: string) => {
    if (!debtId) return;
    const { data: rows } = await (supabase.from as any)("cash_expenses").select("amount,currency").eq("debt_id", debtId);
    const list = (rows ?? []) as any[];
    const paid = list.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    const paidBy = (c: string) => list.filter((r) => (r.currency ?? "UZS") === c).reduce((s, r) => s + (Number(r.amount) || 0), 0);
    const { data: d } = await (supabase.from as any)("debts").select("amount,amount_usd").eq("id", debtId).maybeSingle();
    const tUzs = Number(d?.amount) || 0;
    const tUsd = Number(d?.amount_usd) || 0;
    // UZS va USD alohida: har bir valyuta bo'yicha qoldiq yopilgandagina "to'langan"
    const isPaid = (tUzs > 0 || tUsd > 0) && paidBy("UZS") >= tUzs && paidBy("USD") >= tUsd;
    await (supabase.from as any)("debts")
      .update({ paid_amount: paid, status: isPaid ? "paid" : "open" })
      .eq("id", debtId);
    loadDebts();
  };

  const saveDebt = async () => {
    if (!debtForm.counterparty.trim() || !debtForm.purpose.trim() || !debtForm.amount) {
      toast.error(k.fillFields ?? "Maydonlarni to'ldiring"); return;
    }
    const payload: any = {
      counterparty: debtForm.counterparty.trim(),
      purpose: debtForm.purpose.trim(),
      amount: Number(debtForm.amount) || 0,
      currency: debtForm.currency,
      due_date: debtForm.due_date || null,
      comment: debtForm.comment.trim() || null,
    };
    if (debtEditId) {
      const { error } = await (supabase.from as any)("debts").update(payload).eq("id", debtEditId);
      if (error) { toast.error(error.message); return; }
    } else {
      const { error } = await (supabase.from as any)("debts").insert({ ...payload, created_by: user?.id });
      if (error) { toast.error(error.message); return; }
    }
    await logAudit(supabase, { actor_id: user?.id, actor_name: actorName, action: debtEditId ? "kassa.debt.update" : "kassa.debt.create", entity: "debts", details: `${payload.counterparty} · ${payload.amount} ${payload.currency}` });
    toast.success(k.saved ?? "Saqlandi");
    setDebtOpen(false); setDebtEditId(null);
    setDebtForm({ counterparty: "", purpose: "", amount: 0, currency: "UZS", due_date: "", comment: "" });
    loadDebts();
  };

  const removeDebt = async (d: any) => {
    const { error } = await (supabase.from as any)("debts").delete().eq("id", d.id);
    if (error) { toast.error(error.message); return; }
    await logAudit(supabase, { actor_id: user?.id, actor_name: actorName, action: "kassa.debt.delete", entity: "debts", details: `${d.counterparty} · ${d.amount} ${d.currency}` });
    setDebtDelete(null);
    toast.success(k.saved ?? "Saqlandi");
    load();
  };

  // Qarz bo'yicha to'lov — chiqim formasini tayyor holda ochadi.
  const payDebt = (d: any) => {
    const left = Math.max(0, (Number(d.amount) || 0) - (Number(d.paid_amount) || 0));
    setExpEditId(null); setExpOrig(null);
    setExpForm({
      amount: left, reason: "Qarz uchun", recipient_id: "", recipient_manual: "",
      comment: `${d.counterparty} — ${d.purpose}`, currency: d.currency ?? "UZS", exchange_rate: (d.currency ?? "UZS") === "UZS" ? 1 : 0,
      payment_type: "cash", salary_kind: "", salary_period: "", kassa: "" as ExpenseKassa, debt_id: d.id,
    });
    setTab("expense");
    setOpenExp(true);
  };

  const saveExpense = async () => {
    if (!expForm.amount || !expForm.reason.trim()) { toast.error(k.fillFields ?? "Maydonlarni to'ldiring"); return; }
    if (!expEditId && !expForm.comment.trim()) { toast.error("Izoh kiriting"); return; }
    const isDebtPay = expForm.reason.trim().toLowerCase() === "qarz uchun";
    if (isDebtPay && !expForm.debt_id) { toast.error("Qarzni tanlang"); return; }
    // Ish haqi: 1C dagi kabi — aniq xodim, aniq tur (avans / oylik) va qaysi oy uchun.
    const isSalary = isSalaryReason(expForm.reason);
    if (isSalary) {
      if (!expForm.recipient_id) { toast.error("Xodimni tanlang"); return; }
      if (!isSalaryKind(expForm.salary_kind)) { toast.error("To'lov turini tanlang: avans yoki oylik"); return; }
      if (!periodDate(expForm.salary_period)) { toast.error("Qaysi oy uchun ekanini tanlang"); return; }
    }
    if (!ensureOnline((m) => toast.error(m))) return;
    if (expForm.currency !== "UZS" && !(Number(expForm.exchange_rate) > 0)) {
      toast.error(`1 ${expForm.currency} uchun kursni kiriting`); return;
    }
    // Client-side balance guard (server trigger is the source of truth).
    const pt = expForm.payment_type || "cash";
    const cur = expForm.currency;
    const totalIn = balIncomes.filter((x: any) => x.currency === cur && (x.payment_type || "cash") === pt).reduce((s: number, x: any) => s + Number(x.amount || 0), 0);
    const totalOut = balExpenses.filter((x: any) => x.currency === cur && (x.payment_type || "cash") === pt && x.id !== expEditId).reduce((s: number, x: any) => s + Number(x.amount || 0), 0);
    const avail = totalIn - totalOut;
    if (Number(expForm.amount) > avail) {
      await logAudit(supabase, { actor_id: user?.id, actor_name: actorName, action: "kassa.expense.BLOCKED", entity: "cash_expenses", details: `${expForm.amount} ${cur} (${pt}) — mavjud ${avail}` });
      toast.error(`Mablag' yetarli emas (mavjud: ${fmtCash(avail, cur)} ${cur})`);
      return;
    }
    const byEmployee = isSalary || (recipientMode === "employee" && !!expForm.recipient_id);
    const emp = byEmployee ? allEmployees.find(e => e.id === expForm.recipient_id) : null;
    const recipientName = byEmployee ? (emp?.full_name ?? expOrig?.recipient_name ?? null) : (expForm.recipient_manual.trim() || null);
    const rate = expForm.currency === "UZS" ? 1 : Number(expForm.exchange_rate);
    const total_uzs = computeUzs(expForm.amount, expForm.currency, rate);
    const payload: any = {
      amount: expForm.amount,
      reason: expForm.reason.trim(),
      recipient_id: byEmployee ? (expForm.recipient_id || null) : null,
      recipient_name: recipientName,
      comment: expForm.comment.trim() || null,
      currency: expForm.currency,
      exchange_rate: rate,
      total_uzs,
      payment_type: expForm.payment_type,
      salary_kind: byEmployee && isSalaryKind(expForm.salary_kind) ? expForm.salary_kind : null,
      salary_period: byEmployee && isSalaryKind(expForm.salary_kind) ? periodDate(expForm.salary_period || monthKey(new Date())) : null,
      // Ta'minot bo'limiga ajratilgan pul — Ta'minot moliya sahifasida kirim sifatida ko'rinadi.
      purpose: expensePurpose(expForm.reason, expForm.kassa),
      debt_id: isDebtPay ? expForm.debt_id : null,
    };
    if (expEditId) {
      const { error } = await supabase.from("cash_expenses").update(payload).eq("id", expEditId);
      if (error) { toast.error(error.message); return; }
      const summary = diffSummary(expOrig, payload, ["amount", "currency", "exchange_rate", "total_uzs", "reason", "recipient_name", "comment", "payment_type", "salary_kind", "salary_period"]);
      await logAudit(supabase, { actor_id: user?.id, actor_name: actorName, action: "kassa.expense.update", entity: "cash_expenses", details: summary || "no changes" });
    } else {
      const { data: _ins, error } = await supabase.from("cash_expenses").insert({ ...payload, created_by: user?.id }).select("id").single();
      if (error) { toast.error(error.message); return; }
      await logAudit(supabase, { actor_id: user?.id, actor_name: actorName, action: "kassa.expense.create", entity: "cash_expenses", details: `${payload.amount} ${payload.currency} = ${fmt(total_uzs)} UZS · ${payload.reason}${payload.salary_kind ? ` · ${SALARY_KIND_LABELS[payload.salary_kind as keyof typeof SALARY_KIND_LABELS]} ${salaryMonthLabel(monthKey(payload.salary_period))} · ${recipientName ?? ""}` : ""}` });
      await notify({
        type: "info",
        title: `Kassa chiqimi — ${payload.reason}${payload.salary_kind ? ` (${SALARY_KIND_LABELS[payload.salary_kind as keyof typeof SALARY_KIND_LABELS]})` : ""}`,
        body: `${fmtKassaAmount(payload.amount, payload.currency)} ${payload.currency}${recipientName ? ` · ${recipientName}` : ""}`,
        link: "/kassa", entity: "cash_expense", entity_id: (_ins as any)?.id,
        recipient_role: ["cashier", "manager"],
        sender_id: user?.id, sender_name: actorName,
      });
    }
    if (payload.debt_id || expOrig?.debt_id) {
      await recalcDebt(payload.debt_id || expOrig?.debt_id);
      if (expOrig?.debt_id && payload.debt_id && expOrig.debt_id !== payload.debt_id) await recalcDebt(expOrig.debt_id);
    }
    toast.success(k.saved ?? "Saqlandi");
    setExpForm({ amount: 0, reason: "", recipient_id: "", recipient_manual: "", comment: "", currency: "UZS", exchange_rate: 1, payment_type: "cash", salary_kind: "", salary_period: "", kassa: "" as ExpenseKassa, debt_id: "" });
    setRecipientMode("employee");
    setExpEditId(null); setExpOrig(null);
    setOpenExp(false);
    load();
  };

  const openEditExp = (e: any) => {
    setExpEditId(e.id);
    setExpOrig(e);
    setExpForm({
      amount: Number(e.amount) || 0,
      reason: e.reason ?? "",
      recipient_id: e.recipient_id ?? "",
      recipient_manual: e.recipient_id ? "" : (e.recipient_name ?? ""),
      comment: e.comment ?? "",
      currency: e.currency ?? "UZS",
      exchange_rate: Number(e.exchange_rate) || 1,
      payment_type: normalizePT(e.payment_type),
      salary_kind: (e.salary_kind ?? "") as any,
      salary_period: monthKey(e.salary_period) || (e.salary_kind ? monthKey(e.expense_date) : ""),
      kassa: (e.purpose === "supply" || e.purpose === "supply2" ? e.purpose : "") as ExpenseKassa,
      debt_id: e.debt_id ?? "",
    });
    setRecipientMode(e.recipient_id ? "employee" : "manual");
    setOpenExp(true);
  };

  const availOf = (cur: string, pt: string, excludeIncId?: string) =>
    balIncomes.filter((x: any) => x.currency === cur && (x.payment_type || "cash") === pt && x.id !== excludeIncId).reduce((s: number, x: any) => s + Number(x.amount || 0), 0)
    - balExpenses.filter((x: any) => x.currency === cur && (x.payment_type || "cash") === pt).reduce((s: number, x: any) => s + Number(x.amount || 0), 0);

  // Valyuta almashtirish oddiy Kirim/Chiqim bilan yozilsa bir tomoni unutilib, qoldiq noto'g'ri chiqadi —
  // shuning uchun kiritilgan ma'lumot bilan ikkala tomonni birga yozadigan oyna ochiladi.
  const switchToFx = (from: { currency?: string; payment_type?: string; amount?: number; rate?: number; comment?: string }) => {
    setFx({
      from_cur: from.currency === "UZS" ? "UZS" : "USD",
      from_pt: from.payment_type || "cash", to_pt: "cash",
      amount: Number(from.amount) > 0 ? String(from.amount) : "",
      rate: Number(from.rate) > 1 ? String(from.rate) : "",
      comment: from.comment ?? "",
    });
    setOpenFx(true);
  };

  const saveFx = async () => {
    const amount = Number(fx.amount), rate = Number(fx.rate);
    if (!(amount > 0) || !(rate > 0)) { toast.error("Summa va kursni kiriting"); return; }
    if (!fx.comment.trim()) { toast.error("Izoh kiriting"); return; }
    const avail = availOf(fx.from_cur, fx.from_pt);
    if (amount > avail) { toast.error(`Mablag' yetarli emas: ${ptLabel(fx.from_pt)} ${fx.from_cur} balansida ${fmtCash(avail, fx.from_cur)} ${fx.from_cur} bor`); return; }
    const to_cur = fx.from_cur === "USD" ? "UZS" : "USD";
    const { error } = await (supabase.rpc as any)("cash_exchange", {
      _from_cur: fx.from_cur, _from_pt: fx.from_pt, _from_amount: amount,
      _to_cur: to_cur, _to_pt: fx.to_pt, _rate: rate, _comment: fx.comment.trim(), _actor_name: actorName,
    });
    if (error) { toast.error(error.message); return; }
    await logAudit(supabase, { actor_id: user?.id, actor_name: actorName, action: "kassa.exchange", entity: "cash_expenses", details: `${amount} ${fx.from_cur} → ${to_cur} kurs ${rate}` });
    toast.success(k.saved ?? "Saqlandi");
    setFx({ from_cur: "USD", from_pt: "cash", to_pt: "cash", amount: "", rate: "", comment: "" });
    setOpenFx(false);
    load();
  };

  const saveIncome = async () => {
    if (!incForm.amount || !incForm.source.trim()) { toast.error(k.fillFields ?? "Maydonlarni to'ldiring"); return; }
    if (!incEditId && isCurrencyExchange(incForm.source)) {
      // Kirim summasi — olingan valyuta; almashtirish oynasida esa berilgan summa so'raladi.
      switchToFx({ currency: incForm.currency === "USD" ? "UZS" : "USD", rate: incForm.currency === "USD" ? incForm.exchange_rate : 0, comment: incForm.comment });
      setIncForm({ amount: 0, source: "", payment_type: "cash", comment: "", currency: "UZS", exchange_rate: 1 });
      setIncFile(null);
      setOpenInc(false);
      toast.info("Valyuta almashtirish shu oynada yoziladi: chiqim va kirim birga saqlanadi");
      return;
    }
    if (!incEditId && !incForm.comment.trim()) { toast.error("Izoh kiriting"); return; }
    if (incForm.currency !== "UZS" && (!incForm.exchange_rate || incForm.exchange_rate <= 0)) {
      toast.error(k.enterRate ?? "Valyuta kursini kiriting"); return;
    }
    let receipt_url: string | null = null;
    if (incFile) {
      const path = `incomes/${user?.id}/${Date.now()}-${incFile.name}`;
      const up = await supabase.storage.from("order-files").upload(path, incFile);
      if (up.error) { toast.error(up.error.message); return; }
      receipt_url = supabase.storage.from("order-files").getPublicUrl(path).data.publicUrl;
    }
    const rate = incForm.currency === "UZS" ? 1 : Number(incForm.exchange_rate) || 0;
    const total_uzs = computeUzs(incForm.amount, incForm.currency, rate);
    const payload: any = {
      amount: incForm.amount,
      source: incForm.source.trim(),
      payment_type: incForm.payment_type,
      comment: incForm.comment.trim() || null,
      currency: incForm.currency,
      exchange_rate: rate,
      total_uzs,
    };
    if (receipt_url) payload.receipt_url = receipt_url;
    if (incEditId) {
      const { error } = await (supabase.from as any)("cash_incomes").update(payload).eq("id", incEditId);
      if (error) { toast.error(error.message); return; }
      const summary = diffSummary(incOrig, payload, ["amount", "currency", "exchange_rate", "total_uzs", "source", "payment_type", "comment"]);
      await logAudit(supabase, { actor_id: user?.id, actor_name: actorName, action: "kassa.income.update", entity: "cash_incomes", details: summary || "no changes" });
    } else {
      const { data: _ins, error } = await (supabase.from as any)("cash_incomes").insert({ ...payload, created_by: user?.id }).select("id").single();
      if (error) { toast.error(error.message); return; }
      await logAudit(supabase, { actor_id: user?.id, actor_name: actorName, action: "kassa.income.create", entity: "cash_incomes", details: `${payload.amount} ${payload.currency} = ${fmt(total_uzs)} UZS · ${payload.source}` });
      await notify({
        type: "info",
        title: `Kassa kirimi — ${payload.source}`,
        body: `${fmtKassaAmount(payload.amount, payload.currency)} ${payload.currency}`,
        link: "/kassa", entity: "cash_income", entity_id: (_ins as any)?.id,
        recipient_role: ["cashier", "manager"],
        sender_id: user?.id, sender_name: actorName,
      });
    }
    toast.success(k.saved ?? "Saqlandi");
    setIncForm({ amount: 0, source: "", payment_type: "cash", comment: "", currency: "UZS", exchange_rate: 1 });
    setIncFile(null);
    setIncEditId(null); setIncOrig(null);
    setOpenInc(false);
    load();
  };

  const openEditInc = (i: any) => {
    setIncEditId(i.id);
    setIncOrig(i);
    setIncForm({
      amount: Number(i.amount) || 0,
      source: i.source ?? "",
      payment_type: i.payment_type ?? "cash",
      comment: i.comment ?? "",
      currency: i.currency ?? "UZS",
      exchange_rate: Number(i.exchange_rate) || 1,
    });
    setIncFile(null);
    setOpenInc(true);
  };

  const deleteIncome = async () => {
    const row = incDelete;
    if (!row) return;
    const isOut = row.__kind === "out";
    const table = isOut ? "cash_expenses" : "cash_incomes";
    const { data: del, error } = await (supabase.from as any)(table).delete().eq("id", row.id).select("id");
    if (error) { toast.error(error.message); setIncDelete(null); return; }
    if (!del?.length) { toast.error("Ruxsat yo'q: faqat Admin o'chira oladi"); setIncDelete(null); return; }
    await logAudit(supabase, {
      actor_id: user?.id, actor_name: actorName,
      action: isOut ? "kassa.expense.delete" : "kassa.income.delete", entity: table,
      details: `${row.amount} ${row.currency ?? "UZS"} · ${(isOut ? row.reason : row.source) ?? ""} · ${fmtDateTime24(isOut ? row.expense_date : row.income_date)} · Izoh: ${row.comment ?? "—"}`,
    });
    toast.success(isOut ? "Chiqim o'chirildi" : "Kirim o'chirildi");
    setIncDelete(null);
    load();
  };


  const renderCurrencyFields = (form: any, setForm: (v: any) => void) => (
    <div className="grid grid-cols-2 gap-3">
      <div>
        <Label>{k.currency ?? "Valyuta"}</Label>
        <Select value={form.currency} onValueChange={(v) => setForm({ ...form, currency: v, exchange_rate: v === "UZS" ? 1 : (form.exchange_rate || 0) })}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>{CURRENCIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      {form.currency !== "UZS" && (
        <div>
          <Label>{k.exchangeRate ?? "Valyuta kursi"}</Label>
          <Input type="number" min={0} value={form.exchange_rate || ""} onChange={(e) => setForm({ ...form, exchange_rate: Number(e.target.value) })} placeholder="0" />
        </div>
      )}
      {form.currency !== "UZS" && Number(form.amount) > 0 && Number(form.exchange_rate) > 0 && (
        <div className="col-span-2 text-xs text-muted-foreground">
          = <span className="font-mono font-semibold text-foreground">{fmt(Number(form.amount) * Number(form.exchange_rate))} UZS</span>
        </div>
      )}
    </div>
  );

  const isOverview = tab === "income" || tab === "expense";
  const viewMonth = selectedMonth || currentMonth();
  const shiftMonth = (delta: number) => {
    const [y, m] = viewMonth.split("-").map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    const b = monthBounds(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
    setFilterFrom(b.from); setFilterTo(b.to);
  };
  return (
    <div className={`space-y-6 ${isOverview || tab === "supply" || tab === "supply2" ? "kassa-page-bg -m-3 p-3 sm:-m-4 sm:p-4 min-h-full" : ""}`}>
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3 flex-wrap min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">{k.title ?? "Kassa"}</h1>
          <div className="inline-flex shrink-0 items-center rounded-lg border bg-muted p-1" role="tablist" aria-label="Kassa navigatsiya">
            <button type="button" role="tab" aria-selected={tab !== "supply" && tab !== "supply2"} onClick={() => setTab("income")}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-sm font-medium ${tab !== "supply" && tab !== "supply2" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
              <Wallet className="h-4 w-4" />{k.title ?? "Kassa"}
            </button>
            <button type="button" role="tab" aria-selected={tab === "supply"} onClick={() => setTab("supply")}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-sm font-medium ${tab === "supply" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
              <Truck className="h-4 w-4" />Ta'minot
            </button>
            <button type="button" role="tab" aria-selected={tab === "supply2"} onClick={() => setTab("supply2")}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-sm font-medium ${tab === "supply2" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
              <Truck className="h-4 w-4" />Ta'minot 2
            </button>
          </div>
          {isOverview && (
            <div className="inline-flex items-center gap-1 rounded-lg border bg-background px-1 py-0.5">
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Oldingi oy" onClick={() => shiftMonth(-1)}><ChevronLeft className="h-4 w-4" /></Button>
              <span className="min-w-[120px] text-center text-sm font-semibold">{monthLabel(viewMonth)}</span>
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Keyingi oy" onClick={() => shiftMonth(1)}><ChevronRight className="h-4 w-4" /></Button>
            </div>
          )}
        </div>
        {tab !== "supply" && tab !== "supply2" && <div className="flex items-center gap-2 flex-wrap ml-auto">
          <Button variant="outline" className={tab === "report" ? "ring-2 ring-ring" : ""} onClick={() => setTab(tab === "report" ? "income" : "report")}>
            <FileBarChart className="h-4 w-4 mr-1.5" />Hisobot
          </Button>
          <Button variant="outline" className={tab === "debt" ? "ring-2 ring-ring" : ""} onClick={() => setTab(tab === "debt" ? "income" : "debt")}>
            <Wallet className="h-4 w-4 mr-1.5" />Qarz
          </Button>
          {canManage && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="outline" size="icon" aria-label="Boshqa amallar"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end"><DropdownMenuItem onClick={() => setOpenFx(true)}>⇄ Valyuta almashtirish</DropdownMenuItem></DropdownMenuContent>
            </DropdownMenu>
          )}
          {canManage && <Button variant="destructive" onClick={() => setOpenExp(true)}><Minus className="h-4 w-4 mr-1" />Chiqim</Button>}
          {canManage && <Button className="bg-status-green text-white hover:bg-status-green/90" onClick={() => setOpenInc(true)}><Plus className="h-4 w-4 mr-1" />Kirim</Button>}
        </div>}
      </div>

      {isOverview && (
        <KassaOverview
          incomes={fInc} expenses={fExp} allIncomes={balIncomes} allExpenses={balExpenses}
          month={viewMonth} opening={openingBal} canManage={canManage}
          ptLabel={ptLabel} normalizePT={normalizePT} localize={(s) => localize(s) || ""}
          onOpenReason={setReasonOpen} onEditIncome={openEditInc} canDelete={isAdmin} onDeleteIncome={(r) => setIncDelete({ ...r, __kind: "in" })} onDeleteExpense={(r) => setIncDelete({ ...r, __kind: "out" })} onEditExpense={openEditExp}
        />
      )}

          {canManage && (
            <Dialog open={openInc} onOpenChange={(o) => { setOpenInc(o); if (!o) { setIncEditId(null); setIncOrig(null); setIncForm({ amount: 0, source: "", payment_type: "cash", comment: "", currency: "UZS", exchange_rate: 1 }); setIncFile(null); } }}>
              <DialogContent>
                <DialogHeader><DialogTitle>{incEditId ? ((t as any).kassaExtra?.editIncome ?? "Kirimni tahrirlash") : (k.addIncome ?? "Kirim qo'shish")}</DialogTitle></DialogHeader>
                <div className="space-y-3">
                  <div><Label>{k.amount ?? "Summa"}</Label><Input type="number" min={0} value={incForm.amount || ""} onChange={e => setIncForm({ ...incForm, amount: Number(e.target.value) })} /></div>
                  {renderCurrencyFields(incForm, setIncForm)}
                  <div><Label>{k.source ?? "Kimdan / Manba"}</Label><Input placeholder={k.sourcePlaceholder ?? "Mijoz, qarz qaytarish, ..."} value={incForm.source} onChange={e => setIncForm({ ...incForm, source: e.target.value })} /></div>
                  <div>
                    <Label>{k.paymentType ?? "To'lov turi"}</Label>
                    <Select value={normalizePT(incForm.payment_type)} onValueChange={v => setIncForm({ ...incForm, payment_type: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{PAYMENT_TYPES.map(p => <SelectItem key={p} value={p}>{ptLabel(p)}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div><Label>{k.comment ?? "Izoh"}</Label><Textarea value={incForm.comment} onChange={e => setIncForm({ ...incForm, comment: e.target.value })} /></div>
                  <div><Label>{k.receipt ?? "Chek / Fayl"}</Label><Input type="file" onChange={e => setIncFile(e.target.files?.[0] ?? null)} /></div>
                  <Button className="w-full" onClick={saveIncome}>{t.common.save}</Button>
                </div>
              </DialogContent>
            </Dialog>
          )}
          {canManage && (
            <Dialog open={openFx} onOpenChange={setOpenFx}>
              <DialogContent>
                <DialogHeader><DialogTitle>Valyuta almashtirish</DialogTitle></DialogHeader>
                <div className="space-y-3">
                  <p className="text-xs text-muted-foreground">Eski valyutadan CHIQIM va yangi valyutaga KIRIM bitta operatsiyada, kurs bilan birga saqlanadi.</p>
                  <div className="grid grid-cols-2 gap-2">
                    <div><Label>Qaysi valyutadan</Label>
                      <Select value={fx.from_cur} onValueChange={v => setFx({ ...fx, from_cur: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>{CURRENCIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                      </Select></div>
                    <div><Label>To'lov turi (chiqim)</Label>
                      <Select value={fx.from_pt} onValueChange={v => setFx({ ...fx, from_pt: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>{PAYMENT_TYPES.map(p => <SelectItem key={p} value={p}>{ptLabel(p)}</SelectItem>)}</SelectContent>
                      </Select></div>
                  </div>
                  <p className="text-xs">Mavjud: <b>{fmtCash(availOf(fx.from_cur, fx.from_pt), fx.from_cur)} {fx.from_cur}</b></p>
                  <div><Label>Summa ({fx.from_cur})</Label><Input type="number" value={fx.amount} onChange={e => setFx({ ...fx, amount: e.target.value })} /></div>
                  <div><Label>Kurs (1 USD = ? so'm)</Label><Input type="number" value={fx.rate} onChange={e => setFx({ ...fx, rate: e.target.value })} /></div>
                  <div><Label>Qaysi to'lov turiga (kirim, {fx.from_cur === "USD" ? "UZS" : "USD"})</Label>
                    <Select value={fx.to_pt} onValueChange={v => setFx({ ...fx, to_pt: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{PAYMENT_TYPES.map(p => <SelectItem key={p} value={p}>{ptLabel(p)}</SelectItem>)}</SelectContent>
                    </Select></div>
                  {Number(fx.amount) > 0 && Number(fx.rate) > 0 && (
                    <p className="text-sm">Kirim bo'ladi: <b>{fx.from_cur === "USD" ? fmtCash(Number(fx.amount) * Number(fx.rate), "UZS") + " UZS" : fmtCash(Math.round(Number(fx.amount) / Number(fx.rate) * 100) / 100, "USD") + " USD"}</b></p>
                  )}
                  <div><Label>{k.comment ?? "Izoh"}</Label><Input value={fx.comment} onChange={e => setFx({ ...fx, comment: e.target.value })} /></div>
                  <Button className="w-full" onClick={saveFx}>{t.common.save}</Button>
                </div>
              </DialogContent>
            </Dialog>
          )}
          {canManage && (
            <Dialog open={openExp} onOpenChange={(o) => { setOpenExp(o); if (!o) { setExpEditId(null); setExpOrig(null); setExpForm({ amount: 0, reason: "", recipient_id: "", recipient_manual: "", comment: "", currency: "UZS", exchange_rate: 1, payment_type: "cash", salary_kind: "", salary_period: "", kassa: "" as ExpenseKassa, debt_id: "" }); setRecipientMode("employee"); } }}>
              <DialogContent>
                <DialogHeader><DialogTitle>{expEditId ? "Chiqimni tahrirlash" : "Chiqim qilish"}</DialogTitle></DialogHeader>
                <div className="space-y-3">
                  <div>
                    <Label>{k.reason ?? "Sabab"}</Label>
                    <Select value={expForm.reason || undefined} onValueChange={(v) => {
                      if (v === "__add__") { setNewReasonOpen(true); return; }
                      if (!expEditId && isCurrencyExchange(v)) {
                        // Summa hali kiritilmagan bo'lsa valyuta tanlanmagan deb olinadi — odatdagi yo'nalish USD → so'm.
                        switchToFx({ ...expForm, currency: expForm.amount > 0 ? expForm.currency : "USD", rate: expForm.exchange_rate });
                        setExpForm({ amount: 0, reason: "", recipient_id: "", recipient_manual: "", comment: "", currency: "UZS", exchange_rate: 1, payment_type: "cash", salary_kind: "", salary_period: "", kassa: "" as ExpenseKassa, debt_id: "" });
                        setRecipientMode("employee");
                        setOpenExp(false);
                        return;
                      }
                      // Sabab o'zgarsa kassa ham qaytadan sababdan olinadi (oldingi «Ta'minot» tanlovi qolib ketmasin).
                      setExpForm({ ...expForm, reason: v, kassa: kassaFromReason(v), salary_period: expForm.salary_period || (isSalaryReason(v) ? monthKey(new Date()) : "") });
                    }}>
                      <SelectTrigger><SelectValue placeholder="Sababni tanlang" /></SelectTrigger>
                      <SelectContent>
                        {reasons.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                        {expForm.reason && !reasons.includes(expForm.reason) && (
                          <SelectItem value={expForm.reason}>{expForm.reason}</SelectItem>
                        )}
                        <SelectItem value="__add__">+ Tur qo'shish</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {isSalaryReason(expForm.reason) && (
                    <div className="space-y-3 rounded-md border p-3 bg-muted/30">
                      <div>
                        <Label>Xodim</Label>
                        <SearchableSelect
                          options={[...employees, ...allEmployees.filter((x) => x.id === expForm.recipient_id && !employees.some((y) => y.id === x.id))]
                            .map((x) => ({ value: x.id, label: localize(x.full_name), hint: [x.position, x.department].filter(Boolean).join(" · "), searchText: x.full_name }))}
                          value={expForm.recipient_id}
                          onChange={(v) => setExpForm({ ...expForm, recipient_id: v })}
                          placeholder="Xodimni tanlang"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <Label>To'lov turi</Label>
                          <Select value={expForm.salary_kind || undefined} onValueChange={(v) => setExpForm({ ...expForm, salary_kind: v })}>
                            <SelectTrigger><SelectValue placeholder="Avans / Oylik" /></SelectTrigger>
                            <SelectContent>
                              {PAYABLE_SALARY_KINDS.map((sk) => <SelectItem key={sk} value={sk}>{SALARY_KIND_LABELS[sk]}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <Label>Qaysi oy uchun</Label>
                          <Input type="month" value={expForm.salary_period} onChange={(e) => setExpForm({ ...expForm, salary_period: e.target.value })} />
                        </div>
                      </div>
                      <p className="text-xs text-muted-foreground">1C dagi kabi: avans va oylik alohida yoziladi, xodimning «Avans / Oylik» tarixida ko'rinadi.</p>
                    </div>
                  )}
                  {kassaFromReason(expForm.reason) ? (
                    <p className="text-xs text-muted-foreground">Bu pul {kassaFromReason(expForm.reason) === "supply2" ? "Ta'minot 2" : "Ta'minot"} kassasiga kirim bo'ladi.</p>
                  ) : expForm.reason && (
                    <label className="flex items-center gap-2 text-xs text-muted-foreground">
                      Ta'minot kassasiga ham o'tkazish (ixtiyoriy):
                      <select aria-label="Ta'minot kassasiga ham o'tkazish" className="h-7 rounded-md border border-input bg-background px-1 text-xs"
                        value={expForm.kassa} onChange={(e) => setExpForm({ ...expForm, kassa: e.target.value as ExpenseKassa })}>
                        <option value="">—</option>
                        <option value="supply">Ta'minot</option>
                        <option value="supply2">Ta'minot 2</option>
                      </select>
                    </label>
                  )}
                  <div>
                    <Label htmlFor="expense-comment">Izoh</Label>
                    <Textarea
                      id="expense-comment"
                      value={expForm.comment}
                      onChange={(e) => setExpForm({ ...expForm, comment: e.target.value })}
                      placeholder="Chiqim izohi"
                    />
                  </div>
                  {expForm.reason.trim().toLowerCase() === "qarz uchun" && (
                    <div>
                      <Label>Qarz *</Label>
                      <Select value={expForm.debt_id || undefined} onValueChange={(v) => {
                        const d = debts.find((x) => x.id === v);
                        setExpForm({ ...expForm, debt_id: v, currency: d?.currency ?? expForm.currency });
                      }}>
                        <SelectTrigger><SelectValue placeholder="Qarzni tanlang" /></SelectTrigger>
                        <SelectContent>
                          {debts.filter((d) => d.status !== "paid").map((d) => (
                            <SelectItem key={d.id} value={d.id}>
                              {d.counterparty} — {d.purpose} ({fmtCash(Math.max(0, Number(d.amount) - Number(d.paid_amount || 0)), d.currency)} {d.currency})
                            </SelectItem>
                          ))}
                          {debts.filter((d) => d.status !== "paid").length === 0 && (
                            <SelectItem value="__none__" disabled>Ochiq qarz yo'q</SelectItem>
                          )}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                  <div>
                    <Label>{k.currency ?? "Valyuta"}</Label>
                    <Select value={expForm.currency} onValueChange={(v) => setExpForm({ ...expForm, currency: v, exchange_rate: v === "UZS" ? 1 : 0 })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{CURRENCIES.map((c) => <SelectItem key={c} value={c}>{CURRENCY_LABELS[c] ?? c}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  {expForm.currency !== "UZS" && (
                    <div>
                      <Label>Kurs (1 {expForm.currency} = ? so'm) *</Label>
                      <Input type="number" min={0} value={expForm.exchange_rate || ""} placeholder={expRate > 0 ? `Oxirgi kurs: ${fmt(expRate)}` : "Kursni kiriting"} onChange={(e) => setExpForm({ ...expForm, exchange_rate: Number(e.target.value) })} />
                      {Number(expForm.amount) > 0 && Number(expForm.exchange_rate) > 0 && (
                        <p className="text-xs text-muted-foreground mt-1">
                          {fmt(Number(expForm.amount))} {expForm.currency} × {fmt(Number(expForm.exchange_rate))} = <span className="font-mono font-semibold text-foreground">{fmt(Number(expForm.amount) * Number(expForm.exchange_rate))} UZS</span>
                        </p>
                      )}
                    </div>
                  )}
                  <div className="hidden">
                   </div>
                   <div>
                     <Label>{k.paymentType ?? "To'lov turi"}</Label>
                     <Select value={normalizePT(expForm.payment_type)} onValueChange={(v) => setExpForm({ ...expForm, payment_type: v as PaymentType })}>
                       <SelectTrigger><SelectValue /></SelectTrigger>
                       <SelectContent>{PAYMENT_TYPES.map((p) => <SelectItem key={p} value={p}>{ptLabel(p)}</SelectItem>)}</SelectContent>
                     </Select>
                   </div>
                   <div><Label>{k.amount ?? "Summa"}</Label><Input type="number" min={0} value={expForm.amount || ""} onChange={e => setExpForm({ ...expForm, amount: Number(e.target.value) })} /></div>
                  <Button className="w-full" onClick={saveExpense}>{t.common.save}</Button>
                </div>
              </DialogContent>
            </Dialog>
          )}

      <Tabs value={tab} onValueChange={(v) => setTab(v as any)}>

        <TabsContent value="report" className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Label className="text-xs">Oy</Label>
            <Input type="month" className="w-[170px]" value={reportMonth} onChange={(e) => setReportMonth(e.target.value || currentMonth())} />
            <span className="text-sm text-muted-foreground">{monthLabel(reportMonth)}</span>
            <Button variant="outline" size="sm" onClick={downloadReport}><Download className="h-4 w-4 mr-1" />Yuklab olish</Button>
          </div>


          <Card><CardContent className="p-4 space-y-2">
            <div className="text-sm font-semibold">Chiqimlar sabab bo'yicha</div>
            <Table>
              <TableHeader><TableRow>
                <TableHead>Sabab</TableHead>
                <TableHead className="text-right">Soni</TableHead>
                <TableHead className="text-right">Jami</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {report.groups.length === 0 && <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground py-6">Chiqim yo'q</TableCell></TableRow>}
                {report.groups.map((g) => (
                  <TableRow key={g.reason} className="cursor-pointer hover:bg-muted/50" onClick={() => setReasonOpen(g.reason)}>
                    <TableCell className="font-medium underline-offset-2 hover:underline">{g.reason}</TableCell>
                    <TableCell className="text-right">{g.count}</TableCell>
                    <TableCell className="text-right font-mono text-status-red">{curLine(g.byCur)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent></Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card><CardContent className="p-4 space-y-2">
              <div className="text-sm font-semibold text-status-green">Kirimlar ({report.inRows.length})</div>
              <div className="max-h-[50vh] overflow-auto">
                <Table>
                  <TableHeader><TableRow>
                    <TableHead>Sana va vaqt</TableHead>
                    <TableHead>Manba</TableHead>
                    <TableHead className="text-right">Summa</TableHead>
                    <TableHead>Valyuta</TableHead>
                  </TableRow></TableHeader>
                  <TableBody>
                    {report.inRows.length === 0 && <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground py-6">Kirim yo'q</TableCell></TableRow>}
                    {report.inRows.map((i) => (
                      <TableRow key={i.id}>
                        <TableCell className="font-mono text-sm whitespace-nowrap">{fmtDateTime24(i.income_date)}</TableCell>
                        <TableCell className="text-sm">{i.source}</TableCell>
                        <TableCell className="text-right font-mono text-status-green">{fmtCash(Number(i.amount), i.currency)}</TableCell>
                        <TableCell><Badge variant="secondary">{normalizeCurrency(i.currency)}</Badge></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent></Card>

            <Card><CardContent className="p-4 space-y-2">
              <div className="text-sm font-semibold text-status-red">Chiqimlar ({report.exRows.length})</div>
              <div className="max-h-[50vh] overflow-auto">
                <Table>
                  <TableHeader><TableRow>
                    <TableHead>Sana va vaqt</TableHead>
                    <TableHead>Sabab</TableHead>
                    <TableHead className="text-right">Summa</TableHead>
                    <TableHead>Valyuta</TableHead>
                  </TableRow></TableHeader>
                  <TableBody>
                    {report.exRows.length === 0 && <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground py-6">Chiqim yo'q</TableCell></TableRow>}
                    {report.exRows.map((e) => (
                      <TableRow key={e.id}>
                        <TableCell className="font-mono text-sm whitespace-nowrap">{fmtDateTime24(e.expense_date)}</TableCell>
                        <TableCell className="text-sm">
                          {e.reason}
                          {isSalaryKind(e.salary_kind) && (
                            <div className="text-xs text-muted-foreground">
                              <Badge variant="secondary" className="mr-1 h-5 px-1.5 text-[10px]">{SALARY_KIND_LABELS[e.salary_kind]}</Badge>
                              {salaryMonthLabel(monthKey(e.salary_period) || monthKey(e.expense_date))}{e.recipient?.full_name ? ` · ${localize(e.recipient.full_name)}` : ""}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-mono text-status-red">{fmtCash(Number(e.amount), e.currency)}</TableCell>
                        <TableCell><Badge variant="secondary">{normalizeCurrency(e.currency)}</Badge></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent></Card>
          </div>
        </TabsContent>

        <TabsContent value="debt" className="space-y-3">
          {canManage && (
            <Dialog open={debtOpen} onOpenChange={(o) => { setDebtOpen(o); if (!o) { setDebtEditId(null); setDebtForm({ counterparty: "", purpose: "", amount: 0, currency: "UZS", due_date: "", comment: "" }); } }}>
              <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-2" />Qarz qo'shish</Button></DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>{debtEditId ? "Qarzni tahrirlash" : "Qarz qo'shish"}</DialogTitle></DialogHeader>
                <div className="space-y-3">
                  <div><Label>Kimdan (KM) *</Label><Input value={debtForm.counterparty} onChange={(e) => setDebtForm({ ...debtForm, counterparty: e.target.value })} placeholder="Masalan: KM" /></div>
                  <div><Label>Nima uchun *</Label><Input value={debtForm.purpose} onChange={(e) => setDebtForm({ ...debtForm, purpose: e.target.value })} placeholder="Qarz sababi" /></div>
                  <div><Label>{k.amount ?? "Summa"} *</Label><Input type="number" min={0} value={debtForm.amount || ""} onChange={(e) => setDebtForm({ ...debtForm, amount: Number(e.target.value) })} /></div>
                  <div>
                    <Label>{k.currency ?? "Valyuta"}</Label>
                    <Select value={debtForm.currency} onValueChange={(v) => setDebtForm({ ...debtForm, currency: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{CURRENCIES.map((c) => <SelectItem key={c} value={c}>{CURRENCY_LABELS[c] ?? c}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div><Label>Qachongacha</Label><Input type="date" value={debtForm.due_date} onChange={(e) => setDebtForm({ ...debtForm, due_date: e.target.value })} /></div>
                  <div><Label>{k.comment ?? "Izoh"}</Label><Textarea value={debtForm.comment} onChange={(e) => setDebtForm({ ...debtForm, comment: e.target.value })} /></div>
                  <Button className="w-full" onClick={saveDebt}>{t.common.save}</Button>
                </div>
              </DialogContent>
            </Dialog>
          )}

          <Card><CardContent className="p-0">
            <div className="border rounded-md overflow-x-auto">
              <Table>
                <TableHeader><TableRow>
                  <TableHead>Kimdan</TableHead>
                  <TableHead>Nima uchun</TableHead>
                  <TableHead className="text-right">{k.amount ?? "Summa"}</TableHead>
                  <TableHead className="text-right">To'langan</TableHead>
                  <TableHead className="text-right">Qoldiq</TableHead>
                  <TableHead>Qachongacha</TableHead>
                  <TableHead>Holati</TableHead>
                  {canManage && <TableHead></TableHead>}
                </TableRow></TableHeader>
                <TableBody>
                  {debts.map((d) => {
                    const paid = Number(d.paid_amount) || 0;
                    const left = Math.max(0, (Number(d.amount) || 0) - paid);
                    const overdue = d.status !== "paid" && d.due_date && new Date(d.due_date) < new Date();
                    return (
                      <TableRow key={d.id} className="cursor-pointer hover:bg-muted/50" onClick={(e) => { if (!(e.target as HTMLElement).closest("button")) setDebtItems(d); }}>
                        <TableCell className="font-medium">{d.counterparty || "—"}</TableCell>
                        <TableCell className="text-sm">{d.source && <Badge variant="outline" className="mr-1 text-[10px]">{d.source}</Badge>}{d.purpose} <span className="text-xs text-primary underline">tarkibi</span>{d.invoice_number && <div className="text-xs text-muted-foreground">Nakladnoy: {d.invoice_number}{d.supplier ? ` · olib keldi: ${d.supplier}` : ""}</div>}{d.comment && <div className="text-xs text-muted-foreground truncate max-w-[260px]" title={d.comment}>{d.comment}</div>}</TableCell>
                        <TableCell className="text-right font-mono">{fmtCash(Number(d.amount), d.currency)} {d.currency}{Number(d.amount_usd) > 0 && <div>{fmtCash(Number(d.amount_usd), "USD")} USD</div>}</TableCell>
                        <TableCell className="text-right font-mono text-status-green">
                          {Number(d.amount_usd) > 0 || Number(d.paid_usd) > 0
                            ? <>{fmtCash(Number(d.paid_uzs), "UZS")} UZS<div>{fmtCash(Number(d.paid_usd), "USD")} USD</div></>
                            : fmtCash(paid, d.currency)}
                        </TableCell>
                        <TableCell className="text-right font-mono font-semibold text-status-red">
                          {Number(d.amount_usd) > 0 || Number(d.paid_usd) > 0
                            ? <>{fmtCash(Math.max(0, Number(d.amount) - Number(d.paid_uzs)), "UZS")} UZS<div>{fmtCash(Math.max(0, Number(d.amount_usd) - Number(d.paid_usd)), "USD")} USD</div></>
                            : fmtCash(left, d.currency)}
                        </TableCell>
                        <TableCell className="text-sm whitespace-nowrap">{fmtDate(d.due_date)}</TableCell>
                        <TableCell>
                          <Badge variant={d.status === "paid" ? "secondary" : overdue ? "destructive" : "outline"}>
                            {d.status === "paid" ? "To'langan" : overdue ? "Muddati o'tgan" : "Ochiq"}
                          </Badge>
                        </TableCell>
                        {canManage && (
                          <TableCell className="whitespace-nowrap text-right">
                            {d.status !== "paid" && <Button size="sm" variant="outline" className="mr-1" onClick={() => payDebt(d)}>To'lash</Button>}
                            <Button size="sm" variant="ghost" onClick={() => { setDebtEditId(d.id); setDebtForm({ counterparty: d.counterparty, purpose: d.purpose, amount: Number(d.amount) || 0, currency: d.currency ?? "UZS", due_date: d.due_date ?? "", comment: d.comment ?? "" }); setDebtOpen(true); }}><Edit2 className="h-3 w-3" /></Button>
                            <Button size="sm" variant="ghost" onClick={() => setDebtDelete(d)}><Trash2 className="h-3 w-3 text-destructive" /></Button>
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })}
                  {debts.length === 0 && <TableRow><TableCell colSpan={canManage ? 8 : 7} className="text-center text-muted-foreground py-8">Qarzlar yo'q</TableCell></TableRow>}
                </TableBody>
              </Table>
            </div>
          </CardContent></Card>

          <DebtItemsDialog debt={debtItems} canManage={canManage} onClose={() => setDebtItems(null)} onSaved={loadDebts} />
          <AlertDialog open={!!debtDelete} onOpenChange={(o) => { if (!o) setDebtDelete(null); }}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Qarzni o'chirish</AlertDialogTitle>
                <AlertDialogDescription>
                  {debtDelete ? `${debtDelete.counterparty} — ${debtDelete.purpose} (${fmtCash(Number(debtDelete.amount), debtDelete.currency)} ${debtDelete.currency}) o'chiriladi. To'langan chiqimlar tarixda qoladi.` : ""}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t.common.cancel ?? "Bekor qilish"}</AlertDialogCancel>
                <AlertDialogAction onClick={() => debtDelete && removeDebt(debtDelete)}>{t.common.delete ?? "O'chirish"}</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </TabsContent>

        <ReasonOpsDialog reason={reasonOpen} month={monthLabel(isOverview ? viewMonth : reportMonth)} onClose={() => setReasonOpen(null)}
          rows={reasonOpen ? (isOverview ? fExp : report.exRows).filter((e) => ((e.reason ?? "—").trim() || "—") === reasonOpen) : []}
          ptLabel={ptLabel} curLine={curLine} fmt={(n) => fmtCash(n)} />

        <TabsContent value="supply" className="space-y-3">
          <SupplyFinancePage canManage={canManage} onGive={() => {
            setExpEditId(null); setExpOrig(null);
            setExpForm({ amount: 0, reason: "Ta'minot", recipient_id: "", recipient_manual: "", comment: "", currency: "UZS", exchange_rate: 1, payment_type: "cash", salary_kind: "", salary_period: "", kassa: "supply", debt_id: "" });
            setOpenExp(true);
          }} />
        </TabsContent>

        <TabsContent value="supply2" className="space-y-3">
          <SupplyFinancePage kassa="supply2" canManage={canManage} onGive={() => {
            setExpEditId(null); setExpOrig(null);
            setExpForm({ amount: 0, reason: "Ta'minot 2", recipient_id: "", recipient_manual: "", comment: "", currency: "UZS", exchange_rate: 1, payment_type: "cash", salary_kind: "", salary_period: "", kassa: "supply2", debt_id: "" });
            setOpenExp(true);
          }} />
        </TabsContent>
      </Tabs>

      <Dialog open={newReasonOpen} onOpenChange={(o) => { setNewReasonOpen(o); if (!o) setNewReason(""); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Yangi chiqim turi</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Nomi</Label><Input value={newReason} onChange={(e) => setNewReason(e.target.value)} placeholder="Masalan: Transport" /></div>
            <Button className="w-full" onClick={addReason}>{t.common.save}</Button>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!incDelete} onOpenChange={(o) => { if (!o) setIncDelete(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{incDelete?.__kind === "out" ? "Chiqimni" : "Kirimni"} o'chirish</AlertDialogTitle>
            <AlertDialogDescription asChild>
              {incDelete ? <div className="space-y-1 text-sm">
                <div><b>Turi:</b> {incDelete.__kind === "out" ? "Chiqim" : "Kirim"} · {(incDelete.__kind === "out" ? incDelete.reason : incDelete.source) || "—"}</div>
                <div><b>Sana:</b> {fmtDateTime24(incDelete.__kind === "out" ? incDelete.expense_date : incDelete.income_date)}</div>
                <div><b>Summa:</b> {fmtKassaAmount(incDelete.amount, incDelete.currency)}</div>
                <div><b>Valyuta:</b> {incDelete.currency ?? "UZS"}</div>
                <div className="break-words"><b>Izoh:</b> {incDelete.comment || "—"}</div>
                <div className="pt-2">Bu operatsiya o'chiriladi va Kassa balansi, oylik qoldiq va hisobotlar qayta hisoblanadi. Amalni orqaga qaytarib bo'lmaydi.</div>
              </div> : <div />}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Bekor qilish</AlertDialogCancel>
            <AlertDialogAction onClick={deleteIncome}>O'chirish</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
