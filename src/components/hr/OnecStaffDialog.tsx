import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Link2, RefreshCw, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { suggestLinks, type ErpPerson, type OnecPerson } from "@/lib/onecStaff";
import { refreshEmployees } from "@/hooks/useEmployees";

interface Overview { pending: boolean; finished_at: string | null; total: number | null; error: string | null; linked: number; onec: OnecPerson[]; erp: ErpPerson[]; gone: ErpPerson[] }
interface RpcResult { data: unknown; error: { message: string } | null }
// 0108 funksiyalari types.ts ga hali kiritilmagan
const rpc = (fn: string, args?: Record<string, unknown>) =>
  (supabase as unknown as { rpc: (f: string, a?: Record<string, unknown>) => PromiseLike<RpcResult> }).rpc(fn, args);

export default function OnecStaffDialog() {
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false);
  const [data, setData] = useState<Overview | null>(null);
  const [picked, setPicked] = useState<Record<string, string>>({});

  const load = async () => {
    const { data: d, error } = await rpc("onec_staff_overview");
    if (error) { toast.error(error.message); return; }
    setData(d as Overview);
  };
  useEffect(() => { if (open) void load(); }, [open]);
  // 1C javobini kutish
  useEffect(() => {
    if (!open || !data?.pending) return;
    const t = setTimeout(() => void load(), 3000);
    return () => clearTimeout(t);
  }, [open, data]);

  const suggested = useMemo(() => (data ? suggestLinks(data.onec, data.erp) : {}), [data]);
  const chosen = (ref: string) => picked[ref] ?? suggested[ref]?.id ?? "";

  const run = async (work: () => PromiseLike<RpcResult>, ok: (d: unknown) => string) => {
    setBusy(true);
    const { data: d, error } = await work();
    setBusy(false);
    if (error) toast.error(error.message); else { const m = ok(d); if (m) toast.success(m); }
    setPicked({});
    await load(); void refreshEmployees();
  };

  return <>
    <Button type="button" variant="outline" onClick={() => setOpen(true)}><Link2 className="h-4 w-4 mr-2" />1C UNF</Button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-w-3xl max-h-[85dvh] overflow-y-auto">
      <DialogHeader><DialogTitle>1C UNF xodimlari</DialogTitle></DialogHeader>
      <div className="flex items-center justify-between gap-2 flex-wrap text-sm">
        <span className="text-muted-foreground">
          {data?.pending ? "1C'dan olinmoqda…" : data?.finished_at ? `Oxirgi yangilanish: ${new Date(data.finished_at).toLocaleString("uz-UZ")} · 1C'da ${data.total}, bog'langan ${data.linked}` : "Hali olinmagan"}
        </span>
        <Button type="button" size="sm" disabled={busy || data?.pending} onClick={() => run(() => rpc("onec_staff_refresh"), () => "")}><RefreshCw className="h-4 w-4 mr-2" />1C'dan yangilash</Button>
      </div>
      {data?.error && <p className="text-sm text-destructive">{data.error}</p>}
      {!!data?.onec.length && <section className="space-y-2">
        <h3 className="font-medium">1C'da bor, ERP'ga bog'lanmagan ({data.onec.length})</h3>
        {data.onec.map((o) => <div key={o.ref} className="flex items-center gap-2 flex-wrap border-b pb-2 text-sm">
          <span className="flex-1 min-w-48">{o.name}{o.note && <span className="block text-xs text-muted-foreground">{o.note}</span>}</span>
          <select aria-label={`${o.name} (ixtiyoriy)`} className="h-9 rounded-md border bg-background px-2 max-w-64" value={chosen(o.ref)} onChange={(e) => setPicked({ ...picked, [o.ref]: e.target.value })}>
            <option value="">ERP xodimini tanlang</option>
            {data.erp.map((e) => <option key={e.id} value={e.id}>{e.name} · {e.code}</option>)}
          </select>
          <Button type="button" size="sm" variant="outline" disabled={busy || !chosen(o.ref)} onClick={() => run(() => rpc("onec_staff_link", { _ref: o.ref, _employee_id: chosen(o.ref) }), () => "Bog'landi")}>Bog'lash</Button>
          <Button type="button" size="sm" variant="ghost" disabled={busy || !!chosen(o.ref)} onClick={() => run(() => rpc("onec_staff_create", { _ref: o.ref }), (c) => `ERP'ga qo'shildi, bejik kodi ${c}`)}><UserPlus className="h-4 w-4 mr-1" />Yangi</Button>
        </div>)}
      </section>}
      {!!data?.gone.length && <section className="text-sm"><h3 className="font-medium">1C'da o'chirilgan, ERP'da hali faol ({data.gone.length})</h3>
        <p className="text-muted-foreground">{data.gone.map((e) => `${e.name} (${e.code})`).join(", ")}</p></section>}
      {!!data?.erp.length && <section className="text-sm"><h3 className="font-medium">ERP'da faol, 1C'ga bog'lanmagan ({data.erp.length})</h3>
        <p className="text-muted-foreground">{data.erp.map((e) => `${e.name} (${e.code})`).join(", ")}</p></section>}
    </DialogContent></Dialog>
  </>;
}
