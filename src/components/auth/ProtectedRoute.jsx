import { Navigate, useLocation } from 'react-router-dom';
import { AlertTriangle, Loader2, LogOut, RefreshCw, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { checkWorkspaceRole } from '../../services/workspaceService';

/**
 * Pure access evaluation helper for route protection and role gating.
 */
export function evaluateRouteAccess({
  authLoading,
  workspaceLoading,
  isAuthenticated,
  workspaceCount,
  workspaceError,
  requireWorkspace = true,
  allowedRoles = null,
  activeRole = null,
}) {
  if (authLoading) {
    return { status: 'loading' };
  }

  if (!isAuthenticated) {
    return { status: 'redirect_login' };
  }

  if (requireWorkspace && workspaceLoading) {
    return { status: 'loading' };
  }

  if (requireWorkspace && workspaceError && workspaceCount === 0) {
    return { status: 'workspace_error' };
  }

  if (requireWorkspace && workspaceCount === 0) {
    return { status: 'redirect_onboarding' };
  }

  if (allowedRoles && !checkWorkspaceRole(activeRole, allowedRoles)) {
    return { status: 'forbidden' };
  }

  return { status: 'allow' };
}

export function PublicOnlyRoute({ children }) {
  const { user, loading: authLoading } = useAuth();
  const { workspaces, loading: workspaceLoading } = useWorkspace();

  if (authLoading || (user && workspaceLoading)) {
    return (
      <div className="min-h-screen bg-[#F1F5F9] flex flex-col items-center justify-center gap-3">
        <Loader2 size={32} className="animate-spin text-[#009898]" />
        <p className="text-[13px] font-medium text-[#64748B]">Loading session…</p>
      </div>
    );
  }

  if (user) {
    const target = workspaces.length > 0 ? '/app' : '/onboarding/workspace';
    return <Navigate to={target} replace />;
  }

  return children;
}

export default function ProtectedRoute({
  children,
  requireWorkspace = true,
  allowedRoles = null,
}) {
  const location = useLocation();
  const { user, loading: authLoading, signOut } = useAuth();
  const {
    workspaces,
    activeRole,
    loading: workspaceLoading,
    error: workspaceError,
    refreshWorkspaces,
  } = useWorkspace();

  const decision = evaluateRouteAccess({
    authLoading,
    workspaceLoading,
    isAuthenticated: Boolean(user),
    workspaceCount: workspaces.length,
    workspaceError,
    requireWorkspace,
    allowedRoles,
    activeRole,
  });

  if (decision.status === 'loading') {
    return (
      <div className="min-h-screen bg-[#F1F5F9] flex flex-col items-center justify-center gap-3 px-4">
        <div className="w-11 h-11 rounded-[12px] bg-[#002848] flex items-center justify-center shadow-sm">
          <Loader2 size={22} className="animate-spin text-white" />
        </div>
        <p className="text-[14px] font-medium text-[#002848]">
          Loading Talley Shelf…
        </p>
      </div>
    );
  }

  if (decision.status === 'redirect_login') {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (decision.status === 'workspace_error') {
    return (
      <div className="min-h-screen bg-[#F1F5F9] flex items-center justify-center p-4">
        <div className="bg-white rounded-[20px] border border-[#E5E7EB] shadow-sm max-w-[440px] w-full p-7 text-center">
          <div className="w-12 h-12 rounded-[12px] bg-[#FEF2F2] border border-[#FECACA] flex items-center justify-center mx-auto mb-4">
            <AlertTriangle size={22} className="text-[#DC2626]" />
          </div>
          <h2 className="text-[18px] font-bold text-[#002848] mb-2">
            Could Not Load Workspaces
          </h2>
          <p className="text-[14px] text-[#64748B] mb-5">{workspaceError}</p>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => refreshWorkspaces()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[12px] bg-[#002848] hover:bg-[#002040] text-white text-[14px] font-semibold transition-colors"
            >
              <RefreshCw size={16} />
              Retry
            </button>
            <button
              type="button"
              onClick={() => signOut()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[12px] border border-[#E5E7EB] bg-white hover:bg-[#F8FAFC] text-[#002848] text-[14px] font-semibold transition-colors"
            >
              <LogOut size={16} />
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (decision.status === 'redirect_onboarding') {
    return <Navigate to="/onboarding/workspace" replace />;
  }

  if (decision.status === 'forbidden') {
    return (
      <div className="min-h-screen bg-[#F1F5F9] flex items-center justify-center p-4">
        <div className="bg-white rounded-[20px] border border-[#E5E7EB] shadow-sm max-w-[440px] w-full p-7 text-center">
          <div className="w-12 h-12 rounded-[12px] bg-[#FFF4E5] border border-[#FED7AA] flex items-center justify-center mx-auto mb-4">
            <ShieldAlert size={22} className="text-[#C26700]" />
          </div>
          <h2 className="text-[18px] font-bold text-[#002848] mb-2">
            Restricted Workspace Area
          </h2>
          <p className="text-[14px] text-[#64748B] mb-5">
            Your current role (<span className="font-semibold text-[#002848]">{activeRole || 'staff'}</span>) does not have permission to access this section.
          </p>
          <NavigateToDashboardButton />
        </div>
      </div>
    );
  }

  return children;
}

function NavigateToDashboardButton() {
  return (
    <a
      href="/app"
      className="inline-flex items-center justify-center px-5 py-2.5 rounded-[12px] bg-[#002848] hover:bg-[#002040] text-white text-[14px] font-semibold transition-colors"
    >
      Back to Dashboard
    </a>
  );
}
