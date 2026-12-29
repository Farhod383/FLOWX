import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ensureOnline } from "@/components/OnlineGuard";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Plus, Search, X } from "lucide-react";
import { toast } from "sonner";
import { fmtKassaAmount, fmtDateTime24 } from "@/lib/format";
import { matchesProduct } from "@/lib/productSearch";
import { sortOrdersByNumber } from "@/lib/orderGroups";
import { ADVANCE_STATUS_META, advanceRemaining, type SupplierAdvance } from "@/lib/supplierAdvance";

const PT_LABELS: Record<string, string> = { cash: "Naqd pul", transfer: "Bank o'tkazma", corporate_card: "Korporativ karta" };
const emptyForm = { product_id: "", source: "", order_id: "", quantity: "", amount: "", currency: "UZS", exchange_rate: "", payment_type: "cash", comment: "" };

/**
 * Kassa → Avans: hali kelmagan tovar uchun oldindan to'lov.
 * Avans aniq tovar + aniq manbaga bog'lanadi; sklad kirimida aynan shu tovar shu manbadan kelganda
 * summa avtomatik avansdan yechiladi (bazada, 0104). Boshqa manbadan kelgan shu tovar avansga tegmaydi.
 */
export default function AdvancesTab({ canManage, isAdmin, onChanged }: { canManage: boolean; isAdmin: boolean; onChanged?: () => void }) {
  const [rows, setRows] = useState<SupplierAdvance[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"open" | "all">("open");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [products, setProducts] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [sources, setSources] = useState<string[]>([]);
  const [productQ, setProductQ] = useState("");
  const [detail, setDetail] = useState<SupplierAdvance | null>(null);
  const [uses, setUses] = useState<any[]>([]);
  const [cancel, setCancel] = useState<SupplierAdvance | null>(null);

  const load = async () => {
    const { data, error } = await (supabase.from as any)("supplier_advances")
      .select("*, order:orders(order_number)").order("paid_at", { ascending: false }).limit(500);
    if (error) toast.error(error.message);
    setRows((data ?? []) as SupplierAdvance[]);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  // Forma ochilganda katalog, manbalar va zakazlar yuklanadi.
  useEffect(() => {
    if (!open || products.length) return;
    (async () => {
      const [p, m, o] = await Promise.all([
        supabase.from("products").select("id, name, unit, source, barcode, mxik_code, product_type_id, archived_at").is("instrument_id", null).order("name"),
        supabase.from("stock_movements").select("source").eq("direction", "in").not("source", "is", null).order("created_at", { ascending: false }).limit(2000),
        supabase.from("orders").select("id, order_number, product_name, status").neq("status", "completed").limit(1000),
      ]);
      const prods = ((p.data ?? []) as any[]).filter((x) => !x.archived_at);
      setProducts(prods);
      const seen = new Map<string, string>();
      for (const s of [...((m.data ?? []) as any[]).map((x) => x.source), ...prods.map((x) => x.source)]) {
        const v = String(s ?? "").trim();
        if (v && !seen.has(v.toLowerCase())) seen.set(v.toLowerCase(), v);
      }
      setSources([...seen.values()].sort((a, b) => a.localeCompare(b)));
      setOrders(sortOrdersByNumber((o.data ?? []) as any[]));
    })();
  }, [open, products.length]);

  const product = products.find((p) => p.id === form.product_id);
  const productMatches = useMemo(
    () => (productQ.trim() ? products.filter((p) => matchesProduct(p, productQ)).slice(0, 30) : []),
    [products, productQ],
  );

  const shown = filter === "open" ? rows.filter((r) => r.status === "open") : rows;
  const totals = useMemo(() => {
    const t: Record<string, number> = {};
    for (const r of rows) if (r.status === "open") t[r.currency] = (t[r.currency] ?? 0) + advanceRemaining(r);
    return t;
  }, [rows]);

  const save = async () => {
    const amount = Number(form.amount);
    if (!form.product_id) { toast.error("Tovarni tanlang"); return; }
    if (!form.source.trim()) { toast.error("Manbani kiriting — tovar qayerdan olinadi"); return; }
    if (!(amount > 0)) { toast.error("Summani kiriting"); return; }
    if (form.currency !== "UZS" && !(Number(form.exchange_rate) > 0)) { toast.error(`1 ${form.currency} uchun kursni kiriting`); return; }
    if (!ensureOnline((m) => toast.error(m))) return;
    setSaving(true);
    const { error } = await (supabase.rpc as any)("create_supplier_advance", {
      _product_id: form.product_id, _source: form.source.trim(), _amount: amount, _currency: form.currency,
      _payment_type: form.payment_type, _exchange_rate: form.currency === "UZS" ? 1 : Number(form.exchange_rate),
      _order_id: form.order_id || null, _quantity: form.quantity ? Number(form.quantity) : null, _comment: form.comment.trim() || null,
    });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Avans berildi — kassadan chiqim yozildi");
    setOpen(false); setForm(emptyForm); setProductQ("");
    load(); onChanged?.();
  };

  const openDetail = async (r: SupplierAdvance) => {
    setDetail(r); setUses([]);
    const { data } = await (supabase.from as any)("supplier_advance_uses")
      .select("*, movement:stock_movements(created_at, quantity, unit_price, source, recipient_name, intake_session:intake_sessions(started_at, invoice_number))")
      .eq("advance_id", r.id).order("created_at");
    setUses(data ?? []);
  };

  const doCancel = async () => {
    if (!cancel) return;
    const { error } = await (supabase.rpc as any)("cancel_supplier_advance", { _id: cancel.id, _reason: null });
    if (error) { toast.error(error.message); return; }
    toast.success("Avans bekor qilindi — pul kassaga qaytdi");
    setCancel(null); load(); onChanged?.();
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {canManage && <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4 mr-2" />Avans berish</Button>}
        <Select value={filter} onValueChange={(v) => setFilter(v as any)}>
          <SelectTrigger className="w-[170px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="open">Ochiq avanslar</SelectItem>
            <SelectItem value="all">Hammasi</SelectItem>
          </SelectContent>
        </Select>
        <div className="ml-auto text-sm text-muted-foreground">
          Ochiq avans qoldig'i: {Object.keys(totals).length
            ? Object.entries(totals).map(([c, v]) => <span key={c} className="font-mono font-semibold text-foreground ml-2">{fmtKassaAmount(v, c)} {c}</span>)
            : <span className="ml-1">0</span>}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Avans aniq tovar va aniq manbaga bog'lanadi. Skladga aynan shu tovar shu manbadan kelganda (nakladnoy yakunlanganda) summasi avansdan
        avtomatik yechiladi; shu tovar boshqa joydan kelsa avansga tegilmaydi.
      </p>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Sana</TableHead>
                <TableHead>Tovar</TableHead>
                <TableHead>Manba</TableHead>
                <TableHead className="text-right">Avans</TableHead>
                <TableHead className="text-right">Yechildi</TableHead>
                <TableHead className="text-right">Qoldiq</TableHead>
                <TableHead>Holat</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground py-6">Yuklanmoqda…</TableCell></TableRow>
              ) : shown.length === 0 ? (
                <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground py-6">Avans yo'q</TableCell></TableRow>
              ) : shown.map((r) => {
                const meta = ADVANCE_STATUS_META[r.status];
                return (
                  <TableRow key={r.id} className="cursor-pointer" onClick={() => openDetail(r)}>
                    <TableCell className="text-xs whitespace-nowrap">{fmtDateTime24(r.paid_at)}</TableCell>
                    <TableCell className="text-sm">
                      {r.product_name}
                      {r.quantity ? <span className="text-xs text-muted-foreground"> · {r.quantity}</span> : null}
                      {r.order?.order_number && <div className="text-xs text-muted-foreground">Zakaz: {r.order.order_number}</div>}
                      {r.comment && <div className="text-xs text-muted-foreground truncate max-w-[260px]" title={r.comment}>{r.comment}</div>}
                    </TableCell>
                    <TableCell className="text-sm">{r.source}</TableCell>
                    <TableCell className="text-right font-mono whitespace-nowrap">{fmtKassaAmount(r.amount, r.currency)} {r.currency}</TableCell>
                    <TableCell className="text-right font-mono whitespace-nowrap">{fmtKassaAmount(r.applied_amount, r.currency)}</TableCell>
                    <TableCell className="text-right font-mono font-semibold whitespace-nowrap">{fmtKassaAmount(advanceRemaining(r), r.currency)}</TableCell>
                    <TableCell><Badge variant="outline" className={meta.cls}>{meta.label}</Badge></TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      {isAdmin && r.status === "open" && Number(r.applied_amount) === 0 && (
                        <Button size="sm" variant="ghost" aria-label="Bekor qilish" onClick={() => setCancel(r)}><X className="h-3 w-3" /></Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setForm(emptyForm); setProductQ(""); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Avans berish (hali kelmagan tovar uchun)</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Tovar</Label>
              {product ? (
                <div className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
                  <span>{product.name} <span className="text-muted-foreground">({product.unit ?? "dona"})</span></span>
                  <Button size="sm" variant="ghost" onClick={() => setForm({ ...form, product_id: "" })}>O'zgartirish</Button>
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="relative">
                    <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input className="pl-8" value={productQ} onChange={(e) => setProductQ(e.target.value)} placeholder="Tovar nomi, shtrix-kod yoki MXIK" />
                  </div>
                  {productMatches.length > 0 && (
                    <div className="max-h-48 overflow-auto rounded-md border">
                      {productMatches.map((p) => (
                        <button key={p.id} type="button" className="block w-full px-3 py-1.5 text-left text-sm hover:bg-muted"
                          onClick={() => { setForm({ ...form, product_id: p.id, source: form.source || (p.source ?? "") }); setProductQ(""); }}>
                          {p.name} <span className="text-muted-foreground">({p.unit ?? "dona"})</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
            <div>
              <Label>Manba (qayerdan / kimdan olinadi)</Label>
              <Input list="dl-advance-sources" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} placeholder="Masalan: Chorsu bozori" />
              <datalist id="dl-advance-sources">{sources.map((s) => <option key={s} value={s} />)}</datalist>
              <p className="text-[11px] text-muted-foreground mt-1">Skladda kirim qilinganda «Manba» aynan shunday yozilsa avansdan yechiladi.</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Zakaz (ixtiyoriy)</Label>
                <Select value={form.order_id || "__none__"} onValueChange={(v) => setForm({ ...form, order_id: v === "__none__" ? "" : v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Zakazsiz</SelectItem>
                    {orders.map((o) => <SelectItem key={o.id} value={o.id}>{o.order_number}{o.product_name ? ` · ${o.product_name}` : ""}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Miqdor (ixtiyoriy)</Label>
                <Input type="number" min={0} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} placeholder="ixtiyoriy" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Valyuta</Label>
                <Select value={form.currency} onValueChange={(v) => setForm({ ...form, currency: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="UZS">UZS (So'm)</SelectItem><SelectItem value="USD">USD (Dollar)</SelectItem></SelectContent>
                </Select>
              </div>
              <div>
                <Label>To'lov turi</Label>
                <Select value={form.payment_type} onValueChange={(v) => setForm({ ...form, payment_type: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{Object.entries(PT_LABELS).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            {form.currency !== "UZS" && (
              <div><Label>1 {form.currency} kursi (UZS)</Label><Input type="number" min={0} value={form.exchange_rate} onChange={(e) => setForm({ ...form, exchange_rate: e.target.value })} /></div>
            )}
            <div><Label>Summa</Label><Input type="number" min={0} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></div>
            <div><Label>Izoh (ixtiyoriy)</Label><Input value={form.comment} onChange={(e) => setForm({ ...form, comment: e.target.value })} placeholder="ixtiyoriy" /></div>
            <Button className="w-full" disabled={saving} onClick={save}>{saving ? "Saqlanmoqda…" : "Avans berish"}</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!detail} onOpenChange={(o) => { if (!o) setDetail(null); }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>Avans: {detail?.product_name} · {detail?.source}</DialogTitle></DialogHeader>
          {detail && (
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div>Berildi: <b>{fmtDateTime24(detail.paid_at)}</b>{detail.created_by_name ? ` · ${detail.created_by_name}` : ""}</div>
                <div>To'lov turi: <b>{PT_LABELS[detail.payment_type] ?? detail.payment_type}</b></div>
                <div>Avans: <b className="font-mono">{fmtKassaAmount(detail.amount, detail.currency)} {detail.currency}</b></div>
                <div>Qoldiq: <b className="font-mono">{fmtKassaAmount(advanceRemaining(detail), detail.currency)} {detail.currency}</b></div>
              </div>
              <div className="font-medium">Avansdan yechilgan kirimlar</div>
              {uses.length === 0 ? <p className="text-muted-foreground">Hali tovar kelmagan.</p> : (
                <Table>
                  <TableHeader><TableRow><TableHead>Kirim</TableHead><TableHead>Nakladnoy</TableHead><TableHead className="text-right">Miqdor × narx</TableHead><TableHead className="text-right">Yechildi</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {uses.map((u) => (
                      <TableRow key={u.id}>
                        <TableCell className="text-xs">{fmtDateTime24(u.movement?.created_at)}{u.movement?.recipient_name ? ` · ${u.movement.recipient_name}` : ""}</TableCell>
                        <TableCell className="text-xs">{u.movement?.intake_session ? (u.movement.intake_session.invoice_number || fmtDateTime24(u.movement.intake_session.started_at)) : "—"}</TableCell>
                        <TableCell className="text-right font-mono text-xs">{u.movement ? `${u.movement.quantity} × ${fmtKassaAmount(u.movement.unit_price, u.currency)}` : "—"}</TableCell>
                        <TableCell className="text-right font-mono">{fmtKassaAmount(u.amount, u.currency)} {u.currency}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!cancel} onOpenChange={(o) => { if (!o) setCancel(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Avansni bekor qilish</AlertDialogTitle>
            <AlertDialogDescription>
              {cancel ? `${cancel.product_name} · ${cancel.source} — ${fmtKassaAmount(cancel.amount, cancel.currency)} ${cancel.currency}. Kassa chiqimi o'chiriladi va pul kassaga qaytadi.` : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Yopish</AlertDialogCancel>
            <AlertDialogAction onClick={doCancel}>Bekor qilish</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
