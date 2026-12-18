import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  Boxes,
  CheckCircle2,
  FileText,
  PackagePlus,
} from 'lucide-react';
import { createInitialDemoState } from '../../demo/demoSeedData';
import { formatCurrency, formatQuantity, getStockStatus } from '../../utils/inventoryMetrics';
import { PAYMENT_STATUS_META, formatMoney } from '../../utils/invoiceCalculations';

const EASE = [0.22, 1, 0.36, 1];

const STEPS = [
  {
    number: 'STEP 01',
    title: 'Add Your Products',
    description: 'Create your catalog and organize your inventory.',
    icon: PackagePlus,
  },
  {
    number: 'STEP 02',
    title: 'Manage Your Stock',
    description: 'Track stock movements and stay informed about availability.',
    icon: Boxes,
  },
  {
    number: 'STEP 03',
    title: 'Create Invoices',
    description: 'Bill customers, record payments and monitor outstanding amounts.',
    icon: FileText,
  },
];

export default function HowItWorksSection() {
  const [activeStep, setActiveStep] = useState(0);

  const seed = useMemo(() => createInitialDemoState(), []);
  const fmt = (val) => formatMoney(val, 'INR', 'en-IN');

  return (
    <section
      id="how-it-works"
      className="py-16 sm:py-24 bg-[#DFD9C8] border-t border-[#CCC4B0] scroll-mt-24"
    >
      <div className="max-w-[1220px] mx-auto px-4 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.5, ease: EASE }}
          className="max-w-[660px]"
        >
          <p className="text-[12px] font-semibold uppercase tracking-widest text-[#009898]">
            How It Works
          </p>
          <h2 className="mt-2 font-heading text-[28px] sm:text-[36px] font-bold text-[#002848] leading-tight">
            Three structured steps from catalog to paid invoice
          </h2>
          <p className="mt-3 text-[15px] sm:text-[16px] text-[#475569] leading-relaxed">
            Set up your workspace once and let every stock movement and invoice stay connected.
          </p>
        </motion.div>

        <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Left: Progressive Steps */}
          <div className="lg:col-span-5 relative space-y-4">
            {STEPS.map((step, idx) => {
              const Icon = step.icon;
              const isActive = activeStep === idx;
              return (
                <motion.div
                  key={step.number}
                  onViewportEnter={() => setActiveStep(idx)}
                  viewport={{ amount: 0.65 }}
                  onClick={() => setActiveStep(idx)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveStep(idx);
                    }
                  }}
                  className={`cursor-pointer rounded-[18px] border p-5 sm:p-6 transition-all duration-300 ${
                    isActive
                      ? 'bg-[#FCFBF7] border-[#009898] shadow-[0_12px_30px_rgba(0,152,152,0.10)]'
                      : 'bg-[#F6F3EA] border-[#D1C9B6] hover:border-[#BEB39B]'
                  }`}
                >
                  <div className="flex items-start gap-4">
                    <div
                      className={`w-11 h-11 rounded-[12px] flex items-center justify-center shrink-0 transition-colors ${
                        isActive
                          ? 'bg-[#002848] text-white'
                          : 'bg-[#F1F5F9] text-[#64748B]'
                      }`}
                    >
                      <Icon size={20} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[11px] font-bold uppercase tracking-widest ${
                            isActive ? 'text-[#009898]' : 'text-[#64748B]'
                          }`}
                        >
                          {step.number}
                        </span>
                        {isActive && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#E6F7F7] text-[#007A7A]">
                            Active
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1 font-heading text-[19px] font-bold text-[#002848]">
                        {step.title}
                      </h3>
                      <p className="mt-1.5 text-[14px] text-[#475569] leading-relaxed">
                        {step.description}
                      </p>
                    </div>
                  </div>
                </motion.div>
              );
            })}

            <div className="pt-2">
              <Link
                to="/demo"
                className="inline-flex items-center gap-2 text-[14px] font-semibold text-[#009898] hover:text-[#007A7A]"
              >
                Walk through all three steps in the live demo
                <ArrowRight size={15} />
              </Link>
            </div>
          </div>

          {/* Right: Sticky Visual Preview Stage */}
          <div className="lg:col-span-7 lg:sticky lg:top-28">
            <div className="rounded-[22px] border border-[#CCC4B0] bg-[#EFECE2] shadow-[0_20px_50px_rgba(0,40,72,0.09)] overflow-hidden">
              <div className="px-5 py-3.5 bg-[#002848] text-white flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="text-[11px] font-bold uppercase tracking-widest text-[#00D4D4]">
                    {STEPS[activeStep].number}
                  </span>
                  <span className="text-white/30">•</span>
                  <span className="text-[13px] font-semibold">{STEPS[activeStep].title}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  {STEPS.map((s, i) => (
                    <button
                      key={s.number}
                      type="button"
                      aria-label={`Show ${s.number}`}
                      onClick={() => setActiveStep(i)}
                      className={`h-2 rounded-full transition-all ${
                        activeStep === i ? 'w-6 bg-[#00D4D4]' : 'w-2 bg-white/30 hover:bg-white/50'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div className="p-5 sm:p-6 min-h-[340px] flex flex-col justify-center">
                <AnimatePresence mode="wait">
                  {activeStep === 0 && (
                    <motion.div
                      key="step-0"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.28, ease: EASE }}
                      className="space-y-4"
                    >
                      <div className="bg-white rounded-[14px] border border-[#E5E7EB] p-4">
                        <div className="flex items-center justify-between mb-3">
                          <span className="text-[13px] font-bold text-[#002848]">
                            Product Catalog — Greenfield Supplies
                          </span>
                          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#E6F7F7] text-[#007A7A]">
                            3 Categories
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {seed.products.slice(0, 4).map((p) => (
                            <div
                              key={p.id}
                              className="rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] p-3"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-[10px] font-semibold text-[#475569] bg-white border border-[#E2E8F0] px-1.5 py-0.5 rounded">
                                  {p.sku}
                                </span>
                                <span className="text-[10px] font-semibold text-[#009898]">
                                  {p.category_name}
                                </span>
                              </div>
                              <p className="mt-2 text-[14px] font-bold text-[#002848]">{p.name}</p>
                              <div className="mt-2 flex items-center justify-between text-[11px] text-[#64748B]">
                                <span>Unit: {p.stock_unit}</span>
                                <span className="font-semibold text-[#002848] tabular-nums">
                                  {formatCurrency(p.price, 'INR', 'en-IN')}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </motion.div>
                  )}

                  {activeStep === 1 && (
                    <motion.div
                      key="step-1"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.28, ease: EASE }}
                      className="space-y-4"
                    >
                      <div className="bg-white rounded-[14px] border border-[#E5E7EB] overflow-hidden">
                        <div className="px-4 py-3 border-b border-[#F1F5F9] flex items-center justify-between">
                          <span className="text-[13px] font-bold text-[#002848]">
                            Live Availability &amp; Movements
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#16A34A]">
                            <ArrowUpRight size={13} />
                            Stock-In &amp; Adjustments
                          </span>
                        </div>
                        <div className="divide-y divide-[#F1F5F9]">
                          {seed.products.slice(0, 4).map((p) => {
                            const status = getStockStatus(p.quantity, p.low_stock_threshold);
                            return (
                              <div
                                key={p.id}
                                className="px-4 py-3 flex items-center justify-between gap-3"
                              >
                                <div>
                                  <p className="text-[13px] font-bold text-[#002848]">{p.name}</p>
                                  <p className="text-[11px] text-[#64748B]">
                                    Threshold: {formatQuantity(p.low_stock_threshold, p.stock_unit, 'en-IN')}
                                  </p>
                                </div>
                                <div className="flex items-center gap-3">
                                  <span className="text-[13px] font-bold text-[#002848] tabular-nums">
                                    {formatQuantity(p.quantity, p.stock_unit, 'en-IN')}
                                  </span>
                                  <span
                                    className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${status.badgeClass}`}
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
                    </motion.div>
                  )}

                  {activeStep === 2 && (
                    <motion.div
                      key="step-2"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.28, ease: EASE }}
                      className="space-y-4"
                    >
                      <div className="bg-white rounded-[14px] border border-[#E5E7EB] overflow-hidden">
                        <div className="px-4 py-3 border-b border-[#F1F5F9] flex items-center justify-between">
                          <span className="text-[13px] font-bold text-[#002848]">
                            Customer Invoices &amp; Payments
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#009898]">
                            <CheckCircle2 size={13} />
                            Stock auto-updated on issue
                          </span>
                        </div>
                        <div className="divide-y divide-[#F1F5F9]">
                          {seed.invoices.slice(0, 4).map((inv) => {
                            const payMeta = PAYMENT_STATUS_META[inv.payment_status];
                            return (
                              <div
                                key={inv.id}
                                className="px-4 py-3 flex items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="text-[13px] font-bold text-[#002848]">
                                      {inv.invoice_number}
                                    </span>
                                    <span
                                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${payMeta.badgeClass}`}
                                    >
                                      {payMeta.label}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-[#64748B] truncate mt-0.5">
                                    {inv.customer_name}
                                  </p>
                                </div>
                                <div className="text-right shrink-0 tabular-nums">
                                  <p className="text-[13px] font-bold text-[#002848]">
                                    {fmt(inv.total_amount)}
                                  </p>
                                  <p className="text-[10px] text-[#64748B]">
                                    {inv.outstanding_amount > 0
                                      ? `Balance: ${fmt(inv.outstanding_amount)}`
                                      : 'Paid in full'}
                                  </p>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
