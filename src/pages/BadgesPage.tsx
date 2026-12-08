import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { IdCard, Plus, Printer, Search, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { useLocalize } from "@/i18n/context";
import { badgeFileName, buildEmployeeBadges, type BadgeEmployee } from "@/lib/employeeBadges";
import { employeeBadgeCode } from "@/lib/employeeBadgeAccess";

/** Bejik chiqarish: ERPga kirgan hamma uchun. Bazadagi raqam o'zgarmaydi — faqat PDF yasaladi. */
type Row = BadgeEmployee & { key: string };
const empty = { full_name: "", position: "", department: "", hire_date: "", code: "", photo_url: "" };

const fileToDataUrl = (file: File) => new Promise<string>((res, rej) => {
  const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsDataURL(file);
});

export default function BadgesPage() {
  const localize = useLocalize();
  const [staff, setStaff] = useState<BadgeEmployee[]>([]);
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.rpc("get_employee_badges_for_print").then(({ data, error }) => {
      if (error) { toast.error("Xodimlar ro'yxati yuklanmadi: " + error.message); return; }
      setStaff((data ?? []) as BadgeEmployee[]);
    });
  }, []);

  const found = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    return staff.filter((e) => e.full_name.toLowerCase().includes(s) || (e.badge_code ?? "").toLowerCase().includes(s)).slice(0, 12);
  }, [q, staff]);

  const add = (e: BadgeEmployee) => setRows((r) => [...r, { ...e, key: crypto.randomUUID() }]);

  const addManual = () => {
    if (!form.full_name.trim()) { toast.error("F.I.Sh. ni kiriting"); return; }
    let code: string;
    try { code = employeeBadgeCode(form.code.trim().match(/^\d+$/) ? `MCT${form.code.trim()}` : form.code); }
    catch (err) { toast.error(err instanceof Error ? err.message : "Bejik raqami noto'g'ri"); return; }
    setRows((r) => [...r, {
      key: crypto.randomUUID(), id: crypto.randomUUID(), full_name: form.full_name.trim(),
      position: form.position.trim() || null, department: form.department.trim() || null,
      hire_date: form.hire_date || null, photo_url: form.photo_url || null, badge_code: code,
    }]);
    setForm(empty);
  };

  const print = async () => {
    setBusy(true);
    try { const doc = await buildEmployeeBadges(rows, localize); doc.save(badgeFileName()); toast.success("Bejiklar PDF tayyor"); }
    catch (err) { toast.error(err instanceof Error ? err.message : "PDF yaratishda xatolik"); }
    finally { setBusy(false); }
  };

  return (
    <div className="p-4 space-y-4 max-w-5xl">
      <h1 className="text-2xl font-bold flex items-center gap-2"><IdCard className="h-6 w-6" />Bejik chiqarish</h1>
      <p className="text-sm text-muted-foreground">Xodimni ro'yxatdan tanlang yoki ma'lumotni qo'lda kiriting. A4 varaqda 10 ta bejik (90×54 mm, Deli 5742 g'ilofi), chop etishda masshtab 100% bo'lsin. Bu yerda bazadagi bejik raqami o'zgarmaydi.</p>

      <div className="grid gap-4 md:grid-cols-2">
        <Card><CardContent className="p-4 space-y-2">
          <div className="font-semibold">Xodimlar ro'yxatidan</div>
          <div className="relative"><Search className="h-4 w-4 absolute left-2.5 top-2.5 text-muted-foreground" />
            <Input className="pl-8" placeholder="Ism, familiya yoki MCT kodi" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <div className="divide-y border rounded-md max-h-72 overflow-y-auto">
            {q && found.length === 0 && <div className="p-3 text-sm text-muted-foreground">Topilmadi</div>}
            {found.map((e) => (
              <button type="button" key={e.id} onClick={() => add(e)} className="w-full text-left p-2 text-sm hover:bg-muted/50 flex items-center gap-2">
                <span className="flex-1"><span className="font-medium">{localize(e.full_name)}</span>
                  <span className="block text-xs text-muted-foreground">{[e.position, e.department].filter(Boolean).join(" · ")}</span></span>
                <span className="font-mono text-xs">{e.badge_code}</span><Plus className="h-4 w-4" />
              </button>
            ))}
          </div>
        </CardContent></Card>

        <Card><CardContent className="p-4 space-y-2">
          <div className="font-semibold">Qo'lda kiritish</div>
          <div><Label>F.I.Sh. *</Label><Input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} placeholder="Musirov Baxt" /></div>
          <div className="grid grid-cols-2 gap-2">
            <div><Label>Lavozim</Label><Input value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value })} placeholder="Tokar" /></div>
            <div><Label>Bo'lim</Label><Input value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} placeholder="A blok" /></div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><Label>Bejik raqami *</Label>
              <div className="flex"><span className="inline-flex items-center px-2 border border-r-0 rounded-l-md bg-muted text-sm font-mono">MCT</span>
                <Input className="rounded-l-none font-mono" inputMode="numeric" value={form.code.replace(/^MCT/i, "")} onChange={(e) => /^[0-9]*$/.test(e.target.value) && setForm({ ...form, code: e.target.value })} placeholder="00152" /></div></div>
            <div><Label>Ishga kirgan sana</Label><Input type="date" value={form.hire_date} onChange={(e) => setForm({ ...form, hire_date: e.target.value })} /></div>
          </div>
          <div><Label>Rasm (ixtiyoriy)</Label>
            <label className="flex items-center gap-2 text-sm border rounded-md p-2 cursor-pointer hover:bg-muted/40">
              <Upload className="h-4 w-4" />{form.photo_url ? "Rasm tanlandi ✓" : "Rasm tanlash"}
              <input type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setForm({ ...form, photo_url: await fileToDataUrl(f) }); }} />
            </label></div>
          <Button type="button" className="w-full" onClick={addManual}><Plus className="h-4 w-4 mr-1" />Ro'yxatga qo'shish</Button>
        </CardContent></Card>
      </div>

      <Card><CardContent className="p-4 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="font-semibold">Chop etiladigan bejiklar ({rows.length})</div>
          <Button type="button" disabled={!rows.length || busy} onClick={print}><Printer className="h-4 w-4 mr-2" />{busy ? "Tayyorlanmoqda…" : "PDF yuklab olish"}</Button>
        </div>
        {rows.length === 0 && <div className="text-sm text-muted-foreground">Hali bejik qo'shilmagan.</div>}
        <div className="divide-y">
          {rows.map((r) => (
            <div key={r.key} className="flex items-center gap-2 py-2 text-sm">
              <span className="flex-1"><span className="font-medium">{localize(r.full_name)}</span>
                <span className="block text-xs text-muted-foreground">{[r.position, r.department].filter(Boolean).join(" · ")}</span></span>
              <span className="font-mono">{r.badge_code}</span>
              <Button type="button" size="icon" variant="ghost" aria-label="O'chirish" onClick={() => setRows((x) => x.filter((y) => y.key !== r.key))}><Trash2 className="h-4 w-4" /></Button>
            </div>
          ))}
        </div>
      </CardContent></Card>
    </div>
  );
}
