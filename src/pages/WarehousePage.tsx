import { useWarehouseText, useWarehouseError } from "@/i18n/warehouseContext";
import { sortOrdersByNumber } from "@/lib/orderGroups";
import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ensureOnline } from "@/components/OnlineGuard";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { AlertTriangle, Package, ArrowDownToLine, ArrowUpFromLine, ArrowDownCircle, ArrowUpCircle, History, Plus, PackageMinus, Pencil, Check, ChevronsUpDown, Trash2, Search, ChevronDown, Factory, ClipboardList, ShoppingCart } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuLabel, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

import { cn } from "@/lib/utils";
import { useAuth } from "@/auth/AuthContext";
import { useI18n, useLocalize } from "@/i18n/context";
import { logAudit } from "@/types/erp";
import { fmtNum, fmtDateTime24, fmtDate } from "@/lib/format";
import { matchesAcrossScripts } from "@/lib/translit";
import { toast } from "sonner";
import InstrumentsTab from "@/components/InstrumentsTab";
import WarehouseHistory from "@/components/WarehouseHistory";
import EmployeesView from "@/components/EmployeesView";
import NumberInput from "@/components/NumberInput";
import SearchableSelect from "@/components/SearchableSelect";
import { PriorityDot, PRIORITY_OPTIONS } from "@/components/PriorityDot";
import { getStockStatus, stockStatusMeta, StockDot, type StockStatus } from "@/lib/stockStatus";
import { useEmployees } from "@/hooks/useEmployees";
import { Link, useNavigate } from "react-router-dom";
import { getOpenSession, getOrStartSession, closeInvoice, discardDraftSessions, addOrMergeItem, intakeCode, itemsTotal, INTAKE_PAYMENT_TYPES, updateSessionPayment, type IntakePaymentType, type IntakeSession, type IntakeItem } from "@/lib/intake";
import { currentUserName, displayUser } from "@/lib/userNames";
import { useFocusEntity } from "@/notifications/FocusHighlighter";
import { matchesProduct, matchesProductText, productSearchText, scannedQuantity, productTypeKey } from "@/lib/productSearch";
import CatalogScanner from "@/components/warehouse/CatalogScanner";
import EmployeeIssueDialog from "@/components/warehouse/EmployeeIssueDialog";
import BarcodeLabel from "@/components/warehouse/BarcodeLabel";
import BarcodeChip from "@/components/warehouse/BarcodeChip";
import CatalogReview from "@/components/warehouse/CatalogReview";
import BulkBarcodeLabels from "@/components/warehouse/BulkBarcodeLabels";
import ProductTypeReview from "@/components/warehouse/ProductTypeReview";
import WarehouseQuickActions from "@/components/warehouse/WarehouseQuickActions";
import ProductBarcodeEditor from "@/components/warehouse/ProductBarcodeEditor";
import ProductMxikEditor from "@/components/warehouse/ProductMxikEditor";
import ScanHistoryTab from "@/components/warehouse/ScanHistoryTab";
import StockBalanceCheck from "@/components/warehouse/StockBalanceCheck";
import BarcodeScanField from "@/components/warehouse/BarcodeScanField";

const UNITS = ["dona", "kg", "tonna", "metr", "litr", "rulon", "komplekt"] as const;

/**
 * Kirim miqdorini mahsulot birligiga aniq o'tkazadi. kg↔tonna doim; dona↔kg/tonna
 * faqat 1 dona og'irlik normasi bo'lsa. Aks holda null (birliklar aralashtirilmaydi).
 */
export function convertQty(q: number, from: string, to: string, kgPerPiece: number): number | null {
  const f = (from || "").trim().toLowerCase(), t = (to || "").trim().toLowerCase();
  if (f === t) return q;
  const toKg = (u: string, v: number) => u === "kg" ? v : u === "tonna" ? v * 1000 : u === "dona" && kgPerPiece > 0 ? v * kgPerPiece : null;
  const kg = toKg(f, q);
  if (kg === null) return null;
  if (t === "kg") return kg;
  if (t === "tonna") return kg / 1000;
  if (t === "dona" && kgPerPiece > 0) return kg / kgPerPiece;
  return null;
}
const CURRENCIES = ["UZS", "USD"] as const;

export default function WarehousePage() {
  const wt = useWarehouseText();
  const we = useWarehouseError();
  const { user, hasRole, roles } = useAuth() as any;
  const { t } = useI18n();
  const localize = useLocalize();
  const focusEntity = useFocusEntity();
  const [products, setProducts] = useState<any[]>([]);
  const [archivedProducts, setArchivedProducts] = useState<any[]>([]);
  const [showArchive, setShowArchive] = useState(false);
  const [orders, setOrders] = useState<any[]>([]);
  const [movements, setMovements] = useState<any[]>([]);
  const [historyReload, setHistoryReload] = useState(0);
  const { employees } = useEmployees({ activeOnly: true });
  const [profiles, setProfiles] = useState<Record<string, string>>({});
  const [selectedProduct, setSelectedProduct] = useState<any | null>(null);
  const [groupModal, setGroupModal] = useState<{ name: string; batches: any[] } | null>(null);
  const [search, setSearch] = useState("");
  const [idFilter, setIdFilter] = useState("");
  const [mxikReviewOnly, setMxikReviewOnly] = useState(false);
  const [stockFilter, setStockFilter] = useState<"all" | StockStatus>("all");
  const [historySearch, setHistorySearch] = useState("");

  // Add product
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newFactoryCode, setNewFactoryCode] = useState("");
  const [newQty, setNewQty] = useState<string>("");
  const [newUnit, setNewUnit] = useState<string>("dona");
  const [newPrice, setNewPrice] = useState<string>("");
  const [newMin, setNewMin] = useState<string>("");
  const [newPhone, setNewPhone] = useState("");
  const [newSource, setNewSource] = useState("");
  const [newSupplier, setNewSupplier] = useState("");
  const [newImage, setNewImage] = useState<File | null>(null);
  const [newPriority, setNewPriority] = useState<string>("green");
  const [newCurrency, setNewCurrency] = useState<string>("UZS");
  // Metall o'lchamlari (majburiy emas)
  const [metalTypes, setMetalTypes] = useState<string[]>([]);
  const [newMetalType, setNewMetalType] = useState("");
  const [newThick, setNewThick] = useState<string>("");
  const [newWidth, setNewWidth] = useState<string>("");
  const [newLength, setNewLength] = useState<string>("");
  const [newWeightKg, setNewWeightKg] = useState<string>("");

  // Other output (no order)
  const [otherOpen, setOtherOpen] = useState(false);
  // Import (from supply)
  const [importOpen, setImportOpen] = useState(false);
  const [impProductId, setImpProductId] = useState<string>("");
  const [impProductName, setImpProductName] = useState("");
  const [impPickerOpen, setImpPickerOpen] = useState(false);
  const [impQty, setImpQty] = useState<string>("");
  const [impUnit, setImpUnit] = useState<string>("dona");
  const [impPrice, setImpPrice] = useState<string>("");
  const [impSupplier, setImpSupplier] = useState("");
  const [impPhone, setImpPhone] = useState("");
  const [impSource, setImpSource] = useState("");
  const [impImage, setImpImage] = useState<File | null>(null);
  const [impLocation, setImpLocation] = useState<string>("Asosiy zavod");
  const [impCurrency, setImpCurrency] = useState<string>("UZS");
  const [impPayment, setImpPayment] = useState<IntakePaymentType>("cash");
  const [impOrderId, setImpOrderId] = useState<string>("");
  const [impTons, setImpTons] = useState<string>("");
  const [impTonsManual, setImpTonsManual] = useState(false);
  const [locations, setLocations] = useState<{ id: string; name: string }[]>([]);
  // Kirim joylashuvi: Sklad sahifasidan kirim doim "Sklad"ga; 3-51 varianti "Zavod51"ga.
  const [impVariant, setImpVariant] = useState<"sklad" | "351">("sklad");
  const [locFilter, setLocFilter] = useState<string>("all");
  // Mahsulot -> u kirim qilingan joylashuvlar (filter uchun).
  const [prodLocations, setProdLocations] = useState<Record<string, string[]>>({});

  // Kirim sessiyasi (Nakladnoy)
  const [openSession, setOpenSession] = useState<IntakeSession | null>(null);
  const [sessionItems, setSessionItems] = useState<IntakeItem[]>([]);
  const [naklFile, setNaklFile] = useState<File | null>(null);
  const [naklBusy, setNaklBusy] = useState(false);
  // Nakladnoydagi mahsulotni tahrirlash (yakunlashdan oldin)
  const [editItem, setEditItem] = useState<IntakeItem | null>(null);
  const [eiQty, setEiQty] = useState("");
  const [eiPrice, setEiPrice] = useState("");
  const [eiBusy, setEiBusy] = useState(false);

  // Mahsulotni o'chirish tasdig'i
  const [delTarget, setDelTarget] = useState<{ ids: string[]; name: string; qty: number; unit: string } | null>(null);
  const [delBusy, setDelBusy] = useState(false);
  const [delMovement, setDelMovement] = useState<any | null>(null);


  // Edit product
  const [editProdOpen, setEditProdOpen] = useState(false);
  const [editProd, setEditProd] = useState<any | null>(null);
  const [epName, setEpName] = useState(""); const [epUnit, setEpUnit] = useState("dona");
  const [epPrice, setEpPrice] = useState(""); const [epMin, setEpMin] = useState("");
  const [epPhone, setEpPhone] = useState(""); const [epSource, setEpSource] = useState("");
  const [epPriority, setEpPriority] = useState("green"); const [epCurrency, setEpCurrency] = useState("UZS");
  const [epStock, setEpStock] = useState(""); const [epStockReason, setEpStockReason] = useState("");
  const [epCategory, setEpCategory] = useState("");
  const [epTechnical, setEpTechnical] = useState<Record<string, string>>({});
  const [epBusy, setEpBusy] = useState(false);
  const epLock = useRef(false);
  const epRequest = useRef<{ key: string; payload: string } | null>(null);


  // Edit movement
  const [editMovOpen, setEditMovOpen] = useState(false);
  const [editMov, setEditMov] = useState<any | null>(null);
  const [emQty, setEmQty] = useState(""); const [emRecipient, setEmRecipient] = useState("");
  const [emComment, setEmComment] = useState(""); const [emSource, setEmSource] = useState("");

  const load = async () => {
    const [p, o, m] = await Promise.all([
      supabase.from("products").select("*").is("instrument_id", null).order("name"),
      // Kirim/chiqim tanlovida faqat ochiq zakazlar (yangi va ishlab chiqarishdagi); tugagan va bekor qilinganlar ko'rinmaydi
      supabase.from("orders").select("id, order_number, product_name, status, client:clients(name)")
        .not("status", "in", "(completed,cancelled)")
        .order("created_at", { ascending: false }),
      supabase.from("stock_movements").select("*, product:products(name, unit), order:orders(order_number, product_name), intake_session:intake_sessions(id, started_at, finished_at, supplier, created_by_name)").order("created_at", { ascending: false }).limit(200),
    ]);
    setProducts((p.data ?? []).filter(p => !p.archived_at)); setArchivedProducts((p.data ?? []).filter(p => p.archived_at)); setOrders(sortOrdersByNumber((o.data ?? []) as any[])); setMovements(m.data ?? []);
    setHistoryReload(v => v + 1);
    const ids = Array.from(new Set((m.data ?? []).map((x: any) => x.created_by).filter(Boolean)));
    if (ids.length) {
      const { data: profs } = await supabase.from("profiles").select("id, full_name, email").in("id", ids);
      const map: Record<string, string> = {};
      (profs ?? []).forEach((pr: any) => { map[pr.id] = pr.full_name || pr.email || ""; });
      setProfiles(map);
    }
  };
  useEffect(() => {
    load();
    supabase.from("locations").select("id, name").order("name").then(({ data }) => setLocations(data ?? []));
    supabase.from("stock_movements").select("product_id, location").eq("direction", "in").not("location", "is", null).limit(5000).then(({ data }) => {
      const map: Record<string, string[]> = {};
      for (const r of (data ?? []) as any[]) {
        if (!r.product_id || !r.location) continue;
        (map[r.product_id] ||= []).push(String(r.location));
      }
      setProdLocations(map);
    });
  }, []);
  // Sahifa ochilganda/refreshda eski draft Nakladnoylar to'liq tozalanadi
  useEffect(() => { loadSession(); }, [user?.id]);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("metal_norms").select("metal_type");
      const uniq = Array.from(new Set((data ?? []).map((r: any) => String(r.metal_type)).filter(Boolean)));
      setMetalTypes(uniq);
    })();
  }, []);

  const METAL_KEYWORDS = ["metall", "metal", "nerj", "nerjaveyka", "list", "po'lat", "polat", "temir", "alyumin", "chyorniy", "profil", "truba", "turba", "shveller", "ugolok", "armatura"];
  const isMetalProduct = useMemo(() => {
    const n = newName.trim().toLowerCase();
    if (!n) return false;
    if (metalTypes.some(mt => n.includes(mt.toLowerCase()))) return true;
    return METAL_KEYWORDS.some(k => n.includes(k));
  }, [newName, metalTypes]);

  const canManage = hasRole(["warehouse", "admin"]);
  const canImport = hasRole(["warehouse", "admin"]);
  const canOut = hasRole(["warehouse", "admin", "engineer"]);

  // Anyone authenticated can create a purchase request — except supply staff (they can't order to themselves).
  const userRoles = (roles as string[] | undefined) ?? [];
  const canRequest = !!user && !(userRoles.includes("supply") && !userRoles.includes("admin"));
  const primaryRole = userRoles[0] || "";

  // Ordering lives only in Ta'minot → Yangi buyurtma; Sklad has no order action.
  const [prOpen, setPrOpen] = useState(false);
  const [prMode, setPrMode] = useState<"order" | "factory">("factory");
  const [releaseOpen, setReleaseOpen] = useState(false);
  // Action chooser modals
  const [chooseIn, setChooseIn] = useState(false);
  const [chooseOut, setChooseOut] = useState(false);
  const [chooseBuy, setChooseBuy] = useState(false);
  const [prPid, setPrPid] = useState("");
  const [prPname, setPrPname] = useState("");
  const [prQty, setPrQty] = useState<number>(0);
  const [prUnit, setPrUnit] = useState("dona");
  const [prDate, setPrDate] = useState("");
  const [prComment, setPrComment] = useState("");
  const [prOrderId, setPrOrderId] = useState<string>("");

  const fmt = (n: number) => fmtNum(n);

  const addProduct = async () => {
    if (!newName.trim()) { toast.error(we(t.warehouse.fillFields)); return; }
    const qtyN = Number(newQty) || 0;
    if (qtyN < 0) { toast.error(we(t.warehouse.fillFields)); return; }
    let image_url: string | null = null;
    if (newImage) {
      const path = `${Date.now()}_${newImage.name}`;
      const up = await supabase.storage.from("product-images").upload(path, newImage);
      if (up.error) { toast.error(we(up.error.message)); return; }
      image_url = supabase.storage.from("product-images").getPublicUrl(path).data.publicUrl;
    }
    const priceN = Number(newPrice) || 0;
    const minN = newMin === "" ? 0 : Number(newMin);
    const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));
    const metalFields = isMetalProduct
      ? {
          metal_type: newMetalType.trim() || null,
          thickness_mm: num(newThick),
          width_mm: num(newWidth),
          length_mm: num(newLength),
          weight_kg: num(newWeightKg),
        }
      : {};
    const { data: created, error } = await supabase.from("products").insert({
      name: newName.trim(), unit: newUnit || "dona", last_price: priceN,
      min_limit: minN, phone: newPhone || null, image_url,
      source: newSource.trim() || null,
      priority: newPriority, currency: newCurrency,
      ...metalFields,
    } as any).select("id,barcode").single();
    if ((error as any)?.code === "23505") { toast.error(we(wt("Bu mahsulot (nomi, birligi, o'lchami, valyutasi) allaqachon mavjud"))); return; }
    if (error || !created) { toast.error(we(error?.message || wt("Error"))); return; }
    const createdBarcode = (created as any).barcode as string | null;
    if (newFactoryCode.trim()) {
      const { error: aliasError } = await supabase.rpc("bind_barcode_alias", { _code: newFactoryCode, _product_id: created.id });
      if (aliasError) toast.error(we(("" + wt("Mahsulot yaratildi, zavod kodi biriktirilmadi:") + " " + (aliasError.message) + "")));
    }
    // Metall normativi: Konstruktor sarfida ishlatilishi uchun saqlanadi
    if (isMetalProduct && newMetalType.trim() && num(newThick) && num(newWidth) && num(newLength) && num(newWeightKg)) {
      const mt = newMetalType.trim();
      const { data: existing } = await supabase.from("metal_norms").select("id")
        .eq("metal_type", mt).eq("thickness_mm", num(newThick) as number)
        .eq("width_mm", num(newWidth) as number).eq("length_mm", num(newLength) as number)
        .maybeSingle();
      if (!existing) {
        await supabase.from("metal_norms").insert({
          metal_type: mt,
          thickness_mm: num(newThick) as number,
          width_mm: num(newWidth) as number,
          length_mm: num(newLength) as number,
          weight_kg: num(newWeightKg) as number,
          created_by: user?.id ?? null,
        } as any);
        setMetalTypes(prev => (prev.includes(mt) ? prev : [...prev, mt]));
      }
    }
    if (qtyN > 0) {
      // Qoldiq faqat Nakladnoy rasm bilan yakunlangandan keyin oshadi —
      // shuning uchun miqdor kirim sessiyasiga yoziladi
      try {
        const session = await getOrStartSession(user?.id, currentUserName(user), newSupplier || null);
        await addOrMergeItem(session.id, {
          product_id: created.id,
          product_name: newName.trim(),
          unit: newUnit || "dona",
          quantity: qtyN,
          unit_price: priceN,
          currency: newCurrency || "UZS",
          location: "Sklad",
          source: newSource.trim() || null,
          phone: newPhone || null,
          image_url,
          created_by: user?.id,
          comment: `${t.warehouse.addProduct}${newSupplier ? ` · ${newSupplier}` : ""}`,
        } as any);
      } catch (e: any) {
        toast.error(we(e.message ?? wt("Kirim sessiyasini ochib bo'lmadi")));
        return;
      }
    }
    await logAudit(supabase, {
      actor_id: user?.id, actor_name: currentUserName(user),
      action: "Mahsulot qo'shildi", entity: "product",
      details: `${newName.trim()}${qtyN > 0 ? `: +${qtyN} ${newUnit}` : ""}`,
    });
    toast.success(`${qtyN > 0 ? wt("Mahsulot qo'shildi — miqdor Nakladnoyga yozildi") : t.warehouse.productAdded}${createdBarcode ? ` · ${wt("Shtrix-kod:")} ${createdBarcode}` : ""}`);
    if (createdBarcode) {
      const newProd: any = { id: created.id, name: newName.trim(), unit: newUnit || "dona", stock_qty: 0, last_price: priceN, currency: newCurrency || "UZS", barcode: createdBarcode, mxik_code: null, product_type_id: created.id };
      setProducts(prev => prev.some(x => x.id === created.id) ? prev : [...prev, newProd]);
      if (importOpen) { setImpProductId(created.id); setImpProductName(newProd.name); setImpUnit(newProd.unit); }
    }
    setNewName(""); setNewFactoryCode(""); setNewQty(""); setNewUnit("dona"); setNewPrice(""); setNewMin(""); setNewPhone(""); setNewSource(""); setNewSupplier(""); setNewImage(null);
    setNewMetalType(""); setNewThick(""); setNewWidth(""); setNewLength(""); setNewWeightKg("");
    setAddOpen(false);
    loadSession();
    load();
  };

  /** Kirim uchun avtomatik kg: birlik kg bo'lsa miqdorning o'zi, aks holda dona × 1 dona kg normativi */
  const impUnitKg = useMemo(() => {
    const p: any = products.find((x: any) => x.id === impProductId);
    return Number(p?.weight_kg) > 0 ? Number(p.weight_kg) : 0;
  }, [products, impProductId]);
  const impAutoKg = useMemo(() => {
    const q = Number(impQty) || 0;
    if (!q) return 0;
    const u = (impUnit || "").toLowerCase();
    if (u === "kg") return q;
    if (u === "tonna") return q * 1000;
    return impUnitKg > 0 ? q * impUnitKg : 0;
  }, [impQty, impUnit, impUnitKg]);

  useEffect(() => {
    if (impTonsManual) return;
    setImpTons(impAutoKg > 0 ? String(Number((impAutoKg / 1000).toFixed(4))) : "");
  }, [impAutoKg, impTonsManual]);

  /** Saqlanadigan kg: qo'lda kiritilgan tonna ustuvor */
  const impKg = Number(impTons) > 0 ? Number(impTons) * 1000 : impAutoKg;

  const doImport = async () => {
    const qtyN = Number(impQty);
    const priceN = Number(impPrice) || 0;
    if (!impProductName.trim() || !qtyN) { toast.error(we(t.warehouse.fillFields)); return; }
    let imgUrl: string | null = null;
    if (impImage) {
      const ext = impImage.name.split(".").pop();
      const path = `${crypto.randomUUID()}.${ext}`;
      const up = await supabase.storage.from("product-images").upload(path, impImage);
      if (!up.error) imgUrl = supabase.storage.from("product-images").getPublicUrl(path).data.publicUrl;
    }
    const trimmedName = impProductName.trim();
    let productId: string;

    let unitToSave = impUnit || "dona";
    let qtySave = qtyN;
    let priceSave = priceN;
    let resolvedId: string | null = null;
    if (impProductId) {
      const prod: any = products.find((x: any) => x.id === impProductId);
      const conv = convertQty(qtyN, impUnit || "dona", prod?.unit || "dona", Number(prod?.weight_kg) || 0);
      if (conv !== null) {
        // Bir xil birlik yoki norma asosida aniq konvertatsiya
        resolvedId = impProductId;
        unitToSave = prod?.unit || unitToSave;
        qtySave = conv;
        priceSave = conv > 0 && priceN > 0 ? (priceN * qtyN) / conv : priceN;
      } else {
        // Konvertatsiya mumkin emas — shu nom + tanlangan birlikdagi alohida pozitsiya
        const { data: ex } = await supabase.from("products").select("id")
          .ilike("name", trimmedName).eq("unit", unitToSave).limit(1);
        if (ex && ex.length) resolvedId = ex[0].id;
      }
    }
    if (resolvedId) {
      productId = resolvedId;
      const patch: any = {};
      if (priceSave > 0) patch.last_price = priceSave;
      if (impPhone) patch.phone = impPhone;
      if (imgUrl) patch.image_url = imgUrl;
      if (impSource.trim()) patch.source = impSource.trim();
      if (Object.keys(patch).length > 0) {
        await supabase.from("products").update(patch).eq("id", productId);
      }
    } else {
      const { data: existingProducts } = await supabase
        .from("products").select("id, name, unit").ilike("name", trimmedName).eq("unit", unitToSave).limit(1);
      if (existingProducts && existingProducts.length > 0) {
        productId = existingProducts[0].id;
      } else {
        const { data: newProduct, error: createError } = await supabase
          .from("products")
          .insert({
            name: trimmedName, unit: unitToSave, last_price: priceN,
            min_limit: 0, stock_qty: 0, phone: impPhone || null,
            image_url: imgUrl, source: impSource.trim() || null,
          } as any)
          .select("id").single();
        if (createError || !newProduct) {
          toast.error(we(createError?.message || wt("Mahsulot yaratishda xatolik")));
          return;
        }
        productId = newProduct.id;
      }
    }

    const orderLabel = impOrderId ? (orders.find(o => o.id === impOrderId)?.order_number ?? "") : "";

    // Kirim sessiyasi (Nakladnoy) — ochiq bo'lmasa avtomatik boshlanadi
    let session: any;
    try {
      session = await getOrStartSession(user?.id, currentUserName(user), impSupplier || null);
    } catch (e: any) { toast.error(we(e.message ?? wt("Kirim sessiyasini ochib bo'lmadi"))); return; }
    if ((session.payment_type ?? "cash") !== impPayment) {
      try { await updateSessionPayment(session.id, { payment_type: impPayment }); }
      catch (e: any) { toast.error(we(e.message ?? wt("To'lov turini saqlab bo'lmadi"))); return; }
    }

    let merged = false;
    try {
      const res = await addOrMergeItem(session.id, {
        product_id: productId,
        product_name: trimmedName,
        unit: unitToSave,
        quantity: qtySave,
        weight_kg: impKg > 0 ? impKg : null,
        unit_price: priceSave,
        currency: impCurrency || "UZS",
        location: impLocation || "Asosiy zavod",
        order_id: impOrderId || null,
        source: impSource.trim() || null,
        phone: impPhone || null,
        image_url: imgUrl,
        created_by: user?.id,
        comment: `Nakladnoy${impSupplier ? ` · ${impSupplier}` : ""} · ${impLocation}${orderLabel ? ` · zakaz: ${orderLabel}` : ""}`,
      });
      merged = res.merged;
    } catch (e: any) { toast.error(we(e.message ?? wt("Xatolik"))); return; }
    await logAudit(supabase, {
      actor_id: user?.id, actor_name: currentUserName(user),
      action: "Nakladnoyga mahsulot qo'shildi", entity: "intake_item",
      order_id: impOrderId || null,
      details: `${trimmedName}: +${qtyN} ${impUnit} × ${fmt(priceN)} = ${fmt(qtyN * priceN)} ${impCurrency}${impKg > 0 ? ` · ${fmt(impKg)} kg = ${(impKg / 1000).toFixed(4)} t` : ""}${orderLabel ? ` · zakaz: ${orderLabel}` : ""}`,
    });
    toast.success(merged
      ? wt("Nakladnoyda mavjud mahsulotga jamlandi")
      : wt("Nakladnoyga qo'shildi — kirim tugatilgach skladga tushadi"));
    setImpProductId(""); setImpProductName(""); setImpQty(""); setImpUnit("dona"); setImpPrice(""); setImpPhone(""); setImpSource(""); setImpImage(null); setImpOrderId(""); setImpTons(""); setImpTonsManual(false);
    loadSession();
    load();
  };

  // ===== Kirim sessiyasi (Nakladnoy) =====
  const loadSession = async () => {
    if (!user?.id) return;
    const s = await getOpenSession(user.id);
    setOpenSession(s);
    if (s?.payment_type) setImpPayment(s.payment_type as IntakePaymentType);
    if (s) {
      const { data } = await supabase.from("intake_items").select("*").eq("session_id", s.id).order("created_at");
      setSessionItems((data as any) ?? []);
    } else setSessionItems([]);
  };

  /** Tugatilmagan draft Nakladnoylarni o'chirib, toza holatdan boshlash */
  const purgeDrafts = async () => {
    if (!user?.id) return;
    try { await discardDraftSessions(user.id); } catch { /* ignore */ }
    setOpenSession(null); setSessionItems([]); setNaklFile(null);
  };


  const removeSessionItem = async (id: string) => {
    const { error } = await supabase.from("intake_items").delete().eq("id", id);
    if (error) { toast.error(we(error.message)); return; }
    loadSession();
  };

  /** Nakladnoydagi mahsulot miqdori/narxini tahrirlash (yakunlashdan oldin) */
  const openEditItem = (i: IntakeItem) => {
    setEditItem(i);
    setEiQty(String(i.quantity ?? ""));
    setEiPrice(String(i.unit_price ?? ""));
  };
  const saveEditItem = async () => {
    if (!editItem) return;
    const qtyN = Number(eiQty);
    const priceN = Number(eiPrice);
    if (!qtyN || qtyN <= 0 || priceN < 0) { toast.error(we(t.warehouse.fillFields)); return; }
    setEiBusy(true);
    try {
      const { error } = await supabase.rpc("update_intake_invoice_item" as any, {
        _item_id: editItem.id, _quantity: qtyN, _unit_price: priceN, _currency: editItem.currency ?? "UZS",
      });
      if (error) throw error;
      await logAudit(supabase, {
        actor_id: user?.id, actor_name: currentUserName(user),
        action: "Nakladnoy mahsuloti tahrirlandi", entity: "intake_item",
        details: `${editItem.product_name}: ${editItem.quantity} → ${qtyN} ${editItem.unit}, narx ${editItem.unit_price} → ${priceN} ${editItem.currency}`,
      });
      toast.success(wt("Mahsulot yangilandi"));
      setEditItem(null);
      await loadSession();
    } catch (e: any) { toast.error(we(e.message ?? wt("Xatolik"))); }
    finally { setEiBusy(false); }
  };

  /** "Yana mahsulot qo'shish" — formani tozalab, shu nakladnoyga davom etish */
  const resetImportForm = () => {
    setImpProductId(""); setImpProductName(""); setImpQty(""); setImpUnit("dona"); setImpPrice("");
    setImpPhone(""); setImpSource(""); setImpImage(null); setImpOrderId(""); setImpTons(""); setImpTonsManual(false);
  };

  /** Nakladnoy rasmini shu oynaning o'zida yuklash */
  const uploadNaklImage = async () => {
    if (!openSession || !naklFile) return;
    setNaklBusy(true);
    try {
      const ext = naklFile.name.split(".").pop();
      const path = `nakladnoy/${crypto.randomUUID()}.${ext}`;
      const up = await supabase.storage.from("product-images").upload(path, naklFile);
      if (up.error) throw up.error;
      const url = supabase.storage.from("product-images").getPublicUrl(path).data.publicUrl;
      const { error } = await supabase.from("intake_sessions").update({ image_url: url } as any).eq("id", openSession.id);
      if (error) throw error;
      setNaklFile(null);
      toast.success(wt("Nakladnoy rasmi yuklandi"));
      await loadSession();
    } catch (e: any) {
      toast.error(we(e.message ?? wt("Rasm yuklashda xatolik")));
    } finally { setNaklBusy(false); }
  };

  /** Tugatish — rasm majburiy; sessiya yopiladi va skladga kirim qilinadi */
  const doFinishSession = async () => {
    if (!openSession) return;
    if (sessionItems.length === 0) { toast.error(we(wt("Avval mahsulot qo'shing"))); return; }
    setNaklBusy(true);
    try {
      await closeInvoice(openSession.id);
      await logAudit(supabase, {
        actor_id: user?.id, actor_name: currentUserName(user),
        action: "Nakladnoy yakunlandi", entity: "intake_session",
        details: `Nakladnoy ${intakeCode(openSession)} · ${sessionItems.length} mahsulot · ${fmt(itemsTotal(sessionItems as any))}`,
      });
      toast.success(wt("Nakladnoy yakunlandi — mahsulotlar skladga kirim qilindi"));
      // vaqtinchalik ma'lumotlarni tozalash
      setOpenSession(null); setSessionItems([]); setNaklFile(null);
      setImpProductId(""); setImpProductName(""); setImpQty(""); setImpPrice("");
      setImpPhone(""); setImpSource(""); setImpImage(null); setImpOrderId(""); setImpSupplier(""); setImpPayment("cash");
      setImportOpen(false);
      await loadSession();
      await load();
    } catch (e: any) { toast.error(we(e.message ?? wt("Xatolik"))); }
    finally { setNaklBusy(false); }
  };

  const openEditProduct = (p: any) => {
    epRequest.current = null;
    setEditProd(p);
    setEpName(p.name ?? ""); setEpUnit(p.unit ?? "dona");
    setEpPrice(String(p.last_price ?? "")); setEpMin(String(p.min_limit ?? ""));
    setEpPhone(p.phone ?? ""); setEpSource(p.source ?? "");
    setEpPriority(p.priority ?? "green"); setEpCurrency(p.currency ?? "UZS");
    setEpStock(String(p.stock_qty ?? 0)); setEpStockReason("");
    setEpCategory(p.category ?? "");
    setEpTechnical(Object.fromEntries(["metal_type", "thickness_mm", "width_mm", "length_mm", "weight_kg", "image_url"].map(key => [key, String(p[key] ?? "")])));
    setEditProdOpen(true);
  };
  const saveEditProduct = async () => {
    if (!editProd || epLock.current) return;
    const newStock = Number(epStock);
    if (epStock.trim() === "" || !Number.isFinite(newStock) || newStock < 0) {
      toast.error(we(wt("Yangi yakuniy qoldiqni (0 yoki undan katta) kiriting"))); return;
    }
    const newVals = {
      name: epName.trim(), unit: epUnit, last_price: Number(epPrice) || 0,
      min_limit: Number(epMin) || 0, phone: epPhone || null, source: epSource.trim() || null,
      priority: epPriority, currency: epCurrency,
      category: epCategory.trim() || null,
      ...Object.fromEntries(Object.entries(epTechnical).map(([key, value]) => [key, value.trim() === "" ? null : ["metal_type", "image_url"].includes(key) ? value.trim() : Number(value)])),
    };
    const args = { _product_id: editProd.id, _quantity: newStock, _expected_stock: Number(editProd.stock_qty ?? 0), _changes: newVals, _comment: epStockReason || null };
    const payload = JSON.stringify(args);
    if (!epRequest.current || epRequest.current.payload !== payload) epRequest.current = { key: crypto.randomUUID(), payload };
    epLock.current = true; setEpBusy(true);
    try {
      const { error } = await supabase.rpc("save_product_inventory", { ...args, _key: epRequest.current.key });
      if (error) throw error;
      toast.success(t.common.save);
      setEditProdOpen(false); setEditProd(null); await load();
    } catch (error) {
      toast.error(we((error as { message?: string }).message || wt("Saqlashda xatolik")));
    } finally { epLock.current = false; setEpBusy(false); }
  };


  const openEditMovement = (m: any) => {
    setEditMov(m);
    setEmQty(String(m.quantity ?? "")); setEmRecipient(m.recipient_name ?? "");
    setEmComment(m.comment ?? ""); setEmSource(m.source ?? "");
    setEditMovOpen(true);
  };
  const saveEditMovement = async () => {
    if (!editMov) return;
    const newQty = Number(emQty);
    if (!newQty || newQty <= 0) { toast.error(we(t.warehouse.fillFields)); return; }
    const oldQty = Number(editMov.quantity);
    const delta = newQty - oldQty;
    const diffs: string[] = [];
    if (oldQty !== newQty) diffs.push(`miqdor: ${oldQty} → ${newQty}`);
    if ((editMov.recipient_name ?? "") !== emRecipient) diffs.push(`qabul: ${editMov.recipient_name ?? "—"} → ${emRecipient || "—"}`);
    if ((editMov.comment ?? "") !== emComment) diffs.push(`izoh o'zgardi`);
    if ((editMov.source ?? "") !== emSource) diffs.push(`manba: ${editMov.source ?? "—"} → ${emSource || "—"}`);

    const { error } = await supabase.from("stock_movements").update({
      quantity: newQty, recipient_name: emRecipient || null,
      comment: emComment || null, source: emSource.trim() || null,
    }).eq("id", editMov.id);
    if (error) { toast.error(we(error.message)); return; }

    // Adjust product stock + order_parts for quantity delta (trigger only fires on insert)
    if (delta !== 0 && editMov.product_id) {
      const signed = editMov.direction === "in" ? delta : -delta;
      const prod = products.find(p => p.id === editMov.product_id);
      const newStock = Number(prod?.stock_qty ?? 0) + signed;
      await supabase.from("products").update({ stock_qty: newStock }).eq("id", editMov.product_id);
      if (editMov.direction === "out" && editMov.order_id) {
        const { data: parts } = await supabase.from("order_parts").select("id, actual_qty")
          .eq("order_id", editMov.order_id).eq("product_id", editMov.product_id).limit(1);
        if (parts && parts[0]) {
          await supabase.from("order_parts").update({ actual_qty: Number(parts[0].actual_qty) + delta }).eq("id", parts[0].id);
        }
      }
    }

    await logAudit(supabase, {
      actor_id: user?.id, actor_name: currentUserName(user),
      action: editMov.direction === "in" ? "Kirim tahrirlandi" : "Chiqim tahrirlandi",
      entity: "stock_movement", order_id: editMov.order_id ?? null,
      details: diffs.length ? diffs.join("; ") : "o'zgarish yo'q",
    });
    toast.success(t.common.save);
    setEditMovOpen(false); setEditMov(null); load();
  };

  const confirmDeleteProduct = async () => {
    if (!delTarget) return;
    if (!ensureOnline((m) => toast.error(we(m)))) return;
    setDelBusy(true);
    const { data, error } = await supabase.rpc("archive_or_delete_warehouse_products", { _ids: delTarget.ids, _expected_qty: delTarget.qty });
    setDelBusy(false);
    if (error) { toast.error(we(error.message)); return; }
    toast.success((data as { archived?: boolean })?.archived ? "Товар перенесён в архив" : wt("Mahsulot o'chirildi"));
    if (delTarget.ids.includes(selectedProduct?.id)) setSelectedProduct(null);
    setProducts((prev) => prev.filter((p: any) => !delTarget.ids.includes(p.id)));
    setDelTarget(null);
    await load();
  };


  const deleteMovement = async (m: any) => {
    setDelMovement(m);
  };

  const confirmDeleteMovement = async () => {
    if (!delMovement || delBusy || !ensureOnline((m) => toast.error(we(m)))) return;
    setDelBusy(true);
    const { error } = await supabase.rpc("delete_warehouse_record", { _entity: "movement", _ids: [delMovement.id], _expected_qty: Number(delMovement.quantity) });
    setDelBusy(false);
    if (error) { toast.error(we(error.message)); return; }
    toast.success("Операция удалена или безопасно отменена");
    setDelMovement(null);
    setHistoryReload((v) => v + 1);
    await load();
  };

  const productMovements = useMemo(
    () => selectedProduct ? movements.filter(m => m.product_id === selectedProduct.id) : [],
    [movements, selectedProduct]
  );

  const productStats = useMemo(() => {
    const ins = productMovements.filter(m => m.direction === "in");
    const outs = productMovements.filter(m => m.direction === "out");
    const sum = (arr: any[]) => arr.reduce((a, b) => a + Number(b.quantity || 0), 0);
    return {
      totalIn: sum(ins),
      totalOut: sum(outs),
      lastIn: ins[0]?.created_at ?? null,
      lastOut: outs[0]?.created_at ?? null,
    };
  }, [productMovements]);


  const uniq = (arr: any[]) => Array.from(new Set(arr.map(x => (x ?? "").toString().trim()).filter(Boolean)));
  const productNameOptions = useMemo(() => uniq(products.map(p => p.name)), [products]);
  const supplierOptions = useMemo(
    () => uniq([...movements.filter(m => m.direction === "in").map(m => m.recipient_name)]),
    [movements]
  );
  const phoneOptions = useMemo(
    () => uniq([...movements.map(m => m.phone), ...products.map(p => p.phone)]),
    [movements, products]
  );
  const sourceOptions = useMemo(
    () => uniq([...movements.map(m => m.source), ...products.map(p => p.source)]),
    [movements, products]
  );
  const recipientOptions = useMemo(
    () => uniq(movements.filter(m => m.direction === "out").map(m => m.recipient_name)),
    [movements]
  );

  const fmtDateTime = (s: string) => fmtDateTime24(s);
  // Grouped products by name (for stat cards + reorder list)
  const productGroups = useMemo(() => {
    const map = new Map<string, any[]>();
    products.forEach(p => {
      const k = productTypeKey(p);
      const arr = map.get(k) ?? [];
      arr.push(p);
      map.set(k, arr);
    });
    return Array.from(map.values()).map(batches => {
      const totalQty = batches.reduce((s, b) => s + Number(b.stock_qty || 0), 0);
      const minLim = batches.reduce((s, b) => s + Number(b.min_limit || 0), 0);
      return { batches, totalQty, minLim, status: getStockStatus(totalQty, minLim), first: batches[0] };
    });
  }, [products]);
  const archivedGroups = useMemo(() => {
    const map = new Map<string, any[]>();
    archivedProducts.forEach(p => map.set(productTypeKey(p), [...(map.get(productTypeKey(p)) ?? []), p]));
    return Array.from(map.values()).map(batches => {
      const totalQty = batches.reduce((sum, p) => sum + Number(p.stock_qty || 0), 0);
      const minLim = batches.reduce((sum, p) => sum + Number(p.min_limit || 0), 0);
      return { batches, totalQty, minLim, status: getStockStatus(totalQty, minLim), first: batches[0] };
    });
  }, [archivedProducts]);
  const stockCounts = useMemo(() => ({
    green: productGroups.filter(g => g.status === "green").length,
    yellow: productGroups.filter(g => g.status === "yellow").length,
    red: productGroups.filter(g => g.status === "red").length,
  }), [productGroups]);
  const lowStock = productGroups.filter(g => g.status !== "green");

  const filteredMovements = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    const byLoc = locFilter === "all" ? movements : movements.filter((m: any) => (m.location ?? "") === locFilter);
    if (!q) return byLoc;
    return byLoc.filter((m: any) => {
      const hay = [
        m.product?.name,
        m.order?.product_name,
        m.comment,
        m.recipient_name,
        m.source,
      ].filter(Boolean).join(" ");
      return matchesAcrossScripts(hay, q);
    });
  }, [movements, historySearch, locFilter]);

  return (
    <div className="space-y-6">
      {/* Autocomplete datalists */}
      <datalist id="dl-product-names">{productNameOptions.map(v => <option key={v} value={v} />)}</datalist>
      <datalist id="dl-suppliers">{supplierOptions.map(v => <option key={v} value={v} />)}</datalist>
      <datalist id="dl-phones">{phoneOptions.map(v => <option key={v} value={v} />)}</datalist>
      <datalist id="dl-sources">{sourceOptions.map(v => <option key={v} value={v} />)}</datalist>
      <datalist id="dl-recipients">{recipientOptions.map(v => <option key={v} value={v} />)}</datalist>
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{wt(t.warehouse.title)}</h1>
          <p className="text-sm text-muted-foreground">{wt(t.warehouse.subtitle)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <WarehouseQuickActions products={products} onUpdated={load} />
          <Button variant="outline" className="min-h-11" asChild>
            <Link to="/warehouse/report"><ClipboardList className="h-4 w-4 mr-2" />{wt("Hisobot (atshot)")}</Link>
          </Button>
          {canManage && (
            <Button className="min-h-11 bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm" onClick={() => { setImpLocation("Sklad"); setImpVariant("sklad"); setChooseIn(true); }}>
              <ArrowDownToLine className="h-4 w-4 mr-2" />{wt("Kirim qilish")}</Button>
          )}
          {canOut && (
            <Button className="min-h-11 bg-red-600 hover:bg-red-700 text-white shadow-sm" onClick={() => setChooseOut(true)}>
              <ArrowUpFromLine className="h-4 w-4 mr-2" />{wt("Chiqim qilish")}</Button>
          )}
        </div>

        {/* KIRIM chooser modal — to'g'ridan-to'g'ri "Kirim varianti — Sklad" */}
        <Dialog open={chooseIn} onOpenChange={(o) => { setChooseIn(o); if (o) { setImpLocation("Sklad"); setImpVariant("sklad"); } }}>
          <DialogContent className="max-w-3xl">
            <DialogHeader>
              <DialogTitle className="text-2xl">{wt("Kirim varianti — Sklad")}</DialogTitle>
            </DialogHeader>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              <button
                onClick={() => { setChooseIn(false); setAddOpen(true); }}
                className="group text-left rounded-2xl border-2 border-emerald-500/30 bg-gradient-to-br from-emerald-500/10 to-emerald-500/5 p-5 hover:border-emerald-500 hover:shadow-lg hover:-translate-y-0.5 transition-all min-h-[180px] flex flex-col gap-3"
              >
                <div className="h-12 w-12 rounded-xl bg-emerald-500/20 text-emerald-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                  <Plus className="h-7 w-7" />
                </div>
                <div className="text-lg font-bold">{wt("Yangi mahsulot kirim qilish")}</div>
                <div className="text-sm text-muted-foreground">{wt("Katalogda yo'q yangi mahsulot yaratish va kirimga qo'shish")}</div>
              </button>
              <button
                onClick={() => { setImpLocation("Sklad"); setImpVariant("sklad"); setChooseIn(false); setImportOpen(true); }}
                className="group text-left rounded-2xl border-2 border-sky-500/30 bg-gradient-to-br from-sky-500/10 to-sky-500/5 p-5 hover:border-sky-500 hover:shadow-lg hover:-translate-y-0.5 transition-all min-h-[180px] flex flex-col gap-3"
              >
                <div className="h-12 w-12 rounded-xl bg-sky-500/20 text-sky-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                  <ArrowDownToLine className="h-7 w-7" />
                </div>
                <div className="text-lg font-bold">{wt("Kirim qilish")}</div>
                <div className="text-sm text-muted-foreground">{wt("Mavjud mahsulotlarga yangi partiya qo'shish — bitta nakladnoyga bir nechta mahsulot")}</div>
              </button>
              <button
                onClick={() => { setImpLocation("Zavod51"); setImpVariant("351"); setChooseIn(false); setImportOpen(true); }}
                className="group text-left rounded-2xl border-2 border-violet-500/30 bg-gradient-to-br from-violet-500/10 to-violet-500/5 p-5 hover:border-violet-500 hover:shadow-lg hover:-translate-y-0.5 transition-all min-h-[180px] flex flex-col gap-3"
              >
                <div className="h-12 w-12 rounded-xl bg-violet-500/20 text-violet-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                  <Factory className="h-7 w-7" />
                </div>
                <div className="text-lg font-bold">{wt("3-51 ga kirim qilish")}</div>
                <div className="text-sm text-muted-foreground">{wt("3-51 uchun alohida kirim — hisob va tarix alohida yuritiladi")}</div>
              </button>
            </div>
          </DialogContent>
        </Dialog>

        {/* CHIQIM chooser modal */}
        <Dialog open={chooseOut} onOpenChange={setChooseOut}>
          <DialogContent className="max-w-3xl">
            <DialogHeader>
              <DialogTitle className="text-2xl">{wt("Chiqim varianti")}</DialogTitle>
            </DialogHeader>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <button
                onClick={() => { setChooseOut(false); setReleaseOpen(true); }}
                className="group text-left rounded-2xl border-2 border-red-500/30 bg-gradient-to-br from-red-500/10 to-red-500/5 p-6 hover:border-red-500 hover:shadow-lg hover:-translate-y-0.5 transition-all min-h-[200px] flex flex-col gap-3"
              >
                <div className="h-14 w-14 rounded-xl bg-red-500/20 text-red-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                  <ClipboardList className="h-8 w-8" />
                </div>
                <div className="text-xl font-bold">{wt("Zakaz uchun chiqim")}</div>
                <div className="text-sm text-muted-foreground">{wt("Aniq zakaz uchun mahsulot berish")}</div>
              </button>
              <button
                onClick={() => { setChooseOut(false); setOtherOpen(true); }}
                className="group text-left rounded-2xl border-2 border-orange-500/30 bg-gradient-to-br from-orange-500/10 to-orange-500/5 p-6 hover:border-orange-500 hover:shadow-lg hover:-translate-y-0.5 transition-all min-h-[200px] flex flex-col gap-3"
              >
                <div className="h-14 w-14 rounded-xl bg-orange-500/20 text-orange-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                  <PackageMinus className="h-8 w-8" />
                </div>
                <div className="text-xl font-bold">{wt("Boshqa chiqim")}</div>
                <div className="text-sm text-muted-foreground">{wt("Zavod ehtiyoji yoki boshqa maqsad uchun")}</div>
              </button>
            </div>
          </DialogContent>
        </Dialog>

        {/* BUYURTMA chooser modal */}

        <div className="hidden">
          {canManage && (
            <>
              <Dialog open={addOpen} onOpenChange={setAddOpen}>
                <DialogTrigger asChild><Button variant="outline"><Plus className="h-4 w-4 mr-2" />{wt(t.warehouse.addProduct)}</Button></DialogTrigger>
                <DialogContent>
                  <DialogHeader><DialogTitle>{wt(t.warehouse.addProduct)}</DialogTitle></DialogHeader>
                  <div className="space-y-3">
                    <div><Label>{wt(t.warehouse.productName)} *</Label><Input list="dl-product-names" value={newName} onChange={e => setNewName(e.target.value)} /></div>
                    <div><Label>{wt("Zavod shtrix kodi (ixtiyoriy)")}</Label><BarcodeScanField id="new-factory-code" value={newFactoryCode} onChange={setNewFactoryCode} placeholder={wt("Zavod shtrix kodi (ixtiyoriy)")} /></div>
                    {isMetalProduct && (
                      <div className="rounded-md border p-3 space-y-3">
                        <div className="text-sm font-medium">{wt("Metall o'lchamlari")}<span className="text-muted-foreground font-normal">{wt("(majburiy emas)")}</span></div>
                        <div><Label>{wt("Metall turi")}</Label>
                          <Input list="dl-metal-types" value={newMetalType} onChange={e => setNewMetalType(e.target.value)} placeholder={wt("Nerj")} />
                          <datalist id="dl-metal-types">{metalTypes.map(m => <option key={m} value={m} />)}</datalist>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div><Label>{wt("Qalinligi S (mm)")}</Label><Input inputMode="decimal" value={newThick} onChange={e => setNewThick(e.target.value.replace(/[^0-9.,]/g, ""))} placeholder="1.8" /></div>
                          <div><Label>{wt("Eni (mm)")}</Label><Input inputMode="decimal" value={newWidth} onChange={e => setNewWidth(e.target.value.replace(/[^0-9.,]/g, ""))} placeholder="1500" /></div>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div><Label>{wt("Bo'yi (mm)")}</Label><Input inputMode="decimal" value={newLength} onChange={e => setNewLength(e.target.value.replace(/[^0-9.,]/g, ""))} placeholder="6000" /></div>
                          <div><Label>{wt("1 dona og'irligi (kg)")}</Label><Input inputMode="decimal" value={newWeightKg} onChange={e => setNewWeightKg(e.target.value.replace(/[^0-9.,]/g, ""))} placeholder="282.6" /></div>
                        </div>
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-3">
                      <div><Label>{wt(t.warehouse.qty)} *</Label><NumberInput min={0} step="any" value={newQty} onChange={e => setNewQty(e.target.value.replace(/[^0-9.]/g, ""))} placeholder="0" /></div>
                      <div><Label>{wt(t.warehouse.unit)} *</Label>
                        <Select value={newUnit} onValueChange={setNewUnit}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>{UNITS.map(u => <SelectItem key={u} value={u}>{wt(u)}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div><Label>{wt(t.warehouse.minLimitField)}</Label><NumberInput min={0} value={newMin} onChange={e => setNewMin(e.target.value)} placeholder={(t.warehouse as any).minLimitPh} /></div>
                      <div><Label>{wt(t.warehouse.price)}</Label><NumberInput min={0} value={newPrice} onChange={e => setNewPrice(e.target.value)} placeholder="0" /></div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div><Label>{wt("Muhimlik")}</Label>
                        <Select value={newPriority} onValueChange={setNewPriority}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>{PRIORITY_OPTIONS.map(p => <SelectItem key={p.value} value={p.value}><span className="inline-flex items-center gap-2"><span className={`inline-block h-2.5 w-2.5 rounded-full ${p.color}`} />{wt(p.label)}</span></SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                      <div><Label>{wt("Valyuta")}</Label>
                        <Select value={newCurrency} onValueChange={setNewCurrency}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>{CURRENCIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div><Label>{wt(t.warehouse.phone)}</Label><Input list="dl-phones" value={newPhone} onChange={e => setNewPhone(e.target.value)} placeholder="+998..." /></div>
                    <div><Label>{(t.warehouse as any).source}</Label><Input list="dl-sources" value={newSource} onChange={e => setNewSource(e.target.value)} placeholder={(t.warehouse as any).sourcePh} /></div>
                    <div><Label>{(t.warehouse.cols as any).supplier}</Label>
                      <Select value={newSupplier} onValueChange={setNewSupplier}>
                        <SelectTrigger><SelectValue placeholder={wt("Tanlang")} /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Davronxo'ja">Davronxo'ja</SelectItem>
                          <SelectItem value="Sanjar">Sanjar</SelectItem>
                          <SelectItem value="Shovkat">Shovkat</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div><Label>{wt(t.warehouse.image)}</Label><Input type="file" accept="image/*" onChange={e => setNewImage(e.target.files?.[0] ?? null)} /></div>
                    <Button className="w-full" onClick={addProduct}>{wt(t.common.save)}</Button>
                  </div>
                </DialogContent>
              </Dialog>
            </>
          )}
          {canOut && (
            <>
              <Button variant="outline" onClick={() => setOtherOpen(true)}><PackageMinus className="h-4 w-4 mr-2" />{wt(t.warehouse.otherOut)}</Button>
              <EmployeeIssueDialog open={otherOpen} onOpenChange={setOtherOpen} products={products} orders={orders} mode="other" onSaved={load} />
              <EmployeeIssueDialog open={releaseOpen} onOpenChange={setReleaseOpen} products={products} orders={orders} mode="order" onSaved={load} />
            </>
          )}
          {canImport && (
            <Dialog open={importOpen} onOpenChange={(o) => {
              setImportOpen(o);
              setImpProductId(""); setImpProductName(""); setImpQty(""); setImpUnit("dona"); setImpPrice("");
              setImpPhone(""); setImpSource(""); setImpImage(null); setImpOrderId("");
              setNaklFile(null);
              // Ochiq Nakladnoy saqlanib qoladi — barcha kirimlar unga yig'iladi
              loadSession();
            }}>

              <DialogTrigger asChild><Button variant="secondary"><ArrowUpCircle className="h-4 w-4 mr-2" />{wt(t.supply.receive)}</Button></DialogTrigger>
              <DialogContent className="max-w-lg max-h-[90vh] flex flex-col p-0 gap-0">
                <DialogHeader className="px-6 pt-6 pb-3 border-b shrink-0">
                  <DialogTitle>{impVariant === "351" ? wt("3-51 ga kirim qilish") : t.supply.receiveTitle}</DialogTitle>
                  <DialogDescription>{wt("Joylashuv:")}<b>{impVariant === "351" ? "3-51 (Zavod51)" : wt("Sklad")}</b>{wt(" — поступление учитывается в этом месте")}</DialogDescription>
                </DialogHeader>
                <div className="space-y-3 overflow-y-auto px-6 py-4 flex-1">
                  <CatalogScanner products={products} module="Kirim" action="in" onSelect={p => { if (!products.some(x => x.id===p.id)) setProducts(prev => [...prev,p]); const qty=scannedQuantity(p.unit,p.id===impProductId,Number(impQty)); setImpProductId(p.id); setImpProductName(p.name); setImpUnit(p.unit || "dona"); setImpPrice(String(p.last_price ?? 0)); if(qty!==null) setImpQty(String(qty)); else if(p.id!==impProductId) setImpQty(""); }} />
                  <div>
                    <Label>{wt("Qaysi zakaz uchun olib kelindi")}<span className="text-muted-foreground text-xs">{wt("(ixtiyoriy)")}</span></Label>
                    <SearchableSelect
                      value={impOrderId}
                      onChange={setImpOrderId}
                      placeholder={wt("Tanlanmasa — umumiy ombor kirimi")}
                      options={[
                        { value: "", label: wt("Без заказа (общее)") },
                        ...orders.map((o: any) => ({ value: o.id, label: `${o.order_number} — ${o.product_name}${o.client?.name ? ` (${o.client.name})` : ""}` })),
                      ]}
                    />
                  </div>
                  <div><Label>{wt(t.supply.productName || t.warehouse.productName)} *</Label>
                    <Popover open={impPickerOpen} onOpenChange={setImpPickerOpen}>
                      <PopoverTrigger asChild>
                        <Button variant="outline" role="combobox" className="w-full justify-between font-normal">
                          <span className={cn("truncate", !impProductName && "text-muted-foreground")}>
                            {impProductName || t.warehouse.productName}
                          </span>
                          <ChevronsUpDown className="h-4 w-4 opacity-50" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                        <Command filter={(value, query) => matchesProductText(value,query) ? 1 : 0}>
                          <CommandInput
                            placeholder={(t.warehouse as any).search || wt("Qidirish...")}
                            value={impProductName}
                            onValueChange={(v) => { setImpProductName(v); setImpProductId(""); }}
                          />
                          <CommandList>
                            <CommandEmpty>
                              <button type="button" className="w-full text-left px-2 py-1.5 text-sm hover:bg-accent rounded" onClick={() => setImpPickerOpen(false)}>{wt("+ Yangi mahsulot qo'shish:")}<b>{impProductName || "..."}</b>
                              </button>
                            </CommandEmpty>
                            <CommandGroup>
                              {products.map((p) => (
                                <CommandItem key={p.id} value={productSearchText(p)} onSelect={() => {
                                  setImpProductId(p.id); setImpProductName(p.name);
                                  if (p.unit) setImpUnit(p.unit);
                                  if (p.last_price && !impPrice) setImpPrice(String(p.last_price));
                                  setImpPickerOpen(false);
                                }}>
                                  <Check className={cn("mr-2 h-4 w-4", impProductId === p.id ? "opacity-100" : "opacity-0")} />
                                  <span className="flex-1">{p.name}</span>
                                  <span className="text-xs text-muted-foreground ml-2">{p.stock_qty} {wt(p.unit)}</span>
                                </CommandItem>
                              ))}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>
                    {impProductId && <p className="text-xs text-status-green mt-1">{wt("✓ Существующий товар — количество будет добавлено")}</p>}
                    {impProductId && <div className="mt-1"><BarcodeChip product={products.find((x: any) => x.id === impProductId)} /></div>}
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="col-span-2"><Label>{wt(t.supply.qty)} *</Label><NumberInput min={0.001} step={0.001} value={impQty} onChange={e => setImpQty(e.target.value)} placeholder={(impUnit || "").toLowerCase() === "tonna" ? "0.5 / 1.25 / 6.940" : (t.warehouse as any).qtyPh} /></div>
                    <div><Label>{wt(t.warehouse.unit)}</Label>
                      <Select value={impUnit} onValueChange={setImpUnit}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>{Array.from(new Set<string>([...UNITS, ...products.map((p: any) => String(p.unit || "").trim()), impUnit].filter(Boolean))).map(u => <SelectItem key={u} value={u}>{wt(u)}</SelectItem>)}</SelectContent>
                      </Select>
                      {impProductId && (() => {
                        const pr: any = products.find((x: any) => x.id === impProductId);
                        if (!pr || (pr.unit || "").toLowerCase() === (impUnit || "").toLowerCase()) return null;
                        const c = convertQty(Number(impQty) || 0, impUnit, pr.unit, Number(pr.weight_kg) || 0);
                        return <p className="text-[11px] text-muted-foreground mt-1">{c !== null ? ("= " + (fmt(c)) + " " + (wt(pr.unit)) + " " + wt("(qoldiqqa)") + "") : (wt("Alohida \"") + (impUnit) + wt("\" pozitsiya"))}</p>;
                      })()}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-3 items-end">
                    <div className="col-span-2">
                      <Label>{wt("Tonna")}<span className="text-muted-foreground text-xs">{wt("(ixtiyoriy)")}</span></Label>
                      <NumberInput
                        min={0} step={0.001}
                        value={impTons}
                        onChange={e => { setImpTonsManual(true); setImpTons(e.target.value); }}
                        placeholder="0.000"
                      />
                    </div>
                    {impTonsManual && (
                      <Button variant="ghost" size="sm" onClick={() => { setImpTonsManual(false); }}>{wt("Avtomatik")}</Button>
                    )}
                  </div>
                  {impKg > 0 && (
                    <div className="text-sm bg-muted/40 border rounded p-2 flex justify-between">
                      <span className="text-muted-foreground">{wt("Og'irlik:")}</span>
                      <span className="font-mono font-semibold">{fmt(impKg)}{wt(" кг = ")}{(impKg / 1000).toFixed(4)}{wt(" т")}</span>
                    </div>
                  )}
                  <div className="grid grid-cols-3 gap-3">
                    <div className="col-span-2"><Label>1 {wt(impUnit || "dona")}{wt(" — цена")}</Label><NumberInput min={0} step={0.001} value={impPrice} onChange={e => setImpPrice(e.target.value)} placeholder={`${wt("Цена за единицу")} (${wt(impUnit || "dona")})`} /></div>
                    <div><Label>{wt("Valyuta")}</Label>
                      <Select value={impCurrency} onValueChange={setImpCurrency}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>{CURRENCIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div><Label>{wt("To'lov turi")}</Label>
                    <Select value={impPayment} onValueChange={(v) => {
                      setImpPayment(v as IntakePaymentType);
                      if (openSession) updateSessionPayment(openSession.id, { payment_type: v as IntakePaymentType }).then(loadSession).catch((e) => toast.error(we(e.message)));
                    }}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{INTAKE_PAYMENT_TYPES.map(p => <SelectItem key={p.value} value={p.value}>{wt(p.label)}</SelectItem>)}</SelectContent>
                    </Select>
                    <p className="text-[11px] text-muted-foreground mt-1">{wt("Butun Nakladnoyga qo'llanadi")}{impPayment === "debt" ? " · yakunlangach Kassa → Qarz bo'limiga yoziladi, kassadan pul yechilmaydi" : ""}</p>
                  </div>
                  <div>
                    <Label>{wt("Zavod / joylashuv")}</Label>
                    <div className="mt-1 rounded-md border bg-muted/40 px-3 py-2 text-sm font-medium">
                      {impVariant === "351" ? "3-51 (Zavod51)" : wt("Sklad")}
                    </div>
                  </div>
                  {Number(impQty) > 0 && Number(impPrice) > 0 && (
                    <div className="text-sm bg-primary/5 border border-primary/20 rounded p-2 space-y-1">
                      <div className="text-xs text-muted-foreground font-mono">
                        {fmt(Number(impQty))} {wt(impUnit || "dona")} × {fmt(Number(impPrice))} {impCurrency} / 1 {wt(impUnit || "dona")}
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">{wt(t.supply.totalValue)}:</span>
                        <span className="font-mono font-bold text-primary">{fmt(Number(impQty) * Number(impPrice))} {impCurrency}</span>
                      </div>
                    </div>
                  )}
                  <div><Label>{(t.warehouse as any).source}</Label><Input list="dl-sources" value={wt(impSource)} onChange={e => setImpSource(e.target.value)} placeholder={(t.warehouse as any).sourcePh} /></div>
                  <div>
                    <Label>{wt(t.supply.bringer)}</Label>
                    <Select value={impSupplier} onValueChange={setImpSupplier}>
                      <SelectTrigger>
                        <SelectValue placeholder={wt("Tanlang")} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Davronxo'ja">Davronxo'ja</SelectItem>
                        <SelectItem value="Sanjar">Sanjar</SelectItem>
                          <SelectItem value="Shovkat">Shovkat</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div><Label>{wt(t.supply.phone)}</Label><Input list="dl-phones" value={impPhone} onChange={e => setImpPhone(e.target.value)} placeholder={wt(t.supply.phonePh)} /></div>


                  {openSession && sessionItems.length > 0 && (
                    <div className="rounded-lg border border-status-yellow/40 bg-status-yellow/5 p-3 space-y-3">
                      <div className="text-sm font-semibold">{wt("Ochiq Nakladnoy")}<span className="font-mono">{intakeCode(openSession)}</span>
                      </div>
                      <div className="text-xs text-muted-foreground">{wt("Boshlangan:")}{fmtDateTime24(openSession.started_at)} · {sessionItems.length}{wt(" товаров · Итого:")}{fmt(itemsTotal(sessionItems as any))}
                        {openSession.supplier ? ` · ${wt("brought")} ${openSession.supplier}` : ""}
                      </div>
                      <div className="max-h-40 overflow-y-auto rounded border bg-background divide-y">
                        {sessionItems.length === 0 && <div className="p-2 text-xs text-muted-foreground text-center">{wt("Mahsulot qo'shing")}</div>}
                        {sessionItems.map((i, idx) => (
                          <div key={i.id} className="flex items-center gap-2 px-2 py-1.5 text-sm">
                            <span className="text-muted-foreground text-xs w-4">{idx + 1}</span>
                            <span className="flex-1 truncate">{i.product_name}</span>
                            <span className="font-mono text-xs whitespace-nowrap">{fmt(Number(i.quantity))} {wt(i.unit)} × {fmt(Number(i.unit_price))} = {fmt(Number(i.quantity) * Number(i.unit_price))} {i.currency}</span>
                            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEditItem(i)}><Pencil className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => removeSessionItem(i.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                          </div>
                        ))}
                      </div>
                      <p className="text-xs text-muted-foreground">{wt("Barcha kirimlar shu Nakladnoyga yig'iladi. Rasm yuklash va yakunlash — \"Nakladnoy\" bo'limida.")}</p>
                    </div>
                  )}
                </div>
                <div className="px-6 py-4 border-t bg-background shrink-0 flex flex-col sm:flex-row gap-2">
                  <Button className="flex-1" onClick={doImport}>{wt("Kirimni saqlash")}</Button>
                  <Button variant="outline" className="flex-1" onClick={resetImportForm}>
                    <Plus className="h-4 w-4 mr-2" />{wt("Yana mahsulot qo'shish")}</Button>
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      {/* Stock status stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {(["green", "yellow", "red"] as StockStatus[]).map(s => {
          const meta = stockStatusMeta[s];
          const count = stockCounts[s];
          const active = stockFilter === s;
          return (
            <button
              type="button"
              key={s}
              onClick={() => setStockFilter(active ? "all" : s)}
              className={`text-left rounded-lg border p-4 transition-all hover:shadow-md ${meta.border} ${meta.bg} ${active ? "ring-2 ring-offset-1 " + meta.ring : ""}`}
            >
              <div className="flex items-center gap-2">
                <span className={`inline-block h-3 w-3 rounded-full ${meta.dot}`} />
                <div className="text-sm font-medium text-foreground">
                  {s === "green" ? wt("Yetarli mahsulotlar") : s === "yellow" ? wt("Kam qolgan mahsulotlar") : wt("Tugagan mahsulotlar")}
                </div>
              </div>
              <div className={`text-3xl font-bold font-mono mt-2 ${meta.text}`}>{count}</div>
              <div className="text-xs text-muted-foreground mt-1">{active ? wt("Filtr yoqilgan — bosib olib tashlang") : wt("Kartani bosing — filtr")}</div>
            </button>
          );
        })}
      </div>

      {openSession && sessionItems.length > 0 && (
        <Card className="border-status-yellow/40 bg-status-yellow/5">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <ArrowDownToLine className="h-4 w-4 text-status-yellow" />{wt("Ochiq kirim — Nakladnoy")}<span className="font-mono">{intakeCode(openSession)}</span>
                </CardTitle>
                <CardDescription>{wt("Boshlangan:")}{fmtDateTime24(openSession.started_at)} · {sessionItems.length}{wt(" товаров · Итого:")}{fmt(itemsTotal(sessionItems as any))}
                  {openSession.supplier ? ` · ${wt("brought")} ${openSession.supplier}` : ""}
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" asChild><Link to="/invoices">{wt("Nakladnoy bo'limi")}</Link></Button>
                <Button size="sm" onClick={() => { setImpLocation("Sklad"); setImpVariant("sklad"); setImportOpen(true); }}>{wt("Nakladnoyni tugatish")}</Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto max-h-[40vh] overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>№</TableHead>
                    <TableHead>{wt("Mahsulot")}</TableHead>
                    <TableHead className="text-right">{wt("Miqdor")}</TableHead>
                    <TableHead className="text-right">{wt("1 birlik narxi")}</TableHead>
                    <TableHead>{wt("Valyuta")}</TableHead>
                    <TableHead className="text-right">{wt("Jami")}</TableHead>
                    <TableHead>{wt("Vaqt")}</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sessionItems.length === 0 && (
                    <TableRow><TableCell colSpan={8} className="text-center py-6 text-muted-foreground">{wt("Mahsulot qo'shing — \"Mahsulot kirimi\"")}</TableCell></TableRow>
                  )}
                  {sessionItems.map((i, idx) => (
                    <TableRow key={i.id}>
                      <TableCell className="text-muted-foreground">{idx + 1}</TableCell>
                      <TableCell className="font-medium">{i.product_name}</TableCell>
                      <TableCell className="text-right font-mono">{fmt(Number(i.quantity))} {wt(i.unit)}</TableCell>
                      <TableCell className="text-right font-mono">{fmt(Number(i.unit_price))}</TableCell>
                      <TableCell>{i.currency}</TableCell>
                      <TableCell className="text-right font-mono font-semibold">{fmt(Number(i.quantity) * Number(i.unit_price))}</TableCell>
                      <TableCell className="text-sm whitespace-nowrap">{fmtDateTime24(i.created_at)}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" onClick={() => openEditItem(i)}><Pencil className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" onClick={() => removeSessionItem(i.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Nakladnoy mahsulotini tahrirlash (yakunlashdan oldin) */}
      <Dialog open={!!editItem} onOpenChange={(o) => { if (!o) setEditItem(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{wt("Mahsulotni tahrirlash")}</DialogTitle>
            <DialogDescription>{editItem?.product_name}{wt(" — количество и цену можно изменить до завершения накладной")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div><Label>{wt("Miqdor (")}{wt(editItem?.unit)}) *</Label><NumberInput min={0.001} step="any" value={eiQty} onChange={e => setEiQty(e.target.value)} /></div>
            <div><Label>1 {wt(editItem?.unit)}{wt(" — цена (")}{editItem?.currency}) *</Label><NumberInput min={0} step="any" value={eiPrice} onChange={e => setEiPrice(e.target.value)} /></div>
            {Number(eiQty) > 0 && (
              <div className="text-sm bg-muted/40 border rounded p-2 flex justify-between">
                <span className="text-muted-foreground">{wt("Jami:")}</span>
                <span className="font-mono font-semibold">{fmt(Number(eiQty) * (Number(eiPrice) || 0))} {editItem?.currency}</span>
              </div>
            )}
            <Button className="w-full" disabled={eiBusy} onClick={saveEditItem}>{eiBusy ? wt("Saqlanmoqda...") : t.common.save}</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Tabs key={focusEntity === "stock_movement" ? "f" : "n"} defaultValue={focusEntity === "stock_movement" ? "history" : "stock"}>
        <TabsList>
          <TabsTrigger value="stock">{wt(t.warehouse.tabs.stock)}</TabsTrigger>
          <TabsTrigger value="history">{wt(t.warehouse.tabs.history)}</TabsTrigger>
          <TabsTrigger value="scans">{wt("Skaner tarixi")}</TabsTrigger>
          <TabsTrigger value="instruments">{wt("Instrumentlar")}</TabsTrigger>
          <TabsTrigger value="employees">{wt("Xodimlar")}</TabsTrigger>
          <TabsTrigger value="reorder">{wt("Qayta zakaz berish kerak (")}{lowStock.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="scans" className="mt-4">
          <ScanHistoryTab />
        </TabsContent>

        <TabsContent value="instruments" className="mt-4">
          <InstrumentsTab />
        </TabsContent>

        <TabsContent value="employees" className="mt-4">
          <EmployeesView />
        </TabsContent>

        <TabsContent value="reorder" className="mt-4">
          {lowStock.length === 0 ? (
            <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">{wt("Qayta zakaz talab qilayotgan mahsulot yo'q")}</CardContent></Card>
          ) : (
            <Card className="border-status-red/30 bg-status-red/5">
              <CardHeader className="py-3">
                <CardTitle className="text-sm flex items-center gap-2 text-status-red">
                  <AlertTriangle className="h-4 w-4" />{wt(t.supply.reorderTitle)} ({lowStock.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {lowStock.map(g => {
                    const meta = stockStatusMeta[g.status];
                    const need = Math.max(Number(g.minLim) - Number(g.totalQty), 1);
                    return (
                      <div
                        key={g.first.id}
                        className={`text-left rounded-xl border-2 bg-background p-3 space-y-2 ${meta.border}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-sm flex items-center gap-2 min-w-0">
                            <StockDot status={g.status} />
                            <span className="truncate">{g.first.name}</span>
                          </span>
                          <span className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${meta.bg} ${meta.border} ${meta.text}`}>
                            {wt(meta.label)}
                          </span>
                        </div>
                        <div className="grid grid-cols-4 gap-2 text-[11px]">
                          <div>
                            <div className="text-muted-foreground">{wt("Qoldiq")}</div>
                            <div className={`font-mono font-bold text-sm ${meta.text}`}>{fmt(g.totalQty)}</div>
                          </div>
                          <div>
                            <div className="text-muted-foreground">{wt("Min. limit")}</div>
                            <div className="font-mono font-semibold text-sm">{fmt(g.minLim)}</div>
                          </div>
                          <div>
                            <div className="text-muted-foreground">{wt("Kerak")}</div>
                            <div className="font-mono font-bold text-sm text-primary">{fmt(need)}</div>
                          </div>
                          <div>
                            <div className="text-muted-foreground">{wt("Birligi")}</div>
                            <div className="font-semibold text-sm">{g.first.unit || "dona"}</div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="stock" className="mt-4 space-y-3">

          <div className="flex flex-wrap items-center gap-2">
            <Button variant={showArchive ? "secondary" : "outline"} onClick={() => setShowArchive(v => !v)}>{showArchive ? "Активные товары" : `Архив (${archivedProducts.length})`}</Button>
            <Input value={search} onChange={e => setSearch(e.target.value)} placeholder={(t.warehouse as any).search} className="max-w-md" />
            <Input aria-label={wt("Mahsulot ID filtri")} value={idFilter} onChange={e => setIdFilter(e.target.value)} placeholder={wt("ID filtri (ixtiyoriy)")} className="max-w-xs" />
            <Button variant={mxikReviewOnly ? "secondary" : "outline"} onClick={() => setMxikReviewOnly(v => !v)}>{wt("MXIK tekshiruvi kerak (")}{products.filter(p => !p.mxik_code).length})</Button>
            <CatalogReview canEdit={hasRole(["admin"])} onUpdated={load} />
            <BulkBarcodeLabels products={products} />
            <StockBalanceCheck />
            <ProductTypeReview />
            <Select value={locFilter} onValueChange={setLocFilter}>
              <SelectTrigger className="w-[200px]"><SelectValue placeholder={wt("Joylashuv")} /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{wt("Barcha joylashuvlar")}</SelectItem>
                {Array.from(new Set([...["Oshxona", "Sklad", "Office", "Zavod"], ...locations.map(l => l.name)])).map((n) => (
                  <SelectItem key={n} value={n}>{wt(n)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Card><CardContent className="p-0">
            <div className="border rounded-md overflow-x-auto">
              <Table>
                <TableHeader><TableRow>
                  <TableHead className="w-12 text-right">№</TableHead>
                  <TableHead>{wt(t.warehouse.cols.product)}</TableHead>
                  <TableHead className="text-right">{wt(t.warehouse.cols.stock)}</TableHead>
                  <TableHead className="text-right">{wt("Partiyalar")}</TableHead>
                  <TableHead className="text-right">{wt(t.warehouse.price)}</TableHead>
                  <TableHead>{wt(t.warehouse.cols.state)}</TableHead>
                  {canManage && <TableHead className="w-24 text-right">{t.common.edit ?? wt("Amal")}</TableHead>}
                </TableRow></TableHeader>
                <TableBody>
                  {(() => {
                    const q = search.trim().toLowerCase();
                    let rows = (showArchive ? archivedGroups : productGroups)
                      .filter(g => stockFilter === "all" ? true : g.status === stockFilter)
                      .filter(g => locFilter === "all" || g.batches.some((p: any) => (prodLocations[p.id] ?? []).includes(locFilter)))
                      .filter(g => !idFilter.trim() || g.batches.some((p: any) => p.id.toLowerCase().includes(idFilter.trim().toLowerCase())))
                      .filter(g => !mxikReviewOnly || g.batches.some((p: any) => !p.mxik_code))
                      .filter(g => !q || g.batches.some((p: any) =>
                        matchesProduct(p,q) || matchesProductText([p.source,p.phone].filter(Boolean).join(" "),q)
                      ))
                      .map(g => {
                        const prices = g.batches.map((b: any) => Number(b.last_price || 0)).filter((n: number) => n > 0);
                        const minP = prices.length ? Math.min(...prices) : 0;
                        const maxP = prices.length ? Math.max(...prices) : 0;
                        return { ...g, minP, maxP };
                      });
                    if (rows.length === 0) return <TableRow><TableCell colSpan={canManage ? 7 : 6} className="text-center text-muted-foreground py-8">{q || stockFilter !== "all" || locFilter !== "all" ? (t.warehouse as any).noResults ?? wt("Natija topilmadi") : t.common.noRecords}</TableCell></TableRow>;
                    return rows.map((r, i) => {
                      const meta = stockStatusMeta[r.status];
                      return (
                        <TableRow key={r.first.name + i} className={`cursor-pointer hover:bg-muted/40 ${r.status !== "green" ? meta.bg : ""}`} onClick={() => r.batches.length === 1 ? setSelectedProduct(r.first) : setGroupModal({ name: r.first.name, batches: r.batches })}>
                          <TableCell className="text-right text-xs font-mono text-muted-foreground">{i + 1}</TableCell>
                          <TableCell className="font-medium">
                            <div className="flex items-center gap-2">
                              <StockDot status={r.status} />
                              <Package className="h-4 w-4 text-muted-foreground" />
                              <span>{r.first.name}</span>
                              {r.batches.length > 1 && <span className="text-[10px] font-mono bg-muted px-1.5 py-0.5 rounded">{r.batches.length}{wt(" партий")}</span>}
                            </div>
                          </TableCell>
                          <TableCell className={`text-right font-mono font-semibold ${meta.text}`}>
                            {r.totalQty} {wt(r.first.unit)}
                            {(() => {
                              const per = Number((r.first as any).weight_kg) || 0;
                              const kg = (r.first.unit ?? "").toLowerCase() === "kg"
                                ? Number(r.totalQty) || 0
                                : per > 0 ? per * (Number(r.totalQty) || 0) : 0;
                              if (kg <= 0) return null;
                              return (
                                <div className="text-[11px] font-normal text-muted-foreground">
                                  {fmt(kg)}{wt(" кг · ")}{(kg / 1000).toFixed(4)}{wt(" т")}</div>
                              );
                            })()}
                          </TableCell>
                          <TableCell className="text-right text-xs text-muted-foreground">{r.batches.length}</TableCell>
                          <TableCell className="text-right text-sm font-mono">{r.minP === r.maxP ? fmt(r.minP) : `${fmt(r.minP)}–${fmt(r.maxP)}`}</TableCell>
                          <TableCell>
                            <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-semibold ${meta.bg} ${meta.border} ${meta.text}`}>
                              <span className={`inline-block h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                              {showArchive ? "В архиве" : wt(meta.label)}
                            </span>
                          </TableCell>
                          {canManage && !showArchive && (
                            <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                              <div className="flex justify-end gap-1">
                                <Button size="sm" variant="ghost" aria-label={`Редактировать ${r.first.name}`} title={t.common.edit ?? wt("Tahrirlash")} onClick={() => openEditProduct(r.first)}>
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                                <Button size="sm" variant="ghost" aria-label={`Удалить ${r.first.name}`} title="Удалить" onClick={() => setDelTarget({ ids: r.batches.map((b: any) => b.id), name: r.first.name, qty: r.totalQty, unit: r.first.unit })}>
                                  <Trash2 className="h-3.5 w-3.5 text-status-red" />
                                </Button>

                              </div>
                            </TableCell>
                          )}
                        </TableRow>
                      );
                    });
                  })()}
                </TableBody>
              </Table>
            </div>
          </CardContent></Card>
          <p className="text-xs text-muted-foreground mt-2">{wt(t.warehouse.clickRow)}</p>
        </TabsContent>

        <TabsContent value="history" className="mt-4">
          <WarehouseHistory canManage={canManage} onEdit={openEditMovement} onDelete={deleteMovement} reloadKey={historyReload} />
        </TabsContent>
      </Tabs>

      {/* Group (multi-batch) Modal */}
      <Dialog open={!!groupModal} onOpenChange={(open) => !open && setGroupModal(null)}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          {groupModal && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2"><Package className="h-5 w-5" />{groupModal.name}</DialogTitle>
                <DialogDescription>{wt("Partiyalar ro'yxati — narx va sanasi bo'yicha")}</DialogDescription>
              </DialogHeader>
              <div className="border rounded-md overflow-x-auto mt-3">
                <Table>
                  <TableHeader><TableRow>
                    <TableHead className="w-12 text-right">№</TableHead>
                    <TableHead>{wt("Kelgan sana")}</TableHead>
                    <TableHead className="text-right">{wt("Qoldiq")}</TableHead>
                    <TableHead className="text-right">{wt("Narx")}</TableHead>
                    <TableHead>{wt("Manba")}</TableHead>
                  </TableRow></TableHeader>
                  <TableBody>
                    {groupModal.batches.map((b: any, i: number) => (
                      <TableRow key={b.id} className="cursor-pointer hover:bg-muted/40" onClick={() => { setSelectedProduct(b); setGroupModal(null); }}>
                        <TableCell className="text-right text-xs font-mono text-muted-foreground">{i + 1}</TableCell>
                        <TableCell className="text-xs whitespace-nowrap">{b.created_at ? fmtDate(b.created_at) : "—"}</TableCell>
                        <TableCell className="text-right font-mono">{b.stock_qty} {wt(b.unit)}</TableCell>
                        <TableCell className="text-right font-mono text-sm">{fmt(Number(b.last_price ?? 0))} {b.currency ?? "UZS"}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{b.source ?? "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <p className="text-xs text-muted-foreground mt-2">{wt("Partiya ustiga bosing — to'liq kartochka ochiladi.")}</p>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Product Detail Modal */}
      <Dialog open={!!selectedProduct} onOpenChange={(open) => !open && setSelectedProduct(null)}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          {selectedProduct && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2"><Package className="h-5 w-5" />{selectedProduct.name}</DialogTitle>
                <DialogDescription>{wt(t.warehouse.detailDesc)}</DialogDescription>
              </DialogHeader>

              <div className="grid sm:grid-cols-3 gap-4">
                <div className="sm:col-span-1">
                  <BarcodeLabel product={selectedProduct} />
                  {selectedProduct.image_url ? (
                    <img src={selectedProduct.image_url} alt={selectedProduct.name} className="w-full aspect-square object-cover rounded-md border" />
                  ) : (
                    <div className="w-full aspect-square rounded-md border bg-muted flex items-center justify-center">
                      <Package className="h-12 w-12 text-muted-foreground" />
                    </div>
                  )}
                </div>
                <div className="sm:col-span-2 grid grid-cols-2 gap-3">
                  <div className="border rounded-md p-3">
                    <div className="text-xs text-muted-foreground">{wt(t.warehouse.totalQty)}</div>
                    <div className="text-2xl font-bold font-mono mt-1">{selectedProduct.stock_qty} <span className="text-sm font-normal text-muted-foreground">{wt(selectedProduct.unit)}</span></div>
                  </div>
                  <div className="border rounded-md p-3">
                    <div className="text-xs text-muted-foreground">{wt(t.warehouse.minLimit)}</div>
                    <div className="text-2xl font-bold font-mono mt-1">{selectedProduct.min_limit} <span className="text-sm font-normal text-muted-foreground">{wt(selectedProduct.unit)}</span></div>
                  </div>
                  <div className="border rounded-md p-3">
                    <div className="text-xs text-muted-foreground">{wt(t.warehouse.price)}</div>
                    <div className="text-xl font-bold font-mono mt-1">{fmt(Number(selectedProduct.last_price ?? 0))} <span className="text-sm font-normal text-muted-foreground">{wt(t.common.sum)}</span></div>
                  </div>
                  <div className="border rounded-md p-3">
                    <div className="text-xs text-muted-foreground">{wt(t.warehouse.phone)}</div>
                    <div className="text-sm font-medium mt-1">{selectedProduct.phone ?? "—"}</div>
                  </div>
                  <div className="col-span-2">
                    {Number(selectedProduct.stock_qty) <= Number(selectedProduct.min_limit) ? (
                      <div className="flex items-center gap-2 text-status-red text-sm font-semibold border border-status-red/30 bg-status-red/5 rounded-md p-2">
                        <AlertTriangle className="h-4 w-4" />{wt(t.warehouse.lowAlert)}
                      </div>
                    ) : (
                      <div className="text-status-green text-sm font-medium">{wt(t.warehouse.enoughOk)}</div>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3">
                <div className="border rounded-md p-2 bg-status-green/5">
                  <div className="text-[10px] text-muted-foreground uppercase tracking-wide">{wt("Jami kirim")}</div>
                  <div className="text-base font-bold font-mono text-status-green">+{fmt(productStats.totalIn)} <span className="text-[10px] font-normal text-muted-foreground">{wt(selectedProduct.unit)}</span></div>
                </div>
                <div className="border rounded-md p-2 bg-status-red/5">
                  <div className="text-[10px] text-muted-foreground uppercase tracking-wide">{wt("Jami chiqim")}</div>
                  <div className="text-base font-bold font-mono text-status-red">−{fmt(productStats.totalOut)} <span className="text-[10px] font-normal text-muted-foreground">{wt(selectedProduct.unit)}</span></div>
                </div>
                <div className="border rounded-md p-2">
                  <div className="text-[10px] text-muted-foreground uppercase tracking-wide">{wt("Oxirgi kirim")}</div>
                  <div className="text-xs font-medium">{productStats.lastIn ? fmtDateTime(productStats.lastIn) : "—"}</div>
                </div>
                <div className="border rounded-md p-2">
                  <div className="text-[10px] text-muted-foreground uppercase tracking-wide">{wt("Oxirgi chiqim")}</div>
                  <div className="text-xs font-medium">{productStats.lastOut ? fmtDateTime(productStats.lastOut) : "—"}</div>
                </div>
              </div>



              <Tabs key={focusEntity === "stock_movement" ? "f" : "n"} defaultValue={focusEntity === "stock_movement" ? "all" : "in"} className="mt-2">
                <TabsList>
                  <TabsTrigger value="in"><ArrowUpCircle className="h-3.5 w-3.5 mr-1" />{wt(t.warehouse.inHistory)}</TabsTrigger>
                  <TabsTrigger value="out"><ArrowDownCircle className="h-3.5 w-3.5 mr-1" />{wt(t.warehouse.outHistory)}</TabsTrigger>
                  <TabsTrigger value="all"><History className="h-3.5 w-3.5 mr-1" />{wt(t.warehouse.auditLog)}</TabsTrigger>
                </TabsList>

                <TabsContent value="in" className="mt-3">
                  <div className="border rounded-md overflow-x-auto">
                    <Table>
                      <TableHeader><TableRow>
                        <TableHead>{wt(t.warehouse.cols.datetime)}</TableHead>
                        <TableHead>{wt("Kim kiritdi")}</TableHead>
                        <TableHead>{wt("Yetkazib beruvchi")}</TableHead>
                        <TableHead className="text-right">{wt(t.warehouse.cols.qty)}</TableHead>
                        <TableHead className="text-right">{wt(t.warehouse.price)}</TableHead>
                        <TableHead>{(t.warehouse.cols as any).source}</TableHead>
                        <TableHead>{wt(t.warehouse.cols.comment)}</TableHead>
                      </TableRow></TableHeader>
                      <TableBody>
                        {productMovements.filter(m => m.direction === "in").map(m => (
                          <TableRow key={m.id} data-focus-id={m.id} data-focus-at={m.created_at} data-focus-entity="stock_movement">
                            <TableCell className="text-xs whitespace-nowrap">{fmtDateTime(m.created_at)}</TableCell>
                            <TableCell className="text-xs text-muted-foreground">{localize(profiles[m.created_by]) || "—"}</TableCell>
                            <TableCell className="text-sm">{localize(m.recipient_name) || "—"}</TableCell>
                            <TableCell className="text-right font-mono text-status-green font-semibold">+{m.quantity} {wt(selectedProduct.unit)}</TableCell>
                            <TableCell className="text-right text-xs font-mono">{Number(m.unit_price) > 0 ? `${fmt(Number(m.unit_price))} ${m.currency ?? "UZS"}` : "—"}</TableCell>
                            <TableCell className="text-xs text-muted-foreground">{m.source ?? "—"}</TableCell>
                            <TableCell className="text-xs italic text-muted-foreground">{m.comment ?? "—"}</TableCell>
                          </TableRow>
                        ))}
                        {productMovements.filter(m => m.direction === "in").length === 0 && (
                          <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-4 text-sm">{wt(t.warehouse.noIn)}</TableCell></TableRow>
                        )}
                      </TableBody>
                    </Table>

                  </div>
                </TabsContent>

                <TabsContent value="out" className="mt-3">
                  <div className="border rounded-md overflow-x-auto">
                    <Table>
                      <TableHeader><TableRow>
                        <TableHead>{wt(t.warehouse.cols.datetime)}</TableHead>
                        <TableHead>{wt(t.warehouse.cols.whoGot)}</TableHead>
                        <TableHead>{wt(t.warehouse.cols.whichOrder)}</TableHead>
                        <TableHead className="text-right">{wt(t.warehouse.cols.qty)}</TableHead>
                        <TableHead>{wt(t.warehouse.cols.comment)}</TableHead>
                      </TableRow></TableHeader>
                      <TableBody>
                        {productMovements.filter(m => m.direction === "out").map(m => (
                          <TableRow key={m.id} data-focus-id={m.id} data-focus-at={m.created_at} data-focus-entity="stock_movement">
                            <TableCell className="text-xs whitespace-nowrap">{fmtDateTime(m.created_at)}</TableCell>
                            <TableCell className="text-sm">{localize(m.recipient_name) || "—"}</TableCell>
                            <TableCell className="text-sm font-mono">{m.order?.order_number ?? <span className="text-muted-foreground">{wt(t.warehouse.common)}</span>}</TableCell>
                            <TableCell className="text-right font-mono text-status-red font-semibold">-{m.quantity} {wt(selectedProduct.unit)}</TableCell>
                            <TableCell className="text-xs italic text-muted-foreground">{m.comment ?? "—"}</TableCell>
                          </TableRow>
                        ))}
                        {productMovements.filter(m => m.direction === "out").length === 0 && (
                          <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-4 text-sm">{wt(t.warehouse.noOut)}</TableCell></TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </TabsContent>

                <TabsContent value="all" className="mt-3">
                  <div className="space-y-2 max-h-96 overflow-y-auto">
                    {productMovements.length === 0 && <p className="text-sm text-muted-foreground text-center py-4">{wt(t.warehouse.noMov)}</p>}
                    {productMovements.map(m => (
                      <div key={m.id} data-focus-id={m.id} data-focus-at={m.created_at} data-focus-entity="stock_movement" className={`text-sm border-l-2 pl-3 py-1.5 ${m.direction === "out" ? "border-status-red/60" : "border-status-green/60"}`}>
                        <div className="flex items-center justify-between">
                          <span className="font-medium flex items-center gap-1.5">
                            {m.direction === "out" ? <ArrowDownCircle className="h-3.5 w-3.5 text-status-red" /> : <ArrowUpCircle className="h-3.5 w-3.5 text-status-green" />}
                            {m.direction === "out" ? t.warehouse.out : t.warehouse.movIn}
                          </span>
                          <span className={`font-mono font-semibold ${m.direction==="out" ? "text-status-red" : "text-status-green"}`}>
                            {m.direction==="out"?"-":"+"}{m.quantity} {wt(selectedProduct.unit)}
                          </span>
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {fmtDateTime(m.created_at)} · {m.direction==="out" ? t.warehouse.got : t.warehouse.brought}: {localize(m.recipient_name) || "—"}
                          {m.order?.order_number && <> · {wt(t.warehouse.cols.order)}: <span className="font-mono">{m.order.order_number}</span></>}
                        </div>
                        {m.comment && <div className="text-xs italic text-muted-foreground mt-0.5">"{m.comment}"</div>}
                      </div>
                    ))}
                  </div>
                </TabsContent>
              </Tabs>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Product */}
      <Dialog open={editProdOpen} onOpenChange={v => { if (!epBusy) setEditProdOpen(v); }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader><DialogTitle>{wt(t.common.edit)} — {editProd?.name}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>{wt(t.warehouse.productName)}</Label><Input list="dl-product-names" value={epName} onChange={e => setEpName(e.target.value)} /></div>
            {editProd && <ProductBarcodeEditor product={editProd} onUpdated={code => { setEditProd((p: any) => p ? { ...p, barcode: code } : p); void load(); }} />}
            {editProd && <ProductMxikEditor key={editProd.id} product={editProd} onUpdated={code => { setEditProd((p: any) => p ? { ...p, mxik_code: code } : p); void load(); }} />}
            <div><Label htmlFor="catalog-category">Категория (ixtiyoriy)</Label><Input id="catalog-category" value={epCategory} onChange={e => setEpCategory(e.target.value)} /></div>
            <div className="grid grid-cols-2 gap-3">{Object.entries({ metal_type: "Тип металла", thickness_mm: "Толщина, мм", width_mm: "Ширина, мм", length_mm: "Длина, мм", weight_kg: "Вес единицы, кг", image_url: "Фото — URL" }).map(([key, label]) => <div key={key}><Label htmlFor={`catalog-${key}`}>{label} (ixtiyoriy)</Label><Input id={`catalog-${key}`} type={["metal_type", "image_url"].includes(key) ? "text" : "number"} min="0" step="any" value={epTechnical[key] ?? ""} onChange={e => setEpTechnical(v => ({ ...v, [key]: e.target.value }))} /></div>)}</div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>{wt(t.warehouse.unit)}</Label>
                <Select value={epUnit} onValueChange={setEpUnit}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{UNITS.map(u => <SelectItem key={u} value={u}>{wt(u)}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div><Label>{wt(t.warehouse.price)}</Label><NumberInput value={epPrice} onChange={e => setEpPrice(e.target.value)} /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>{wt(t.warehouse.minLimitField)}</Label><NumberInput value={epMin} onChange={e => setEpMin(e.target.value)} /></div>
              <div><Label>{wt(t.warehouse.phone)}</Label><Input list="dl-phones" value={epPhone} onChange={e => setEpPhone(e.target.value)} /></div>
            </div>
            <div><Label>{(t.warehouse as any).source}</Label><Input list="dl-sources" value={epSource} onChange={e => setEpSource(e.target.value)} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>{wt("Muhimlik")}</Label>
                <Select value={epPriority} onValueChange={setEpPriority}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{PRIORITY_OPTIONS.map(p => <SelectItem key={p.value} value={p.value}><span className="inline-flex items-center gap-2"><span className={`inline-block h-2.5 w-2.5 rounded-full ${p.color}`} />{wt(p.label)}</span></SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div><Label>{wt("Valyuta")}</Label>
                <Select value={epCurrency} onValueChange={setEpCurrency}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{CURRENCIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="border-t pt-3 mt-1 space-y-2">
              <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{wt("Qoldiqni tuzatish")}</div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>{wt("Joriy qoldiq")}</Label>
                  <Input value={`${editProd?.stock_qty ?? 0} ${wt(editProd?.unit ?? "")}`} disabled />
                </div>
                <div>
                  <Label>{wt("Yangi qoldiq")}</Label>
                  <NumberInput step="any" value={epStock} onChange={e => setEpStock(e.target.value)} />
                </div>
              </div>
              {epStock !== "" && Number(epStock) !== Number(editProd?.stock_qty ?? 0) && (
                <>
                  <div className={`text-sm font-mono font-semibold ${Number(epStock) > Number(editProd?.stock_qty ?? 0) ? "text-status-green" : "text-status-red"}`}>
                    {Number(editProd?.stock_qty ?? 0)} → {Number(epStock)} ({Number(epStock) - Number(editProd?.stock_qty ?? 0) > 0 ? "+" : ""}{Number(epStock) - Number(editProd?.stock_qty ?? 0)} {wt(editProd?.unit ?? "")})
                  </div>
                  <div>
                    <Label>{wt("Tuzatish sababi (ixtiyoriy)")}</Label>
                    <Input value={epStockReason} onChange={e => setEpStockReason(e.target.value)} placeholder={wt("Masalan: inventarizatsiya, yo'qotish... (ixtiyoriy)")} />
                  </div>
                </>
              )}
            </div>
            <Button className="w-full" disabled={epBusy} onClick={saveEditProduct}>{wt(t.common.save)}</Button>

          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Movement */}
      <Dialog open={editMovOpen} onOpenChange={setEditMovOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{wt(t.common.edit)} — {editMov?.direction === "in" ? t.warehouse.in : t.warehouse.out}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>{wt(t.warehouse.forOrder)}</Label>
              <Input readOnly disabled value={(() => { const o = orders.find((x: any) => x.id === editMov?.order_id) ?? (editMov?.order_id ? editMov?.order : null); return o ? `${o.order_number} — ${o.product_name}` : wt("Без заказа (общее)"); })()} />
            </div>
            <div className="text-sm text-muted-foreground">{editMov?.product?.name} · {editMov && fmtDateTime(editMov.created_at)}</div>
            <div><Label>{wt(t.warehouse.qty)} *</Label><NumberInput step="any" value={emQty} onChange={e => setEmQty(e.target.value)} /></div>
            <div><Label>{editMov?.direction === "in" ? t.warehouse.cols.whoBrought : t.warehouse.cols.whoGot}</Label><Input list={editMov?.direction === "in" ? "dl-suppliers" : "dl-recipients"} value={emRecipient} onChange={e => setEmRecipient(e.target.value)} /></div>
            <div><Label>{(t.warehouse as any).source}</Label><Input list="dl-sources" value={emSource} onChange={e => setEmSource(e.target.value)} /></div>
            <div><Label>{wt(t.warehouse.cols.comment)}</Label><Textarea value={emComment} onChange={e => setEmComment(e.target.value)} /></div>
            <Button className="w-full" onClick={saveEditMovement}>{wt(t.common.save)}</Button>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!delTarget} onOpenChange={(o) => { if (!o) setDelTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{wt("Mahsulotni o'chirish")}</AlertDialogTitle>
            <AlertDialogDescription>
              <span className="font-semibold">{delTarget?.name}</span> — удалить или архивировать товар ({delTarget?.ids.length} партий)? Остаток: {delTarget?.qty} {wt(delTarget?.unit)}. Неиспользованный товар без остатка будет удалён. Товар с историей или остатком будет перенесён в архив: новые поступления и расходы запрещены, коды, остатки, история и отчёты сохраняются. Действие записывается в аудит.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={delBusy}>{wt("Bekor qilish")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={delBusy}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => { e.preventDefault(); confirmDeleteProduct(); }}
            >Подтвердить</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={!!delMovement} onOpenChange={(open) => { if (!open && !delBusy) setDelMovement(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Удалить операцию?</AlertDialogTitle>
            <AlertDialogDescription>
              {delMovement?.product?.name ?? "—"} · {delMovement?.direction === "in" ? "Поступление" : "Расход"} · {delMovement?.quantity} {wt(delMovement?.product?.unit)} · {delMovement && fmtDateTime24(delMovement.created_at)}.
              {delMovement?.issue_document_id ? " Будет отменён весь документ выдачи сотруднику, включая остальные товары." : " Остаток будет восстановлен один раз."}
              {" Защищённая история сохраняется с обратной операцией. Связанные накладные и заявки не удаляются."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={delBusy}>Отмена</AlertDialogCancel>
            <AlertDialogAction disabled={delBusy} className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={(e) => { e.preventDefault(); void confirmDeleteMovement(); }}>Подтвердить удаление</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>

  );
}

function ProductSearchBox({ movements, value, onChange, placeholder }: {
  movements: any[]; value: string; onChange: (v: string) => void; placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const allNames = useMemo(() => {
    const set = new Set<string>();
    movements.forEach((m: any) => {
      const n = (m.product?.name ?? "").trim();
      const o = (m.order?.product_name ?? "").trim();
      if (n) set.add(n);
      if (o) set.add(o);
    });
    return Array.from(set);
  }, [movements]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const q = value.trim().toLowerCase();
  const suggestions = q
    ? allNames.filter(n => matchesAcrossScripts(n, q)).slice(0, 8)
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

