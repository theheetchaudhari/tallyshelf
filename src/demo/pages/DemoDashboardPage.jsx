import { useMemo } from 'react';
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
  Package,
  Palette,
  Users,
  Wallet,
} from 'lucide-react';
import { useDemo } from '../DemoContext';
import { computeDashboardAnalytics } from '../../utils/dashboardMetrics';
import { formatCurrency, formatQuantity } from '../../utils/inventoryMetrics';
import { PAYMENT_STATUS_META, formatDateIN, formatMoney } from '../../utils/invoiceCalculations';

const DEMO_QUICK_LINKS = [
  {
    title: 'Inventory Levels',
    description: 'Try Stock-In or Adjustments on Screws, Copper Wire, LED Bulbs, and Office Paper.',
    to: '/demo/inventory',
    icon: Boxes,
    tileBg: 'bg-[#E6F7F7]',
    tileText: 'text-[#009898]',
  },
  {
    title: 'Stock History',
    description: 'Inspect every stock-in, adjustment, and invoice deduction.',
    to: '/demo/stock-history',
    icon: History,
    tileBg: 'bg-[#F1F5F9]',
    tileText: 'text-[#002848]',
  },
  {
    title: 'Customers',
    description: 'Browse sample billing contacts or add a sample customer.',
    to: '/demo/customers',
    icon: Users,
    tileBg: 'bg-[#E6F7F7]',
    tileText: 'text-[#009898]',
  },
  {
    title: 'Invoices',
    description: 'Explore draft, unpaid, partially paid, and paid sample invoices.',
    to: '/demo/invoices',
    icon: FileText,
    tileBg: 'bg-[#FFF4E5]',
    tileText: 'text-[#F88800]',
  },
  {
    title: 'Design Studio',
    description: 'Preview customized invoice templates live on an A4 sheet.',
    to: '/demo/design-studio',
    icon: Palette,
    tileBg: 'bg-[#EBF2F7]',
    tileText: 'text-[#002848]',
  },
];

export default function DemoDashboardPage() {
  const { business, settings, products, invoices, customers } = useDemo();
  const currencyCode = settings.currency_code;
  const currencyLocale = settings.currency_locale;

  const analytics = useMemo(
    () =>
      computeDashboardAnalytics({
        inventoryItems: products,
        invoices,
        customersCount: customers.length,
        locale: currencyLocale,
      }),
    [products, invoices, customers.length, currencyLocale]
  );

  const fmt = (val) => formatMoney(val, currencyCode, currencyLocale);
  const totalAlertItems = analytics.lowStockCount + analytics.outOfStockCount;
  const awaitingPaymentCount = analytics.unpaidCount + analytics.partialCount;
  const topMonths = analytics.monthlySummary.slice(0, 6);
  const maxMonthlySales = topMonths.reduce(
    (max, row) => (row.totalSales > max ? row.totalSales : max),
    0
  );

  const unitSummaryText = analytics.unitTotals
    .slice(0, 4)
    .map((u) => formatQuantity(u.totalQuantity, u.unit, currencyLocale))
    .join(' • ');

  return (
    <div className="space-y-6">
      {/* Workspace Hero Banner */}
      <section className="bg-[#002848] rounded-[20px] p-6 sm:p-8 text-white relative overflow-hidden">
        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[12px] font-semibold text-[#00D4D4] mb-3">
              <Building2 size={14} />
              <span>{business.name}</span>
              <span className="text-white/40">•</span>
              <span className="text-white">Interactive Sample</span>
            </div>
            <h2 className="text-[24px] sm:text-[28px] font-bold leading-tight">
              Welcome to Greenfield Supplies
            </h2>
            <p className="text-[14px] text-[#CBD5E1] mt-1.5 max-w-[620px]">
              Explore live inventory valuation, low-stock alerts, stock movements, and invoice tracking using preloaded sample records.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/demo/inventory"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[12px] bg-white/10 hover:bg-white/15 border border-white/20 text-white text-[13px] font-semibold transition-colors"
            >
              <Package size={15} />
              Try Stock In
            </Link>
            <Link
              to="/demo/invoices"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[12px] bg-[#F88800] hover:bg-[#DC7600] text-white text-[14px] font-semibold transition-colors shadow-sm"
            >
              <FileText size={15} />
              Inspect Invoices
            </Link>
          </div>
        </div>
      </section>

      {/* Primary KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-[12px] bg-[#EBF2F7] flex items-center justify-center">
              <Boxes size={20} className="text-[#002848]" />
            </div>
          </div>
          <p className="text-[13px] font-medium text-[#64748B]">Inventory Value</p>
          <p className="text-[24px] font-bold text-[#002848] tabular-nums mt-1">
            {formatCurrency(analytics.stockPurchaseValue, currencyCode, currencyLocale)}
          </p>
          <p className="text-[12px] text-[#64748B] mt-1.5">
            Potential Sales: {formatCurrency(analytics.potentialSalesValue, currencyCode, currencyLocale)}
          </p>
        </div>

        <Link
          to="/demo/inventory"
          className="group block bg-white rounded-[16px] border border-[#E5E7EB] p-5 shadow-sm hover:shadow-md hover:border-[#009898]/50 transition-all"
        >
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-[12px] bg-[#FFF4E5] flex items-center justify-center">
              <AlertTriangle size={20} className="text-[#F88800]" />
            </div>
            <ArrowRight size={15} className="text-[#94A3B8] group-hover:text-[#009898]" />
          </div>
          <p className="text-[13px] font-medium text-[#64748B]">Low-Stock Alerts</p>
          <p className="text-[24px] font-bold text-[#C26700] tabular-nums mt-1">
            {totalAlertItems}
          </p>
          <p className="text-[12px] text-[#64748B] mt-1.5">
            {analytics.outOfStockCount} out of stock • {analytics.lowStockCount} low stock
          </p>
        </Link>

        <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-[12px] bg-[#E6F7F7] flex items-center justify-center">
              <Wallet size={20} className="text-[#009898]" />
            </div>
          </div>
          <p className="text-[13px] font-medium text-[#64748B]">Invoice Totals (Sales)</p>
          <p className="text-[24px] font-bold text-[#002848] tabular-nums mt-1">
            {fmt(analytics.totalSales)}
          </p>
          <p className="text-[12px] text-[#64748B] mt-1.5">
            {analytics.issuedCount} issued • {analytics.draftCount} draft
          </p>
        </div>

        <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-[12px] bg-[#DCFCE7] flex items-center justify-center">
              <CheckCircle2 size={20} className="text-[#16A34A]" />
            </div>
          </div>
          <p className="text-[13px] font-medium text-[#64748B]">Payments Received</p>
          <p className="text-[24px] font-bold text-[#16A34A] tabular-nums mt-1">
            {fmt(analytics.amountReceived)}
          </p>
          <p className="text-[12px] text-[#64748B] mt-1.5">
            {analytics.collectionRatePercent}% collected • {analytics.paidCount} paid • {analytics.partialCount} partial
          </p>
        </div>

        <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-[12px] bg-[#FFF4E5] flex items-center justify-center">
              <Clock size={20} className="text-[#F88800]" />
            </div>
          </div>
          <p className="text-[13px] font-medium text-[#64748B]">Outstanding Balances</p>
          <p className="text-[24px] font-bold text-[#C26700] tabular-nums mt-1">
            {fmt(analytics.outstandingAmount)}
          </p>
          <p className="text-[12px] text-[#64748B] mt-1.5">
            {awaitingPaymentCount} invoice(s) awaiting payment
          </p>
        </div>

        <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-[12px] bg-[#EBF2F7] flex items-center justify-center">
              <Users size={20} className="text-[#002848]" />
            </div>
          </div>
          <p className="text-[13px] font-medium text-[#64748B]">Active Catalog &amp; Customers</p>
          <p className="text-[22px] font-bold text-[#002848] tabular-nums mt-1">
            {analytics.totalActiveProducts} products • {analytics.customersCount} customers
          </p>
          <p className="text-[12px] text-[#64748B] mt-1.5 truncate">{unitSummaryText}</p>
        </div>
      </section>

      {/* Low Stock & Outstanding Invoices */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-5 sm:p-6 shadow-sm">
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
              to="/demo/inventory"
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#009898] hover:text-[#007A7A] shrink-0"
            >
              Manage Inventory
              <ArrowRight size={14} />
            </Link>
          </div>

          {analytics.lowStockProducts.length === 0 ? (
            <div className="py-8 text-center rounded-[12px] bg-[#F8FAFC] border border-dashed border-[#E2E8F0]">
              <CheckCircle2 size={22} className="text-[#16A34A] mx-auto mb-1.5" />
              <p className="text-[13px] font-semibold text-[#002848]">All stock levels healthy</p>
            </div>
          ) : (
            <div className="divide-y divide-[#F1F5F9]">
              {analytics.lowStockProducts.map((item) => (
                <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-[13px] font-bold text-[#002848] truncate">{item.name}</p>
                      <span className="font-mono text-[10px] font-semibold text-[#475569] bg-[#F1F5F9] border border-[#E2E8F0] px-1.5 py-0.5 rounded-[5px]">
                        {item.sku}
                      </span>
                    </div>
                    <p className="text-[12px] text-[#64748B] mt-0.5 tabular-nums">
                      On hand: <span className="font-semibold text-[#002848]">{formatQuantity(item.quantity, item.stock_unit, currencyLocale)}</span> • Threshold:{' '}
                      {formatQuantity(item.low_stock_threshold, item.stock_unit, currencyLocale)}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full shrink-0 ${item.stockStatus.badgeClass}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${item.stockStatus.dotClass}`} />
                    {item.stockStatus.label}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-5 sm:p-6 shadow-sm">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <h3 className="text-[16px] font-bold text-[#002848]">Outstanding Invoices</h3>
              <p className="text-[12px] text-[#64748B] mt-0.5">
                Click any invoice to view details or record a sample payment
              </p>
            </div>
            <Link
              to="/demo/invoices"
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#009898] hover:text-[#007A7A] shrink-0"
            >
              View All
              <ArrowRight size={14} />
            </Link>
          </div>

          {analytics.outstandingInvoices.length === 0 ? (
            <div className="py-8 text-center rounded-[12px] bg-[#F8FAFC] border border-dashed border-[#E2E8F0]">
              <CheckCircle2 size={22} className="text-[#16A34A] mx-auto mb-1.5" />
              <p className="text-[13px] font-semibold text-[#002848]">All issued invoices paid</p>
            </div>
          ) : (
            <div className="divide-y divide-[#F1F5F9]">
              {analytics.outstandingInvoices.map((inv) => {
                const payMeta = PAYMENT_STATUS_META[inv.payment_status] || PAYMENT_STATUS_META.unpaid;
                return (
                  <Link
                    key={inv.id}
                    to={`/demo/invoices/${inv.id}`}
                    className="py-3 px-2 -mx-2 rounded-[10px] hover:bg-[#F8FAFC] transition-colors flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[13px] font-bold text-[#002848]">{inv.invoice_number}</span>
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${payMeta.badgeClass}`}>
                          {payMeta.label}
                        </span>
                      </div>
                      <p className="text-[12px] text-[#64748B] mt-0.5 truncate">
                        {inv.customer_name} • Due {formatDateIN(inv.due_date, currencyLocale)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[13px] font-bold text-[#C26700] tabular-nums">
                        {fmt(inv.outstanding_amount)}
                      </p>
                      <p className="text-[11px] text-[#94A3B8] tabular-nums">
                        of {fmt(inv.total_amount)}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Monthly Sales vs Collections */}
      <section className="bg-white rounded-[16px] border border-[#E5E7EB] p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <h3 className="text-[16px] font-bold text-[#002848]">Monthly Sales vs Collections</h3>
            <p className="text-[12px] text-[#64748B]">
              Issued sample invoice totals compared with recorded payments
            </p>
          </div>
          <div className="flex items-center gap-4 text-[11px] font-semibold text-[#64748B]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#002848]" />
              Sales
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#009898]" />
              Collected
            </span>
          </div>
        </div>

        <div className="space-y-3">
          {topMonths.map((row) => {
            const salesPct = maxMonthlySales > 0 ? Math.max(6, (row.totalSales / maxMonthlySales) * 100) : 0;
            const paidPct =
              maxMonthlySales > 0 && row.amountReceived > 0
                ? Math.max(6, (row.amountReceived / maxMonthlySales) * 100)
                : 0;
            return (
              <div key={row.monthKey} className="space-y-1.5">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#002848]">
                    <Calendar size={13} className="text-[#64748B]" />
                    {row.label}
                  </span>
                  <span className="tabular-nums text-[#475569]">
                    Billed <strong className="text-[#002848]">{fmt(row.totalSales)}</strong> • Received{' '}
                    <strong className="text-[#16A34A]">{fmt(row.amountReceived)}</strong>
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-[#F1F5F9] overflow-hidden relative">
                  <div className="h-full bg-[#002848]/25 rounded-full" style={{ width: `${salesPct}%` }} />
                  <div
                    className="h-full bg-[#009898] rounded-full absolute inset-y-0 left-0"
                    style={{ width: `${paidPct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Quick Explore Grid */}
      <section>
        <h3 className="text-[15px] font-bold text-[#002848] mb-3">Explore Demo Modules</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {DEMO_QUICK_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className="group bg-white rounded-[16px] border border-[#E5E7EB] p-4 shadow-xs hover:shadow-md hover:border-[#009898]/50 transition-all flex items-start gap-3.5"
              >
                <div className={`w-10 h-10 rounded-[12px] ${item.tileBg} ${item.tileText} flex items-center justify-center shrink-0`}>
                  <Icon size={19} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[14px] font-bold text-[#002848]">{item.title}</p>
                    <ArrowRight size={14} className="text-[#94A3B8] group-hover:text-[#009898]" />
                  </div>
                  <p className="text-[12px] text-[#64748B] mt-1 leading-snug">{item.description}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
