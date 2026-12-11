import { useEffect, useMemo, useState } from "react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import NumberInput from "@/components/NumberInput";
import SearchableSelect from "@/components/SearchableSelect";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { fmtMoney } from "@/lib/format";
import {
  ATTACHMENTS, CAUSES, FAIL_REASONS, GOALS, RESULTS, WORKS, daysBetween, validateReport,
  type ReportPart, type TripReport, type TripType, type RepairPlace,
} from "@/lib/tripReport";

type Opt = { value: string; label: string };

/** Bir tanlovli tugmalar (yozish o'rniga bosish). */
function Choice({ options, value, onChange }: { options: readonly Opt[]; value?: string | null; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)}
          className={`rounded-full border px-3 py-1.5 text-sm transition ${value === o.value ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Ko'p tanlovli belgilar. */
function Multi({ options, value, onChange }: { options: readonly Opt[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = value.includes(o.value);
        return (
          <button key={o.value} type="button" onClick={() => onChange(on ? value.filter((x) => x !== o.value) : [...value, o.value])}
            className={`rounded-full border px-3 py-1.5 text-sm transition ${on ? "border-primary bg-primary/10 text-primary font-medium" : "bg-background hover:bg-muted"}`}>
            {on ? "✓ " : ""}{o.label}
          </button>
        );
      })}
    </div>
  );
}

export interface CloseTarget {
  id: string;
  trip_type: TripType;
  repair_place: RepairPlace | null;
  start_date: string;
  given_amount: number;
  returned_amount: number;
  currency: string;
  spent: number;
  report: TripReport | null;
}

export default function TripCloseDialog({ trip, open, onOpenChange, products, canMoney, onSubmit }: {
  trip: CloseTarget | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  products: { id: string; name: string; unit?: string | null }[];
  canMoney: boolean;
  onSubmit: (report: TripReport, returnedAmount: number | null) => Promise<void>;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const [r, setR] = useState<TripReport | null>(null);
  const [ret, setRet] = useState<number>(0);
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [pid, setPid] = useState("");

  useEffect(() => {
    if (!trip || !open) return;
    setTried(false);
    setR(trip.report ?? {
      kind: trip.trip_type, place: trip.repair_place, returned_on: today,
      works: [], parts: [], attachments: [], hours_total: 0, hours_over: 0, client_accepted: true, warranty: true,
    });
    const rest = Number(trip.given_amount || 0) - Number(trip.spent || 0) - Number(trip.returned_amount || 0);
    setRet(Number(trip.returned_amount || 0) + Math.max(rest, 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip?.id, open]);

  const errors = useMemo(() => (r && trip ? validateReport(r, trip.start_date, today) : []), [r, trip, today]);
  if (!trip || !r) return null;
  const set = (p: Partial<TripReport>) => setR({ ...r, ...p });
  const isRemont = r.kind === "remont";
  const atWorkshop = r.place === "ishxona";
  const money = canMoney && !atWorkshop && Number(trip.given_amount || 0) > 0;
  const rest = Number(trip.given_amount || 0) - Number(trip.spent || 0) - ret;
  const days = r.returned_on && r.returned_on >= trip.start_date ? daysBetween(trip.start_date, r.returned_on) : null;

  const addPart = () => {
    const p = products.find((x) => x.id === pid);
    if (!p) return;
    set({ parts: [...(r.parts ?? []), { product_id: p.id, name: p.name, qty: 1, warranty: !!r.warranty }] });
    setPid("");
  };
  const updPart = (i: number, patch: Partial<ReportPart>) => set({ parts: (r.parts ?? []).map((p, k) => (k === i ? { ...p, ...patch } : p)) });

  const submit = async () => {
    setTried(true);
    if (errors.length) return;
    if (money && rest < 0 && !window.confirm(`Kassaga qaytgan summa sarflangandan ortiq qoldiq beradi: ${fmtMoney(-rest, trip.currency)} ortiqcha. Davom etilsinmi?`)) return;
    setBusy(true);
    try {
      const clean: TripReport = {
        ...r,
        fail_reason: r.result && r.result !== "full" ? r.fail_reason ?? null : null,
        hours_over: r.overtime_order ? r.hours_over : 0,
      };
      await onSubmit(clean, money ? ret : null);
    } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isRemont ? (atWorkshop ? "Remontni yopish (ishxonada)" : "Remont safarini yopish") : "Kamandirovkani yopish"} — hisobot</DialogTitle>
        </DialogHeader>
        <p className="text-xs text-muted-foreground -mt-2">Faqat belgilang — yozish shart emas. Izoh faqat kerak bo'lsa so'raladi.</p>

        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>{atWorkshop ? "Ta'mir tugagan sana" : "Haqiqiy qaytgan sana"}</Label>
              <Input type="date" min={trip.start_date} max={today} value={r.returned_on} onChange={(e) => set({ returned_on: e.target.value })} />
              {days !== null && <p className="mt-1 text-xs text-muted-foreground">{days} kun</p>}
            </div>
          </div>

          {!isRemont && (
            <div className="space-y-2">
              <Label>Maqsad bajarildimi?</Label>
              <Choice options={GOALS} value={r.goal} onChange={(v) => set({ goal: v as any })} />
            </div>
          )}

          {isRemont && (
            <>
              <div className="space-y-2">
                <Label>Natija</Label>
                <Choice options={RESULTS} value={r.result} onChange={(v) => set({ result: v as any })} />
              </div>
              {r.result && r.result !== "full" && (
                <div className="space-y-2">
                  <Label>Nima uchun to'liq bo'lmadi?</Label>
                  <Choice options={FAIL_REASONS} value={r.fail_reason} onChange={(v) => set({ fail_reason: v })} />
                </div>
              )}
              <div className="space-y-2">
                <Label>Aniqlangan sabab (haqiqatda nima chiqdi)</Label>
                <Choice options={CAUSES} value={r.cause} onChange={(v) => set({ cause: v, warranty: v === "factory_defect" ? true : v === "misuse" ? false : r.warranty })} />
              </div>
              <div className="space-y-2">
                <Label>Kafolat bo'yichami?</Label>
                <Choice options={[{ value: "yes", label: "Ha, kafolat" }, { value: "no", label: "Yo'q, pullik" }]}
                  value={r.warranty ? "yes" : "no"} onChange={(v) => set({ warranty: v === "yes", parts: (r.parts ?? []).map((p) => ({ ...p, warranty: v === "yes" })) })} />
              </div>
              {r.result !== "none" && (
                <div className="space-y-2">
                  <Label>Bajarilgan ishlar</Label>
                  <Multi options={WORKS} value={r.works ?? []} onChange={(v) => set({ works: v })} />
                </div>
              )}

              <div className="space-y-2 rounded-md border p-3">
                <Label>Ishlatilgan ehtiyot qismlar (ixtiyoriy)</Label>
                <div className="flex gap-2">
                  <div className="flex-1">
                    <SearchableSelect options={products.map((p) => ({ value: p.id, label: p.name, hint: p.unit ?? undefined }))}
                      value={pid} onChange={setPid} placeholder="Skladdan tanlang (ixtiyoriy)" />
                  </div>
                  <Button type="button" variant="outline" onClick={addPart} disabled={!pid}><Plus className="h-4 w-4" /></Button>
                </div>
                {(r.parts ?? []).map((p, i) => (
                  <div key={i} className="flex items-center gap-2 text-sm">
                    <span className="flex-1 truncate">{p.name}</span>
                    <div className="w-24"><NumberInput min={0} value={p.qty} onChange={(e) => updPart(i, { qty: Number(e.target.value) })} /></div>
                    <label className="flex items-center gap-1 text-xs"><Checkbox checked={p.warranty} onCheckedChange={(v) => updPart(i, { warranty: !!v })} />kafolat</label>
                    <Button type="button" variant="ghost" size="icon" onClick={() => set({ parts: (r.parts ?? []).filter((_, k) => k !== i) })}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <Label>Mijoz ishni qabul qildimi?</Label>
                <Choice options={[{ value: "yes", label: "Ha, qabul qildi" }, { value: "no", label: "Yo'q" }]}
                  value={r.client_accepted === false ? "no" : "yes"} onChange={(v) => set({ client_accepted: v === "yes" })} />
                {r.client_accepted !== false && (
                  <Input placeholder="Mijoz vakili F.I.Sh. (ixtiyoriy)" value={r.client_rep ?? ""} onChange={(e) => set({ client_rep: e.target.value })} />
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Jami ish soati (yo'lsiz)</Label>
                  <NumberInput min={0} value={r.hours_total ?? 0} onChange={(e) => set({ hours_total: Number(e.target.value) })} />
                </div>
                <div>
                  <Label>Shundan jadvaldan ortiq (ixtiyoriy)</Label>
                  <NumberInput min={0} value={r.hours_over ?? 0} onChange={(e) => set({ hours_over: Number(e.target.value) })} />
                </div>
                {Number(r.hours_over || 0) > 0 && (
                  <label className="sm:col-span-2 flex items-center gap-2 text-sm">
                    <Checkbox checked={!!r.overtime_order} onCheckedChange={(v) => set({ overtime_order: !!v })} />
                    Ortiqcha ish uchun direktor buyrug'i (10-shakl) va xodim roziligi bor
                  </label>
                )}
              </div>
            </>
          )}

          <div className="space-y-2">
            <Label>Ilovalar (ixtiyoriy)</Label>
            <Multi options={ATTACHMENTS.filter((a) => isRemont || ["tickets", "receipts"].includes(a.value)).filter((a) => !atWorkshop || !["tickets"].includes(a.value))}
              value={r.attachments ?? []} onChange={(v) => set({ attachments: v })} />
          </div>

          <div>
            <Label>Izoh (ixtiyoriy)</Label>
            <Input value={r.note ?? ""} onChange={(e) => set({ note: e.target.value })} placeholder="Faqat kerak bo'lsa (ixtiyoriy)" />
          </div>

          {money && (
            <div className="rounded-md border p-3 space-y-2">
              <div className="text-sm font-semibold">Avans hisobi</div>
              <div className="grid grid-cols-3 gap-2 text-sm">
                <div><div className="text-xs text-muted-foreground">Berilgan</div>{fmtMoney(trip.given_amount, trip.currency)}</div>
                <div><div className="text-xs text-muted-foreground">Sarflangan (cheklar)</div>{fmtMoney(trip.spent, trip.currency)}</div>
                <div><div className="text-xs text-muted-foreground">{rest >= 0 ? "Qoldiq" : "Ortiqcha sarf"}</div><b className={rest === 0 ? "" : rest > 0 ? "text-status-red" : "text-status-yellow"}>{fmtMoney(Math.abs(rest), trip.currency)}</b></div>
              </div>
              <div>
                <Label>Kassaga qaytarilgan summa</Label>
                <NumberInput min={0} value={ret} onChange={(e) => setRet(Number(e.target.value))} />
                {rest > 0 && <p className="mt-1 text-xs text-status-red">Qoldiq {fmtMoney(rest, trip.currency)} — kassaga qaytarilmagan. To'g'ri bo'lsa ham yopish mumkin, qoldiq ro'yxatda ko'rinib turadi.</p>}
                {rest < 0 && <p className="mt-1 text-xs text-status-yellow">Xodim {fmtMoney(-rest, trip.currency)} ortiqcha sarflagan — kassadan qo'shimcha to'lanadi.</p>}
              </div>
            </div>
          )}

          {tried && errors.length > 0 && (
            <div className="rounded-md border border-status-red/40 bg-status-red/5 p-3 text-sm text-status-red space-y-1">
              {errors.map((e) => <div key={e}>• {e}</div>)}
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Bekor qilish</Button>
          <Button onClick={submit} disabled={busy}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Yopish</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
