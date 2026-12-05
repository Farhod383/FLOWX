import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { OrderUnreadBadge } from "@/components/OrderUnreadBadge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusBadge, PriorityBadge, HealthDot } from "@/components/StatusBadge";
import { orderHealth, type OrderRow } from "@/types/erp";
import { useAuth } from "@/auth/AuthContext";
import { useI18n, useLocalize } from "@/i18n/context";
import { Plus, Search, ChevronDown, ChevronRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { matchesAcrossScripts } from "@/lib/translit";
import { ClientOrdersView } from "@/components/ClientOrdersView";
import { recalcOrdersBatch, sortOrdersByStatusAndDate } from "@/lib/orderStatus";
import { fmtDate } from "@/lib/format";
import { FileDown } from "lucide-react";
import { CompletedOrdersReport } from "@/components/CompletedOrdersReport";
import { ORDER_GROUPS, orderGroupOf, orderPdfLabel, orderNumberSearchText, sortSelOrders, type OrderGroup } from "@/lib/orderGroups";
import { EMPTY_FILTERS, matchOrderFilters, activeFilterCount, type OrderFilters } from "@/lib/orderFilters";
import { OrderFiltersPanel } from "@/components/OrderFiltersPanel";
import { ProductionSeqBadge } from "@/components/ProductionSeqControl";
import { ClipboardList, Activity, AlertTriangle, Clock, AlertOctagon, CheckCircle2 } from "lucide-react";

type FilterKey = "all" | "active" | "exception" | "delayed" | "completed" | "today" | "clients" | "seq";

export default function Orders() {
  const { hasRole } = useAuth();
  const { t } = useI18n();
  const localize = useLocalize();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [rows, setRows] = useState<(OrderRow & { client?: any })[]>([]);
  const initial = (params.get("filter") as FilterKey) || "all";
  const [filter, setFilter] = useState<FilterKey>(initial);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [selOpen, setSelOpen] = useState(false);
  const [repOpen, setRepOpen] = useState(false);
  const [flt, setFlt] = useState<OrderFilters>(() => {
    const g = params.get("group");
    return g && ["KDM", "KMU", "SEL"].includes(g) ? { ...EMPTY_FILTERS, group: g as OrderGroup } : EMPTY_FILTERS;
  });
  const group = flt.group;
  const setGroup = (g: OrderGroup | "ALL") => setFlt((f) => ({ ...f, group: g }));
  const [lowStockIds, setLowStockIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    const f = (params.get("filter") as FilterKey) || "all";
    setFilter(f);
    const g = params.get("group");
    if (g && ["KDM", "KMU", "SEL"].includes(g)) setFlt((x) => ({ ...x, group: g as OrderGroup }));
  }, [params]);

  const onFilterChange = (v: string) => {
    setFilter(v as FilterKey);
    const next = new URLSearchParams(params);
    if (v === "all") next.delete("filter"); else next.set("filter", v);
    setParams(next, { replace: true });
  };


  useEffect(() => {
    (async () => {
      // Tezlik: avval tugamagan zakazlar darhol ko'rsatiladi, tugaganlar fonda qo'shiladi
      // (hisoblar va filtrlar oxirida avvalgidek to'liq ro'yxat bo'yicha ishlaydi).
      const SELECT = "*, client:clients(name, client_type), order_stages(name, stage_order, started_at, finished_at, status, qc_required, qc_passed, worker_name), order_parts(part_name, product_id), order_number_history(old_number, new_number)";
      const [{ data }, { data: prods }] = await Promise.all([
        supabase.from("orders").select(SELECT).neq("status", "completed")
          .order("priority", { ascending: false }).order("queue_position"),
        supabase.from("products").select("id, stock_qty, min_limit").is("instrument_id", null),
      ]);
      const list = (data as any[]) ?? [];
      // Auto-fix any orders whose stages are all completed (with OTK where required) but status != completed.
      const fixed = await recalcOrdersBatch(list);
      if (fixed.size > 0) {
        for (const r of list) if (fixed.has(r.id)) r.status = "completed";
      }
      setRows(list as any);
      setLowStockIds(new Set((prods ?? []).filter((p: any) => Number(p.stock_qty) <= Number(p.min_limit)).map((p: any) => p.id)));
      setLoading(false);
      const { data: done } = await supabase.from("orders").select(SELECT).eq("status", "completed")
        .order("priority", { ascending: false }).order("queue_position");
      const doneRows = (done as any[]) ?? [];
      if (doneRows.length) setRows((prev: any[]) => {
        const seen = new Set(prev.map((r: any) => r.id));
        const merged = [...prev, ...doneRows.filter((r) => !seen.has(r.id))];
        return merged;
      });
    })();
  }, []);

  const today = new Date().toISOString().slice(0, 10);
  const base = rows.filter((o) => {
    if (!matchOrderFilters(o, flt, today, lowStockIds)) return false;
    if (q) {
      const parts = ((o as any).order_parts ?? []).map((p: any) => p.part_name).join(" ");
      const hay = [orderNumberSearchText(o), o.product_name, (o as any).client?.name, parts].filter(Boolean).join(" ");
      if (!matchesAcrossScripts(hay, q)) return false;
    }
    return true;
  });
  const stats = {
    all: base.length,
    active: base.filter((o) => o.status === "in_progress" || o.status === "pending").length,
    delayed: base.filter((o) => o.status === "delayed" || (o.status !== "completed" && o.deadline < today)).length,
    today: base.filter((o) => o.deadline === today && o.status !== "completed").length,
    exception: base.filter((o) => o.priority === "exception" && o.status !== "completed").length,
    completed: base.filter((o) => o.status === "completed").length,
  };
  const filteredRaw = base.filter((o) => {

    if (filter === "active") return o.status === "in_progress" || o.status === "pending";
    if (filter === "exception") return o.priority === "exception" && o.status !== "completed";
    if (filter === "delayed") return o.status === "delayed" || (o.status !== "completed" && o.deadline < today);
    if (filter === "today") return o.deadline === today && o.status !== "completed";
    if (filter === "completed") return o.status === "completed";
    if (filter === "seq") return (o as any).production_seq != null;
    return true;
  });
  const filtered = filter === "all" ? sortOrdersByStatusAndDate(filteredRaw)
    : filter === "seq" ? filteredRaw.slice().sort((a: any, b: any) => a.production_seq - b.production_seq)
    : filteredRaw;

  const downloadPdf = async () => {
    const { buildOrderListPdf, todayFile } = await import("@/lib/pdfExport");
    const ids = rows.map((r: any) => r.id); const spans = new Map<string, { start: string | null; end: string | null }>();
    const st: any[] = [];
    // Tezlik: 40 talik bo'laklar ketma-ket emas, bir vaqtda so'raladi
    const chunks: string[][] = []; for (let i = 0; i < ids.length; i += 40) chunks.push(ids.slice(i, i + 40));
    const parts = await Promise.all(chunks.map((c) => supabase.from("order_stages").select("order_id, started_at, finished_at").in("order_id", c)));
    for (const { data } of parts) st.push(...(data ?? []));
    const { stageSpan } = await import("@/lib/pdfExport");
    const by = new Map<string, any[]>(); st.forEach((x) => { const a = by.get(x.order_id) ?? []; a.push(x); by.set(x.order_id, a); });
    ids.forEach((id) => spans.set(id, stageSpan(by.get(id) ?? [])));
    const { doc } = await buildOrderListPdf(rows as any, spans);
    doc.save(`Zakazlar_royxati_${todayFile()}.pdf`);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t.orders.title}</h1>
          <p className="text-sm text-muted-foreground">{t.orders.subtitle}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={downloadPdf} disabled={loading}><FileDown className="h-4 w-4 mr-2" />PDF yuklab olish</Button>
          <Button variant="outline" onClick={() => setRepOpen(true)} disabled={loading}><FileDown className="h-4 w-4 mr-2" />Zakazlar batafsil hisoboti</Button>
          <CompletedOrdersReport open={repOpen} onOpenChange={setRepOpen} rows={rows} />
          {hasRole(["marketing", "admin"]) && (
            <Button variant="outline" disabled={loading} onClick={async () => {
              const n = rows.filter((r) => r.status === "completed" || r.status === "cancelled").length;
              if (!window.confirm(`Tugallangan ${n} ta zakaz yangi tizim bo'yicha qayta raqamlansinmi?\n(KIS/ASM/ATZ/PRO/IZO/MUS/KDM/KMU/MIK/PARM — umumiy, SEL — alohida; eski raqamlar tarixda saqlanadi)`)) return;
              const { data, error } = await supabase.rpc("renumber_orders" as any, { _include_completed: true });
              if (error) { alert("Xatolik: " + error.message); return; }
              alert(`${data ?? 0} ta zakaz raqami yangilandi`);
              window.location.reload();
            }}>Zakaz raqamlarini yangilash</Button>
          )}
          {hasRole(["marketing", "admin"]) && (
            <Button asChild><Link to="/orders/new"><Plus className="h-4 w-4 mr-2" />{t.orders.new}</Link></Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-7 gap-3">
        {([
          { key: "all", label: t.dashboard.totalOrders, value: stats.all, icon: ClipboardList, accent: "text-primary bg-primary/10", solid: "" },
          { key: "active", label: t.dashboard.activeOrders, value: stats.active, icon: Activity, accent: "text-status-blue bg-status-blue/10", solid: "" },
          { key: "delayed", label: t.dashboard.delayed, value: stats.delayed, icon: AlertTriangle, accent: "text-status-red bg-status-red/10", solid: "" },
          { key: "today", label: t.dashboard.todayDeadline, value: stats.today, icon: Clock, accent: "text-status-yellow bg-status-yellow/15", solid: "" },
          { key: "exception", label: t.dashboard.exception, value: stats.exception, icon: AlertOctagon, accent: "", solid: "red" },
          { key: "completed", label: t.dashboard.completedOrders, value: stats.completed, icon: CheckCircle2, accent: "", solid: "green" },
          { key: "lowstock", label: t.dashboard.lowStock, value: lowStockIds.size, icon: AlertTriangle, accent: "text-status-red bg-status-red/10", solid: "" },
        ] as const).map((c) => {
          const on = filter === c.key;
          const solid = c.solid === "red" ? "status-solid-red" : c.solid === "green" ? "status-solid-green" : "";
          return (
          <button key={c.key} type="button" onClick={() => c.key === "lowstock" ? nav("/low-stock") : onFilterChange(c.key)}
            className={`text-left rounded-lg border p-3 transition hover:-translate-y-0.5 hover:shadow-md ${solid ? solid : "bg-card hover:border-primary/40"} ${on ? (solid ? "ring-2 ring-offset-2 ring-status-solid-fg/60" : "ring-2 ring-primary/50 border-primary/40") : ""}`}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className={`text-[11px] uppercase tracking-wide leading-tight ${solid ? "text-status-solid-fg/85" : "text-muted-foreground"}`}>{c.label}</div>
                <div className={`text-2xl font-bold mt-1 ${solid ? "text-status-solid-fg" : ""}`}>{loading ? "…" : c.value}</div>
              </div>
              <div className={`p-2 rounded-md shrink-0 ${solid ? "bg-status-solid-fg/15 text-status-solid-fg" : c.accent}`}><c.icon className="h-4 w-4" /></div>
            </div>
          </button>
          );
        })}
      </div>

      <OrderFiltersPanel rows={rows} value={flt} onChange={setFlt} resultCount={filter === "clients" ? base.length : filtered.length} />

      <div className="flex flex-wrap gap-2">
        {([{ key: "ALL", label: "Barcha guruhlar" }, ...ORDER_GROUPS] as { key: OrderGroup | "ALL"; label: string }[]).map((g) => {
          const n = g.key === "ALL" ? rows.length : rows.filter((o) => orderGroupOf(o.product_name) === g.key).length;
          return (
            <Button key={g.key} size="sm" variant={group === g.key ? "default" : "outline"} onClick={() => setGroup(g.key)}>
              {g.label} <span className="ml-1.5 text-xs opacity-70">{n}</span>
            </Button>
          );
        })}
      </div>


      <Card>
        <CardHeader>
          <div className="flex items-center justify-between flex-wrap gap-3">
            <Tabs value={filter} onValueChange={onFilterChange}>
              <TabsList>
                <TabsTrigger value="all">{t.orders.tabs.all}</TabsTrigger>
                <TabsTrigger value="active">{t.orders.tabs.active}</TabsTrigger>
                <TabsTrigger value="today">{t.dashboard.todayDeadline}</TabsTrigger>
                <TabsTrigger value="exception">{t.orders.tabs.exception}</TabsTrigger>
                <TabsTrigger value="delayed">{t.orders.tabs.delayed}</TabsTrigger>
                <TabsTrigger value="completed">{t.orders.tabs.completed}</TabsTrigger>
                <TabsTrigger value="seq">Ishlab chiqarish tartibi</TabsTrigger>
                <TabsTrigger value="clients">Mijozlar</TabsTrigger>
              </TabsList>
            </Tabs>
            {filter !== "clients" && <PartSearchBox rows={rows} value={q} onChange={setQ} placeholder={t.common.search} />}
          </div>
        </CardHeader>

        {filter === "clients" ? <CardContent><ClientOrdersView rows={base} /></CardContent> : <CardContent>
          <div className="border rounded-md overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12 text-right">№</TableHead>
                  <TableHead className="w-8"></TableHead>
                  <TableHead>{t.orders.cols.number}</TableHead>
                  <TableHead>{t.orders.cols.client}</TableHead>
                  <TableHead>{t.orders.cols.product}</TableHead>
                  <TableHead className="text-right">{t.orders.cols.qty}</TableHead>
                  <TableHead>{t.orders.cols.priority}</TableHead>
                  <TableHead>{t.orders.cols.status}</TableHead>
                  <TableHead>{t.orders.cols.received}</TableHead>
                  <TableHead>{t.orders.cols.started}</TableHead>
                  <TableHead>{t.orders.cols.deadline}</TableHead>
                  <TableHead>{t.orders.cols.left}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading && <TableRow><TableCell colSpan={12} className="text-center text-muted-foreground py-8">{t.common.loading}</TableCell></TableRow>}
                {!loading && (() => {
                  if (filter === "seq") return filtered; // tartib bo'yicha — guruhlarsiz
                  const isSel = (o: any) => orderGroupOf(o.product_name) === "SEL";
                  const selRows = sortSelOrders(filtered.filter(isSel));
                  const out: any[] = [];
                  let groupInserted = false;
                  for (const o of filtered) {
                    if (isSel(o)) {
                      if (!groupInserted) { out.push({ __group: true }); groupInserted = true; if (selOpen || group === "SEL") out.push(...selRows); }
                    } else out.push(o);
                  }
                  return out;
                })().map((o: any, idx: number) => {
                  if (o.__group) {
                    const sel = filtered.filter((x: any) => /selnometal|сельнометал/i.test(String(x.product_name ?? "").replace(/[’'ʼ`]/g, "")));
                    const done = sel.filter((x: any) => x.status === "completed").length;
                    return (
                      <TableRow key="__sel" className="cursor-pointer bg-muted/40 hover:bg-muted" onClick={() => setSelOpen(v => !v)}>
                        <TableCell colSpan={12} className="font-semibold">
                          <span className="inline-flex items-center gap-2">
                            {selOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                            Sel'nometalika — FAW (VUM)
                            <span className="text-xs font-normal text-muted-foreground">{sel.length} ta zakaz · {done} tugallangan · {sel.length - done} jarayonda/kutilmoqda</span>
                          </span>
                        </TableCell>
                      </TableRow>
                    );
                  }
                  const today0 = new Date(); today0.setHours(0,0,0,0);
                  const dl = new Date(o.deadline); dl.setHours(0,0,0,0);
                  const diffDays = Math.ceil((dl.getTime() - today0.getTime()) / 86400000);
                  const isDone = o.status === "completed";
                  const isExc = o.priority === "exception" && !isDone;
                  const stages = ((o as any).order_stages ?? []).slice().sort((a:any,b:any)=>a.stage_order-b.stage_order);
                  const startedAt = stages[0]?.started_at;
                  const startStr = startedAt ? fmtDate(startedAt) : "—";
                  return (
                    <TableRow key={o.id} className={`cursor-pointer hover:bg-muted/50 ${isDone ? "order-row-done" : isExc ? "order-row-exception" : ""}`} onClick={() => nav(`/orders/${o.id}`)}>
                      <TableCell className="text-right text-xs font-mono text-muted-foreground">{idx + 1}</TableCell>
                      <TableCell><HealthDot color={orderHealth(o)} /></TableCell>
                      <TableCell className="font-mono text-sm">
                        <span className="inline-flex items-center gap-1.5">
                          <ProductionSeqBadge seq={o.production_seq} />
                          {o.order_number}
                          <OrderUnreadBadge orderId={o.id} />
                        </span>
                      </TableCell>
                      <TableCell className="text-sm">
                        {localize((o as any).client?.name) || "—"}
                        {(o as any).client && (
                          <span className={`ml-2 inline-flex rounded-full border px-2 py-0.5 text-[11px] ${((o as any).client.client_type ?? "Mijoz") === "Diler" ? "border-status-blue/30 bg-status-blue/10 text-status-blue" : "border-primary/30 bg-primary/10 text-primary"}`}>{(o as any).client.client_type || "Mijoz"}</span>
                        )}
                      </TableCell>
                      <TableCell className="text-sm font-medium">
                        <div>{localize(o.product_name)}</div>
                        {(o as any).comment && <div className="text-xs text-muted-foreground italic truncate max-w-[180px]">"{localize((o as any).comment)}"</div>}
                      </TableCell>
                      <TableCell className="text-right text-sm">{o.quantity}</TableCell>
                      <TableCell><PriorityBadge priority={o.priority} solid /></TableCell>
                      <TableCell><StatusBadge status={o.status as any} solid /></TableCell>
                      <TableCell className="text-sm whitespace-nowrap text-status-green font-medium">{fmtDate(o.order_date)}</TableCell>
                      <TableCell className="text-sm whitespace-nowrap text-status-green font-medium">{startStr}</TableCell>
                      <TableCell className="text-sm whitespace-nowrap text-status-green font-medium">{fmtDate(o.deadline)}</TableCell>

                      <TableCell className="text-xs whitespace-nowrap">
                        {isDone ? <span className="text-status-green font-medium">{t.orders.finished}</span>
                          : diffDays < 0 ? <span className="text-status-red font-semibold">{Math.abs(diffDays)} {t.orders.daysLate}</span>
                          : diffDays === 0 ? <span className="text-status-yellow font-semibold">{t.common.today}</span>
                          : <span className={diffDays <= 2 ? "text-status-yellow font-semibold" : "text-status-green font-medium"}>{diffDays} {t.orders.daysLeft}</span>}
                      </TableCell>
                    </TableRow>
                  );
                })}
                {!loading && filtered.length === 0 && <TableRow><TableCell colSpan={12} className="text-center text-muted-foreground py-8">{t.orders.none}</TableCell></TableRow>}
              </TableBody>
            </Table>
          </div>
        </CardContent>}
      </Card>
    </div>
  );
}

function PartSearchBox({ rows, value, onChange, placeholder }: {
  rows: any[]; value: string; onChange: (v: string) => void; placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const allParts = useMemo(() => {
    const set = new Set<string>();
    rows.forEach(o => {
      (o.order_parts ?? []).forEach((p: any) => {
        const n = (p.part_name ?? "").trim();
        if (n) set.add(n);
      });
      if (o.product_name) set.add(String(o.product_name).trim());
    });
    return Array.from(set);
  }, [rows]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const q = value.trim().toLowerCase();
  const suggestions = q
    ? allParts.filter(n => matchesAcrossScripts(n, q)).slice(0, 8)
    : [];

  return (
    <div ref={ref} className="relative">
      <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground z-10" />
      <Input
        className="pl-8 w-72"
        placeholder={placeholder}
        value={value}
        onChange={(e) => { onChange(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
      />
      {open && suggestions.length > 0 && (
        <div className="absolute z-50 mt-1 w-full bg-popover border rounded-md shadow-md max-h-64 overflow-auto">
          {suggestions.map(s => (
            <button
              key={s}
              type="button"
              className="block w-full text-left px-3 py-1.5 text-sm hover:bg-accent"
              onMouseDown={(e) => { e.preventDefault(); onChange(s); setOpen(false); }}
            >
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

