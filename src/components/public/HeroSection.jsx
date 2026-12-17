import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CheckCircle2,
  FileText,
  PlayCircle,
  Wallet,
} from 'lucide-react';
import { createInitialDemoState } from '../../demo/demoSeedData';
import { computeDashboardAnalytics } from '../../utils/dashboardMetrics';
import { formatCurrency, formatQuantity, getStockStatus } from '../../utils/inventoryMetrics';
import { PAYMENT_STATUS_META, formatMoney } from '../../utils/invoiceCalculations';

const EASE = [0.22, 1, 0.36, 1];

export default function HeroSection() {
  const prefersReducedMotion = useReducedMotion();

  const preview = useMemo(() => {
    const seed = createInitialDemoState();
    const analytics = computeDashboardAnalytics({
      inventoryItems: seed.products,
      invoices: seed.invoices,
      customersCount: seed.customers.length,
      locale: seed.settings.currency_locale,
    });
    const stockRows = seed.products.slice(0, 4).map((p) => ({
      ...p,
      status: getStockStatus(p.quantity, p.low_stock_threshold),
    }));
    const featuredInvoice = seed.invoices.find((inv) => inv.payment_status === 'partial') || seed.invoices[0];
    return { seed, analytics, stockRows, featuredInvoice };
  }, []);

  const fmt = (val) => formatMoney(val, 'INR', 'en-IN');

  return (
    <section className="relative overflow-hidden pt-8 pb-16 sm:pt-12 sm:pb-24">
      {/* Subtle restrained atmospheric backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[560px] bg-[radial-gradient(ellipse_80%_55%_at_50%_-10%,rgba(0,152,152,0.09),transparent)]"
      />

      <div className="relative max-w-[1220px] mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-10 items-center">
          {/* Left Copy Column */}
          <div className="lg:col-span-5 text-left">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: EASE }}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-[#E2E8F0] shadow-xs text-[12px] font-semibold text-[#007A7A] mb-5"
            >
              <span className="w-2 h-2 rounded-full bg-[#009898]" />
              Inventory, Stock &amp; Invoicing Workspace
            </motion.div>

            {/* Line-by-line headline */}
            <h1 className="font-heading text-[36px] sm:text-[46px] xl:text-[52px] font-bold tracking-[-0.025em] text-[#002848] leading-[1.08]">
              <motion.span
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.38, delay: 0.05, ease: EASE }}
                className="block"
              >
                You run the business.
              </motion.span>
              <motion.span
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.38, delay: 0.12, ease: EASE }}
                className="block text-[#009898]"
              >
                We keep it in order.
              </motion.span>
            </h1>

            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.38, delay: 0.18, ease: EASE }}
              className="mt-5 text-[17px] sm:text-[18px] font-semibold text-[#002848] leading-snug"
            >
              Your stock. Your sales. Your business — all in one place.
            </motion.p>

            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.38, delay: 0.24, ease: EASE }}
              className="mt-3 text-[15px] sm:text-[16px] text-[#475569] leading-relaxed max-w-[490px]"
            >
              Manage inventory, track stock movements, organize customers and create
              professional invoices from one simple workspace.
            </motion.p>

            {/* Staggered CTAs */}
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.28, ease: EASE }}
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.98 }}
              >
                <Link
                  to="/signup"
                  className="inline-flex items-center justify-center gap-2 h-[48px] px-6 rounded-[13px] bg-[#002848] hover:bg-[#002040] text-white text-[15px] font-semibold shadow-[0_8px_20px_rgba(0,40,72,0.18)] transition-colors"
                >
                  Get Started
                  <ArrowRight size={17} />
                </Link>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.34, ease: EASE }}
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.98 }}
              >
                <Link
                  to="/demo"
                  className="inline-flex items-center justify-center gap-2 h-[48px] px-5 rounded-[13px] bg-white hover:bg-[#F1F5F9] border border-[#CBD5E1] text-[#002848] text-[15px] font-semibold shadow-xs transition-colors"
                >
                  <PlayCircle size={17} className="text-[#009898]" />
                  Explore Demo
                </Link>
              </motion.div>
            </div>

            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.35, delay: 0.4 }}
              className="mt-4 text-[12px] font-medium text-[#64748B]"
            >
              Explore the interactive Greenfield Supplies sample workspace without signing up.
            </motion.p>
          </div>

          {/* Right Layered Product Composition */}
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.15, ease: EASE }}
            className="lg:col-span-7 relative"
          >
            <div className="relative mx-auto max-w-[700px] lg:max-w-none pb-8 sm:pb-12">
              {/* Main Dashboard Window */}
              <div className="rounded-[22px] bg-white border border-[#E2E8F0] shadow-[0_24px_60px_rgba(0,40,72,0.12)] overflow-hidden">
                {/* Realistic App Topbar */}
                <div className="bg-[#002848] px-4 sm:px-5 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-[8px] bg-white/95 p-0.5 flex items-center justify-center overflow-hidden shrink-0">
                      <img src="/logo.svg" alt="" className="w-full h-full object-contain scale-125" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[12px] font-bold text-white truncate">
                        Greenfield Supplies
                      </p>
                      <p className="text-[10px] text-[#94A3B8] truncate">
                        Sample Preview • Operations Dashboard
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-[10px] font-semibold text-[#00D4D4] shrink-0">
                    Sample Data
                  </span>
                </div>

                {/* Dashboard Body */}
                <div className="p-4 sm:p-5 bg-[#F8FAFC] space-y-4">
                  {/* Staggered KPI Row */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {[
                      {
                        label: 'Inventory Value',
                        value: formatCurrency(preview.analytics.stockPurchaseValue, 'INR', 'en-IN'),
                        sub: `${preview.analytics.totalActiveProducts} active SKUs`,
                        icon: Boxes,
                        tile: 'bg-[#EBF2F7] text-[#002848]',
                        valColor: 'text-[#002848]',
                      },
                      {
                        label: 'Invoice Totals',
                        value: fmt(preview.analytics.totalSales),
                        sub: `${preview.analytics.issuedCount} issued bills`,
                        icon: FileText,
                        tile: 'bg-[#E6F7F7] text-[#009898]',
                        valColor: 'text-[#002848]',
                      },
                      {
                        label: 'Payments Received',
                        value: fmt(preview.analytics.amountReceived),
                        sub: `${preview.analytics.collectionRatePercent}% collected`,
                        icon: CheckCircle2,
                        tile: 'bg-[#DCFCE7] text-[#16A34A]',
                        valColor: 'text-[#16A34A]',
                      },
                      {
                        label: 'Stock Alerts',
                        value: `${preview.analytics.lowStockCount + preview.analytics.outOfStockCount}`,
                        sub: `${preview.analytics.outOfStockCount} out • ${preview.analytics.lowStockCount} low`,
                        icon: AlertTriangle,
                        tile: 'bg-[#FFF4E5] text-[#F88800]',
                        valColor: 'text-[#C26700]',
                      },
                    ].map((card, idx) => {
                      const Icon = card.icon;
                      return (
                        <motion.div
                          key={card.label}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.35, delay: 0.25 + idx * 0.05, ease: EASE }}
                          className="rounded-[13px] bg-white border border-[#E5E7EB] p-3 shadow-2xs"
                        >
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-[10px] font-semibold text-[#64748B] truncate">
                              {card.label}
                            </span>
                            <span className={`w-6 h-6 rounded-[7px] ${card.tile} flex items-center justify-center shrink-0`}>
                              <Icon size={12} />
                            </span>
                          </div>
                          <p className={`text-[14px] sm:text-[15px] font-bold tabular-nums leading-tight ${card.valColor}`}>
                            {card.value}
                          </p>
                          <p className="text-[10px] text-[#64748B] mt-0.5 truncate">{card.sub}</p>
                        </motion.div>
                      );
                    })}
                  </div>

                  {/* Sales vs Collections + Quick Status */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-7 rounded-[14px] bg-white border border-[#E5E7EB] p-3.5">
                      <div className="flex items-center justify-between mb-3">
                        <div>
                          <p className="text-[12px] font-bold text-[#002848]">
                            Sales &amp; Payment Summary
                          </p>
                          <p className="text-[10px] text-[#64748B]">
                            Sample monthly receivables
                          </p>
                        </div>
                        <div className="flex items-center gap-2.5 text-[10px] font-semibold text-[#64748B]">
                          <span className="inline-flex items-center gap-1">
                            <span className="w-2 h-2 rounded-xs bg-[#002848]" />
                            Billed
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span className="w-2 h-2 rounded-xs bg-[#009898]" />
                            Collected
                          </span>
                        </div>
                      </div>
                      <div className="space-y-2.5">
                        {preview.analytics.monthlySummary.slice(0, 3).map((m) => {
                          const maxVal = Math.max(
                            ...preview.analytics.monthlySummary.map((r) => r.totalSales),
                            1
                          );
                          const billedPct = Math.max(8, Math.round((m.totalSales / maxVal) * 100));
                          const paidPct = Math.max(
                            m.amountReceived > 0 ? 8 : 0,
                            Math.round((m.amountReceived / maxVal) * 100)
                          );
                          return (
                            <div key={m.monthKey} className="space-y-1">
                              <div className="flex items-center justify-between text-[10px]">
                                <span className="font-semibold text-[#002848]">{m.label}</span>
                                <span className="tabular-nums text-[#475569]">{fmt(m.totalSales)}</span>
                              </div>
                              <div className="h-2 rounded-full bg-[#F1F5F9] overflow-hidden relative">
                                <div
                                  className="h-full bg-[#002848]/25 rounded-full"
                                  style={{ width: `${billedPct}%` }}
                                />
                                <div
                                  className="h-full bg-[#009898] rounded-full absolute inset-y-0 left-0"
                                  style={{ width: `${paidPct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Mini Invoice Preview Card */}
                    <div className="sm:col-span-5 rounded-[14px] bg-white border border-[#E5E7EB] p-3.5 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-[#002848]">
                            {preview.featuredInvoice.invoice_number}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                              PAYMENT_STATUS_META[preview.featuredInvoice.payment_status].badgeClass
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                PAYMENT_STATUS_META[preview.featuredInvoice.payment_status].dotClass
                              }`}
                            />
                            {PAYMENT_STATUS_META[preview.featuredInvoice.payment_status].label}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#64748B] mt-1 truncate">
                          {preview.featuredInvoice.customer_name}
                        </p>
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-[#F1F5F9] space-y-1.5">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-[#64748B]">Invoice Total</span>
                          <span className="font-bold text-[#002848] tabular-nums">
                            {fmt(preview.featuredInvoice.total_amount)}
                          </span>
                        </div>
                        <div className="flex justify-between text-[11px]">
                          <span className="text-[#64748B]">Received</span>
                          <span className="font-semibold text-[#16A34A] tabular-nums">
                            {fmt(preview.featuredInvoice.amount_received)}
                          </span>
                        </div>
                        <div className="flex justify-between text-[11px]">
                          <span className="text-[#64748B]">Balance Due</span>
                          <span className="font-bold text-[#C26700] tabular-nums">
                            {fmt(preview.featuredInvoice.outstanding_amount)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Inventory Table Strip inside main card */}
                  <div className="rounded-[14px] bg-white border border-[#E5E7EB] overflow-hidden">
                    <div className="px-3.5 py-2.5 border-b border-[#F1F5F9] flex items-center justify-between">
                      <span className="text-[12px] font-bold text-[#002848]">
                        Inventory Balances
                      </span>
                      <span className="text-[10px] font-semibold text-[#64748B]">
                        Hardware • Electrical • Office Supplies
                      </span>
                    </div>
                    <div className="divide-y divide-[#F1F5F9]">
                      {preview.stockRows.map((item) => (
                        <div
                          key={item.id}
                          className="px-3.5 py-2 flex items-center justify-between gap-2 text-[12px]"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono text-[10px] font-semibold text-[#475569] bg-[#F1F5F9] px-1.5 py-0.5 rounded">
                              {item.sku}
                            </span>
                            <span className="font-semibold text-[#002848] truncate">
                              {item.name}
                            </span>
                            <span className="hidden sm:inline text-[11px] text-[#94A3B8]">
                              {item.category_name}
                            </span>
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="tabular-nums font-semibold text-[#111827] text-[11px]">
                              {formatQuantity(item.quantity, item.stock_unit, 'en-IN')}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full ${item.status.badgeClass}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${item.status.dotClass}`} />
                              {item.status.label}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Overlapping Floating Invoice Quick-Card (subtle depth, restrained motion) */}
              <motion.div
                initial={{ opacity: 0, y: 12, x: 6 }}
                animate={
                  prefersReducedMotion
                    ? { opacity: 1, y: 0, x: 0 }
                    : { opacity: 1, y: [0, -4, 0], x: 0 }
                }
                transition={
                  prefersReducedMotion
                    ? { duration: 0.4, delay: 0.35, ease: EASE }
                    : {
                        opacity: { duration: 0.4, delay: 0.35, ease: EASE },
                        x: { duration: 0.4, delay: 0.35, ease: EASE },
                        y: { duration: 5.5, repeat: Infinity, ease: 'easeInOut', delay: 0.8 },
                      }
                }
                className="hidden sm:block absolute -bottom-2 -right-3 xl:-right-6 w-[250px] rounded-[16px] bg-white border border-[#E2E8F0] shadow-[0_18px_40px_rgba(0,40,72,0.14)] p-3.5"
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#002848]">
                    <Wallet size={13} className="text-[#009898]" />
                    Receivables Snapshot
                  </span>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#E6F7F7] text-[#007A7A]">
                    {preview.analytics.collectionRatePercent}% Paid
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#F1F5F9] overflow-hidden mb-2">
                  <div
                    className="h-full bg-[#009898] rounded-full"
                    style={{ width: `${preview.analytics.collectionRatePercent}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                  <span>Outstanding</span>
                  <span className="font-bold text-[#C26700] tabular-nums">
                    {fmt(preview.analytics.outstandingAmount)}
                  </span>
                </div>
              </motion.div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
