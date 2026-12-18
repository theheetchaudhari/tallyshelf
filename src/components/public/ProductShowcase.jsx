import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Boxes,
  FileText,
  History,
  LayoutDashboard,
  Palette,
  SlidersHorizontal,
} from 'lucide-react';
import InvoiceA4Preview from '../invoices/InvoiceA4Preview';
import { createInitialDemoState } from '../../demo/demoSeedData';
import { computeDashboardAnalytics } from '../../utils/dashboardMetrics';
import { formatCurrency, formatQuantity, getStockStatus } from '../../utils/inventoryMetrics';
import {
  INVOICE_STATUS_META,
  PAYMENT_STATUS_META,
  formatDateIN,
  formatMoney,
} from '../../utils/invoiceCalculations';

const SHOWCASE_TABS = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    title: 'Business Overview & Analytics',
    summary:
      'Monitor inventory value, invoice totals, collected payments, and stock alerts at a glance.',
    icon: LayoutDashboard,
    demoPath: '/demo',
  },
  {
    id: 'inventory',
    label: 'Inventory',
    title: 'Products, Quantities & Low-Stock Indicators',
    summary:
      'Filter by category or stock health and spot low-stock or out-of-stock SKUs immediately.',
    icon: Boxes,
    demoPath: '/demo/inventory',
  },
  {
    id: 'stock-history',
    label: 'Stock History',
    title: 'Stock Additions, Adjustments & Movements',
    summary:
      'Every stock-in, manual adjustment, and invoice sale is recorded with before and after quantities.',
    icon: History,
    demoPath: '/demo/stock-history',
  },
  {
    id: 'invoices',
    label: 'Invoices',
    title: 'Invoice Creation, Payment Status & PDF Design',
    summary:
      'Track draft, unpaid, partially paid, and paid invoices with clear payment records.',
    icon: FileText,
    demoPath: '/demo/invoices',
  },
  {
    id: 'design-studio',
    label: 'Design Studio',
    title: 'Customized Professional Invoices',
    summary:
      'Choose a template preset, configure brand colors and header text, and preview your A4 layout live.',
    icon: Palette,
    demoPath: '/demo/design-studio',
  },
];

export default function ProductShowcase() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [studioPresetIndex, setStudioPresetIndex] = useState(0);

  const data = useMemo(() => {
    const seed = createInitialDemoState();
    const analytics = computeDashboardAnalytics({
      inventoryItems: seed.products,
      invoices: seed.invoices,
      customersCount: seed.customers.length,
      locale: seed.settings.currency_locale,
    });
    const productsWithStatus = seed.products.map((p) => ({
      ...p,
      status: getStockStatus(p.quantity, p.low_stock_threshold),
    }));
    return { seed, analytics, productsWithStatus };
  }, []);

  const currentTab = SHOWCASE_TABS.find((t) => t.id === activeTab) || SHOWCASE_TABS[0];
  const fmt = (val) => formatMoney(val, 'INR', 'en-IN');

  return (
    <section className="py-16 sm:py-24 bg-[#DFD9C8] border-y border-[#CCC4B0]">
      <div className="max-w-[1220px] mx-auto px-4 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="max-w-[680px]"
        >
          <p className="text-[12px] font-semibold uppercase tracking-widest text-[#009898]">
            Inside TallyShelf
          </p>
          <h2 className="mt-2 font-heading text-[28px] sm:text-[36px] font-bold text-[#002848] leading-tight">
            Built like the workspace your team uses every day
          </h2>
          <p className="mt-3 text-[15px] sm:text-[16px] text-[#475569] leading-relaxed">
            Explore the actual modules inside TallyShelf using sample data from Greenfield Supplies.
          </p>
        </motion.div>

        {/* Interactive Tab Selector */}
        <div
          role="tablist"
          aria-label="Product screens"
          className="mt-8 flex items-center gap-1.5 overflow-x-auto pb-2 no-scrollbar"
        >
          {SHOWCASE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`relative inline-flex items-center gap-2 px-4 py-2.5 rounded-[12px] text-[13px] sm:text-[14px] font-semibold whitespace-nowrap transition-colors ${
                  active ? 'text-white' : 'text-[#475569] hover:text-[#002848] hover:bg-[#D4CCB8]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="showcase-tab-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-[12px] bg-[#002848] shadow-sm"
                  />
                )}
                <Icon size={16} className="relative z-10 shrink-0" />
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Framed Product Stage */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="mt-5 rounded-[22px] border border-[#CCC4B0] bg-[#EFECE2] shadow-[0_20px_50px_rgba(0,40,72,0.09)] overflow-hidden"
        >
          {/* Window Bar */}
          <div className="px-4 sm:px-6 py-3.5 bg-white border-b border-[#E5E7EB] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <p className="text-[14px] font-bold text-[#002848]">{currentTab.title}</p>
              <p className="text-[12px] text-[#64748B]">{currentTab.summary}</p>
            </div>
            <Link
              to={currentTab.demoPath}
              className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#009898] hover:text-[#007A7A] shrink-0"
            >
              Open in Interactive Demo
              <ArrowRight size={14} />
            </Link>
          </div>

          {/* Screen Body */}
          <div className="p-4 sm:p-6">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 8, scale: 0.99 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.99 }}
                transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              >
                {activeTab === 'dashboard' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                      <div className="bg-white rounded-[14px] border border-[#E5E7EB] p-4">
                        <p className="text-[12px] font-medium text-[#64748B]">Inventory Value</p>
                        <p className="text-[22px] font-bold text-[#002848] tabular-nums mt-1">
                          {formatCurrency(data.analytics.stockPurchaseValue, 'INR', 'en-IN')}
                        </p>
                        <p className="text-[11px] text-[#64748B] mt-1">
                          Potential sales: {formatCurrency(data.analytics.potentialSalesValue, 'INR', 'en-IN')}
                        </p>
                      </div>
                      <div className="bg-white rounded-[14px] border border-[#E5E7EB] p-4">
                        <p className="text-[12px] font-medium text-[#64748B]">Low-Stock Alerts</p>
                        <p className="text-[22px] font-bold text-[#C26700] tabular-nums mt-1">
                          {data.analytics.lowStockCount + data.analytics.outOfStockCount}
                        </p>
                        <p className="text-[11px] text-[#64748B] mt-1">
                          {data.analytics.outOfStockCount} out of stock • {data.analytics.lowStockCount} low stock
                        </p>
                      </div>
                      <div className="bg-white rounded-[14px] border border-[#E5E7EB] p-4">
                        <p className="text-[12px] font-medium text-[#64748B]">Payments Received</p>
                        <p className="text-[22px] font-bold text-[#16A34A] tabular-nums mt-1">
                          {fmt(data.analytics.amountReceived)}
                        </p>
                        <p className="text-[11px] text-[#64748B] mt-1">
                          {data.analytics.collectionRatePercent}% of issued totals
                        </p>
                      </div>
                      <div className="bg-white rounded-[14px] border border-[#E5E7EB] p-4">
                        <p className="text-[12px] font-medium text-[#64748B]">Outstanding Balances</p>
                        <p className="text-[22px] font-bold text-[#C26700] tabular-nums mt-1">
                          {fmt(data.analytics.outstandingAmount)}
                        </p>
                        <p className="text-[11px] text-[#64748B] mt-1">
                          {data.analytics.unpaidCount + data.analytics.partialCount} open invoices
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      <div className="bg-white rounded-[14px] border border-[#E5E7EB] p-4">
                        <p className="text-[14px] font-bold text-[#002848] mb-3">
                          Low-Stock &amp; Out-of-Stock Priority
                        </p>
                        <div className="divide-y divide-[#F1F5F9]">
                          {data.analytics.lowStockProducts.map((item) => (
                            <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                              <div>
                                <p className="text-[13px] font-bold text-[#002848]">{item.name}</p>
                                <p className="text-[11px] text-[#64748B]">
                                  On hand: {formatQuantity(item.quantity, item.stock_unit, 'en-IN')} • Threshold:{' '}
                                  {formatQuantity(item.low_stock_threshold, item.stock_unit, 'en-IN')}
                                </p>
                              </div>
                              <span
                                className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${item.stockStatus.badgeClass}`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${item.stockStatus.dotClass}`} />
                                {item.stockStatus.label}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="bg-white rounded-[14px] border border-[#E5E7EB] p-4">
                        <p className="text-[14px] font-bold text-[#002848] mb-3">
                          Open Receivables
                        </p>
                        <div className="divide-y divide-[#F1F5F9]">
                          {data.analytics.outstandingInvoices.map((inv) => {
                            const payMeta = PAYMENT_STATUS_META[inv.payment_status];
                            return (
                              <div key={inv.id} className="py-2.5 flex items-center justify-between gap-3">
                                <div>
                                  <div className="flex items-center gap-2">
                                    <span className="text-[13px] font-bold text-[#002848]">
                                      {inv.invoice_number}
                                    </span>
                                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${payMeta.badgeClass}`}>
                                      {payMeta.label}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-[#64748B] mt-0.5">
                                    {inv.customer_name} • Due {formatDateIN(inv.due_date, 'en-IN')}
                                  </p>
                                </div>
                                <span className="text-[13px] font-bold text-[#C26700] tabular-nums">
                                  {fmt(inv.outstanding_amount)}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'inventory' && (
                  <div className="bg-white rounded-[14px] border border-[#E5E7EB] overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-[#E5E7EB] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                            <th className="py-3 px-4">Product</th>
                            <th className="py-3 px-4">Category</th>
                            <th className="py-3 px-4 text-right">Available</th>
                            <th className="py-3 px-4 text-right">Threshold</th>
                            <th className="py-3 px-4 text-right">Selling Price</th>
                            <th className="py-3 px-4">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F1F5F9] text-[13px]">
                          {data.productsWithStatus.map((p) => (
                            <tr key={p.id} className="hover:bg-[#F8FAFC]">
                              <td className="py-3 px-4">
                                <p className="font-bold text-[#002848]">{p.name}</p>
                                <p className="font-mono text-[11px] text-[#64748B]">{p.sku}</p>
                              </td>
                              <td className="py-3 px-4 text-[#475569]">{p.category_name}</td>
                              <td className="py-3 px-4 text-right font-semibold text-[#002848] tabular-nums">
                                {formatQuantity(p.quantity, p.stock_unit, 'en-IN')}
                              </td>
                              <td className="py-3 px-4 text-right text-[#64748B] tabular-nums">
                                {formatQuantity(p.low_stock_threshold, p.stock_unit, 'en-IN')}
                              </td>
                              <td className="py-3 px-4 text-right font-semibold text-[#002848] tabular-nums">
                                {formatCurrency(p.price, 'INR', 'en-IN')}
                              </td>
                              <td className="py-3 px-4">
                                <span
                                  className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${p.status.badgeClass}`}
                                >
                                  <span className={`w-1.5 h-1.5 rounded-full ${p.status.dotClass}`} />
                                  {p.status.label}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {activeTab === 'stock-history' && (
                  <div className="bg-white rounded-[14px] border border-[#E5E7EB] overflow-hidden">
                    <div className="divide-y divide-[#F1F5F9]">
                      {data.seed.movements.slice(0, 6).map((mov) => {
                        const isIn = mov.movement_type === 'stock_in';
                        const isSale = mov.movement_type === 'invoice_sale';
                        return (
                          <div
                            key={mov.id}
                            className="p-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
                          >
                            <div className="flex items-start gap-3">
                              <span
                                className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full shrink-0 ${
                                  isIn
                                    ? 'bg-[#DCFCE7] text-[#16A34A] border border-[#BBF7D0]'
                                    : isSale
                                    ? 'bg-[#E6F7F7] text-[#007A7A] border border-[#99E2E2]'
                                    : 'bg-[#FFF4E5] text-[#C26700] border border-[#FED7AA]'
                                }`}
                              >
                                {isIn ? (
                                  <ArrowUpRight size={12} />
                                ) : isSale ? (
                                  <ArrowDownRight size={12} />
                                ) : (
                                  <SlidersHorizontal size={11} />
                                )}
                                {isIn ? 'Stock In' : isSale ? 'Invoice Sale' : 'Adjustment'}
                              </span>
                              <div>
                                <p className="text-[13px] font-bold text-[#002848]">
                                  {mov.product_name}{' '}
                                  <span className="font-mono text-[11px] font-normal text-[#64748B]">
                                    ({mov.sku})
                                  </span>
                                </p>
                                <p className="text-[12px] text-[#64748B]">{mov.reason}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-4 text-[12px] tabular-nums shrink-0">
                              <span
                                className={`font-bold ${
                                  mov.quantity_delta >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                                }`}
                              >
                                {mov.quantity_delta >= 0 ? `+${mov.quantity_delta}` : mov.quantity_delta}{' '}
                                {mov.stock_unit}
                              </span>
                              <span className="text-[#64748B]">
                                {mov.quantity_before} → <strong className="text-[#002848]">{mov.quantity_after}</strong>
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {activeTab === 'invoices' && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                    <div className="lg:col-span-7 bg-white rounded-[14px] border border-[#E5E7EB] divide-y divide-[#F1F5F9]">
                      {data.seed.invoices.map((inv) => {
                        const statusMeta = INVOICE_STATUS_META[inv.status];
                        const payMeta = PAYMENT_STATUS_META[inv.payment_status];
                        return (
                          <div
                            key={inv.id}
                            className="p-3.5 sm:px-4 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-[13px] font-bold text-[#002848]">
                                  {inv.invoice_number}
                                </span>
                                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${statusMeta.badgeClass}`}>
                                  {statusMeta.label}
                                </span>
                                {inv.status === 'issued' && (
                                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${payMeta.badgeClass}`}>
                                    {payMeta.label}
                                  </span>
                                )}
                              </div>
                              <p className="text-[12px] text-[#64748B] mt-0.5 truncate">
                                {inv.customer_name} • {formatDateIN(inv.invoice_date, 'en-IN')}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="text-[13px] font-bold text-[#002848] tabular-nums">
                                {fmt(inv.total_amount)}
                              </p>
                              <p className="text-[11px] text-[#64748B] tabular-nums">
                                {inv.status === 'draft'
                                  ? 'Not issued'
                                  : inv.outstanding_amount > 0
                                  ? `Due ${fmt(inv.outstanding_amount)}`
                                  : 'Settled'}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="lg:col-span-5 bg-white rounded-[14px] border border-[#E5E7EB] p-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-2 px-1">
                        A4 Invoice Preview ({data.seed.invoices[2].invoice_number})
                      </p>
                      <div className="max-h-[340px] overflow-hidden rounded-[10px] border border-[#E2E8F0]">
                        <InvoiceA4Preview
                          invoice={data.seed.invoices[2]}
                          items={data.seed.invoices[2].items}
                          business={data.seed.business}
                          settings={data.seed.settings}
                          theme={data.seed.themes[0]}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'design-studio' && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    <div className="lg:col-span-4 space-y-3">
                      <div className="bg-white rounded-[14px] border border-[#E5E7EB] p-4 space-y-3">
                        <p className="text-[13px] font-bold text-[#002848]">
                          Template Presets
                        </p>
                        {data.seed.themes.map((theme, idx) => {
                          const selected = idx === studioPresetIndex;
                          return (
                            <button
                              key={theme.id}
                              type="button"
                              onClick={() => setStudioPresetIndex(idx)}
                              className={`w-full text-left p-3 rounded-[12px] border transition-colors ${
                                selected
                                  ? 'border-[#009898] bg-[#E6F7F7]/60'
                                  : 'border-[#E5E7EB] bg-[#F8FAFC] hover:bg-white'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-[13px] font-bold text-[#002848]">
                                  {theme.name}
                                </span>
                                <span className="flex items-center gap-1">
                                  <span
                                    className="w-3.5 h-3.5 rounded-full border border-black/10"
                                    style={{ backgroundColor: theme.primary_color }}
                                  />
                                  <span
                                    className="w-3.5 h-3.5 rounded-full border border-black/10"
                                    style={{ backgroundColor: theme.accent_color }}
                                  />
                                </span>
                              </div>
                              <p className="text-[11px] text-[#64748B] mt-1">
                                Header: {theme.header_text}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="lg:col-span-8 bg-white rounded-[14px] border border-[#E5E7EB] p-3">
                      <div className="max-h-[390px] overflow-hidden rounded-[10px] border border-[#E2E8F0]">
                        <InvoiceA4Preview
                          invoice={{
                            ...data.seed.invoices[0],
                            theme_snapshot: data.seed.themes[studioPresetIndex],
                          }}
                          items={data.seed.invoices[0].items}
                          business={data.seed.business}
                          settings={data.seed.settings}
                          theme={data.seed.themes[studioPresetIndex]}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
