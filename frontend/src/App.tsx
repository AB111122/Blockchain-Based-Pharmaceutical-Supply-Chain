import { useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { useThemeStore } from "@/store/useThemeStore";
import { useWalletStore } from "@/store/useWalletStore";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { AppShell } from "@/components/layout/AppShell";
import { TxModalAndToasts } from "@/components/common/TxModal";

// Public
import { LandingPage } from "@/pages/public/LandingPage";
import { VerifyMedicinePage } from "@/pages/public/VerifyMedicinePage";
import { ConnectWalletPage } from "@/pages/public/ConnectWalletPage";
import { DemoPage } from "@/pages/public/DemoPage";

// Admin
import { AdminOverviewPage } from "@/pages/admin/AdminOverviewPage";
import { ParticipantsPage } from "@/pages/admin/ParticipantsPage";
import { BatchMonitorPage } from "@/pages/admin/BatchMonitorPage";
import { AlertsCenterPage } from "@/pages/admin/AlertsCenterPage";
import { AuditLogPage } from "@/pages/admin/AuditLogPage";

// Manufacturer
import { MyBatchesPage } from "@/pages/manufacturer/MyBatchesPage";
import { RegisterDrugPage } from "@/pages/manufacturer/RegisterDrugPage";
import { CreateBatchPage } from "@/pages/manufacturer/CreateBatchPage";
import { ManufacturerAnalyticsPage } from "@/pages/manufacturer/ManufacturerAnalyticsPage";

// Logistics (Distributor & Wholesaler)
import { IncomingShipmentsPage } from "@/pages/logistics/IncomingShipmentsPage";
import { LogisticsInventoryPage } from "@/pages/logistics/LogisticsInventoryPage";
import { ShipmentTrackingPage } from "@/pages/logistics/ShipmentTrackingPage";
import { OutgoingTransfersPage } from "@/pages/logistics/OutgoingTransfersPage";

// Pharmacy / Hospital
import { ReceiveStockPage } from "@/pages/pharmacy/ReceiveStockPage";
import { PharmacyInventoryPage } from "@/pages/pharmacy/PharmacyInventoryPage";
import { RecallNoticesPage } from "@/pages/pharmacy/RecallNoticesPage";

// Common
import { BatchDetailsPage } from "@/pages/common/BatchDetailsPage";
import { NotificationsPage } from "@/pages/common/NotificationsPage";
import { SettingsPage } from "@/pages/common/SettingsPage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 4000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.18 }}
    >
      {children}
    </motion.div>
  );
}

function AppRoutes() {
  const location = useLocation();
  const initTheme = useThemeStore((s) => s.initTheme);
  const restoreSession = useWalletStore((s) => s.restoreSession);

  useRealtimeSync();

  useEffect(() => {
    initTheme();
    void restoreSession();
  }, [initTheme, restoreSession]);

  return (
    <>
      <AnimatePresence mode="wait">
        <Routes location={location} key={location.pathname}>
          <Route element={<AppShell />}>
            {/* Public */}
            <Route path="/" element={<PageTransition><LandingPage /></PageTransition>} />
            <Route path="/verify" element={<PageTransition><VerifyMedicinePage /></PageTransition>} />
            <Route path="/connect" element={<PageTransition><ConnectWalletPage /></PageTransition>} />
            <Route path="/demo" element={<PageTransition><DemoPage /></PageTransition>} />

            {/* Admin / Regulator */}
            <Route path="/admin" element={<PageTransition><AdminOverviewPage /></PageTransition>} />
            <Route path="/admin/participants" element={<PageTransition><ParticipantsPage /></PageTransition>} />
            <Route path="/admin/batches" element={<PageTransition><BatchMonitorPage /></PageTransition>} />
            <Route path="/admin/alerts" element={<PageTransition><AlertsCenterPage /></PageTransition>} />
            <Route path="/admin/audit" element={<PageTransition><AuditLogPage /></PageTransition>} />

            {/* Manufacturer */}
            <Route path="/manufacturer" element={<PageTransition><MyBatchesPage /></PageTransition>} />
            <Route path="/manufacturer/drugs" element={<PageTransition><RegisterDrugPage /></PageTransition>} />
            <Route path="/manufacturer/create-batch" element={<PageTransition><CreateBatchPage /></PageTransition>} />
            <Route path="/manufacturer/analytics" element={<PageTransition><ManufacturerAnalyticsPage /></PageTransition>} />

            {/* Distributor & Wholesaler */}
            <Route path="/logistics" element={<PageTransition><IncomingShipmentsPage /></PageTransition>} />
            <Route path="/logistics/inventory" element={<PageTransition><LogisticsInventoryPage /></PageTransition>} />
            <Route path="/logistics/tracking" element={<PageTransition><ShipmentTrackingPage /></PageTransition>} />
            <Route path="/logistics/transfers" element={<PageTransition><OutgoingTransfersPage /></PageTransition>} />

            {/* Pharmacy / Hospital */}
            <Route path="/pharmacy" element={<PageTransition><ReceiveStockPage /></PageTransition>} />
            <Route path="/pharmacy/inventory" element={<PageTransition><PharmacyInventoryPage /></PageTransition>} />
            <Route path="/pharmacy/recalls" element={<PageTransition><RecallNoticesPage /></PageTransition>} />

            {/* Common */}
            <Route path="/batches/:batchId" element={<PageTransition><BatchDetailsPage /></PageTransition>} />
            <Route path="/notifications" element={<PageTransition><NotificationsPage /></PageTransition>} />
            <Route path="/settings" element={<PageTransition><SettingsPage /></PageTransition>} />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </AnimatePresence>
      <TxModalAndToasts />
    </>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
