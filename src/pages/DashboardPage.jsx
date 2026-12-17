import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  History,
  Loader2,
  Package,
  Plus,
  RefreshCw,
  Settings,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useWorkspace } from '../contexts/WorkspaceContext';
import { fetchDashboardAnalytics } from '../services/dashboardService';
import { formatCurrency, formatQuantity } from '../utils/inventoryMetrics';
import {
  PAYMENT_STATUS_META,
  formatDateIN,
  formatMoney,
} from '../utils/invoiceCalculations';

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

const EMPTY_ANALYTICS = {
  totalActiveProducts: 0,
  inStockCount: 0,
  lowStockCount: 0,
  outOfStockCount: 0,
  lowStockAlertsCount: 0,
  stockPurchaseValue: null,
  potentialSalesValue: null,
  potentialGrossMargin: null,
  valuedItemsCount: 0,
  missingPurchasePriceCount: 0,
  missingSellingPriceCount: 0,
  unitTotals: [],
  lowStockProducts: [],
  totalInvoices: 0,
  issuedCount: 0,
  draftCount: 0,
  cancelledCount: 0,
  totalSales: 0,
  amountReceived: 0,
  outstandingAmount: 0,
  unpaidCount: 0,
  partialCount: 0,
  paidCount: 0,
  collectionRatePercent: 0,
  outstandingInvoices: [],
  recentInvoices: [],
  monthlySummary: [],
  customersCount: 0,
};

function KPICard({
  id,
  label,
  value,
  note,
  icon: Icon,
  tileBg,
  tileText,
  valueColor = 'text-[#002848]',
  loading = false,
  to = null,
}) {
  const cardContent = (
    <>
      <div className="flex items-center justify-between mb-3.5">
        <div
          className={`w-10 h-10 rounded-[12px] ${tileBg} flex items-center justify-center shrink-0`}
        >
          <Icon size={20} className={tileText} />
        </div>
        <div className="flex items-center gap-2">
          {loading && <Loader2 size={15} className="animate-spin text-[#94A3B8]" />}
          {to && (
            <ArrowRight
              size={15}
              className="text-[#94A3B8] group-hover:text-[#009898] group-hover:translate-x-0.5 transition-all"
            />
          )}
        </div>
      </div>
      <p className="text-[13px] font-medium text-[#64748B]">{label}</p>
      <p
        className={`text-[24px] sm:text-[26px] font-bold tabular-nums leading-tight mt-1 break-words ${valueColor}`}
      >
        {loading ? '—' : value}
      </p>
      <p className="text-[12px] text-[#64748B] mt-1.5 leading-snug">{note}</p>
    </>
  );

  if (to) {
    return (
      <Link
        id={id}
        to={to}
        className="group block bg-white rounded-[16px] border border-[#E5E7EB] p-5 shadow-sm hover:shadow-md hover:border-[#009898]/50 transition-all"
      >
        {cardContent}
      </Link>
    );
  }

  return (
    <div
      id={id}
      className="bg-white rounded-[16px] border border-[#E5E7EB] p-5 shadow-sm hover:shadow-md transition-shadow"
    >
      {cardContent}
    </div>
  );
}

export default function DashboardPage() {
  const { profile, user } = useAuth();
  const {
    activeBusiness,
    activeBusinessId,
    activeSettings,
    activeRole,
    hasRole,
  } = useWorkspace();

  const currencyCode = activeSettings?.currency_code || 'INR';
  const currencyLocale = activeSettings?.currency_locale || 'en-IN';

  const [analytics, setAnalytics] = useState(EMPTY_ANALYTICS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const requestIdRef = useRef(0);

  const loadAnalytics = useCallback(async () => {
    const requestId = ++requestIdRef.current;

    if (!activeBusinessId) {
      setAnalytics(EMPTY_ANALYTICS);
      setLoading(false);
      setError('');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const data = await fetchDashboardAnalytics(activeBusinessId, {
        locale: currencyLocale,
      });
      if (requestId === requestIdRef.current) {
        setAnalytics(data);
      }
    } catch (err) {
      if (requestId === requestIdRef.current) {
        setError(err.message || 'Could not load workspace analytics.');
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [activeBusinessId, currencyLocale]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const greetingName =
    profile?.full_name || user?.user_metadata?.full_name || 'there';

  const inventoryValueDisplay =
    analytics.totalActiveProducts === 0
      ? formatCurrency(0, currencyCode, currencyLocale)
      : analytics.stockPurchaseValue !== null
      ? formatCurrency(analytics.stockPurchaseValue, currencyCode, currencyLocale)
      : 'Not configured';

  const potentialSalesDisplay =
    analytics.totalActiveProducts === 0
      ? formatCurrency(0, currencyCode, currencyLocale)
      : analytics.potentialSalesValue !== null
      ? formatCurrency(analytics.potentialSalesValue, currencyCode, currencyLocale)
      : 'Not configured';

  const inventoryValueNote = loading
    ? 'Calculating inventory valuation…'
    : error
    ? 'Unable to load inventory valuation'
    : analytics.missingPurchasePriceCount > 0
    ? `Potential Sales: ${potentialSalesDisplay} • ${analytics.missingPurchasePriceCount} missing cost`
    : `Potential Sales: ${potentialSalesDisplay}`;

  const totalAlertItems = analytics.lowStockCount + analytics.outOfStockCount;
  const awaitingPaymentCount = analytics.unpaidCount + analytics.partialCount;

  const unitSummaryText =
    analytics.unitTotals.length === 0
      ? 'No stocked units recorded yet'
      : (() => {
          const preview = analytics.unitTotals
            .slice(0, 4)
            .map((u) => formatQuantity(u.totalQuantity, u.unit, currencyLocale));
          const extra = analytics.unitTotals.length - preview.length;
          return extra > 0
            ? `${preview.join(' • ')} • +${extra} more`
            : preview.join(' • ');
        })();

  const topLowStockProducts = analytics.lowStockProducts.slice(0, 6);
  const topOutstandingInvoices = analytics.outstandingInvoices.slice(0, 6);
  const topMonths = analytics.monthlySummary.slice(0, 6);
  const maxMonthlySales = topMonths.reduce(
    (max, row) => (row.totalSales > max ? row.totalSales : max),
    0
  );

  return (
    <div id="dashboard-page" className="space-y-6">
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
              Real-time inventory valuation, stock alerts, and billing metrics for{' '}
              <span className="font-semibold text-white">{activeBusiness?.name}</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={loadAnalytics}
              disabled={loading}
              aria-label="Refresh dashboard analytics"
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-[12px] bg-white/10 hover:bg-white/15 border border-white/20 text-white text-[13px] font-semibold transition-colors disabled:opacity-60"
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
              Refresh
            </button>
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
      {error && (
        <div
          role="alert"
          className="rounded-[14px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 flex items-center justify-between gap-3 text-[13px] text-[#DC2626]"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={loadAnalytics}
            className="font-semibold underline shrink-0 hover:text-[#991B1B]"
          >
            Retry
          </button>
        </div>
      )}

      {/* Primary KPI Cards (6-card responsive grid) */}
      <section aria-label="Workspace key performance indicators">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          <KPICard
            id="kpi-inventory-value"
            label="Inventory Value"
            value={error ? '—' : inventoryValueDisplay}
            note={inventoryValueNote}
            icon={Boxes}
            tileBg="bg-[#EBF2F7]"
            tileText="text-[#002848]"
            loading={loading}
          />

          <KPICard
            id="kpi-low-stock-alerts"
            label="Low-Stock Alerts"
            value={error ? '—' : totalAlertItems}
            note={
              loading
                ? 'Checking stock thresholds…'
                : `${analytics.outOfStockCount} out of stock • ${analytics.lowStockCount} low stock`
            }
            icon={AlertTriangle}
            tileBg="bg-[#FFF4E5]"
            tileText="text-[#F88800]"
            valueColor={totalAlertItems > 0 ? 'text-[#C26700]' : 'text-[#002848]'}
            loading={loading}
            to="/app/inventory"
          />

          <KPICard
            id="kpi-invoice-sales"
            label="Invoice Totals (Sales)"
            value={error ? '—' : formatMoney(analytics.totalSales, currencyCode, currencyLocale)}
            note={
              loading
                ? 'Aggregating issued invoices…'
                : `${analytics.issuedCount} issued • ${analytics.draftCount} draft • ${analytics.cancelledCount} cancelled`
            }
            icon={Wallet}
            tileBg="bg-[#E6F7F7]"
            tileText="text-[#009898]"
            loading={loading}
          />

          <KPICard
            id="kpi-payments-received"
            label="Payments Received"
            value={
              error
                ? '—'
                : formatMoney(analytics.amountReceived, currencyCode, currencyLocale)
            }
            note={
              loading
                ? 'Calculating collections…'
                : `${analytics.collectionRatePercent}% collected • ${analytics.paidCount} paid • ${analytics.partialCount} partial`
            }
            icon={CheckCircle2}
            tileBg="bg-[#DCFCE7]"
            tileText="text-[#16A34A]"
            valueColor={analytics.amountReceived > 0 ? 'text-[#16A34A]' : 'text-[#002848]'}
            loading={loading}
          />

          <KPICard
            id="kpi-outstanding-balances"
            label="Outstanding Balances"
            value={
              error
                ? '—'
                : formatMoney(analytics.outstandingAmount, currencyCode, currencyLocale)
            }
            note={
              loading
                ? 'Checking open receivables…'
                : `${awaitingPaymentCount} invoice(s) awaiting payment`
            }
            icon={Clock}
            tileBg="bg-[#FFF4E5]"
            tileText="text-[#F88800]"
            valueColor={
              analytics.outstandingAmount > 0 ? 'text-[#C26700]' : 'text-[#002848]'
            }
            loading={loading}
          />

          <KPICard
            id="kpi-catalog-customers"
            label="Active Catalog & Customers"
            value={
              error
                ? '—'
                : `${analytics.totalActiveProducts} products • ${analytics.customersCount} customers`
            }
            note={loading ? 'Loading unit stock breakdown…' : unitSummaryText}
            icon={Users}
            tileBg="bg-[#EBF2F7]"
            tileText="text-[#002848]"
            loading={loading}
          />
        </div>
      </section>

      {/* Actionable Analytics Panels: Low Stock & Outstanding Invoices */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Low-Stock & Out-of-Stock Products */}
        <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-5 sm:p-6 shadow-sm flex flex-col">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <h3 className="text-[16px] font-bold text-[#002848]">
                Low-Stock &amp; Out-of-Stock Products
              </h3>
              <p className="text-[12px] text-[#64748B] mt-0.5">
                Prioritized by out-of-stock first, then lowest threshold ratio
              </p>
            </div>
            <Link
              to="/app/inventory"
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#009898] hover:text-[#007A7A] shrink-0"
            >
              Manage Inventory
              <ArrowRight size={14} />
            </Link>
          </div>

          {loading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-[13px] text-[#64748B]">
              <Loader2 size={16} className="animate-spin text-[#009898]" />
              <span>Loading stock levels…</span>
            </div>
          ) : topLowStockProducts.length === 0 ? (
            <div className="py-10 px-4 text-center rounded-[12px] bg-[#F8FAFC] border border-dashed border-[#E2E8F0] my-auto">
              <CheckCircle2 size={24} className="text-[#16A34A] mx-auto mb-2" />
              <p className="text-[13px] font-semibold text-[#002848]">
                All inventory levels are healthy
              </p>
              <p className="text-[12px] text-[#64748B] mt-1">
                {analytics.totalActiveProducts === 0
                  ? 'Add products to track stock quantities and low-stock thresholds.'
                  : 'No active products are at or below their configured threshold.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#F1F5F9]">
              {topLowStockProducts.map((item) => {
                const status = item.stockStatus;
                return (
                  <div
                    key={item.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-[13px] font-bold text-[#002848] truncate">
                          {item.name}
                        </p>
                        {item.sku && (
                          <span className="font-mono text-[10px] font-semibold text-[#475569] bg-[#F1F5F9] border border-[#E2E8F0] px-1.5 py-0.5 rounded-[5px]">
                            {item.sku}
                          </span>
                        )}
                      </div>
                      <p className="text-[12px] text-[#64748B] mt-0.5 tabular-nums">
                        On hand:{' '}
                        <span className="font-semibold text-[#002848]">
                          {formatQuantity(item.quantity, item.stock_unit, currencyLocale)}
                        </span>{' '}
                        • Threshold:{' '}
                        {formatQuantity(
                          item.low_stock_threshold,
                          item.stock_unit,
                          currencyLocale
                        )}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full whitespace-nowrap shrink-0 ${status.badgeClass}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${status.dotClass}`} />
                      {status.label}
                    </span>
                  </div>
                );
              })}
              {analytics.lowStockProducts.length > topLowStockProducts.length && (
                <div className="pt-3 text-right">
                  <Link
                    to="/app/inventory"
                    className="text-[12px] font-semibold text-[#009898] hover:underline"
                  >
                    View all {analytics.lowStockProducts.length} alert items →
                  </Link>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Outstanding Invoices */}
        <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-5 sm:p-6 shadow-sm flex flex-col">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <h3 className="text-[16px] font-bold text-[#002848]">
                Outstanding Invoices
              </h3>
              <p className="text-[12px] text-[#64748B] mt-0.5">
                Issued bills awaiting payment, ordered by due date
              </p>
            </div>
            <Link
              to="/app/invoices"
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#009898] hover:text-[#007A7A] shrink-0"
            >
              View All Invoices
              <ArrowRight size={14} />
            </Link>
          </div>

          {loading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-[13px] text-[#64748B]">
              <Loader2 size={16} className="animate-spin text-[#009898]" />
              <span>Loading outstanding invoices…</span>
            </div>
          ) : topOutstandingInvoices.length === 0 ? (
            <div className="py-10 px-4 text-center rounded-[12px] bg-[#F8FAFC] border border-dashed border-[#E2E8F0] my-auto">
              <CheckCircle2 size={24} className="text-[#16A34A] mx-auto mb-2" />
              <p className="text-[13px] font-semibold text-[#002848]">
                No outstanding balances
              </p>
              <p className="text-[12px] text-[#64748B] mt-1">
                All issued invoices are fully settled, or no invoices have been issued yet.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#F1F5F9]">
              {topOutstandingInvoices.map((inv) => {
                const payMeta =
                  PAYMENT_STATUS_META[inv.payment_status] || PAYMENT_STATUS_META.unpaid;
                return (
                  <Link
                    key={inv.id}
                    to={`/app/invoices/${inv.id}`}
                    className="py-3 px-2 -mx-2 rounded-[10px] hover:bg-[#F8FAFC] transition-colors flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[13px] font-bold text-[#002848]">
                          {inv.invoice_number || 'Issued Invoice'}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${payMeta.badgeClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${payMeta.dotClass}`} />
                          {payMeta.label}
                        </span>
                      </div>
                      <p className="text-[12px] text-[#64748B] mt-0.5 truncate">
                        {inv.customer_name || 'Walk-in Customer'} •{' '}
                        {inv.due_date
                          ? `Due ${formatDateIN(inv.due_date, currencyLocale)}`
                          : `Issued ${formatDateIN(inv.invoice_date, currencyLocale)}`}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[13px] font-bold text-[#C26700] tabular-nums">
                        {formatMoney(inv.outstanding_amount, currencyCode, currencyLocale)}
                      </p>
                      <p className="text-[11px] text-[#94A3B8] tabular-nums">
                        of {formatMoney(inv.total_amount, currencyCode, currencyLocale)}
                      </p>
                    </div>
                  </Link>
                );
              })}
              {analytics.outstandingInvoices.length > topOutstandingInvoices.length && (
                <div className="pt-3 text-right">
                  <Link
                    to="/app/invoices"
                    className="text-[12px] font-semibold text-[#009898] hover:underline"
                  >
                    View all {analytics.outstandingInvoices.length} unpaid invoices →
                  </Link>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Monthly Sales vs Collections Mini Bar Breakdown */}
      <section className="bg-white rounded-[16px] border border-[#E5E7EB] p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <h3 className="text-[16px] font-bold text-[#002848]">
              Monthly Sales vs Collections
            </h3>
            <p className="text-[12px] text-[#64748B] mt-0.5">
              Issued invoice totals compared with collected payments across the last 6 active months
            </p>
          </div>
          <div className="flex items-center gap-4 text-[11px] font-semibold text-[#64748B]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#009898]" />
              Collected
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#002848]/20" />
              Billed Sales
            </span>
            <Calendar size={15} className="text-[#94A3B8]" />
          </div>
        </div>

        {loading ? (
          <div className="py-8 flex items-center justify-center gap-2 text-[13px] text-[#64748B]">
            <Loader2 size={16} className="animate-spin text-[#009898]" />
            <span>Building monthly summary…</span>
          </div>
        ) : topMonths.length === 0 ? (
          <div className="py-8 px-4 text-center rounded-[12px] bg-[#F8FAFC] border border-dashed border-[#E2E8F0]">
            <p className="text-[13px] font-semibold text-[#002848]">
              No issued monthly activity yet
            </p>
            <p className="text-[12px] text-[#64748B] mt-1">
              Monthly sales and collection bars appear once invoices are issued. Drafts and cancelled bills are excluded.
            </p>
          </div>
        ) : (
          <div className="space-y-3.5">
            {topMonths.map((month) => {
              const salesPct =
                maxMonthlySales > 0
                  ? Math.max(4, Math.round((month.totalSales / maxMonthlySales) * 100))
                  : 0;
              const collectedPct =
                maxMonthlySales > 0
                  ? Math.min(
                      salesPct,
                      Math.round((month.amountReceived / maxMonthlySales) * 100)
                    )
                  : 0;

              return (
                <div key={month.monthKey} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[12px]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-bold text-[#002848] w-20 shrink-0">
                        {month.monthLabel}
                      </span>
                      <span className="text-[#64748B] text-[11px]">
                        {month.invoiceCount} issued
                      </span>
                    </div>
                    <div className="flex items-center gap-3 tabular-nums text-right">
                      <span className="text-[#009898] font-semibold hidden sm:inline">
                        Collected:{' '}
                        {formatMoney(month.amountReceived, currencyCode, currencyLocale)}
                      </span>
                      <span className="font-bold text-[#002848]">
                        {formatMoney(month.totalSales, currencyCode, currencyLocale)}
                      </span>
                    </div>
                  </div>
                  <div className="h-2.5 rounded-full bg-[#F1F5F9] overflow-hidden relative">
                    <div
                      className="h-full rounded-full bg-[#002848]/20 transition-all duration-300"
                      style={{ width: `${salesPct}%` }}
                    />
                    {collectedPct > 0 && (
                      <div
                        className="h-full rounded-full bg-[#009898] transition-all duration-300 absolute inset-y-0 left-0"
                        style={{ width: `${collectedPct}%` }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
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
