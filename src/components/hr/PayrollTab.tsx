// HR → «Avans / Oylik»: oy bo'yicha har bir xodimga berilgan avans va oylik alohida (1C «Расчеты с персоналом» kabi).
// Ma'lumot kassa chiqimlaridan (cash_expenses.salary_kind + salary_period, 0105) olinadi — alohida kiritish yo'q.
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ChevronLeft, ChevronRight, Download, Link2, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import SearchableSelect from "@/components/SearchableSelect";
import EmployeeDetailDialog from "@/components/kassa/EmployeeDetailDialog";
import { useEmployees } from "@/hooks/useEmployees";
import { useAuth } from "@/auth/AuthContext";
import { useLocalize } from "@/i18n/context";
import { logAudit } from "@/types/erp";
import { currentUserName } from "@/lib/userNames";
import { fmtNum, fmtKassaAmount, fmtDateTime24 } from "@/lib/format";
import { createReloader } from "@/lib/realtimeReload";
import {
  PAYABLE_SALARY_KINDS, SALARY_KIND_LABELS, emptyTotals, isSalaryKind, monthKey, monthLabel, periodDate,
  remainingByOklad, shiftMonth, summarizeByEmployee, type SalaryPayment, type SalaryTotals,
} from "@/lib/salary";

const SALARY_REASON_FILTER = "reason.ilike.%ish haqi%,reason.ilike.%ish xaqi%,reason.ilike.%oylik%";

/** Oyning Toshkent vaqti bo'yicha chegaralari (UTC ISO). */
const monthRange = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  const from = new Date(Date.UTC(y, m - 1, 1) - 5 * 3600_000).toISOString();
  const to = new Date(Date.UTC(y, m, 1) - 5 * 3600_000).toISOString();
  return { from, to };
};

export default function PayrollTab() {
  const { user, hasRole } = useAuth();
  const localize = useLocalize();
  const { allEmployees } = useEmployees();
  const canLink = hasRole(["admin", "chief_accountant"]);
  const [month, setMonth] = useState(() => monthKey(new Date()));
  const [payments, setPayments] = useState<(SalaryPayment & Record<string, any>)[]>([]);
  const [unlinked, setUnlinked] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [onlyPaid, setOnlyPaid] = useState(false);
  const [detailEmp, setDetailEmp] = useState<any | null>(null);
  const [linkRow, setLinkRow] = useState<any | null>(null);
  const [linkForm, setLinkForm] = useState({ recipient_id: "", salary_kind: "", month: "" });
  const [saving, setSaving] = useState(false);

  const load = async (m = month) => {
    setLoading(true);
    const { from, to } = monthRange(m);
    const [paid, loose] = await Promise.all([
      supabase.from("cash_expenses")
        .select("id, recipient_id, recipient_name, salary_kind, salary_period, expense_date, amount, currency, total_uzs, reason, comment")
        .eq("salary_period", periodDate(m)!)
        .not("salary_kind", "is", null),
      supabase.from("cash_expenses")
        .select("id, recipient_id, recipient_name, salary_kind, expense_date, amount, currency, total_uzs, reason, comment")
        .is("salary_kind", null)
        .or(SALARY_REASON_FILTER)
        .gte("expense_date", from).lt("expense_date", to)
        .order("expense_date", { ascending: false }),
    ]);
    if (paid.error) toast.error(paid.error.message);
    setPayments((paid.data as any) ?? []);
    setUnlinked((loose.data as any) ?? []);
    setLoading(false);
  };

  useEffect(() => { void load(month); }, [month]);
  useEffect(() => {
    const reload = createReloader(() => load(), 700);
    const ch = supabase.channel("hr-payroll")
      .on("postgres_changes", { event: "*", schema: "public", table: "cash_expenses" }, reload.schedule)
      .subscribe();
    return () => { reload.cancel(); supabase.removeChannel(ch); };
  }, [month]);

  const byEmp = useMemo(() => summarizeByEmployee(payments, month), [payments, month]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = allEmployees.filter((e) => byEmp.has(e.id) || (!onlyPaid && (e.status ?? "active") === "active"));
    return list
      .filter((e) => !q || `${e.full_name} ${e.position ?? ""} ${e.department ?? ""}`.toLowerCase().includes(q))
      .map((e) => ({ emp: e, t: byEmp.get(e.id) ?? emptyTotals() }))
      .sort((a, b) => b.t.paid - a.t.paid || String(a.emp.full_name).localeCompare(String(b.emp.full_name)));
  }, [allEmployees, byEmp, search, onlyPaid]);

  const totals = useMemo(() => {
    const t: SalaryTotals = emptyTotals();
    for (const v of byEmp.values()) {
      t.advance += v.advance; t.salary += v.salary; t.bonus += v.bonus; t.penalty += v.penalty; t.other += v.other; t.paid += v.paid; t.count += v.count;
    }
    return t;
  }, [byEmp]);

  const exportCsv = () => {
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [["Xodim", "Lavozim", "Bo'lim", "Oklad", "Avans", "Oylik", "Bonus", "Jarima", "Jami berildi", "Oklad bo'yicha qoldiq"].map(esc).join(";")];
    for (const { emp, t } of rows) {
      const rest = remainingByOklad(emp.salary, t);
      lines.push([emp.full_name, emp.position, emp.department, Number(emp.salary) || "", t.advance, t.salary, t.bonus, t.penalty, t.paid, rest ?? ""].map(esc).join(";"));
    }
    const blob = new Blob(["\ufeff" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `avans_oylik_${month}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const openLink = (r: any) => {
    // Turi taxmin qilinmaydi: eski «Ish haqi (avans)» sababi ham avans, ham oylik uchun ishlatilgan.
    setLinkForm({ recipient_id: r.recipient_id ?? "", salary_kind: "", month: monthKey(r.expense_date) });
    setLinkRow(r);
  };

  const saveLink = async () => {
    if (!linkRow || saving) return;
    if (!linkForm.recipient_id) { toast.error("Xodimni tanlang"); return; }
    if (!isSalaryKind(linkForm.salary_kind)) { toast.error("Turini tanlang: avans yoki oylik"); return; }
    if (!periodDate(linkForm.month)) { toast.error("Qaysi oy uchun ekanini tanlang"); return; }
    setSaving(true);
    const emp = allEmployees.find((e) => e.id === linkForm.recipient_id);
    const { error } = await supabase.from("cash_expenses").update({
      recipient_id: linkForm.recipient_id,
      recipient_name: emp?.full_name ?? linkRow.recipient_name ?? null,
      salary_kind: linkForm.salary_kind,
      salary_period: periodDate(linkForm.month),
    } as any).eq("id", linkRow.id);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    await logAudit(supabase, {
      actor_id: user?.id, actor_name: currentUserName(user), action: "kassa.expense.salary_link", entity: "cash_expenses",
      details: `${fmtKassaAmount(Number(linkRow.amount), linkRow.currency)} ${linkRow.currency} · ${emp?.full_name ?? ""} · ${SALARY_KIND_LABELS[linkForm.salary_kind]} ${monthLabel(linkForm.month)}`,
    });
    toast.success("Bog'landi");
    setLinkRow(null);
    void load();
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 flex-wrap">
        <Button size="icon" variant="outline" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Oldingi oy"><ChevronLeft className="h-4 w-4" /></Button>
        <Input type="month" className="w-44" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} aria-label="Oy" />
        <Button size="icon" variant="outline" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Keyingi oy"><ChevronRight className="h-4 w-4" /></Button>
        <span className="font-semibold">{monthLabel(month)}</span>
        <Input className="h-9 w-64 max-w-full" placeholder="Xodim, lavozim yoki bo'lim bo'yicha qidirish..." value={search} onChange={(e) => setSearch(e.target.value)} />
        <Button variant={onlyPaid ? "default" : "outline"} size="sm" onClick={() => setOnlyPaid(!onlyPaid)}>Faqat to'lov olganlar</Button>
        <Button variant="outline" size="sm" className="ml-auto" onClick={exportCsv}><Download className="h-4 w-4 mr-1" />Excel (CSV)</Button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {([["Avans", totals.advance], ["Oylik", totals.salary], ["Bonus", totals.bonus], ["Jami berildi", totals.paid]] as const).map(([l, v]) => (
          <div key={l} className="rounded-md border p-3">
            <div className="text-[10px] uppercase tracking-wide text-muted-foreground">{monthLabel(month)} · {l}</div>
            <div className="text-lg font-mono font-semibold tabular-nums">{fmtNum(v)} <span className="text-xs text-muted-foreground font-sans">so'm</span></div>
          </div>
        ))}
      </div>

      {unlinked.length > 0 && (
        <div className="rounded-md border border-amber-300 bg-amber-50 dark:bg-amber-950/20 p-3 space-y-2">
          <div className="flex items-center gap-2 text-sm font-medium">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            Shu oyda turi ko'rsatilmagan {unlinked.length} ta ish haqi chiqimi bor — 1C bilan mos bo'lishi uchun xodim va turini (avans / oylik) belgilang.
          </div>
          <div className="border rounded-md overflow-x-auto bg-background">
            <Table>
              <TableHeader><TableRow>
                <TableHead>Sana</TableHead><TableHead>Sabab</TableHead><TableHead className="text-right">Summa</TableHead><TableHead>Izoh</TableHead><TableHead></TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {unlinked.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="text-sm whitespace-nowrap">{fmtDateTime24(r.expense_date)}</TableCell>
                    <TableCell className="text-sm">{r.reason}</TableCell>
                    <TableCell className="text-right font-mono">{fmtKassaAmount(Number(r.amount), r.currency)} {r.currency !== "UZS" ? r.currency : ""}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{[r.recipient_name, r.comment].filter(Boolean).join(" · ") || "—"}</TableCell>
                    <TableCell className="text-right">
                      {canLink
                        ? <Button size="sm" variant="outline" onClick={() => openLink(r)}><Link2 className="h-3.5 w-3.5 mr-1" />Bog'lash</Button>
                        : <span className="text-xs text-muted-foreground">Admin / bosh buxgalter</span>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      <div className="border rounded-md overflow-x-auto">
        <Table>
          <TableHeader><TableRow>
            <TableHead className="w-12 text-right">№</TableHead>
            <TableHead>Xodim</TableHead>
            <TableHead>Lavozim</TableHead>
            <TableHead className="text-right">Oklad</TableHead>
            <TableHead className="text-right">Avans</TableHead>
            <TableHead className="text-right">Oylik</TableHead>
            <TableHead className="text-right">Bonus</TableHead>
            <TableHead className="text-right">Jami berildi</TableHead>
            <TableHead className="text-right" title="Oklad − jarima − avans − oylik">Qoldiq (oklad bo'yicha)</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {loading && <TableRow><TableCell colSpan={9} className="text-center text-muted-foreground py-8">Yuklanmoqda…</TableCell></TableRow>}
            {!loading && rows.map(({ emp, t }, i) => {
              const rest = remainingByOklad(emp.salary, t);
              return (
                <TableRow key={emp.id} className="cursor-pointer hover:bg-muted/40" onClick={() => setDetailEmp(emp)}>
                  <TableCell className="text-right text-xs font-mono text-muted-foreground">{i + 1}</TableCell>
                  <TableCell className="font-medium">
                    {localize(emp.full_name)}
                    {(emp.status ?? "active") !== "active" && <Badge variant="secondary" className="ml-2 text-[10px]">Bo'shagan</Badge>}
                  </TableCell>
                  <TableCell className="text-sm">{emp.position ?? "—"}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums text-muted-foreground">{Number(emp.salary) ? fmtNum(emp.salary) : "—"}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums">{t.advance ? fmtNum(t.advance) : "—"}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums">{t.salary ? fmtNum(t.salary) : "—"}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums">{t.bonus ? fmtNum(t.bonus) : "—"}</TableCell>
                  <TableCell className="text-right font-mono font-semibold tabular-nums">{t.paid ? fmtNum(t.paid) : "—"}</TableCell>
                  <TableCell className={`text-right font-mono tabular-nums ${rest !== null && rest < 0 ? "text-destructive font-semibold" : ""}`}>{rest === null ? "—" : fmtNum(rest)}</TableCell>
                </TableRow>
              );
            })}
            {!loading && rows.length === 0 && <TableRow><TableCell colSpan={9} className="text-center text-muted-foreground py-8">Bu oyda to'lovlar yo'q</TableCell></TableRow>}
          </TableBody>
          {!loading && rows.length > 0 && (
            <TableFooter><TableRow>
              <TableCell colSpan={4} className="font-semibold">Jami ({byEmp.size} xodim)</TableCell>
              <TableCell className="text-right font-mono tabular-nums">{fmtNum(totals.advance)}</TableCell>
              <TableCell className="text-right font-mono tabular-nums">{fmtNum(totals.salary)}</TableCell>
              <TableCell className="text-right font-mono tabular-nums">{fmtNum(totals.bonus)}</TableCell>
              <TableCell className="text-right font-mono font-semibold tabular-nums">{fmtNum(totals.paid)}</TableCell>
              <TableCell />
            </TableRow></TableFooter>
          )}
        </Table>
      </div>
      <p className="text-xs text-muted-foreground">
        Avans va oylik Kassa → Chiqim («Ish haqi» sababi) orqali kiritiladi: xodim, turi va qaysi oy uchun ekani majburiy. Oy — to'lov qaysi oy uchun berilgani (1C «Регистрационный период»), to'langan kun emas.
      </p>

      <EmployeeDetailDialog employee={detailEmp} open={!!detailEmp} onOpenChange={(o) => { if (!o) setDetailEmp(null); }} />

      <Dialog open={!!linkRow} onOpenChange={(o) => { if (!o) setLinkRow(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Ish haqi chiqimini xodimga bog'lash</DialogTitle></DialogHeader>
          {linkRow && (
            <div className="space-y-3">
              <div className="text-sm text-muted-foreground">
                {fmtDateTime24(linkRow.expense_date)} · {linkRow.reason} · <span className="font-mono text-foreground">{fmtKassaAmount(Number(linkRow.amount), linkRow.currency)} {linkRow.currency}</span>
                {linkRow.comment ? <div className="text-xs mt-1">{linkRow.comment}</div> : null}
              </div>
              <div>
                <Label>Xodim</Label>
                <SearchableSelect
                  options={allEmployees.map((e) => ({ value: e.id, label: localize(e.full_name), hint: [e.position, e.department].filter(Boolean).join(" · "), searchText: e.full_name }))}
                  value={linkForm.recipient_id}
                  onChange={(v) => setLinkForm({ ...linkForm, recipient_id: v })}
                  placeholder="Xodimni tanlang"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>To'lov turi</Label>
                  <Select value={linkForm.salary_kind || undefined} onValueChange={(v) => setLinkForm({ ...linkForm, salary_kind: v })}>
                    <SelectTrigger><SelectValue placeholder="Avans / Oylik" /></SelectTrigger>
                    <SelectContent>{PAYABLE_SALARY_KINDS.map((k) => <SelectItem key={k} value={k}>{SALARY_KIND_LABELS[k]}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Qaysi oy uchun</Label>
                  <Input type="month" value={linkForm.month} onChange={(e) => setLinkForm({ ...linkForm, month: e.target.value })} />
                </div>
              </div>
              <Button className="w-full" disabled={saving} onClick={saveLink}>Saqlash</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
