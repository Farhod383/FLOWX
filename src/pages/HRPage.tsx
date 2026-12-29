import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Users, Plus, Edit2, Wrench, UserX, UserCheck, Briefcase, CalendarDays, FileDown, FileText, Copy, Wallet } from "lucide-react";
import { exportEmployeesPDF, exportEmployeesDocx } from "@/lib/hrExport";

import VacanciesTab from "@/components/hr/VacanciesTab";
import PayrollTab from "@/components/hr/PayrollTab";
import EmployeeDetailDialog from "@/components/kassa/EmployeeDetailDialog";
import AttendanceCalendarDialog from "@/components/hr/AttendanceCalendarDialog";
import { useAuth } from "@/auth/AuthContext";
import { useI18n, useLocalize } from "@/i18n/context";
import { logAudit } from "@/types/erp";
import { toast } from "sonner";
import { useEmployees, refreshEmployees } from "@/hooks/useEmployees";
import { currentUserName, displayUser } from "@/lib/userNames";
import { useFocusEntity } from "@/notifications/FocusHighlighter";
import { Checkbox } from "@/components/ui/checkbox";
import OnecStaffDialog from "@/components/hr/OnecStaffDialog";
import EmployeeBadgePrint from "@/components/hr/EmployeeBadgePrint";
import { employeeBadgeCode } from "@/lib/employeeBadgeAccess";
import { createReloader } from "@/lib/realtimeReload";

// Uzbek phone format validator: +998 XX XXX XX XX  or XX XXX XX XX  (spaces optional)
const PHONE_RE = /^(\+?998)?\s*\d{2}\s*\d{3}\s*\d{2}\s*\d{2}$/;
const isValidPhone = (s: string) => !s.trim() || PHONE_RE.test(s.replace(/[-()]/g, ""));

const emptyForm = () => ({
  full_name: "", first_name: "", last_name: "",
  position: "", department: "", phone: "",
  hire_date: new Date().toISOString().slice(0, 10),
  leave_date: "", status: "active",
  neighborhood: "", login: "", password: "",
  birth_date: "", passport: "", address: "", note: "",
});

export default function HRPage() {
  const { hasRole, user } = useAuth();
  const { t } = useI18n();
  const localize = useLocalize();
  const hr = (t as any).hr ?? {};
  const { allEmployees: employees, loading: empLoading } = useEmployees();
  const [heldMap, setHeldMap] = useState<Record<string, { id: string; name: string; quantity: number; issued_at: string }[]>>({});
  const [assignLoading, setAssignLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm());
  const [attEmp, setAttEmp] = useState<{ id: string; full_name: string } | null>(null);
  const [badgeSelection, setBadgeSelection] = useState<Set<string>>(new Set());
  const [canManageBadges, setCanManageBadges] = useState(false);
  const [badgeMap, setBadgeMap] = useState<Record<string, string | null>>({});
  const [badgeDraft, setBadgeDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [originalForm, setOriginalForm] = useState("");
  const loadBadges = async () => {
    const { data, error } = await supabase.rpc("get_employee_badges");
    if (error) { toast.error(error.message); return; }
    setBadgeMap(Object.fromEntries((data ?? []).map(e => [e.id, e.badge_code])));
  };
  useEffect(() => {
    let active = true;
    setCanManageBadges(false); setBadgeMap({}); setBadgeSelection(new Set());
    if (user) void supabase.rpc("can_manage_employee_badges").then(async ({ data }) => {
      if (!active || !data) return;
      const result = await supabase.rpc("get_employee_badges");
      if (!active) return;
      if (result.error) { toast.error(result.error.message); return; }
      setBadgeMap(Object.fromEntries((result.data ?? []).map(e => [e.id, e.badge_code])));
      setCanManageBadges(true);
    });
    return () => { active = false; };
  }, [user?.id]);

  const load = async () => {
    const [aRes] = await Promise.all([
      supabase.from("instrument_assignments")
        .select("id, employee_id, quantity, issued_at, instrument:instruments(name)")
        .is("returned_at", null),
    ]);
    const m: Record<string, any[]> = {};
    (aRes.data ?? []).forEach((a: any) => {
      (m[a.employee_id] ||= []).push({ id: a.id, name: a.instrument?.name ?? "?", quantity: a.quantity, issued_at: a.issued_at });
    });
    setHeldMap(m);
    setAssignLoading(false);
  };
  useEffect(() => {
    load();
    const reload = createReloader(() => load(), 700); // bir nechta o'zgarish — bitta yangilash
    const ch = supabase.channel("hr-instruments")
      .on("postgres_changes", { event: "*", schema: "public", table: "instrument_assignments" }, reload.schedule)
      .subscribe();
    return () => { reload.cancel(); supabase.removeChannel(ch); };
  }, []);

  const loading = assignLoading || empLoading;
  const canManage = hasRole(["hr", "admin", "cashier"]);
  const canDeactivate = hasRole(["admin", "cashier"]);
  const canExport = hasRole(["hr"]); // admin ham avtomatik kiradi
  const canSeePay = hasRole(["hr", "admin", "cashier", "chief_accountant", "accountant"]);
  const [payEmp, setPayEmp] = useState<any | null>(null);
  const [exporting, setExporting] = useState<null | "pdf" | "docx">(null);

  const runExport = async (kind: "pdf" | "docx") => {
    setExporting(kind);
    try {
      const { data, error } = await supabase
        .from("employees")
        .select("full_name, position, phone, status")
        .order("position")
        .order("full_name");
      if (error) throw error;
      const rows = (data ?? []).filter((e: any) => (e.status ?? "active") === "active");
      if (rows.length === 0) { toast.error("Eksport uchun xodimlar topilmadi"); return; }
      const actor = currentUserName(user) ?? "—";
      if (kind === "pdf") await exportEmployeesPDF(rows as any, actor);
      else await exportEmployeesDocx(rows as any, actor);
      toast.success("Eksport tayyor");
    } catch (e: any) {
      toast.error(e?.message ?? "Eksportda xatolik");
    } finally {
      setExporting(null);
    }
  };

  const [statusFilter, setStatusFilter] = useState<"active" | "inactive" | "all" | "vacancy" | "payroll">("active");
  const focusEntity = useFocusEntity();
  useEffect(() => {
    if (focusEntity === "employee") setStatusFilter("all");
    else if (focusEntity === "vacancy") setStatusFilter("vacancy");
  }, [focusEntity]);
  const [empSearch, setEmpSearch] = useState("");
  const filteredEmployees = useMemo(() => {
    const base = statusFilter === "all" || statusFilter === "vacancy"
      ? employees
      : employees.filter(e => (e.status ?? "active") === statusFilter);
    const q = empSearch.trim().toLowerCase().replace(/['ʼ‘’`]/g, "").replace(/\s+/g, " ");
    if (!q) return base;
    return base.filter(e => (e.full_name ?? "").toLowerCase().replace(/['ʼ‘’`]/g, "").replace(/\s+/g, " ").includes(q) || (canManageBadges && (badgeMap[e.id] ?? "").toLowerCase().includes(q)));
  }, [employees, statusFilter, empSearch, canManageBadges, badgeMap]);
  const nameKey = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

  const resetForm = () => setForm(emptyForm());

  const saveBadge = async () => {
    if (!editId || !canManageBadges || saving) return;
    setSaving(true);
    try {
      const code = employeeBadgeCode(badgeDraft);
      const { data, error } = await supabase.rpc("set_employee_badge", { _employee_id: editId, _code: code, _expected_code: badgeMap[editId] ?? undefined });
      if (error) throw error;
      setBadgeDraft(data);
      setBadgeMap(prev => ({ ...prev, [editId]: data }));
      toast.success("Shtrix-kod saqlandi");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : (error as { message?: string })?.message ?? "Kod saqlanmadi");
    } finally {
      setSaving(false);
    }
  };

  const save = async () => {
    if (saving) return;
    let newBadge = badgeDraft;
    if (editId && canManageBadges && badgeDraft !== (badgeMap[editId] ?? "")) {
      try { newBadge = employeeBadgeCode(badgeDraft); }
      catch (error) { toast.error((error as Error).message); return; }
      // Historical employees may lack fields required for a full HR edit.
      // A badge-only edit must not rewrite or validate unrelated HR data.
      if (JSON.stringify(form) === originalForm) {
        setSaving(true);
        const { data, error } = await supabase.rpc("set_employee_badge", { _employee_id: editId, _code: newBadge, _expected_code: badgeMap[editId] ?? undefined });
        setSaving(false);
        if (error) { toast.error(error.message); return; }
        setBadgeMap(prev => ({ ...prev, [editId]: data }));
        toast.success("Shtrix-kod saqlandi"); setAddOpen(false); setEditId(null); resetForm();
        return;
      }
    }
    // Required fields
    const first = form.first_name.trim();
    const last = form.last_name.trim();
    // Edited first/last name fields take precedence over the stale stored full_name.
    const composedName = (`${last} ${first}`.trim() || form.full_name.trim()).replace(/\s+/g, " ");
    if (!composedName) { toast.error("Ism va familiyani kiriting"); return; }
    if (!form.phone.trim()) { toast.error("Telefon raqami majburiy"); return; }
    if (!isValidPhone(form.phone)) { toast.error("Telefon formati: +998 XX XXX XX XX"); return; }
    if (!form.position.trim()) { toast.error("Lavozim majburiy"); return; }
    if (!form.department.trim()) { toast.error("Bo'lim majburiy"); return; }
    const prevName = editId ? employees.find(x => x.id === editId)?.full_name ?? "" : "";
    if ((!editId || nameKey(prevName) !== nameKey(composedName)) &&
        employees.some(x => x.id !== editId && nameKey(x.full_name ?? "") === nameKey(composedName))) {
      toast.error("Bu ism va familiyadagi xodim allaqachon ro'yxatda mavjud."); return;
    }

    // Termination guard
    if (editId) {
      const wasActive = employees.find(x => x.id === editId)?.status === "active";
      const willBeTerminated = (form.status === "inactive" || !!form.leave_date) && wasActive;
      if (willBeTerminated) {
        const held = heldMap[editId] ?? [];
        if (held.length > 0) {
          const list = held.map(h => `• ${h.name} ×${h.quantity}`).join("\n");
          toast.error("Xodimda topshirilmagan instrumentlar mavjud:\n" + list, { duration: 8000 });
          await logAudit(supabase, { actor_id: user?.id, actor_name: currentUserName(user), action: "Bo'shatish bloklandi", entity: "employee", details: `${composedName}: ${held.map(h => `${h.name} ×${h.quantity}`).join(", ")}` });
          return;
        }
      }
    }

    const payload: any = {
      full_name: composedName,
      position: form.position.trim(),
      department: form.department.trim(),
      phone: form.phone.trim() || null,
      hire_date: form.hire_date,
      leave_date: form.leave_date || null,
      status: form.status,
      neighborhood: form.neighborhood.trim() || null,
      login: form.login.trim() || null,
      password: form.password.trim() || null,
      birth_date: form.birth_date || null,
      passport: form.passport.trim() || null,
      address: form.address.trim() || null,
      note: form.note.trim() || null,
    };

    if (editId) {
      if (canManageBadges && newBadge !== (badgeMap[editId] ?? "")) {
        setSaving(true);
        const { data, error } = await supabase.rpc("set_employee_badge", { _employee_id: editId, _code: newBadge, _expected_code: badgeMap[editId] ?? undefined });
        setSaving(false);
        if (error) { toast.error(error.message); return; }
        setBadgeDraft(data); setBadgeMap(prev => ({ ...prev, [editId]: data }));
      }
      const { error } = await supabase.from("employees").update(payload).eq("id", editId);
      if (error) { toast.error(error.message); return; }
      await logAudit(supabase, { actor_id: user?.id, actor_name: currentUserName(user), action: "Xodim tahrirlandi", entity: "employee", details: composedName });
      if (payload.status === "inactive" || payload.leave_date) {
        await logAudit(supabase, { actor_id: user?.id, actor_name: currentUserName(user), action: "Xodim bo'shatildi", entity: "employee", details: composedName });
      }
    } else {
      const { data: _ins, error } = await supabase.from("employees").insert(payload).select("id").single();
      if (error) { toast.error(error.message); return; }
      await logAudit(supabase, { actor_id: user?.id, actor_name: currentUserName(user), action: "Xodim qo'shildi", entity: "employee", details: composedName });
      const { notify } = await import("@/lib/notify");
      await notify({
        type: "info", title: `Yangi xodim — ${composedName}`,
        body: `${payload.position ?? ""} · ${payload.department ?? ""}`,
        link: "/hr", entity: "employee", entity_id: (_ins as any)?.id,
        recipient_role: ["hr", "manager", "cashier"],
        sender_id: user?.id, sender_name: currentUserName(user),
      });
    }
    toast.success(hr.saved ?? "Saqlandi");
    setAddOpen(false); setEditId(null); resetForm(); refreshEmployees(); load();
    if (canManageBadges) void loadBadges();
  };

  // "Yangi" marker — employees added within the last 7 days (real created_at).
  const isNew = (emp: any) => {
    if (!emp?.created_at) return false;
    return Date.now() - new Date(emp.created_at).getTime() < 7 * 86400000;
  };
  const newCount = employees.filter(isNew).length;

  const openEdit = (emp: any) => {
    const parts = String(emp.full_name ?? "").trim().split(/\s+/);
    const last = parts.shift() ?? "";
    const first = parts.join(" ");
    const editForm = {
      full_name: emp.full_name ?? "",
      first_name: first, last_name: last,
      position: emp.position ?? "", department: emp.department ?? "",
      phone: emp.phone ?? "",
      hire_date: emp.hire_date, leave_date: emp.leave_date ?? "", status: emp.status ?? "active",
      neighborhood: emp.neighborhood ?? "",
      login: emp.login ?? "", password: emp.password ?? "",
      birth_date: emp.birth_date ?? "", passport: emp.passport ?? "",
      address: emp.address ?? "", note: emp.note ?? "",
    };
    setForm(editForm); setOriginalForm(JSON.stringify(editForm));
    setEditId(emp.id);
    setBadgeDraft(badgeMap[emp.id] ?? "");
    setAddOpen(true);
  };

  const toggleActive = async (emp: any) => {
    if (!canDeactivate) { toast.error("Faqat Admin yoki Kassir bo'shata oladi"); return; }
    const goingInactive = (emp.status ?? "active") === "active";
    if (goingInactive) {
      const held = heldMap[emp.id] ?? [];
      if (held.length > 0) {
        toast.error("Xodimda topshirilmagan instrumentlar mavjud:\n" + held.map(h => `• ${h.name} ×${h.quantity}`).join("\n"), { duration: 8000 });
        return;
      }
      if (!confirm(`${emp.full_name} — ishdan bo'shatilsinmi? Tarix saqlanadi.`)) return;
    } else {
      if (!confirm(`${emp.full_name} — qaytadan faollashtirilsinmi?`)) return;
    }
    const { error } = await supabase.from("employees").update({
      status: goingInactive ? "inactive" : "active",
      leave_date: goingInactive ? new Date().toISOString().slice(0, 10) : null,
    }).eq("id", emp.id);
    if (error) { toast.error(error.message); return; }
    await logAudit(supabase, {
      actor_id: user?.id, actor_name: currentUserName(user),
      action: goingInactive ? "Xodim bo'shatildi" : "Xodim qayta faollashtirildi",
      entity: "employee", details: emp.full_name,
    });
    toast.success(goingInactive ? "Xodim bo'shatildi" : "Xodim faollashtirildi");
    refreshEmployees();
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2"><Users className="h-6 w-6" />{hr.title ?? "Xodimlar"}</h1>
          <p className="text-sm text-muted-foreground">{hr.subtitle ?? "Xodimlar ro'yxati va boshqaruvi"}</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
        {canExport && statusFilter !== "vacancy" && statusFilter !== "payroll" && (
          <>
            <Button variant="outline" disabled={!!exporting} onClick={() => runExport("pdf")}>
              <FileDown className="h-4 w-4 mr-2" />{exporting === "pdf" ? "Tayyorlanmoqda..." : "PDF eksport"}
            </Button>
            <Button variant="outline" disabled={!!exporting} onClick={() => runExport("docx")}>
              <FileText className="h-4 w-4 mr-2" />{exporting === "docx" ? "Tayyorlanmoqda..." : "Word eksport"}
            </Button>
          </>
        )}
        {canExport && statusFilter !== "vacancy" && statusFilter !== "payroll" && <OnecStaffDialog />}
        {canManage && statusFilter !== "vacancy" && statusFilter !== "payroll" && (

          <Dialog open={addOpen} onOpenChange={(o) => { setAddOpen(o); if (!o) { setEditId(null); resetForm(); } }}>
            <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-2" />{hr.add ?? "Xodim qo'shish"}</Button></DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader><DialogTitle>{editId ? "Tahrirlash" : "Yangi xodim"}</DialogTitle></DialogHeader>
              <div className="space-y-3">
                {editId && canManageBadges && <div className="space-y-1">
                  <Label htmlFor="employee-badge-code">Shtrix-kod (ixtiyoriy)</Label>
                  <div className="flex gap-2">
                    <div className="min-w-0 flex-1 flex items-center gap-2">
                      <span className="font-mono text-sm shrink-0">MCT</span>
                      <Input id="employee-badge-code" className="font-mono min-w-0" type="text" inputMode="numeric" maxLength={61} value={badgeDraft.startsWith("MCT") ? badgeDraft.slice(3) : ""} onChange={e => { const digits = e.target.value; if (/^[0-9]*$/.test(digits)) setBadgeDraft(`MCT${digits}`); }} placeholder="0012 (ixtiyoriy)" onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); void saveBadge(); } }} />
                    </div>
                    <Button type="button" size="icon" variant="outline" aria-label="Shtrix-kodni nusxalash" title="Shtrix-kodni nusxalash" disabled={!badgeDraft} onClick={async () => { try { await navigator.clipboard.writeText(badgeDraft); toast.success("Kod nusxalandi"); } catch { toast.error("Nusxalash amalga oshmadi"); } }}><Copy className="h-4 w-4" /></Button>
                  </div>
                  <Button type="button" variant="outline" disabled={saving || badgeDraft === (badgeMap[editId] ?? "")} onClick={() => void saveBadge()}>Shtrix-kodni saqlash</Button>
                </div>}
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Familiya *</Label><Input value={form.last_name} onChange={e => setForm({ ...form, last_name: e.target.value })} /></div>
                  <div><Label>Ism *</Label><Input value={form.first_name} onChange={e => setForm({ ...form, first_name: e.target.value })} /></div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Telefon * (+998 XX XXX XX XX)</Label><Input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="+998 90 123 45 67" /></div>
                  <div><Label>Lavozim *</Label><Input value={form.position} onChange={e => setForm({ ...form, position: e.target.value })} /></div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Bo'lim *</Label><Input value={form.department} onChange={e => setForm({ ...form, department: e.target.value })} /></div>
                  <div><Label>Pasport / JSHSHIR</Label><Input value={form.passport} onChange={e => setForm({ ...form, passport: e.target.value })} /></div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Ish boshlagan sana</Label><Input type="date" value={form.hire_date} onChange={e => setForm({ ...form, hire_date: e.target.value })} /></div>
                  <div><Label>Tug'ilgan sana</Label><Input type="date" value={form.birth_date} onChange={e => setForm({ ...form, birth_date: e.target.value })} /></div>
                </div>
                <div><Label>Manzil</Label><Input value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} /></div>
                <div><Label>Izoh</Label><Textarea rows={2} value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} /></div>
                {canDeactivate && editId && (
                  <div className="grid grid-cols-2 gap-3">
                    <div><Label>Ketgan sana</Label><Input type="date" value={form.leave_date} onChange={e => setForm({ ...form, leave_date: e.target.value })} /></div>
                    <div>
                      <Label>Holat</Label>
                      <Select value={form.status} onValueChange={v => setForm({ ...form, status: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="active">Faol</SelectItem>
                          <SelectItem value="inactive">Bo'shagan</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                )}
                <Button className="w-full" disabled={saving} onClick={save}>{t.common.save}</Button>
              </div>
            </DialogContent>
          </Dialog>
        )}
        </div>
      </div>


      <Card>
        <CardContent className="p-0">
          <div className="flex items-center justify-between p-3 border-b flex-wrap gap-2">
            <Tabs value={statusFilter} onValueChange={(v) => setStatusFilter(v as any)}>
              <TabsList>
                <TabsTrigger value="active">Faol</TabsTrigger>
                <TabsTrigger value="inactive">Bo'shagan</TabsTrigger>
                <TabsTrigger value="all">Hammasi</TabsTrigger>
                <TabsTrigger value="vacancy" className="gap-1"><Briefcase className="h-3.5 w-3.5" />Vakansiya</TabsTrigger>
                {canSeePay && <TabsTrigger value="payroll" className="gap-1"><Wallet className="h-3.5 w-3.5" />Avans / Oylik</TabsTrigger>}
              </TabsList>
            </Tabs>
            {statusFilter !== "vacancy" && statusFilter !== "payroll" && (
              <div className="flex items-center gap-2">
                <Input value={empSearch} onChange={e => setEmpSearch(e.target.value)} placeholder={canManageBadges ? "Ism, familiya yoki shtrix-kod bo‘yicha qidirish..." : "Xodimni ism yoki familiya bo'yicha qidiring..."} className="h-9 w-72 max-w-full" />
                {newCount > 0 && (
                  <Badge className="bg-status-green text-status-green-foreground">{newCount} yangi xodim</Badge>
                )}
                <span className="text-xs text-muted-foreground">{filteredEmployees.length} / {employees.length}</span>
              </div>
            )}
          </div>
          {statusFilter === "vacancy" ? (
            <div className="p-3"><VacanciesTab /></div>
          ) : statusFilter === "payroll" && canSeePay ? (
            <div className="p-3"><PayrollTab /></div>
          ) : (
          <>
          {canManageBadges && <div className="p-3 flex justify-end"><EmployeeBadgePrint employees={employees.filter(e => badgeSelection.has(e.id) && badgeMap[e.id]).map(e => ({ ...e, badge_code: badgeMap[e.id] ?? "" }))} /></div>}
          <div className="border rounded-md overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  {canManageBadges && <TableHead className="w-10"><Checkbox aria-label="Barcha ko‘rinayotgan xodimlarni tanlash" checked={filteredEmployees.length > 0 && filteredEmployees.every(e => badgeSelection.has(e.id))} onCheckedChange={checked => setBadgeSelection(prev => { const next = new Set(prev); filteredEmployees.forEach(e => checked ? next.add(e.id) : next.delete(e.id)); return next; })} /></TableHead>}
                  <TableHead className="w-12 text-right">№</TableHead>
                  <TableHead>Ism</TableHead>
                  {canManageBadges && <TableHead>Shtrix-kod</TableHead>}
                  <TableHead>Lavozim</TableHead>
                  <TableHead>Bo'lim</TableHead>
                  <TableHead>Telefon</TableHead>
                  <TableHead>Mahalla</TableHead>
                  <TableHead>Holat</TableHead>
                  <TableHead><span className="inline-flex items-center gap-1"><Wrench className="h-3.5 w-3.5" />Instrumentlar</span></TableHead>
                  {canManage && <TableHead></TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading && <TableRow><TableCell colSpan={9} className="text-center text-muted-foreground py-8">{t.common.loading}</TableCell></TableRow>}
                {!loading && filteredEmployees.map((e, idx) => {
                  const held = heldMap[e.id] ?? [];
                  const isActive = (e.status ?? "active") === "active";
                  return (
                  <TableRow
                    key={e.id}
                    data-focus-id={e.id} data-focus-at={e.created_at} data-focus-entity="employee"
                    className={`${canManage ? "cursor-pointer hover:bg-muted/40" : ""} ${isNew(e) ? "bg-status-green/5" : ""}`.trim() || undefined}
                    onClick={canManage ? () => openEdit(e) : undefined}
                  >
                    {canManageBadges && <TableCell onClick={ev => ev.stopPropagation()}><Checkbox aria-label={`Bejik: ${localize(e.full_name)}`} checked={badgeSelection.has(e.id)} onCheckedChange={checked => setBadgeSelection(prev => { const next = new Set(prev); if (checked) next.add(e.id); else next.delete(e.id); return next; })} /></TableCell>}
                    <TableCell className="text-right text-xs font-mono text-muted-foreground">{idx + 1}</TableCell>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        <span>{localize(e.full_name)}</span>
                        {isNew(e) && (
                          <Badge className="h-5 px-1.5 text-[10px] bg-status-green text-status-green-foreground">Yangi</Badge>
                        )}
                      </div>
                    </TableCell>
                    {canManageBadges && <TableCell className="font-mono whitespace-nowrap">{badgeMap[e.id] ?? ""}</TableCell>}
                    <TableCell className="text-sm">{e.position}</TableCell>
                    <TableCell className="text-sm">{e.department}</TableCell>
                    <TableCell className="text-sm">{e.phone ?? "—"}</TableCell>
                    <TableCell className="text-sm">{e.neighborhood ?? "—"}</TableCell>
                    <TableCell>
                      <Badge variant={isActive ? "default" : "secondary"}>
                        {isActive ? "Faol" : "Bo'shagan"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs">
                      {held.length === 0
                        ? <span className="text-muted-foreground">—</span>
                        : (
                          <div className="space-y-0.5">
                            {held.map(h => (
                              <div key={h.id} className="flex items-center gap-1">
                                <Wrench className="h-3 w-3 text-primary" />
                                <span>{h.name} ×{h.quantity}</span>
                              </div>
                            ))}
                          </div>
                        )
                      }
                    </TableCell>
                    {canManage && (
                      <TableCell onClick={(ev) => ev.stopPropagation()}>
                        <div className="flex items-center gap-1">
                          {canSeePay && (
                            <Button size="sm" variant="ghost" onClick={() => setPayEmp(e)} title="Avans / oylik tarixi">
                              <Wallet className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          <Button size="sm" variant="ghost" onClick={() => setAttEmp({ id: e.id, full_name: e.full_name })} title="Davomat kalendari">
                            <CalendarDays className="h-3.5 w-3.5" />
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => openEdit(e)} title="Tahrirlash">
                            <Edit2 className="h-3.5 w-3.5" />
                          </Button>
                          {canDeactivate && (
                            isActive ? (
                              <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => toggleActive(e)} title="Ishdan bo'shatish">
                                <UserX className="h-3.5 w-3.5" />
                              </Button>
                            ) : (
                              <Button size="sm" variant="ghost" className="text-green-600 hover:text-green-700" onClick={() => toggleActive(e)} title="Qayta faollashtirish">
                                <UserCheck className="h-3.5 w-3.5" />
                              </Button>
                            )
                          )}
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                  );
                })}
                {!loading && filteredEmployees.length === 0 && <TableRow><TableCell colSpan={9} className="text-center text-muted-foreground py-8">Xodimlar yo'q</TableCell></TableRow>}
              </TableBody>
            </Table>
          </div>
          </>
          )}
        </CardContent>
      </Card>

      <EmployeeDetailDialog employee={payEmp} open={!!payEmp} onOpenChange={(o) => { if (!o) setPayEmp(null); }} />

      <AttendanceCalendarDialog
        employee={attEmp}
        open={!!attEmp}
        onOpenChange={(o) => { if (!o) setAttEmp(null); }}
      />
    </div>
  );
}
