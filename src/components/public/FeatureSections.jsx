import { useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowDownRight,
  ArrowUpRight,
  Boxes,
  CheckCircle2,
  FileText,
  History,
  SlidersHorizontal,
  Users,
  Wallet,
} from 'lucide-react';
import { createInitialDemoState } from '../../demo/demoSeedData';
import { computeDashboardAnalytics } from '../../utils/dashboardMetrics';
import { formatCurrency, formatQuantity, getStockStatus } from '../../utils/inventoryMetrics';
import { INVOICE_STATUS_META, PAYMENT_STATUS_META, formatMoney } from '../../utils/invoiceCalculations';

const EASE = [0.22, 1, 0.36, 1];

export default function FeatureSections() {
  const data = useMemo(() => {
    const seed = createInitialDemoState();
    const analytics = computeDashboardAnalytics({
      inventoryItems: seed.products,
      invoices: seed.invoices,
      customersCount: seed.customers.length,
      locale: seed.settings.currency_locale,
    });
    return { seed, analytics };
  }, []);

  const fmt = (val) => formatMoney(val, 'INR', 'en-IN');

  const features = [
    {
      id: 'inventory-management',
      eyebrow: 'Inventory Management',
      title: 'Inventory Management',
      description: 'Keep every product organized and know exactly what is available.',
      points: [
        'Organize SKUs across categories and stock units',
        'Spot available, low-stock, and out-of-stock items clearly',
        'Configure custom low-stock thresholds per product',
      ],
      icon: Boxes,
      accentBg: 'bg-[#E6F7F7]',
      accentText: 'text-[#009898]',
      visual: (
        <div className="rounded-[18px] bg-white border border-[#E2E8F0] shadow-[0_14px_36px_rgba(0,40,72,0.07)] overflow-hidden">
          <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E5E7EB] flex items-center justify-between">
            <span className="text-[12px] font-bold text-[#002848]">Catalog &amp; Availability</span>
            <div className="flex items-center gap-1.5">
              {['Hardware', 'Electrical', 'Office Supplies'].map((cat) => (
                <span
                  key={cat}
                  className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-[#E2E8F0] text-[#475569]"
                >
                  {cat}
                </span>
              ))}
            </div>
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {data.seed.products.slice(0, 4).map((p) => {
              const status = getStockStatus(p.quantity, p.low_stock_threshold);
              return (
                <div key={p.id} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-bold text-[#002848]">{p.name}</span>
                      <span className="font-mono text-[10px] text-[#64748B] bg-[#F1F5F9] px-1.5 py-0.5 rounded">
                        {p.sku}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#64748B] mt-0.5">
                      {p.category_name} • Threshold {formatQuantity(p.low_stock_threshold, p.stock_unit, 'en-IN')}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-[13px] font-bold text-[#002848] tabular-nums">
                      {formatQuantity(p.quantity, p.stock_unit, 'en-IN')}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full ${status.badgeClass}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${status.dotClass}`} />
                      {status.label}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ),
    },
    {
      id: 'stock-tracking',
      eyebrow: 'Stock Tracking',
      title: 'Stock Tracking',
      description: 'Follow every addition, adjustment and sale through a clear stock history.',
      points: [
        'Append-only stock ledger recording every quantity change',
        'Before and after balances captured on every movement',
        'Automatic deductions when invoices are issued',
      ],
      icon: History,
      accentBg: 'bg-[#EBF2F7]',
      accentText: 'text-[#002848]',
      visual: (
        <div className="rounded-[18px] bg-white border border-[#E2E8F0] shadow-[0_14px_36px_rgba(0,40,72,0.07)] overflow-hidden">
          <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E5E7EB] flex items-center justify-between">
            <span className="text-[12px] font-bold text-[#002848]">Stock Movement Ledger</span>
            <span className="text-[11px] font-medium text-[#64748B]">Append-only trail</span>
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {data.seed.movements.slice(0, 4).map((mov) => {
              const isIn = mov.movement_type === 'stock_in';
              const isSale = mov.movement_type === 'invoice_sale';
              return (
                <div key={mov.id} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span
                      className={`mt-0.5 inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                        isIn
                          ? 'bg-[#DCFCE7] text-[#16A34A] border border-[#BBF7D0]'
                          : isSale
                          ? 'bg-[#E6F7F7] text-[#007A7A] border border-[#99E2E2]'
                          : 'bg-[#FFF4E5] text-[#C26700] border border-[#FED7AA]'
                      }`}
                    >
                      {isIn ? (
                        <ArrowUpRight size={11} />
                      ) : isSale ? (
                        <ArrowDownRight size={11} />
                      ) : (
                        <SlidersHorizontal size={10} />
                      )}
                      {isIn ? 'Stock In' : isSale ? 'Sale' : 'Adjust'}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-bold text-[#002848] truncate">{mov.product_name}</p>
                      <p className="text-[11px] text-[#64748B] truncate">{mov.reason}</p>
                    </div>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <p
                      className={`text-[12px] font-bold ${
                        mov.quantity_delta >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                      }`}
                    >
                      {mov.quantity_delta >= 0 ? `+${mov.quantity_delta}` : mov.quantity_delta} {mov.stock_unit}
                    </p>
                    <p className="text-[10px] text-[#64748B]">
                      {mov.quantity_before} → {mov.quantity_after}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ),
    },
    {
      id: 'customer-management',
      eyebrow: 'Customer Management',
      title: 'Customer Management',
      description: 'Keep customer information organized and connected to your invoices.',
      points: [
        'Store billing addresses, tax IDs, and contact details cleanly',
        'Autofill customer details when preparing new invoices',
        'Keep walk-in and repeat customer billing connected',
      ],
      icon: Users,
      accentBg: 'bg-[#E6F7F7]',
      accentText: 'text-[#009898]',
      visual: (
        <div className="rounded-[18px] bg-white border border-[#E2E8F0] shadow-[0_14px_36px_rgba(0,40,72,0.07)] p-4 space-y-3">
          <div className="flex items-center justify-between pb-2.5 border-b border-[#F1F5F9]">
            <span className="text-[12px] font-bold text-[#002848]">Customer Directory</span>
            <span className="text-[11px] font-semibold text-[#009898]">
              {data.seed.customers.length} sample accounts
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {data.seed.customers.map((cust) => {
              const initials = cust.company_name
                .split(/\s+/)
                .slice(0, 2)
                .map((w) => w[0])
                .join('');
              return (
                <div
                  key={cust.id}
                  className="rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] p-3 flex items-start gap-2.5"
                >
                  <div className="w-8 h-8 rounded-[9px] bg-[#002848] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                    {initials}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[12px] font-bold text-[#002848] truncate">
                      {cust.company_name}
                    </p>
                    <p className="text-[11px] text-[#64748B] truncate">{cust.name}</p>
                    <p className="text-[10px] text-[#94A3B8] mt-1 truncate">
                      {cust.city}, {cust.state}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ),
    },
    {
      id: 'professional-invoicing',
      eyebrow: 'Professional Invoicing',
      title: 'Professional Invoicing',
      description: 'Create, customize and download professional invoices.',
      points: [
        'Prepare drafts, issue numbered invoices, and record partial or full payments',
        'Customize invoice colors, header titles, and layout presets',
        'Print or download A4 PDF invoices in one click',
      ],
      icon: FileText,
      accentBg: 'bg-[#FFF4E5]',
      accentText: 'text-[#F88800]',
      visual: (
        <div className="rounded-[18px] bg-white border border-[#E2E8F0] shadow-[0_14px_36px_rgba(0,40,72,0.07)] overflow-hidden">
          <div className="px-4 py-3 bg-[#002848] text-white flex items-center justify-between">
            <div>
              <p className="text-[12px] font-bold">Invoice Lifecycle</p>
              <p className="text-[10px] text-[#CBD5E1]">Drafts, issued bills &amp; payment states</p>
            </div>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white/15 text-white">
              A4 PDF Ready
            </span>
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {data.seed.invoices.slice(1, 5).map((inv) => {
              const statusMeta = INVOICE_STATUS_META[inv.status];
              const payMeta = PAYMENT_STATUS_META[inv.payment_status];
              return (
                <div key={inv.id} className="px-4 py-3 flex items-center justify-between gap-3">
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
                    <p className="text-[11px] text-[#64748B] mt-0.5 truncate">{inv.customer_name}</p>
                  </div>
                  <span className="text-[13px] font-bold text-[#002848] tabular-nums shrink-0">
                    {fmt(inv.total_amount)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ),
    },
    {
      id: 'business-overview',
      eyebrow: 'Business Overview',
      title: 'Business Overview',
      description: 'See inventory value, sales, payments and outstanding balances in one place.',
      points: [
        'Track stock purchase value alongside potential sales valuation',
        'Monitor total billed sales, collections, and open receivables',
        'Keep every team decision grounded in current workspace numbers',
      ],
      icon: Wallet,
      accentBg: 'bg-[#DCFCE7]',
      accentText: 'text-[#16A34A]',
      visual: (
        <div className="rounded-[18px] bg-white border border-[#E2E8F0] shadow-[0_14px_36px_rgba(0,40,72,0.07)] p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-[12px] bg-[#F8FAFC] border border-[#E5E7EB] p-3.5">
              <p className="text-[11px] font-medium text-[#64748B]">Stock Purchase Value</p>
              <p className="text-[19px] font-bold text-[#002848] tabular-nums mt-1">
                {formatCurrency(data.analytics.stockPurchaseValue, 'INR', 'en-IN')}
              </p>
            </div>
            <div className="rounded-[12px] bg-[#F8FAFC] border border-[#E5E7EB] p-3.5">
              <p className="text-[11px] font-medium text-[#64748B]">Potential Sales Value</p>
              <p className="text-[19px] font-bold text-[#009898] tabular-nums mt-1">
                {formatCurrency(data.analytics.potentialSalesValue, 'INR', 'en-IN')}
              </p>
            </div>
            <div className="rounded-[12px] bg-[#DCFCE7]/50 border border-[#BBF7D0] p-3.5">
              <p className="text-[11px] font-medium text-[#16A34A]">Payments Received</p>
              <p className="text-[19px] font-bold text-[#16A34A] tabular-nums mt-1">
                {fmt(data.analytics.amountReceived)}
              </p>
            </div>
            <div className="rounded-[12px] bg-[#FFF4E5]/70 border border-[#FED7AA] p-3.5">
              <p className="text-[11px] font-medium text-[#C26700]">Outstanding Balances</p>
              <p className="text-[19px] font-bold text-[#C26700] tabular-nums mt-1">
                {fmt(data.analytics.outstandingAmount)}
              </p>
            </div>
          </div>
          <div className="rounded-[12px] bg-[#002848] text-white px-4 py-3 flex items-center justify-between gap-3">
            <span className="text-[12px] text-[#CBD5E1]">Collection Rate</span>
            <span className="text-[14px] font-bold text-[#00D4D4] tabular-nums">
              {data.analytics.collectionRatePercent}% collected
            </span>
          </div>
        </div>
      ),
    },
  ];

  return (
    <section id="features" className="py-16 sm:py-24 scroll-mt-24">
      <div className="max-w-[1220px] mx-auto px-4 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.5, ease: EASE }}
          className="max-w-[680px]"
        >
          <p className="text-[12px] font-semibold uppercase tracking-widest text-[#009898]">
            Core Capabilities
          </p>
          <h2 className="mt-2 font-heading text-[28px] sm:text-[36px] font-bold text-[#002848] leading-tight">
            Designed for clarity across stock, customers, and billing
          </h2>
        </motion.div>

        <div className="mt-12 sm:mt-16 space-y-16 sm:space-y-24">
          {features.map((feat, index) => {
            const Icon = feat.icon;
            const visualFirst = index % 2 === 1;
            return (
              <div
                key={feat.id}
                className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center"
              >
                {/* Copy Side */}
                <motion.div
                  initial={{ opacity: 0, x: visualFirst ? 20 : -20 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 0.5, ease: EASE }}
                  className={`lg:col-span-5 space-y-4 ${
                    visualFirst ? 'lg:order-2' : 'lg:order-1'
                  }`}
                >
                  <div className="inline-flex items-center gap-2.5">
                    <span
                      className={`w-10 h-10 rounded-[12px] ${feat.accentBg} ${feat.accentText} flex items-center justify-center`}
                    >
                      <Icon size={20} />
                    </span>
                    <span className="text-[12px] font-semibold uppercase tracking-widest text-[#64748B]">
                      {feat.eyebrow}
                    </span>
                  </div>

                  <h3 className="font-heading text-[24px] sm:text-[28px] font-bold text-[#002848] leading-tight">
                    {feat.title}
                  </h3>

                  <p className="text-[16px] text-[#475569] leading-relaxed">
                    {feat.description}
                  </p>

                  <ul className="space-y-2.5 pt-1">
                    {feat.points.map((pt) => (
                      <li key={pt} className="flex items-start gap-2.5 text-[14px] text-[#334155]">
                        <CheckCircle2 size={16} className="text-[#009898] shrink-0 mt-0.5" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </motion.div>

                {/* Visual Side */}
                <motion.div
                  initial={{ opacity: 0, scale: 0.97, x: visualFirst ? -20 : 20 }}
                  whileInView={{ opacity: 1, scale: 1, x: 0 }}
                  viewport={{ once: true, amount: 0.22 }}
                  transition={{ duration: 0.55, ease: EASE }}
                  className={`lg:col-span-7 ${
                    visualFirst ? 'lg:order-1' : 'lg:order-2'
                  }`}
                >
                  {feat.visual}
                </motion.div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
