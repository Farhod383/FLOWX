import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { I18nProvider } from "@/i18n/context";
import { WarehouseRussian } from "@/i18n/warehouseContext";
import { AuthProvider } from "@/auth/AuthContext";
import { ProtectedRoute } from "@/auth/ProtectedRoute";
import { Layout } from "@/components/Layout";
import OnlineGuard from "@/components/OnlineGuard";
import { RouteReadMarker } from "@/notifications/RouteReadMarker";
import { FocusHighlighter } from "@/notifications/FocusHighlighter";
import { RequiredFieldMarker } from "@/components/RequiredFieldMarker";
import { MobileInputFix } from "@/components/MobileInputFix";
import { NotificationsProvider } from "@/notifications/NotificationsContext";
import Auth from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import Orders from "./pages/Orders";
import NewOrder from "./pages/NewOrder";
import EditOrder from "./pages/EditOrder";
import OrderDetail from "./pages/OrderDetail";
import OrderReport from "./pages/OrderReport";
import DailyTasksPage from "./pages/DailyTasksPage";
import BadgesPage from "./pages/BadgesPage";
import ProductionBoard from "./pages/ProductionBoard";
import StageGroupsPage from "./pages/StageGroupsPage";
import WarehousePage from "./pages/WarehousePage";
import WarehouseReportPage from "./pages/WarehouseReportPage";
import OtkPage from "./pages/OtkPage";
import ChatPage from "./pages/ChatPage";
import NachalnikPage from "./pages/NachalnikPage";
import HRPage from "./pages/HRPage";
import KassaPage from "./pages/KassaPage";
import ReturnsPage from "./pages/ReturnsPage";
import DefectsPage from "./pages/DefectsPage";
import AuditLog from "./pages/AuditLog";
import ReportsPage from "./pages/ReportsPage";
import SupplyRequestsPage from "./pages/SupplyRequestsPage";
import LowStockPage from "./pages/LowStockPage";
import ServicePage from "./pages/ServicePage";
import ClientsPage from "./pages/ClientsPage";
import ClientDetail from "./pages/ClientDetail";
import FaceIdPage from "./pages/FaceIdPage";
import BusinessTripsPage from "./pages/BusinessTripsPage";
import SupplyFinancePage from "./pages/SupplyFinancePage";
import InvoicesPage from "./pages/InvoicesPage";
import MetalPage from "./pages/MetalPage";
import ChassisOverviewPage from "./pages/chassis/ChassisOverviewPage";
import ChassisRegistryPage from "./pages/chassis/ChassisRegistryPage";
import ChassisReceivePage from "./pages/chassis/ChassisReceivePage";
import ChassisActsPage from "./pages/chassis/ChassisActsPage";
import ChassisReconcilePage from "./pages/chassis/ChassisReconcilePage";
import ChassisSpecsPage from "./pages/chassis/ChassisSpecsPage";
import { CHASSIS_ROLES } from "@/lib/chassis";
import NotFound from "./pages/NotFound";
import { SUPPLY_VIEW_ROLES } from "@/lib/supplyAccess";


const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
          <RequiredFieldMarker />
          <MobileInputFix />
      <I18nProvider>
        <AuthProvider>
          <NotificationsProvider>
          <OnlineGuard>
          <BrowserRouter>
            <RouteReadMarker />
            <FocusHighlighter />
            <Routes>
              <Route path="/auth" element={<Auth />} />
              <Route path="/*" element={
                <ProtectedRoute>
                  <Layout>
                    <Routes>
                      <Route path="/" element={<Dashboard />} />
                      <Route path="/orders" element={<Orders />} />
                      <Route path="/orders/new" element={<ProtectedRoute roles={["marketing","admin"]}><NewOrder /></ProtectedRoute>} />
                      <Route path="/clients" element={<ClientsPage />} />
                      <Route path="/clients/:id" element={<ClientDetail />} />
                      <Route path="/orders/:id/edit" element={<ProtectedRoute roles={["marketing","admin","accountant"]}><EditOrder /></ProtectedRoute>} />

                      <Route path="/orders/:id" element={<OrderDetail />} />
                      <Route path="/orders/:id/report" element={<OrderReport />} />
                      <Route path="/production" element={<ProductionBoard />} />
                      <Route path="/stage-groups" element={<ProtectedRoute roles={["admin","manager"]}><StageGroupsPage /></ProtectedRoute>} />
                      <Route path="/otk" element={<ProtectedRoute roles={["otk","admin"]}><OtkPage /></ProtectedRoute>} />
                      <Route path="/warehouse" element={<WarehouseRussian><WarehousePage /></WarehouseRussian>} />
                      <Route path="/warehouse/report" element={<WarehouseRussian><WarehouseReportPage /></WarehouseRussian>} />
                      <Route path="/daily-tasks" element={<ProtectedRoute roles={["admin","otk","manager"]}><DailyTasksPage /></ProtectedRoute>} />
                      <Route path="/invoices" element={<ProtectedRoute roles={["admin","warehouse","supply","accountant"]}><WarehouseRussian><InvoicesPage /></WarehouseRussian></ProtectedRoute>} />
                      <Route path="/metal" element={<ProtectedRoute roles={["admin","engineer","warehouse"]}><MetalPage /></ProtectedRoute>} />
                      <Route path="/chassis" element={<ProtectedRoute roles={CHASSIS_ROLES.view}><ChassisOverviewPage /></ProtectedRoute>} />
                      <Route path="/chassis/registry" element={<ProtectedRoute roles={CHASSIS_ROLES.view}><ChassisRegistryPage /></ProtectedRoute>} />
                      <Route path="/chassis/receive" element={<ProtectedRoute roles={CHASSIS_ROLES.view}><ChassisReceivePage /></ProtectedRoute>} />
                      <Route path="/chassis/acts" element={<ProtectedRoute roles={CHASSIS_ROLES.view}><ChassisActsPage /></ProtectedRoute>} />
                      <Route path="/chassis/reconcile" element={<ProtectedRoute roles={CHASSIS_ROLES.view}><ChassisReconcilePage /></ProtectedRoute>} />
                      <Route path="/chassis/specs" element={<ProtectedRoute roles={CHASSIS_ROLES.view}><ChassisSpecsPage /></ProtectedRoute>} />
                      <Route path="/chat" element={<ChatPage />} />
                      <Route path="/badges" element={<BadgesPage />} />
                      <Route path="/nachalnik" element={<ProtectedRoute roles={["manager","admin"]}><NachalnikPage /></ProtectedRoute>} />
                      <Route path="/service" element={<ProtectedRoute roles={["manager","admin","accountant"]}><ServicePage /></ProtectedRoute>} />
                      <Route path="/face-id" element={<ProtectedRoute roles={["hr","admin"]}><FaceIdPage /></ProtectedRoute>} />
                      <Route path="/hr" element={<ProtectedRoute roles={["hr","admin","cashier"]}><HRPage /></ProtectedRoute>} />
                      <Route path="/kassa" element={<ProtectedRoute roles={["chief_accountant","admin","accountant"]}><KassaPage /></ProtectedRoute>} />
                      <Route path="/kassa-supply" element={<ProtectedRoute roles={["chief_accountant","admin","supply"]}><SupplyFinancePage /></ProtectedRoute>} />
                      <Route path="/returns" element={<ProtectedRoute roles={["warehouse","admin","accountant"]}><ReturnsPage /></ProtectedRoute>} />
                      <Route path="/defects" element={<DefectsPage />} />
                      <Route path="/audit" element={<ProtectedRoute roles={["admin"]}><AuditLog /></ProtectedRoute>} />
                      <Route path="/reports" element={<ProtectedRoute roles={["admin"]}><ReportsPage /></ProtectedRoute>} />
                      <Route path="/supply" element={<ProtectedRoute roles={SUPPLY_VIEW_ROLES}><SupplyRequestsPage /></ProtectedRoute>} />
                      <Route path="/low-stock" element={<LowStockPage />} />
                      <Route path="/trips" element={<BusinessTripsPage />} />
                      
                      <Route path="*" element={<NotFound />} />
                    </Routes>
                  </Layout>
                </ProtectedRoute>
              } />
            </Routes>
          </BrowserRouter>
          </OnlineGuard>
          </NotificationsProvider>
        </AuthProvider>
      </I18nProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
