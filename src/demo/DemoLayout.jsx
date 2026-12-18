import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Boxes,
  FileText,
  History,
  Info,
  LayoutDashboard,
  Menu,
  Palette,
  RotateCcw,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import BrandLogo from '../components/public/BrandLogo';
import { DemoProvider, useDemo } from './DemoContext';

const DEMO_NAV_ITEMS = [
  { label: 'Dashboard', to: '/demo', icon: LayoutDashboard, end: true },
  { label: 'Inventory', to: '/demo/inventory', icon: Boxes },
  { label: 'Stock History', to: '/demo/stock-history', icon: History },
  { label: 'Customers', to: '/demo/customers', icon: Users },
  { label: 'Invoices', to: '/demo/invoices', icon: FileText },
  { label: 'Design Studio', to: '/demo/design-studio', icon: Palette },
  { label: 'Authorization', to: '/demo/authorization', icon: ShieldCheck },
];

const DEMO_TITLES = [
  { prefix: '/demo/authorization', title: 'Cedar Authorization Playground' },
  { prefix: '/demo/design-studio', title: 'Invoice Design Studio' },
  { prefix: '/demo/invoices/', title: 'Invoice Details' },
  { prefix: '/demo/invoices', title: 'Invoices' },
  { prefix: '/demo/inventory', title: 'Inventory' },
  { prefix: '/demo/stock-history', title: 'Stock History' },
  { prefix: '/demo/customers', title: 'Customers' },
  { prefix: '/demo', title: 'Dashboard' },
];

function inferDemoTitle(pathname) {
  const match = DEMO_TITLES.find((item) => pathname.startsWith(item.prefix));
  return match ? match.title : 'Interactive Demo';
}

function DemoSidebarContent({ onNavigate }) {
  const { business, settings } = useDemo();

  return (
    <div className="flex flex-col h-full">
      <div className="px-5 pt-6 pb-5 border-b border-[#0A385E]">
        <div className="flex items-center justify-between gap-2">
          <Link to="/" onClick={onNavigate} className="min-w-0">
            <BrandLogo size="sm" dark subtitle={business.name} />
          </Link>
          {onNavigate && (
            <button
              type="button"
              onClick={onNavigate}
              className="p-1.5 rounded-[8px] text-[#94A3B8] hover:text-white hover:bg-[#0A385E] transition-colors lg:hidden"
              aria-label="Close demo menu"
            >
              <X size={20} />
            </button>
          )}
        </div>
      </div>

      <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Demo workspace navigation">
        <p className="px-3.5 mb-2.5 text-[11px] font-semibold uppercase tracking-widest text-[#64748B]">
          Sample Workspace
        </p>
        {DEMO_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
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

      <div className="px-4 py-4 border-t border-[#0A385E] space-y-3">
        <div className="rounded-[12px] bg-[#0A385E]/70 px-3.5 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
            Demo Ledger
          </p>
          <p className="text-[13px] font-semibold text-white truncate mt-0.5">
            {business.name}
          </p>
          <div className="flex items-center gap-2 mt-1.5 text-[11px] text-[#CBD5E1]">
            <span className="font-mono bg-[#002848] px-1.5 py-0.5 rounded">
              {settings.currency_code}
            </span>
            <span className="font-mono bg-[#002848] px-1.5 py-0.5 rounded">
              Sample Data
            </span>
          </div>
        </div>

        <Link
          to="/signup"
          className="flex items-center justify-center gap-1.5 w-full py-2.5 px-3 rounded-[11px] bg-[#F88800] hover:bg-[#DC7600] text-white text-[13px] font-semibold transition-colors shadow-sm"
        >
          Get Started
          <ArrowRight size={14} />
        </Link>
      </div>
    </div>
  );
}

function DemoShellInner() {
  const location = useLocation();
  const { business, resetDemo } = useDemo();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const pageTitle = inferDemoTitle(location.pathname);

  return (
    <div className="min-h-screen bg-[#F1F5F9] flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex flex-col w-[248px] shrink-0 bg-[#002848] h-screen sticky top-0">
        <DemoSidebarContent />
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="no-print fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 bg-[#002848]/60 backdrop-blur-[1px]"
              aria-hidden="true"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 36 }}
              className="relative w-[272px] max-w-[85vw] h-full bg-[#002848] shadow-2xl z-10"
              aria-label="Demo mobile navigation"
            >
              <DemoSidebarContent onNavigate={() => setMobileOpen(false)} />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="no-print sticky top-0 z-30 h-[64px] px-4 sm:px-6 bg-white border-b border-[#E5E7EB] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-[10px] text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#002848]"
              aria-label="Open demo menu"
            >
              <Menu size={20} />
            </button>

            <h1 className="text-[15px] sm:text-[16px] font-bold text-[#002848] truncate">
              {pageTitle}
            </h1>

            <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full border border-[#FED7AA] bg-[#FFF4E5] text-[#C26700] text-[11px] font-semibold">
              {business.name} • Sample Demo
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={resetDemo}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] border border-[#E5E7EB] bg-white hover:bg-[#F8FAFC] text-[#475569] text-[12px] sm:text-[13px] font-semibold transition-colors"
              title="Reset sample data"
            >
              <RotateCcw size={14} />
              <span className="hidden sm:inline">Reset Demo</span>
            </button>

            <Link
              to="/"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] hover:bg-[#F1F5F9] text-[#002848] text-[12px] sm:text-[13px] font-semibold transition-colors"
            >
              <ArrowLeft size={14} />
              <span className="hidden md:inline">Back to Home</span>
            </Link>

            <Link
              to="/signup"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] bg-[#002848] hover:bg-[#002040] text-white text-[12px] sm:text-[13px] font-semibold transition-colors shadow-xs"
            >
              Get Started
            </Link>
          </div>
        </header>

        {/* Demo Isolation Notice Banner */}
        <div className="no-print bg-[#E6F7F7] border-b border-[#99E2E2] px-4 sm:px-6 py-2.5">
          <div className="max-w-[1280px] mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[12px] text-[#005B5B]">
            <div className="flex items-center gap-2">
              <Info size={15} className="text-[#009898] shrink-0" />
              <span>
                <strong>Interactive Sample Demo:</strong> Exploring{' '}
                <strong>{business.name}</strong> with local sample data. No account required and nothing is saved to a live database.
              </span>
            </div>
            <Link
              to="/signup"
              className="font-bold text-[#002848] hover:text-[#009898] inline-flex items-center gap-1 shrink-0"
            >
              Create your real workspace
              <ArrowRight size={13} />
            </Link>
          </div>
        </div>

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto print:p-0 print:overflow-visible">
          <div className="max-w-[1280px] mx-auto print:max-w-none">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              <Outlet />
            </motion.div>
          </div>
        </main>
      </div>
    </div>
  );
}

export default function DemoLayout() {
  return (
    <DemoProvider>
      <DemoShellInner />
    </DemoProvider>
  );
}
