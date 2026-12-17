import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Boxes,
  Building2,
  Check,
  ChevronDown,
  FileText,
  History,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Package,
  Palette,
  Plus,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useWorkspace } from '../contexts/WorkspaceContext';
import { slugifyBusinessName } from '../services/workspaceService';

const NAV_ITEMS = [
  {
    id: 'nav-dashboard',
    label: 'Dashboard',
    to: '/app',
    icon: LayoutDashboard,
    end: true,
  },
  {
    id: 'nav-products',
    label: 'Products',
    to: '/app/products',
    icon: Package,
  },
  {
    id: 'nav-inventory',
    label: 'Inventory',
    to: '/app/inventory',
    icon: Boxes,
  },
  {
    id: 'nav-stock-history',
    label: 'Stock History',
    to: '/app/stock-history',
    icon: History,
  },
  {
    id: 'nav-customers',
    label: 'Customers',
    to: '/app/customers',
    icon: Users,
  },
  {
    id: 'nav-invoices',
    label: 'Invoices',
    to: '/app/invoices',
    icon: FileText,
  },
  {
    id: 'nav-design-studio',
    label: 'Design Studio',
    to: '/app/design-studio',
    icon: Palette,
  },
  {
    id: 'nav-settings',
    label: 'Workspace Settings',
    to: '/app/settings',
    icon: Settings,
  },
];

const ROUTE_TITLES = [
  { prefix: '/app/design-studio', title: 'Invoice Design Studio' },
  { prefix: '/app/invoices/design', title: 'Invoice Design Studio' },
  { prefix: '/app/invoices/new', title: 'New Invoice' },
  { prefix: '/app/invoices', title: 'Invoices' },
  { prefix: '/app/products', title: 'Products' },
  { prefix: '/app/inventory', title: 'Inventory' },
  { prefix: '/app/stock-history', title: 'Stock History' },
  { prefix: '/app/customers', title: 'Customers' },
  { prefix: '/app/settings', title: 'Workspace Settings' },
  { prefix: '/app', title: 'Dashboard' },
];

function inferPageTitle(pathname) {
  const match = ROUTE_TITLES.find((item) => pathname.startsWith(item.prefix));
  return match ? match.title : 'Workspace';
}

function getRoleBadgeClass(role) {
  switch (String(role || '').toLowerCase()) {
    case 'owner':
      return 'bg-[#E6F7F7] text-[#007A7A] border-[#99E2E2]';
    case 'admin':
      return 'bg-[#FFF4E5] text-[#C26700] border-[#FED7AA]';
    default:
      return 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]';
  }
}

function getInitials(name, email) {
  const source = (name || '').trim() || (email || '').trim();
  if (!source) return 'TS';
  const parts = source.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function SidebarContent({ onNavigate }) {
  const { activeBusiness, activeSettings } = useWorkspace();

  return (
    <div className="flex flex-col h-full">
      {/* Brand header */}
      <div className="px-5 pt-6 pb-5 border-b border-[#0A385E]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-[10px] bg-white border border-white/20 flex items-center justify-center shrink-0 shadow-sm overflow-hidden">
              <img
                src="/logo.svg"
                alt="Talley Shelf logo"
                className="w-full h-full object-contain scale-125"
              />
            </div>
            <div className="min-w-0">
              <p className="text-[14px] font-bold text-white leading-tight truncate">
                Talley Shelf
              </p>
              <p className="text-[11px] text-[#94A3B8] leading-tight mt-0.5 truncate">
                {activeBusiness?.name || 'Operations Suite'}
              </p>
            </div>
          </div>

          {onNavigate && (
            <button
              type="button"
              onClick={onNavigate}
              className="p-1.5 rounded-[8px] text-[#94A3B8] hover:text-white hover:bg-[#0A385E] transition-colors lg:hidden"
              aria-label="Close navigation menu"
            >
              <X size={20} />
            </button>
          )}
        </div>
      </div>

      {/* Navigation links */}
      <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Workspace navigation">
        <p className="px-3.5 mb-2.5 text-[11px] font-semibold uppercase tracking-widest text-[#64748B]">
          Workspace
        </p>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.id}
              id={item.id}
              to={item.to}
              end={item.end}
              onClick={onNavigate}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-[12px] text-[14px] font-medium transition-colors ${
                  isActive
                    ? 'bg-[#009898] text-white shadow-sm'
                    : 'text-[#CBD5E1] hover:bg-[#0A385E] hover:text-white'
                }`
              }
            >
              <Icon size={18} className="shrink-0" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Active workspace meta footer */}
      {activeBusiness && (
        <div className="px-4 py-4 border-t border-[#0A385E]">
          <div className="rounded-[12px] bg-[#0A385E]/70 px-3.5 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
              Active Ledger
            </p>
            <p className="text-[13px] font-semibold text-white truncate mt-0.5">
              {activeBusiness.name}
            </p>
            <div className="flex items-center gap-2 mt-1.5 text-[11px] text-[#CBD5E1]">
              <span className="font-mono bg-[#002848] px-1.5 py-0.5 rounded">
                {activeSettings?.currency_code || 'INR'}
              </span>
              <span className="font-mono bg-[#002848] px-1.5 py-0.5 rounded">
                {activeSettings?.invoice_prefix || 'INV'}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CreateWorkspaceModal({ open, onClose, onCreated }) {
  const { createWorkspace } = useWorkspace();
  const [name, setName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [currencyCode, setCurrencyCode] = useState('INR');
  const [fyType, setFyType] = useState('apr_mar');
  const [skuPrefix, setSkuPrefix] = useState('SKU-');
  const [invoicePrefix, setInvoicePrefix] = useState('INV');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) {
      setName('');
      setLegalName('');
      setSlug('');
      setSlugEdited(false);
      setCurrencyCode('INR');
      setFyType('apr_mar');
      setSkuPrefix('SKU-');
      setInvoicePrefix('INV');
      setError('');
    }
  }, [open]);

  if (!open) return null;

  const handleNameChange = (value) => {
    setName(value);
    if (!slugEdited) {
      setSlug(slugifyBusinessName(value));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!name.trim()) {
      setError('Workspace name is required.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await createWorkspace({
        p_name: name.trim(),
        p_legal_name: (legalName || name).trim(),
        p_slug: slugifyBusinessName(slug || name),
        p_currency_code: currencyCode,
        p_financial_year_type: fyType,
        p_sku_prefix: skuPrefix.trim() || 'SKU-',
        p_invoice_prefix: invoicePrefix.trim() || 'INV',
      });
      onCreated?.(result);
      onClose();
    } catch (err) {
      setError(err.message || 'Could not create workspace.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#002848]/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-workspace-modal-title"
    >
      <div className="bg-white rounded-[24px] border border-[#E5E7EB] shadow-xl w-full max-w-[520px] overflow-hidden">
        <div className="px-6 py-5 border-b border-[#E5E7EB] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[12px] bg-[#E6F7F7] flex items-center justify-center">
              <Building2 size={20} className="text-[#009898]" />
            </div>
            <div>
              <h3 id="new-workspace-modal-title" className="text-[17px] font-bold text-[#002848]">
                Create New Workspace
              </h3>
              <p className="text-[12px] text-[#64748B]">
                Separate catalog, inventory, customers, and invoices
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => !submitting && onClose()}
            className="p-2 rounded-[10px] text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#002848]"
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[13px] font-medium text-[#DC2626]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-[13px] font-semibold text-[#002848] mb-1.5">
                Business Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="e.g. Acme Industrial Supplies"
                className="w-full h-[44px] px-3.5 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[14px] text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#009898]"
              />
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-[#002848] mb-1.5">
                Legal Name
              </label>
              <input
                type="text"
                value={legalName}
                onChange={(e) => setLegalName(e.target.value)}
                placeholder="Defaults to Business Name"
                className="w-full h-[44px] px-3.5 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[14px] text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#009898]"
              />
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-[#002848] mb-1.5">
                Workspace Slug
              </label>
              <input
                type="text"
                value={slug}
                onChange={(e) => {
                  setSlugEdited(true);
                  setSlug(e.target.value);
                }}
                placeholder="acme-industrial"
                className="w-full h-[44px] px-3.5 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[14px] font-mono text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#009898]"
              />
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-[#002848] mb-1.5">
                Currency
              </label>
              <select
                value={currencyCode}
                onChange={(e) => setCurrencyCode(e.target.value)}
                className="w-full h-[44px] px-3.5 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[14px] text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#009898]"
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-[#002848] mb-1.5">
                Financial Year
              </label>
              <select
                value={fyType}
                onChange={(e) => setFyType(e.target.value)}
                className="w-full h-[44px] px-3.5 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[14px] text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#009898]"
              >
                <option value="apr_mar">Apr – Mar (26-27)</option>
                <option value="jan_dec">Jan – Dec (2026)</option>
              </select>
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-[#002848] mb-1.5">
                SKU Prefix
              </label>
              <input
                type="text"
                maxLength={12}
                value={skuPrefix}
                onChange={(e) => setSkuPrefix(e.target.value)}
                className="w-full h-[44px] px-3.5 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[14px] font-mono text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#009898]"
              />
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-[#002848] mb-1.5">
                Invoice Prefix
              </label>
              <input
                type="text"
                maxLength={12}
                value={invoicePrefix}
                onChange={(e) => setInvoicePrefix(e.target.value)}
                className="w-full h-[44px] px-3.5 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[14px] font-mono text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#009898]"
              />
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2.5 rounded-[12px] border border-[#E5E7EB] bg-white hover:bg-[#F8FAFC] text-[#002848] text-[14px] font-semibold transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] bg-[#F88800] hover:bg-[#DC7600] text-white text-[14px] font-semibold transition-colors disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Creating…
                </>
              ) : (
                <>
                  <Plus size={16} />
                  Create Workspace
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function AppShell({ children, pageTitle }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, profile, signOut } = useAuth();
  const {
    workspaces,
    activeBusiness,
    activeBusinessId,
    activeRole,
    selectWorkspace,
  } = useWorkspace();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const switcherRef = useRef(null);

  const resolvedTitle = pageTitle || inferPageTitle(location.pathname);
  const displayName =
    profile?.full_name ||
    user?.user_metadata?.full_name ||
    user?.email ||
    'User';

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (switcherRef.current && !switcherRef.current.contains(event.target)) {
        setSwitcherOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      navigate('/login', { replace: true });
    } catch (err) {
      console.error('Sign out failed:', err);
      setSigningOut(false);
    }
  };

  const handleSelectWorkspace = async (businessId) => {
    setSwitcherOpen(false);
    if (businessId && businessId !== activeBusinessId) {
      await selectWorkspace(businessId);
    }
  };

  return (
    <div className="min-h-screen bg-[#F1F5F9] flex">
      {/* Desktop Sidebar */}
      <aside
        id="app-sidebar-desktop"
        className="no-print hidden lg:flex flex-col w-[248px] shrink-0 bg-[#002848] h-screen sticky top-0"
        aria-label="Primary sidebar"
      >
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#002848]/60"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside
            id="app-sidebar-mobile"
            className="relative w-[272px] max-w-[85vw] h-full bg-[#002848] shadow-2xl z-10"
            aria-label="Mobile navigation"
          >
            <SidebarContent onNavigate={() => setMobileOpen(false)} />
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header
          id="app-topbar"
          className="no-print sticky top-0 z-30 h-[64px] px-4 sm:px-6 bg-white border-b border-[#E5E7EB] flex items-center justify-between gap-3"
        >
          {/* Left: Mobile toggle + Page title + Business Switcher */}
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <button
              id="app-mobile-menu-btn"
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-[10px] text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#002848] transition-colors shrink-0"
              aria-label="Open navigation menu"
            >
              <Menu size={20} />
            </button>

            <div className="hidden md:block pr-3 border-r border-[#E5E7EB] min-w-0 max-w-[180px] xl:max-w-[240px]">
              <h1 className="text-[15px] xl:text-[16px] font-bold text-[#002848] leading-tight truncate">
                {resolvedTitle}
              </h1>
            </div>

            {/* Workspace Switcher Dropdown */}
            <div className="relative min-w-0" ref={switcherRef}>
              <button
                id="workspace-switcher-btn"
                type="button"
                onClick={() => setSwitcherOpen((prev) => !prev)}
                className="flex items-center gap-2.5 px-3 py-1.5 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] hover:bg-[#F1F5F9] text-left transition-colors w-full max-w-[210px] xl:max-w-[260px]"
                aria-expanded={switcherOpen}
                aria-haspopup="listbox"
              >
                <div className="w-7 h-7 rounded-[8px] bg-[#002848] text-white flex items-center justify-center shrink-0">
                  <Building2 size={14} />
                </div>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[#002848] truncate leading-tight">
                    {activeBusiness?.name || 'Select Workspace'}
                  </p>
                  <p className="text-[11px] text-[#64748B] truncate leading-tight hidden sm:block">
                    {activeBusiness?.slug || 'No workspace'}
                  </p>
                </div>
                <ChevronDown
                  size={15}
                  className={`text-[#64748B] shrink-0 transition-transform ${
                    switcherOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {switcherOpen && (
                <div
                  id="workspace-switcher-menu"
                  className="absolute left-0 mt-2 w-[280px] rounded-[16px] bg-white border border-[#E5E7EB] shadow-xl py-2 z-50"
                  role="listbox"
                  aria-label="Switch business workspace"
                >
                  <p className="px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Your Workspaces ({workspaces.length})
                  </p>
                  <div className="max-h-[240px] overflow-y-auto px-1.5 space-y-0.5">
                    {workspaces.map((ws) => {
                      const isCurrent = ws.businessId === activeBusinessId;
                      return (
                        <button
                          key={ws.businessId}
                          type="button"
                          onClick={() => handleSelectWorkspace(ws.businessId)}
                          className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] text-left transition-colors ${
                            isCurrent
                              ? 'bg-[#E6F7F7] text-[#002848]'
                              : 'hover:bg-[#F8FAFC] text-[#111827]'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-[13px] font-semibold truncate">
                              {ws.business?.name}
                            </p>
                            <p className="text-[11px] text-[#64748B] capitalize">
                              {ws.role} • {ws.settings?.currency_code || 'INR'}
                            </p>
                          </div>
                          {isCurrent && (
                            <Check size={16} className="text-[#009898] shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-2 pt-2 border-t border-[#E5E7EB] px-2">
                    <button
                      id="workspace-switcher-new-btn"
                      type="button"
                      onClick={() => {
                        setSwitcherOpen(false);
                        setCreateModalOpen(true);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-[10px] text-[13px] font-semibold text-[#009898] hover:bg-[#E6F7F7]/60 transition-colors"
                    >
                      <Plus size={16} />
                      New Workspace
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Active Role Badge */}
            {activeRole && (
              <span
                id="active-role-badge"
                className={`hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold capitalize shrink-0 ${getRoleBadgeClass(
                  activeRole
                )}`}
              >
                {activeRole}
              </span>
            )}
          </div>

          {/* Right: User Display + Sign Out */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="flex items-center gap-2.5 pr-1">
              <div
                className="w-8 h-8 rounded-full bg-[#002848] text-white flex items-center justify-center text-[12px] font-bold shrink-0"
                title={displayName}
              >
                {getInitials(profile?.full_name || user?.user_metadata?.full_name, user?.email)}
              </div>
              <div className="hidden sm:block text-right max-w-[160px]">
                <p
                  id="header-user-name"
                  className="text-[13px] font-semibold text-[#002848] truncate leading-tight"
                >
                  {displayName}
                </p>
                {user?.email && displayName !== user.email && (
                  <p className="text-[11px] text-[#64748B] truncate leading-tight">
                    {user.email}
                  </p>
                )}
              </div>
            </div>

            <button
              id="header-signout-btn"
              type="button"
              disabled={signingOut}
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] border border-[#E5E7EB] bg-white hover:bg-[#FEF2F2] hover:border-[#FECACA] hover:text-[#DC2626] text-[#475569] text-[13px] font-semibold transition-colors disabled:opacity-60"
              title="Sign Out"
            >
              {signingOut ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <LogOut size={15} />
              )}
              <span className="hidden md:inline">Sign Out</span>
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto print:p-0 print:overflow-visible">
          <div className="max-w-[1280px] mx-auto print:max-w-none">
            {children ?? <Outlet />}
          </div>
        </main>
      </div>

      {/* Create New Workspace Modal */}
      <CreateWorkspaceModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onCreated={() => navigate('/app')}
      />
    </div>
  );
}
