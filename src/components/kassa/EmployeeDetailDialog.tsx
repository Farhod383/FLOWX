import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Search, Wrench, Wallet } from "lucide-react";
import { fmtKassaAmount, fmtNum, fmtDateTime24 } from "@/lib/format";
import { useLocalize } from "@/i18n/context";

import { SALARY_KINDS, SALARY_KIND_LABELS, type SalaryKind, isSalaryKind, monthLabel, paymentMonth, remainingByOklad, summarizeByMonth } from "@/lib/salary";

const CUR_SYMBOL: Record<string, string> = { UZS: "so'm", USD: "$", EUR: "€", RUB: "₽", CNY: "¥" };

type Props = {
  employee: any | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
};

export default function EmployeeDetailDialog({ employee, open, onOpenChange }: Props) {
  const localize = useLocalize();
  const [payments, setPayments] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<string>("all");

  useEffect(() => {
    if (!open || !employee?.id) return;
    let mounted = true;
    (async () => {
      setLoading(true);
      const [{ data: pays }, { data: asg }] = await Promise.all([
        supabase
          .from("cash_expenses")
          .select("id, recipient_id, amount, currency, total_uzs, expense_date, payment_type, salary_kind, salary_period, reason, comment, created_by")
          .eq("recipient_id", employee.id)
          .order("expense_date", { ascending: false }),
        supabase
          .from("instrument_assignments")
          .select("id, quantity, issued_at, returned_at, issue_comment, return_comment, instrument:instruments(name, unit)")
          .eq("employee_id", employee.id)
          .order("issued_at", { ascending: false }),
      ]);
      if (!mounted) return;
      // Resolve creator names via profiles.
      let paysData: any[] = pays ?? [];
      const ids = Array.from(new Set(paysData.map((p: any) => p.created_by).filter(Boolean)));
      if (ids.length) {
        const { data: profs } = await supabase.from("profiles").select("id, full_name, email").in("id", ids);
        const map = new Map((profs ?? []).map((p: any) => [p.id, p]));
        paysData = paysData.map((p: any) => ({ ...p, _creator: map.get(p.created_by) }));
      }
      setPayments(paysData);
      setAssignments(asg ?? []);
      setLoading(false);
    })();
    return () => { mounted = false; };
  }, [open, employee?.id]);

  // Oyma-oy: avans, oylik, bonus alohida (1C «Расчеты с персоналом» kabi) — to'lov qaysi oy uchun bo'lsa, o'sha oyga.
  const history = useMemo(() => summarizeByMonth(payments), [payments]);
  const [monthFilter, setMonthFilter] = useState<string>("all");
  useEffect(() => { setMonthFilter("all"); setKindFilter("all"); setSearch(""); }, [employee?.id]);
  const oklad = Number(employee?.salary) || 0;

  const filtered = useMemo(() => payments.filter((p) => {
    if (kindFilter === "none" ? isSalaryKind(p.salary_kind) : kindFilter !== "all" && p.salary_kind !== kindFilter) return false;
    if (monthFilter !== "all" && (!isSalaryKind(p.salary_kind) || paymentMonth(p) !== monthFilter)) return false;
    const s = search.trim().toLowerCase();
    if (!s) return true;
    const hay = `${p.reason ?? ""} ${p.comment ?? ""} ${p.amount ?? ""} ${p.currency ?? ""} ${p.expense_date ?? ""} ${isSalaryKind(p.salary_kind) ? SALARY_KIND_LABELS[p.salary_kind] : ""} ${isSalaryKind(p.salary_kind) ? monthLabel(paymentMonth(p)) : ""}`.toLowerCase();
    return hay.includes(s);
  }), [payments, search, kindFilter, monthFilter]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
             {localize(employee?.full_name)}
            <Badge variant="outline" className="font-normal">{employee?.position}</Badge>
            {employee?.department && <Badge variant="secondary" className="font-normal">{employee.department}</Badge>}
          </DialogTitle>
        </DialogHeader>

        <Tabs defaultValue="payments">
          <TabsList>
            <TabsTrigger value="payments"><Wallet className="h-4 w-4 mr-1" />Avans / Oylik</TabsTrigger>
            <TabsTrigger value="instruments"><Wrench className="h-4 w-4 mr-1" />Instrument tarixi</TabsTrigger>
          </TabsList>

          <TabsContent value="payments" className="space-y-3">
            <div className="border rounded-md overflow-x-auto">
              <Table>
                <TableHeader><TableRow>
                  <TableHead>Qaysi oy uchun</TableHead>
                  <TableHead className="text-right">Avans</TableHead>
                  <TableHead className="text-right">Oylik</TableHead>
                  <TableHead className="text-right">Bonus</TableHead>
                  <TableHead className="text-right">Jarima</TableHead>
                  <TableHead className="text-right">Jami berildi</TableHead>
                  {oklad > 0 && <TableHead className="text-right" title={`Oklad ${fmtNum(oklad)} − jarima − avans − oylik`}>Oklad bo'yicha qoldiq</TableHead>}
                </TableRow></TableHeader>
                <TableBody>
                  {!loading && history.map(({ month, totals }) => {
                    const rest = remainingByOklad(oklad, totals);
                    return (
                      <TableRow key={month} className={`cursor-pointer ${monthFilter === month ? "bg-muted" : "hover:bg-muted/40"}`} onClick={() => setMonthFilter(monthFilter === month ? "all" : month)}>
                        <TableCell className="text-sm font-medium whitespace-nowrap">{monthLabel(month)}</TableCell>
                        <TableCell className="text-right font-mono tabular-nums">{totals.advance ? fmtNum(totals.advance) : "—"}</TableCell>
                        <TableCell className="text-right font-mono tabular-nums">{totals.salary ? fmtNum(totals.salary) : "—"}</TableCell>
                        <TableCell className="text-right font-mono tabular-nums">{totals.bonus ? fmtNum(totals.bonus) : "—"}</TableCell>
                        <TableCell className="text-right font-mono tabular-nums text-destructive">{totals.penalty ? fmtNum(totals.penalty) : "—"}</TableCell>
                        <TableCell className="text-right font-mono font-semibold tabular-nums">{fmtNum(totals.paid)}</TableCell>
                        {oklad > 0 && <TableCell className={`text-right font-mono tabular-nums ${rest !== null && rest < 0 ? "text-destructive font-semibold" : ""}`}>{rest === null ? "—" : fmtNum(rest)}</TableCell>}
                      </TableRow>
                    );
                  })}
                  {!loading && history.length === 0 && <TableRow><TableCell colSpan={oklad > 0 ? 7 : 6} className="text-center text-muted-foreground py-4">Avans / oylik to'lovlari hali yo'q</TableCell></TableRow>}
                </TableBody>
              </Table>
            </div>

            <div className="flex gap-2 items-end">
              <div className="relative flex-1">
                <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input className="pl-8" placeholder="Sana, summa, izoh, tur..." value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              <Select value={kindFilter} onValueChange={setKindFilter}>
                <SelectTrigger className="w-[160px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Barcha turlar</SelectItem>
                  {SALARY_KINDS.map((k) => <SelectItem key={k} value={k}>{SALARY_KIND_LABELS[k]}</SelectItem>)}
                  <SelectItem value="none">Turi ko'rsatilmagan</SelectItem>
                </SelectContent>
              </Select>
              {monthFilter !== "all" && <Badge variant="outline" className="h-9 cursor-pointer" onClick={() => setMonthFilter("all")}>{monthLabel(monthFilter)} ✕</Badge>}
            </div>

            <div className="border rounded-md overflow-x-auto">
              <Table>
                <TableHeader><TableRow>
                  <TableHead>Sana</TableHead>
                  <TableHead>Turi</TableHead>
                  <TableHead>Qaysi oy uchun</TableHead>
                  <TableHead className="text-right">Summa</TableHead>
                  <TableHead>Valyuta</TableHead>
                  <TableHead>Izoh</TableHead>
                  <TableHead>Kim kiritdi</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {loading && <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-6">Yuklanmoqda…</TableCell></TableRow>}
                  {!loading && filtered.map((p) => {
                    const kind: SalaryKind | null = isSalaryKind(p.salary_kind) ? p.salary_kind : null;
                    const creator = (p._creator?.full_name) || (p._creator?.email) || "—";
                    return (
                      <TableRow key={p.id}>
                        <TableCell className="text-sm whitespace-nowrap">{fmtDateTime24(p.expense_date)}</TableCell>
                        <TableCell>{kind ? <Badge variant={kind === "penalty" ? "destructive" : "secondary"}>{SALARY_KIND_LABELS[kind]}</Badge> : <span className="text-xs text-muted-foreground">{p.reason || "—"}</span>}</TableCell>
                        <TableCell className="text-sm whitespace-nowrap">{kind ? monthLabel(paymentMonth(p)) : "—"}</TableCell>
                        <TableCell className="text-right font-mono font-semibold">{fmtKassaAmount(Number(p.amount), p.currency)}</TableCell>
                        <TableCell className="text-xs">{p.currency ?? "UZS"} <span className="text-muted-foreground">{CUR_SYMBOL[p.currency ?? "UZS"] ?? ""}</span></TableCell>
                        <TableCell className="text-xs text-muted-foreground">{[p.reason, p.comment].filter(Boolean).join(" · ") || "—"}</TableCell>
                        <TableCell className="text-xs">{creator}</TableCell>
                      </TableRow>
                    );
                  })}
                  {!loading && filtered.length === 0 && <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-6">To'lovlar topilmadi</TableCell></TableRow>}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          <TabsContent value="instruments" className="space-y-3">
            <div className="border rounded-md overflow-x-auto">
              <Table>
                <TableHeader><TableRow>
                  <TableHead>Instrument</TableHead>
                  <TableHead className="text-right">Soni</TableHead>
                  <TableHead>Berilgan</TableHead>
                  <TableHead>Qaytarilgan</TableHead>
                  <TableHead>Izoh</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {loading && <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-6">Yuklanmoqda…</TableCell></TableRow>}
                  {!loading && assignments.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="text-sm">{a.instrument?.name ?? "—"}</TableCell>
                      <TableCell className="text-right font-mono">{fmtNum(Number(a.quantity))} {a.instrument?.unit ?? ""}</TableCell>
                      <TableCell className="text-sm whitespace-nowrap">{fmtDateTime24(a.issued_at)}</TableCell>
                      <TableCell className="text-sm whitespace-nowrap">{a.returned_at ? fmtDateTime24(a.returned_at) : <Badge variant="outline">Qaytarilmagan</Badge>}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{[a.issue_comment, a.return_comment].filter(Boolean).join(" · ") || "—"}</TableCell>
                    </TableRow>
                  ))}
                  {!loading && assignments.length === 0 && <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-6">Instrumentlar tarixi yo'q</TableCell></TableRow>}
                </TableBody>
              </Table>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
