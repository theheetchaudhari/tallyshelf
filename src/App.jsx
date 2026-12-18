import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { AuthProvider } from './contexts/AuthContext';
import { WorkspaceProvider } from './contexts/WorkspaceContext';
import ProtectedRoute, { PublicOnlyRoute } from './components/auth/ProtectedRoute';
import AppShell from './layouts/AppShell';
import HomePage from './pages/HomePage';
import AboutPage from './pages/AboutPage';
import ContactPage from './pages/ContactPage';
import PrivacyPolicyPage from './pages/PrivacyPolicyPage';
import TermsOfServicePage from './pages/TermsOfServicePage';
import DemoLayout from './demo/DemoLayout';
import DemoDashboardPage from './demo/pages/DemoDashboardPage';
import DemoInventoryPage from './demo/pages/DemoInventoryPage';
import DemoStockHistoryPage from './demo/pages/DemoStockHistoryPage';
import DemoCustomersPage from './demo/pages/DemoCustomersPage';
import DemoInvoicesPage from './demo/pages/DemoInvoicesPage';
import DemoInvoiceDetailPage from './demo/pages/DemoInvoiceDetailPage';
import DemoDesignStudioPage from './demo/pages/DemoDesignStudioPage';
const DemoAuthorizationPage = lazy(() => import('./demo/pages/DemoAuthorizationPage'));
import LoginPage from './pages/LoginPage';
import SignupPage from './pages/SignupPage';
import OnboardingWorkspacePage from './pages/OnboardingWorkspacePage';
import DashboardPage from './pages/DashboardPage';
import WorkspaceSettingsPage from './pages/WorkspaceSettingsPage';
import ProductsPage from './pages/ProductsPage';
import InventoryPage from './pages/InventoryPage';
import StockHistoryPage from './pages/StockHistoryPage';
import CustomersPage from './pages/CustomersPage';
import InvoicesPage from './pages/InvoicesPage';
import InvoiceEditorPage from './pages/InvoiceEditorPage';
import InvoiceDetailPage from './pages/InvoiceDetailPage';
import InvoiceDesignStudioPage from './pages/InvoiceDesignStudioPage';

function ScrollToTopOnNavigate() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (!hash) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [pathname, hash]);

  return null;
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <ScrollToTopOnNavigate />
        <AuthProvider>
          <WorkspaceProvider>
            <Routes>
              {/* Public Website Routes */}
              <Route path="/" element={<HomePage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/privacy" element={<PrivacyPolicyPage />} />
              <Route path="/privacy-policy" element={<Navigate to="/privacy" replace />} />
              <Route path="/terms" element={<TermsOfServicePage />} />
              <Route path="/terms-of-service" element={<Navigate to="/terms" replace />} />

              {/* Isolated Interactive Product Demo */}
              <Route path="/demo" element={<DemoLayout />}>
                <Route index element={<DemoDashboardPage />} />
                <Route path="inventory" element={<DemoInventoryPage />} />
                <Route path="stock-history" element={<DemoStockHistoryPage />} />
                <Route path="customers" element={<DemoCustomersPage />} />
                <Route path="invoices" element={<DemoInvoicesPage />} />
                <Route path="invoices/:id" element={<DemoInvoiceDetailPage />} />
                <Route path="design-studio" element={<DemoDesignStudioPage />} />
                <Route
                  path="authorization"
                  element={
                    <Suspense
                      fallback={
                        <div className="py-12 text-center text-[13px] text-[#64748B]">
                          Loading Cedar Authorization Playground…
                        </div>
                      }
                    >
                      <DemoAuthorizationPage />
                    </Suspense>
                  }
                />
              </Route>

              {/* Auth Routes */}
              <Route
                path="/login"
                element={
                  <PublicOnlyRoute>
                    <LoginPage />
                  </PublicOnlyRoute>
                }
              />
              <Route
                path="/signup"
                element={
                  <PublicOnlyRoute>
                    <SignupPage />
                  </PublicOnlyRoute>
                }
              />

              <Route
                path="/onboarding/workspace"
                element={
                  <ProtectedRoute requireWorkspace={false}>
                    <OnboardingWorkspacePage />
                  </ProtectedRoute>
                }
              />

              {/* Authenticated Application Routes */}
              <Route
                path="/app"
                element={
                  <ProtectedRoute>
                    <AppShell />
                  </ProtectedRoute>
                }
              >
                <Route index element={<DashboardPage />} />
                <Route path="settings" element={<WorkspaceSettingsPage />} />
                <Route path="products" element={<ProductsPage />} />
                <Route path="inventory" element={<InventoryPage />} />
                <Route path="stock-history" element={<StockHistoryPage />} />
                <Route path="customers" element={<CustomersPage />} />
                <Route path="invoices" element={<InvoicesPage />} />
                <Route path="invoices/new" element={<InvoiceEditorPage />} />
                <Route path="invoices/design" element={<Navigate to="/app/design-studio" replace />} />
                <Route path="invoices/:id/edit" element={<InvoiceEditorPage />} />
                <Route path="invoices/:id" element={<InvoiceDetailPage />} />
                <Route path="design-studio" element={<InvoiceDesignStudioPage />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </WorkspaceProvider>
        </AuthProvider>
      </BrowserRouter>
    </MotionConfig>
  );
}
