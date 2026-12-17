import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { ArrowLeft, Layers, Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { WorkspaceProvider, useWorkspace } from './contexts/WorkspaceContext';
import ProtectedRoute, { PublicOnlyRoute } from './components/auth/ProtectedRoute';
import AppShell from './layouts/AppShell';
import LoginPage from './pages/LoginPage';
import SignupPage from './pages/SignupPage';
import OnboardingWorkspacePage from './pages/OnboardingWorkspacePage';
import DashboardPage from './pages/DashboardPage';
import WorkspaceSettingsPage from './pages/WorkspaceSettingsPage';

function RootRedirect() {
  const { user, loading: authLoading } = useAuth();
  const { workspaces, loading: workspaceLoading } = useWorkspace();

  if (authLoading || (user && workspaceLoading)) {
    return (
      <div className="min-h-screen bg-[#F1F5F9] flex flex-col items-center justify-center gap-3">
        <Loader2 size={32} className="animate-spin text-[#009898]" />
        <p className="text-[13px] font-medium text-[#64748B]">Loading Talley Shelf…</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <Navigate
      to={workspaces.length > 0 ? '/app' : '/onboarding/workspace'}
      replace
    />
  );
}

function ModuleStubPage({ title, description }) {
  const { activeBusiness, activeRole } = useWorkspace();

  return (
    <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-8 shadow-sm max-w-[680px]">
      <div className="w-11 h-11 rounded-[12px] bg-[#E6F7F7] flex items-center justify-center mb-4">
        <Layers size={22} className="text-[#009898]" />
      </div>
      <h2 className="text-[20px] font-bold text-[#002848]">{title}</h2>
      <p className="text-[14px] text-[#64748B] mt-1.5 leading-relaxed">
        {description}
      </p>
      <div className="mt-5 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] px-4 py-3 text-[13px] text-[#475569]">
        Active workspace:{' '}
        <span className="font-semibold text-[#002848]">
          {activeBusiness?.name || 'None'}
        </span>{' '}
        • Role: <span className="capitalize font-semibold">{activeRole || '—'}</span>
      </div>
      <Link
        to="/app"
        className="mt-6 inline-flex items-center gap-2 px-4 py-2.5 rounded-[12px] bg-[#002848] hover:bg-[#002040] text-white text-[13px] font-semibold transition-colors"
      >
        <ArrowLeft size={15} />
        Back to Dashboard
      </Link>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <WorkspaceProvider>
          <Routes>
            <Route path="/" element={<RootRedirect />} />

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
              <Route
                path="products"
                element={
                  <ModuleStubPage
                    title="Products Catalog"
                    description="Product catalog management module will be connected here during integration."
                  />
                }
              />
              <Route
                path="inventory"
                element={
                  <ModuleStubPage
                    title="Inventory Management"
                    description="Inventory balances, stock-in, and adjustments module will be connected here during integration."
                  />
                }
              />
              <Route
                path="stock-history"
                element={
                  <ModuleStubPage
                    title="Stock History Ledger"
                    description="Append-only inventory movement ledger will be connected here during integration."
                  />
                }
              />
              <Route
                path="customers"
                element={
                  <ModuleStubPage
                    title="Customer Directory"
                    description="Business-scoped customer directory will be connected here during integration."
                  />
                }
              />
              <Route
                path="invoices"
                element={
                  <ModuleStubPage
                    title="Invoices & Billing"
                    description="Invoice dashboard and billing module will be connected here during integration."
                  />
                }
              />
              <Route
                path="invoices/new"
                element={
                  <ModuleStubPage
                    title="Create Invoice"
                    description="Invoice editor module will be connected here during integration."
                  />
                }
              />
              <Route
                path="invoices/:id"
                element={
                  <ModuleStubPage
                    title="Invoice Detail"
                    description="Invoice detail, payments, and A4 print preview will be connected here during integration."
                  />
                }
              />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </WorkspaceProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
