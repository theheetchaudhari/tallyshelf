import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Building2,
  FileText,
  History,
  Loader2,
  Package,
  Plus,
  Settings,
  Users,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useWorkspace } from '../contexts/WorkspaceContext';

const QUICK_LINKS = [
  {
    title: 'Product Catalog',
    description: 'Manage SKUs, pricing, units, and categories.',
    to: '/app/products',
    icon: Package,
    tileBg: 'bg-[#EBF2F7]',
    tileText: 'text-[#002848]',
  },
  {
    title: 'Inventory Levels',
    description: 'Record stock-in, adjustments, and thresholds.',
    to: '/app/inventory',
    icon: Boxes,
    tileBg: 'bg-[#E6F7F7]',
    tileText: 'text-[#009898]',
  },
  {
    title: 'Stock History',
    description: 'Audit append-only inventory movements.',
    to: '/app/stock-history',
    icon: History,
    tileBg: 'bg-[#F1F5F9]',
    tileText: 'text-[#002848]',
  },
  {
    title: 'Customers',
    description: 'Maintain saved billing contacts & GST/tax IDs.',
    to: '/app/customers',
    icon: Users,
    tileBg: 'bg-[#E6F7F7]',
    tileText: 'text-[#009898]',
  },
  {
    title: 'Invoices',
    description: 'Create drafts, issue invoices, and record payments.',
    to: '/app/invoices',
    icon: FileText,
    tileBg: 'bg-[#FFF4E5]',
    tileText: 'text-[#F88800]',
  },
  {
    title: 'Workspace Settings',
    description: 'Configure business profile, tax, prefixes, and team.',
    to: '/app/settings',
    icon: Settings,
    tileBg: 'bg-[#EBF2F7]',
    tileText: 'text-[#002848]',
  },
];

export default function DashboardPage() {
  const { profile, user } = useAuth();
  const {
    activeBusiness,
    activeBusinessId,
    activeSettings,
    activeRole,
    hasRole,
  } = useWorkspace();

  const [metrics, setMetrics] = useState({
    productsCount: 0,
    lowStockCount: 0,
    customersCount: 0,
    invoicesCount: 0,
  });
  const [loadingMetrics, setLoadingMetrics] = useState(true);
  const [metricsError, setMetricsError] = useState('');

  const loadMetrics = useCallback(async () => {
    if (!activeBusinessId) {
      setLoadingMetrics(false);
      return;
    }

    setLoadingMetrics(true);
    setMetricsError('');

    try {
      const [productsRes, balancesRes, customersRes, invoicesRes] =
        await Promise.all([
          supabase
            .from('products')
            .select('id', { count: 'exact', head: true })
            .eq('business_id', activeBusinessId)
            .is('archived_at', null),
          supabase
            .from('inventory_balances')
            .select('quantity, low_stock_threshold')
            .eq('business_id', activeBusinessId),
          supabase
            .from('customers')
            .select('id', { count: 'exact', head: true })
            .eq('business_id', activeBusinessId)
            .eq('is_active', true),
          supabase
            .from('invoices')
            .select('id', { count: 'exact', head: true })
            .eq('business_id', activeBusinessId),
        ]);

      const firstError =
        productsRes.error ||
        balancesRes.error ||
        customersRes.error ||
        invoicesRes.error;

      if (firstError) {
        throw firstError;
      }

      const lowStockCount = (balancesRes.data || []).filter(
        (row) => Number(row.quantity) <= Number(row.low_stock_threshold)
      ).length;

      setMetrics({
        productsCount: productsRes.count ?? 0,
        lowStockCount,
        customersCount: customersRes.count ?? 0,
        invoicesCount: invoicesRes.count ?? 0,
      });
    } catch (err) {
      setMetricsError(err.message || 'Could not load workspace summary metrics.');
    } finally {
      setLoadingMetrics(false);
    }
  }, [activeBusinessId]);

  useEffect(() => {
    loadMetrics();
  }, [loadMetrics]);

  const greetingName =
    profile?.full_name || user?.user_metadata?.full_name || 'there';

  const kpiCards = [
    {
      label: 'Active Products',
      value: metrics.productsCount,
      note: 'Unarchived catalog SKUs',
      icon: Package,
      tileBg: 'bg-[#EBF2F7]',
      tileText: 'text-[#002848]',
    },
    {
      label: 'Low Stock Alerts',
      value: metrics.lowStockCount,
      note: 'Items at or below threshold',
      icon: AlertTriangle,
      tileBg: 'bg-[#FFF4E5]',
      tileText: 'text-[#F88800]',
    },
    {
      label: 'Saved Customers',
      value: metrics.customersCount,
      note: 'Active billing contacts',
      icon: Users,
      tileBg: 'bg-[#E6F7F7]',
      tileText: 'text-[#009898]',
    },
    {
      label: 'Total Invoices',
      value: metrics.invoicesCount,
      note: 'Draft, issued, and cancelled',
      icon: FileText,
      tileBg: 'bg-[#EBF2F7]',
      tileText: 'text-[#002848]',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Workspace Hero Banner */}
      <section className="bg-[#002848] rounded-[20px] p-6 sm:p-8 text-white relative overflow-hidden">
        <div className="absolute -top-12 -right-12 w-48 h-48 rounded-full bg-[#009898]/20 blur-2xl pointer-events-none" />
        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[12px] font-semibold text-[#00A0A0] mb-3">
              <Building2 size={14} />
              <span>{activeBusiness?.legal_name || activeBusiness?.name}</span>
              <span className="text-white/40">•</span>
              <span className="capitalize text-white">{activeRole || 'member'}</span>
            </div>
            <h2 className="text-[24px] sm:text-[28px] font-bold leading-tight">
              Welcome back, {greetingName}
            </h2>
            <p className="text-[14px] text-[#CBD5E1] mt-1.5 max-w-[600px]">
              Everything shown here is isolated to{' '}
              <span className="font-semibold text-white">{activeBusiness?.name}</span>.
              Use the top switcher anytime to change workspaces.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/app/invoices/new"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[12px] bg-[#F88800] hover:bg-[#DC7600] text-white text-[14px] font-semibold transition-colors shadow-sm"
            >
              <Plus size={16} />
              New Invoice
            </Link>
            {hasRole(['owner', 'admin']) && (
              <Link
                to="/app/settings"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[12px] bg-white/10 hover:bg-white/15 border border-white/20 text-white text-[14px] font-semibold transition-colors"
              >
                <Settings size={16} />
                Settings
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Metrics Error */}
      {metricsError && (
        <div className="rounded-[14px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 flex items-center justify-between gap-3 text-[13px] text-[#DC2626]">
          <span>{metricsError}</span>
          <button
            type="button"
            onClick={loadMetrics}
            className="font-semibold underline shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* KPI Row */}
      <section>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {kpiCards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.label}
                className="bg-white rounded-[16px] border border-[#E5E7EB] p-5 shadow-sm hover:shadow-md transition-shadow"
              >
                <div className="flex items-center justify-between mb-4">
                  <div
                    className={`w-11 h-11 rounded-[12px] ${card.tileBg} flex items-center justify-center`}
                  >
                    <Icon size={21} className={card.tileText} />
                  </div>
                  {loadingMetrics && (
                    <Loader2 size={16} className="animate-spin text-[#94A3B8]" />
                  )}
                </div>
                <p className="text-[13px] font-medium text-[#64748B]">{card.label}</p>
                <p className="text-[30px] font-bold text-[#002848] tabular-nums leading-tight mt-1">
                  {loadingMetrics ? '—' : card.value}
                </p>
                <p className="text-[12px] text-[#94A3B8] mt-1.5">{card.note}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Workspace Configuration Snapshot + Quick Links */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {QUICK_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className="bg-white rounded-[16px] border border-[#E5E7EB] p-5 shadow-sm hover:shadow-md hover:border-[#009898]/50 transition-all group flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div
                      className={`w-10 h-10 rounded-[12px] ${item.tileBg} flex items-center justify-center`}
                    >
                      <Icon size={19} className={item.tileText} />
                    </div>
                    <ArrowRight
                      size={16}
                      className="text-[#94A3B8] group-hover:text-[#009898] group-hover:translate-x-0.5 transition-all"
                    />
                  </div>
                  <h3 className="text-[15px] font-bold text-[#002848] group-hover:text-[#009898] transition-colors">
                    {item.title}
                  </h3>
                  <p className="text-[13px] text-[#64748B] mt-1 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>

        {/* Workspace Configuration Summary */}
        <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-6 shadow-sm flex flex-col justify-between">
          <div>
            <h3 className="text-[16px] font-bold text-[#002848]">
              Workspace Configuration
            </h3>
            <p className="text-[12px] text-[#64748B] mt-0.5">
              Active billing &amp; catalog defaults
            </p>

            <dl className="mt-5 space-y-3 text-[13px]">
              <div className="flex items-center justify-between py-2 border-b border-[#F1F5F9]">
                <dt className="text-[#64748B]">Currency</dt>
                <dd className="font-semibold text-[#002848] font-mono">
                  {activeSettings?.currency_code || 'INR'}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-[#F1F5F9]">
                <dt className="text-[#64748B]">Financial Year</dt>
                <dd className="font-semibold text-[#002848]">
                  {activeSettings?.financial_year_type === 'jan_dec'
                    ? 'Jan – Dec'
                    : 'Apr – Mar'}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-[#F1F5F9]">
                <dt className="text-[#64748B]">SKU Prefix</dt>
                <dd className="font-semibold text-[#002848] font-mono">
                  {activeSettings?.sku_prefix || 'SKU-'}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-[#F1F5F9]">
                <dt className="text-[#64748B]">Invoice Prefix</dt>
                <dd className="font-semibold text-[#002848] font-mono">
                  {activeSettings?.invoice_prefix || 'INV'}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-[#64748B]">Tax Charging</dt>
                <dd>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                      activeSettings?.tax_enabled
                        ? 'bg-[#DCFCE7] text-[#16A34A] border-[#BBF7D0]'
                        : 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]'
                    }`}
                  >
                    {activeSettings?.tax_enabled
                      ? `${activeSettings.tax_label || 'Tax'} (${activeSettings.default_tax_rate ?? 0}%)`
                      : 'Disabled'}
                  </span>
                </dd>
              </div>
            </dl>
          </div>

          <Link
            to="/app/settings"
            className="mt-6 w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] hover:bg-[#F1F5F9] text-[13px] font-semibold text-[#002848] transition-colors"
          >
            <Settings size={15} />
            Manage Workspace Settings
          </Link>
        </div>
      </section>
    </div>
  );
}
