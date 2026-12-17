import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AnimatePresence,
  motion,
  useInView,
  useReducedMotion,
} from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Check,
  CheckCircle2,
  FileText,
  LayoutDashboard,
  MapPin,
  Palette,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';
import InvoiceA4Preview from '../invoices/InvoiceA4Preview';
import { computeDashboardAnalytics } from '../../utils/dashboardMetrics';
import {
  formatCurrency,
  formatQuantity,
  getStockStatus,
} from '../../utils/inventoryMetrics';
import {
  INVOICE_STATUS_META,
  PAYMENT_STATUS_META,
  formatDateIN,
  formatMoney,
} from '../../utils/invoiceCalculations';
import {
  HERO_DEMO_COLOR_PALETTES,
  HERO_DEMO_NAV_ITEMS,
  HERO_DEMO_STEPS,
  advanceHeroDemoStep,
  createHeroDemoState,
} from './heroDemoScript';

const EASE = [0.22, 1, 0.36, 1];

const NAV_ICONS = {
  dashboard: LayoutDashboard,
  inventory: Boxes,
  customers: Users,
  invoices: FileText,
  'design-studio': Palette,
};

const SCREEN_FIRST_STEP_INDEX = {
  dashboard: 0,
  inventory: 2,
  customers: 5,
  invoices: 8,
  'design-studio': 12,
};

function SimulatedCursor({ x, y, visible, isClicking, reducedMotion }) {
  return (
    <motion.div
      aria-hidden="true"
      className="pointer-events-none absolute top-0 left-0 z-30"
      initial={false}
      animate={{
        x,
        y,
        opacity: visible ? 1 : 0,
      }}
      transition={
        reducedMotion
          ? { duration: 0 }
          : {
              x: { type: 'spring', stiffness: 250, damping: 27, mass: 0.7 },
              y: { type: 'spring', stiffness: 250, damping: 27, mass: 0.7 },
              opacity: { duration: 0.2 },
            }
      }
    >
      {/* Click Ripple Ring */}
      <AnimatePresence>
        {isClicking && !reducedMotion && (
          <motion.span
            key="cursor-ripple"
            initial={{ scale: 0.35, opacity: 0.75 }}
            animate={{ scale: 1.9, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.38, ease: 'easeOut' }}
            className="absolute -top-2.5 -left-2.5 w-6 h-6 rounded-full border-2 border-[#009898] bg-[#009898]/20"
          />
        )}
      </AnimatePresence>

      {/* Custom Crisp Pointer SVG */}
      <motion.div
        animate={{ scale: isClicking ? 0.85 : 1 }}
        transition={reducedMotion ? { duration: 0 } : { duration: 0.12 }}
        className="drop-shadow-[0_4px_10px_rgba(0,40,72,0.34)]"
      >
        <svg
          width="22"
          height="24"
          viewBox="0 0 22 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M2.2 1.8L18.4 12.1L10.9 13.7L14.1 20.6L11.3 21.9L8.1 14.9L2.5 19.6L2.2 1.8Z"
            fill="#002848"
            stroke="#FFFFFF"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
        </svg>
      </motion.div>
    </motion.div>
  );
}

export default function HeroProductDemo() {
  const prefersReducedMotion = useReducedMotion();
  const wrapperRef = useRef(null);
  const stageRef = useRef(null);

  const isInView = useInView(wrapperRef, { amount: 0.15 });
  const [isTabHidden, setIsTabHidden] = useState(
    () => typeof document !== 'undefined' && document.hidden
  );

  const [machine, setMachine] = useState(() => createHeroDemoState());
  const [isPlaying, setIsPlaying] = useState(() => !prefersReducedMotion);
  const [isClicking, setIsClicking] = useState(false);
  const [cursorPos, setCursorPos] = useState({ x: 180, y: 120, visible: false });

  const currentStep = HERO_DEMO_STEPS[machine.stepIndex] || HERO_DEMO_STEPS[0];
  const remainingMsRef = useRef(currentStep.durationMs);
  const stepStartedAtRef = useRef(null);

  const effectivePlaying = isPlaying && isInView && !isTabHidden;

  useEffect(() => {
    if (prefersReducedMotion) {
      setIsPlaying(false);
    }
  }, [prefersReducedMotion]);

  useEffect(() => {
    const onVisibilityChange = () => {
      setIsTabHidden(document.hidden);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  // Measure the active target element inside the stage container for responsive cursor positioning
  const measureTarget = useCallback(() => {
    const stageEl = stageRef.current;
    if (!stageEl) return;

    const stageRect = stageEl.getBoundingClientRect();
    if (stageRect.width === 0 || stageRect.height === 0) return;

    const candidates = stageEl.querySelectorAll(
      `[data-demo-target="${currentStep.targetId}"]`
    );

    let targetEl = null;
    for (const el of candidates) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        targetEl = el;
        break;
      }
    }

    if (!targetEl) return;

    const rect = targetEl.getBoundingClientRect();
    const xRatio = currentStep.targetKind === 'inspect' ? 0.72 : 0.56;
    const yRatio = currentStep.targetKind === 'inspect' ? 0.56 : 0.58;

    const rawX = rect.left - stageRect.left + rect.width * xRatio;
    const rawY = rect.top - stageRect.top + rect.height * yRatio;

    const clampedX = Math.max(10, Math.min(stageRect.width - 26, rawX));
    const clampedY = Math.max(10, Math.min(stageRect.height - 28, rawY));

    setCursorPos({
      x: Math.round(clampedX),
      y: Math.round(clampedY),
      visible: true,
    });
  }, [currentStep.targetId, currentStep.targetKind]);

  useEffect(() => {
    measureTarget();
    const rafId = requestAnimationFrame(measureTarget);
    const settleTimer = setTimeout(measureTarget, 190);

    let observer;
    if (typeof ResizeObserver !== 'undefined' && stageRef.current) {
      observer = new ResizeObserver(measureTarget);
      observer.observe(stageRef.current);
    }

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(settleTimer);
      if (observer) observer.disconnect();
    };
  }, [measureTarget, machine.stepIndex, machine.demo.invoices.length, machine.demo.customers.length]);

  // Deterministic playback scheduler with accurate pause/resume preservation
  useEffect(() => {
    if (!effectivePlaying) {
      if (stepStartedAtRef.current !== null) {
        const elapsed = Date.now() - stepStartedAtRef.current;
        remainingMsRef.current = Math.max(280, remainingMsRef.current - elapsed);
        stepStartedAtRef.current = null;
      }
      setIsClicking(false);
      return undefined;
    }

    const waitMs = remainingMsRef.current;
    stepStartedAtRef.current = Date.now();

    let clickTimer = null;
    if (currentStep.clickBeforeAdvance && waitMs > 300) {
      clickTimer = setTimeout(() => {
        setIsClicking(true);
      }, waitMs - 280);
    }

    const advanceTimer = setTimeout(() => {
      setIsClicking(false);
      stepStartedAtRef.current = null;
      setMachine((prev) => {
        const next = advanceHeroDemoStep(prev);
        const upcoming = HERO_DEMO_STEPS[next.stepIndex] || HERO_DEMO_STEPS[0];
        remainingMsRef.current = upcoming.durationMs;
        return next;
      });
    }, waitMs);

    return () => {
      if (clickTimer) clearTimeout(clickTimer);
      clearTimeout(advanceTimer);
    };
  }, [effectivePlaying, machine.stepIndex, currentStep.clickBeforeAdvance]);

  const handleTogglePlay = () => {
    setIsPlaying((prev) => !prev);
  };

  const handleReplay = () => {
    setIsClicking(false);
    stepStartedAtRef.current = null;
    const fresh = createHeroDemoState();
    remainingMsRef.current = HERO_DEMO_STEPS[0].durationMs;
    setMachine(fresh);
    setIsPlaying(true);
  };

  const handleJumpScreen = (navId) => {
    const targetIndex = SCREEN_FIRST_STEP_INDEX[navId];
    if (typeof targetIndex !== 'number') return;
    setIsClicking(false);
    setIsPlaying(false);
    stepStartedAtRef.current = null;
    remainingMsRef.current = HERO_DEMO_STEPS[targetIndex].durationMs;
    setMachine((prev) => ({
      ...prev,
      stepIndex: targetIndex,
    }));
  };

  const { demo } = machine;
  const activeTheme = useMemo(
    () =>
      demo.themes.find((t) => t.id === demo.activeThemeId) || demo.themes[0],
    [demo.themes, demo.activeThemeId]
  );

  const analytics = useMemo(
    () =>
      computeDashboardAnalytics({
        inventoryItems: demo.products,
        invoices: demo.invoices,
        customersCount: demo.customers.length,
        locale: demo.settings.currency_locale,
      }),
    [demo.products, demo.invoices, demo.customers.length, demo.settings.currency_locale]
  );

  const dashboardProducts = useMemo(() => {
    const orderedIds = ['prod-screws', 'prod-copper-wire', 'prod-office-paper'];
    return orderedIds
      .map((id) => demo.products.find((p) => p.id === id))
      .filter(Boolean)
      .map((p) => ({
        ...p,
        status: getStockStatus(p.quantity, p.low_stock_threshold),
      }));
  }, [demo.products]);

  const inventoryRows = useMemo(
    () =>
      demo.products.slice(0, 4).map((p) => ({
        ...p,
        status: getStockStatus(p.quantity, p.low_stock_threshold),
      })),
    [demo.products]
  );

  const featuredInvoice = useMemo(() => {
    const scriptedIssued = demo.invoices.find(
      (inv) => inv.id === machine.highlightedInvoiceId && inv.status === 'issued'
    );
    if (scriptedIssued) return scriptedIssued;
    return (
      demo.invoices.find((inv) => inv.payment_status === 'partial') ||
      demo.invoices[0]
    );
  }, [demo.invoices, machine.highlightedInvoiceId]);

  const studioPreviewInvoice = useMemo(() => {
    return (
      demo.invoices.find((inv) => inv.id === machine.highlightedInvoiceId) ||
      demo.invoices[0]
    );
  }, [demo.invoices, machine.highlightedInvoiceId]);

  const fmt = (val) => formatMoney(val, 'INR', 'en-IN');

  const isTargetHighlighted = (targetId) =>
    isClicking && currentStep.targetId === targetId;

  return (
    <div
      ref={wrapperRef}
      className="relative mx-auto max-w-[720px] lg:max-w-none pb-6 sm:pb-10 overflow-x-clip sm:overflow-visible"
    >
      {/* Main Interactive Product Frame */}
      <div className="rounded-[22px] bg-white border border-[#E2E8F0] shadow-[0_24px_60px_rgba(0,40,72,0.12)] overflow-hidden">
        {/* User Control Bar */}
        <div className="bg-[#F6F3EA] border-b border-[#D1C9B6]/85 px-3.5 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                effectivePlaying
                  ? 'bg-[#009898] animate-pulse'
                  : 'bg-[#94A3B8]'
              }`}
            />
            <span className="text-[11px] sm:text-[12px] font-bold text-[#002848] truncate">
              Interactive Walkthrough
            </span>
            <span className="px-2 py-0.5 rounded-full bg-white border border-[#D1C9B6] text-[10px] font-bold text-[#475569] tabular-nums">
              {currentStep.stepNumber}/9
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handleTogglePlay}
              aria-label={isPlaying ? 'Pause walkthrough' : 'Resume walkthrough'}
              className="inline-flex items-center gap-1.5 h-[30px] px-2.5 sm:px-3 rounded-[9px] bg-white hover:bg-[#EFECE2] border border-[#CBD5E1] text-[#002848] text-[11px] font-semibold transition-colors cursor-pointer"
            >
              {isPlaying ? <Pause size={12} /> : <Play size={12} />}
              <span>{isPlaying ? 'Pause' : 'Resume'}</span>
            </button>

            <button
              type="button"
              onClick={handleReplay}
              aria-label="Replay walkthrough"
              className="inline-flex items-center gap-1.5 h-[30px] px-2.5 sm:px-3 rounded-[9px] bg-white hover:bg-[#EFECE2] border border-[#CBD5E1] text-[#002848] text-[11px] font-semibold transition-colors cursor-pointer"
            >
              <RotateCcw size={12} />
              <span>Replay</span>
            </button>

            <Link
              to="/demo"
              className="inline-flex items-center gap-1 h-[30px] px-2.5 sm:px-3 rounded-[9px] bg-[#002848] hover:bg-[#002040] text-white text-[11px] font-semibold transition-colors"
            >
              <span>Explore Full Demo</span>
              <ArrowRight size={12} />
            </Link>
          </div>
        </div>

        {/* Simulated Workspace Stage (cursor coordinates are measured relative to this stage) */}
        <div
          ref={stageRef}
          className="relative bg-[#F8FAFC] overflow-hidden select-none"
        >
          {/* App Topbar */}
          <div className="bg-[#002848] px-3.5 sm:px-4 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-6 h-6 rounded-[7px] bg-white/95 p-0.5 flex items-center justify-center overflow-hidden shrink-0">
                <img
                  src="/logo.svg"
                  alt=""
                  className="w-full h-full object-contain scale-125"
                />
              </div>
              <div className="min-w-0">
                <p className="text-[12px] font-bold text-white truncate">
                  {demo.business.name}
                </p>
                <p className="text-[10px] text-[#94A3B8] truncate">
                  Sample Workspace •{' '}
                  {HERO_DEMO_NAV_ITEMS.find((n) => n.id === currentStep.activeNav)
                    ?.label || 'Dashboard'}
                </p>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-white/10 border border-white/15 text-[10px] font-semibold text-[#00D4D4] shrink-0">
              Sample Data
            </span>
          </div>

          {/* Mobile Horizontal Nav Bar (< 640px) */}
          <div className="flex sm:hidden items-center gap-1 px-2.5 py-2 bg-[#073154] overflow-x-auto no-scrollbar border-t border-white/10">
            {HERO_DEMO_NAV_ITEMS.map((item) => {
              const Icon = NAV_ICONS[item.id];
              const active = currentStep.activeNav === item.id;
              const targetId = `nav-${item.id}`;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-demo-target={targetId}
                  onClick={() => handleJumpScreen(item.id)}
                  className={`relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] text-[11px] font-semibold whitespace-nowrap transition-all ${
                    active
                      ? 'bg-[#009898] text-white shadow-xs'
                      : 'text-[#CBD5E1] hover:bg-white/10'
                  } ${
                    isTargetHighlighted(targetId)
                      ? 'ring-2 ring-[#00D4D4] scale-[0.97]'
                      : ''
                  }`}
                >
                  <Icon size={12} className="shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Workspace Body Split */}
          <div className="flex">
            {/* Desktop Mini Sidebar (>= 640px) */}
            <aside className="hidden sm:flex flex-col justify-between w-[144px] shrink-0 bg-[#073154] p-2.5 border-r border-[#0A385E]">
              <div className="space-y-1">
                <p className="px-2 pt-1 pb-1.5 text-[9px] font-semibold uppercase tracking-widest text-[#94A3B8]">
                  Workspace
                </p>
                {HERO_DEMO_NAV_ITEMS.map((item) => {
                  const Icon = NAV_ICONS[item.id];
                  const active = currentStep.activeNav === item.id;
                  const targetId = `nav-${item.id}`;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-demo-target={targetId}
                      onClick={() => handleJumpScreen(item.id)}
                      className={`relative w-full flex items-center gap-2 px-2.5 py-2 rounded-[9px] text-[11px] font-semibold text-left transition-all cursor-pointer ${
                        active
                          ? 'text-white'
                          : 'text-[#CBD5E1] hover:bg-white/10 hover:text-white'
                      } ${
                        isTargetHighlighted(targetId)
                          ? 'ring-2 ring-[#00D4D4] scale-[0.97]'
                          : ''
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="hero-demo-sidebar-pill"
                          transition={
                            prefersReducedMotion
                              ? { duration: 0 }
                              : { type: 'spring', stiffness: 420, damping: 34 }
                          }
                          className="absolute inset-0 rounded-[9px] bg-[#009898] shadow-xs"
                        />
                      )}
                      <Icon size={13} className="relative z-10 shrink-0" />
                      <span className="relative z-10 truncate">
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="rounded-[10px] bg-[#002848]/80 border border-white/10 px-2.5 py-2 mt-3">
                <p className="text-[9px] uppercase tracking-wider text-[#94A3B8] font-semibold">
                  Demo Ledger
                </p>
                <p className="text-[11px] font-semibold text-white truncate mt-0.5">
                  {demo.products.length} SKUs • {demo.customers.length} Cust
                </p>
              </div>
            </aside>

            {/* Fixed-Height Screen Viewport + Docked Contextual Action Pill (zero layout shift & zero overlap) */}
            <div className="flex-1 min-w-0 p-3 sm:p-3.5 h-[435px] sm:h-[405px] flex flex-col justify-between gap-2 overflow-hidden relative">
              <div className="flex-1 min-h-0 overflow-hidden">
                <motion.div
                  key={currentStep.screen}
                  initial={prefersReducedMotion ? false : { opacity: 0.35, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : { duration: 0.16, ease: EASE }
                  }
                  className="space-y-2.5"
                >
                {currentStep.screen === 'dashboard' && (
                  <div className="space-y-2.5">
                    {/* KPI Row */}
                    <div
                      data-demo-target="dashboard-kpi"
                      className="grid grid-cols-2 sm:grid-cols-4 gap-2"
                    >
                      {[
                        {
                          label: 'Inventory Value',
                          value: formatCurrency(
                            analytics.stockPurchaseValue,
                            'INR',
                            'en-IN'
                          ),
                          sub: `${analytics.totalActiveProducts} active SKUs`,
                          icon: Boxes,
                          tile: 'bg-[#EBF2F7] text-[#002848]',
                          valColor: 'text-[#002848]',
                        },
                        {
                          label: 'Invoice Totals',
                          value: fmt(analytics.totalSales),
                          sub: `${analytics.issuedCount} issued bills`,
                          icon: FileText,
                          tile: 'bg-[#E6F7F7] text-[#009898]',
                          valColor: 'text-[#002848]',
                        },
                        {
                          label: 'Payments Received',
                          value: fmt(analytics.amountReceived),
                          sub: `${analytics.collectionRatePercent}% collected`,
                          icon: CheckCircle2,
                          tile: 'bg-[#DCFCE7] text-[#16A34A]',
                          valColor: 'text-[#16A34A]',
                        },
                        {
                          label: 'Stock Alerts',
                          value: `${
                            analytics.lowStockCount + analytics.outOfStockCount
                          }`,
                          sub: `${analytics.outOfStockCount} out • ${analytics.lowStockCount} low`,
                          icon: AlertTriangle,
                          tile: 'bg-[#FFF4E5] text-[#F88800]',
                          valColor: 'text-[#C26700]',
                        },
                      ].map((card) => {
                        const Icon = card.icon;
                        return (
                          <div
                            key={card.label}
                            className="rounded-[11px] bg-white border border-[#E5E7EB] p-2.5 shadow-2xs"
                          >
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-[9.5px] font-semibold text-[#64748B] truncate">
                                {card.label}
                              </span>
                              <span
                                className={`w-5 h-5 rounded-[6px] ${card.tile} flex items-center justify-center shrink-0`}
                              >
                                <Icon size={11} />
                              </span>
                            </div>
                            <p
                              className={`text-[13px] font-bold tabular-nums leading-tight ${card.valColor}`}
                            >
                              {card.value}
                            </p>
                            <p className="text-[9.5px] text-[#64748B] mt-0.5 truncate">
                              {card.sub}
                            </p>
                          </div>
                        );
                      })}
                    </div>

                    {/* Sales Summary + Featured Invoice */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                      <div className="sm:col-span-7 rounded-[12px] bg-white border border-[#E5E7EB] p-3">
                        <div className="flex items-center justify-between mb-2">
                          <div>
                            <p className="text-[11px] font-bold text-[#002848]">
                              Sales &amp; Payment Summary
                            </p>
                            <p className="text-[9.5px] text-[#64748B]">
                              Monthly receivables snapshot
                            </p>
                          </div>
                          <div className="flex items-center gap-2 text-[9.5px] font-semibold text-[#64748B]">
                            <span className="inline-flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-xs bg-[#002848]" />
                              Billed
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-xs bg-[#009898]" />
                              Paid
                            </span>
                          </div>
                        </div>

                        <div className="space-y-2">
                          {analytics.monthlySummary.slice(0, 3).map((m) => {
                            const maxVal = Math.max(
                              ...analytics.monthlySummary.map(
                                (r) => r.totalSales
                              ),
                              1
                            );
                            const billedPct = Math.max(
                              8,
                              Math.round((m.totalSales / maxVal) * 100)
                            );
                            const paidPct = Math.max(
                              m.amountReceived > 0 ? 8 : 0,
                              Math.round((m.amountReceived / maxVal) * 100)
                            );
                            return (
                              <div key={m.monthKey} className="space-y-0.5">
                                <div className="flex items-center justify-between text-[9.5px]">
                                  <span className="font-semibold text-[#002848]">
                                    {m.label}
                                  </span>
                                  <span className="tabular-nums text-[#475569]">
                                    {fmt(m.totalSales)}
                                  </span>
                                </div>
                                <div className="h-1.5 rounded-full bg-[#F1F5F9] overflow-hidden relative">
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

                      <div className="hidden sm:flex sm:col-span-5 rounded-[12px] bg-white border border-[#E5E7EB] p-3 flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-[10.5px] font-bold text-[#002848] truncate">
                              {featuredInvoice.invoice_number}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 text-[9.5px] font-semibold px-1.5 py-0.5 rounded-full shrink-0 ${
                                PAYMENT_STATUS_META[
                                  featuredInvoice.payment_status
                                ].badgeClass
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  PAYMENT_STATUS_META[
                                    featuredInvoice.payment_status
                                  ].dotClass
                                }`}
                              />
                              {
                                PAYMENT_STATUS_META[
                                  featuredInvoice.payment_status
                                ].label
                              }
                            </span>
                          </div>
                          <p className="text-[10px] text-[#64748B] mt-0.5 truncate">
                            {featuredInvoice.customer_name}
                          </p>
                        </div>

                        <div className="mt-2 pt-2 border-t border-[#F1F5F9] space-y-1 text-[10px]">
                          <div className="flex justify-between">
                            <span className="text-[#64748B]">Total</span>
                            <span className="font-bold text-[#002848] tabular-nums">
                              {fmt(featuredInvoice.total_amount)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-[#64748B]">Received</span>
                            <span className="font-semibold text-[#16A34A] tabular-nums">
                              {fmt(featuredInvoice.amount_received)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-[#64748B]">Balance</span>
                            <span className="font-bold text-[#C26700] tabular-nums">
                              {fmt(featuredInvoice.outstanding_amount)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Inventory Balances Strip */}
                    <div className="rounded-[12px] bg-white border border-[#E5E7EB] overflow-hidden">
                      <div className="px-3 py-2 border-b border-[#F1F5F9] flex items-center justify-between">
                        <span className="text-[11px] font-bold text-[#002848]">
                          Inventory Balances
                        </span>
                        <span className="text-[9.5px] font-semibold text-[#64748B]">
                          Live Stock Health
                        </span>
                      </div>
                      <div className="divide-y divide-[#F1F5F9]">
                        {dashboardProducts.map((item) => (
                          <div
                            key={item.id}
                            className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono text-[9.5px] font-semibold text-[#475569] bg-[#F1F5F9] px-1.5 py-0.5 rounded">
                                {item.sku}
                              </span>
                              <span className="font-semibold text-[#002848] truncate">
                                {item.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="tabular-nums font-semibold text-[#111827] text-[10.5px]">
                                {formatQuantity(
                                  item.quantity,
                                  item.stock_unit,
                                  'en-IN'
                                )}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 text-[9.5px] font-semibold px-2 py-0.5 rounded-full ${item.status.badgeClass}`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${item.status.dotClass}`}
                                />
                                {item.status.label}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {currentStep.screen === 'inventory' && (
                  <div className="space-y-2.5">
                    {/* Header */}
                    <div className="flex items-center justify-between gap-2 bg-white rounded-[12px] border border-[#E5E7EB] px-3 py-2.5">
                      <div>
                        <p className="text-[12px] font-bold text-[#002848]">
                          Inventory Catalog
                        </p>
                        <p className="text-[10px] text-[#64748B]">
                          {analytics.totalActiveProducts} SKUs •{' '}
                          {analytics.lowStockCount + analytics.outOfStockCount}{' '}
                          stock alerts
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-[8px] bg-[#EBF2F7] text-[#002848] text-[10.5px] font-bold tabular-nums">
                        {formatCurrency(
                          analytics.stockPurchaseValue,
                          'INR',
                          'en-IN'
                        )}
                      </span>
                    </div>

                    {/* Product Rows */}
                    <div className="rounded-[12px] bg-white border border-[#E5E7EB] overflow-hidden divide-y divide-[#F1F5F9]">
                      {inventoryRows.map((item) => {
                        const isPaper = item.id === 'prod-office-paper';
                        const isHighlighted =
                          machine.highlightedProductId === item.id;
                        return (
                          <div
                            key={item.id}
                            data-demo-target={
                              isPaper ? 'inventory-row-paper' : undefined
                            }
                            className={`px-3 py-2.5 flex items-center justify-between gap-2 transition-colors duration-300 ${
                              isHighlighted ? 'bg-[#DCFCE7]/55' : 'bg-white'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-[9.5px] font-semibold text-[#475569] bg-[#F1F5F9] px-1.5 py-0.5 rounded">
                                  {item.sku}
                                </span>
                                <span className="text-[11.5px] font-bold text-[#002848] truncate">
                                  {item.name}
                                </span>
                              </div>
                              <p className="text-[9.5px] text-[#64748B] mt-0.5">
                                {item.category_name} • Threshold{' '}
                                {formatQuantity(
                                  item.low_stock_threshold,
                                  item.stock_unit,
                                  'en-IN'
                                )}
                              </p>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <div className="text-right">
                                <motion.p
                                  key={`${item.id}-${item.quantity}`}
                                  initial={
                                    prefersReducedMotion
                                      ? false
                                      : { scale: 1.08, color: '#009898' }
                                  }
                                  animate={{ scale: 1, color: '#002848' }}
                                  transition={{ duration: 0.35 }}
                                  className="text-[11px] font-bold tabular-nums"
                                >
                                  {formatQuantity(
                                    item.quantity,
                                    item.stock_unit,
                                    'en-IN'
                                  )}
                                </motion.p>
                                <span
                                  className={`inline-flex items-center gap-1 text-[9px] font-semibold px-1.5 py-0.5 rounded-full ${item.status.badgeClass}`}
                                >
                                  <span
                                    className={`w-1 h-1 rounded-full ${item.status.dotClass}`}
                                  />
                                  {item.status.label}
                                </span>
                              </div>

                              {isPaper && (
                                <span
                                  data-demo-target="inventory-stock-btn"
                                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-[8px] text-[10px] font-semibold transition-all ${
                                    isHighlighted
                                      ? 'bg-[#16A34A] text-white'
                                      : 'bg-[#002848] text-white shadow-2xs'
                                  } ${
                                    isTargetHighlighted('inventory-stock-btn')
                                      ? 'ring-2 ring-[#00D4D4] scale-[0.94]'
                                      : ''
                                  }`}
                                >
                                  {isHighlighted ? (
                                    <>
                                      <Check size={11} />
                                      Restocked
                                    </>
                                  ) : (
                                    <>
                                      <Plus size={11} />
                                      Add Stock
                                    </>
                                  )}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Stock-In Ledger Confirmation */}
                    <AnimatePresence>
                      {machine.stockInNotice && (
                        <motion.div
                          initial={
                            prefersReducedMotion
                              ? false
                              : { opacity: 0, y: 6, scale: 0.98 }
                          }
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.2 }}
                          className="rounded-[11px] bg-[#DCFCE7] border border-[#BBF7D0] px-3 py-2 flex items-center justify-between gap-2 text-[10.5px] font-semibold text-[#16A34A]"
                        >
                          <span className="inline-flex items-center gap-1.5 truncate">
                            <CheckCircle2 size={14} className="shrink-0" />
                            {machine.stockInNotice}
                          </span>
                          <span className="text-[9.5px] font-mono bg-white/80 px-1.5 py-0.5 rounded text-[#15803D] shrink-0">
                            Logged
                          </span>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}

                {currentStep.screen === 'customers' && (
                  <div className="space-y-2.5">
                    {/* Header */}
                    <div className="flex items-center justify-between gap-2 bg-white rounded-[12px] border border-[#E5E7EB] px-3 py-2.5">
                      <div>
                        <p className="text-[12px] font-bold text-[#002848]">
                          Customer Directory
                        </p>
                        <p className="text-[10px] text-[#64748B] tabular-nums">
                          {demo.customers.length} Sample Customers
                        </p>
                      </div>
                      <span
                        data-demo-target="customers-add-btn"
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[9px] bg-[#002848] text-white text-[10.5px] font-semibold shadow-2xs transition-all ${
                          isTargetHighlighted('customers-add-btn')
                            ? 'ring-2 ring-[#00D4D4] scale-[0.94]'
                            : ''
                        }`}
                      >
                        <Plus size={12} />
                        Add Customer
                      </span>
                    </div>

                    {/* Customer Rows */}
                    <div className="space-y-2">
                      <AnimatePresence initial={false}>
                        {demo.customers.slice(0, 4).map((cust) => {
                          const isNew =
                            machine.highlightedCustomerId === cust.id;
                          return (
                            <motion.div
                              key={cust.id}
                              layout={!prefersReducedMotion}
                              initial={
                                prefersReducedMotion
                                  ? false
                                  : { opacity: 0, y: -10, scale: 0.98 }
                              }
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              transition={{ duration: 0.24, ease: EASE }}
                              data-demo-target={
                                isNew ? 'customers-new-row' : undefined
                              }
                              className={`rounded-[12px] border px-3 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                                isNew
                                  ? 'bg-[#E6F7F7]/85 border-[#009898]'
                                  : 'bg-white border-[#E5E7EB]'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[11.5px] font-bold text-[#002848] truncate">
                                    {cust.company_name || cust.name}
                                  </span>
                                  {isNew && (
                                    <span className="px-1.5 py-0.5 rounded-full bg-[#009898] text-white text-[9px] font-bold shrink-0">
                                      New
                                    </span>
                                  )}
                                </div>
                                <p className="text-[10px] text-[#64748B] truncate mt-0.5">
                                  {cust.name} • {cust.email}
                                </p>
                              </div>
                              <div className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#475569] shrink-0">
                                <MapPin size={11} className="text-[#009898]" />
                                <span>{cust.city}</span>
                              </div>
                            </motion.div>
                          );
                        })}
                      </AnimatePresence>
                    </div>
                  </div>
                )}

                {currentStep.screen === 'invoices' && (
                  <div className="space-y-2.5">
                    {/* Header */}
                    <div className="flex items-center justify-between gap-2 bg-white rounded-[12px] border border-[#E5E7EB] px-3 py-2.5">
                      <div>
                        <p className="text-[12px] font-bold text-[#002848]">
                          Invoices &amp; Billing
                        </p>
                        <p className="text-[10px] text-[#64748B] tabular-nums">
                          {demo.invoices.length} total • {analytics.issuedCount}{' '}
                          issued • Total {fmt(analytics.totalSales)}
                        </p>
                      </div>
                      <span
                        data-demo-target="invoices-new-btn"
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[9px] bg-[#F88800] text-white text-[10.5px] font-semibold shadow-2xs transition-all ${
                          isTargetHighlighted('invoices-new-btn')
                            ? 'ring-2 ring-[#FCD34D] scale-[0.94]'
                            : ''
                        }`}
                      >
                        <Plus size={12} />
                        New Draft
                      </span>
                    </div>

                    {/* Invoice List */}
                    <div className="rounded-[12px] bg-white border border-[#E5E7EB] divide-y divide-[#F1F5F9] overflow-hidden">
                      <AnimatePresence initial={false}>
                        {demo.invoices.slice(0, 4).map((inv, idx) => {
                          const statusMeta = INVOICE_STATUS_META[inv.status];
                          const payMeta =
                            PAYMENT_STATUS_META[inv.payment_status];
                          const isTopHighlight =
                            idx === 0 && machine.highlightedInvoiceId === inv.id;
                          return (
                            <motion.div
                              key={inv.id}
                              layout={!prefersReducedMotion}
                              initial={
                                prefersReducedMotion
                                  ? false
                                  : { opacity: 0, y: -8 }
                              }
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ duration: 0.22, ease: EASE }}
                              data-demo-target={
                                isTopHighlight ? 'invoices-top-row' : undefined
                              }
                              className={`px-3 py-2.5 flex items-center justify-between gap-2 ${
                                isTopHighlight ? 'bg-[#E6F7F7]/55' : 'bg-white'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-[11.5px] font-bold text-[#002848]">
                                    {inv.invoice_number}
                                  </span>
                                  <span
                                    className={`text-[9px] font-semibold px-1.5 py-0.5 rounded-full ${statusMeta.badgeClass}`}
                                  >
                                    {statusMeta.label}
                                  </span>
                                  {inv.status === 'issued' && (
                                    <span
                                      className={`text-[9px] font-semibold px-1.5 py-0.5 rounded-full ${payMeta.badgeClass}`}
                                    >
                                      {payMeta.label}
                                    </span>
                                  )}
                                </div>
                                <p className="text-[10px] text-[#64748B] truncate mt-0.5">
                                  {inv.customer_name} •{' '}
                                  {formatDateIN(inv.invoice_date, 'en-IN')}
                                </p>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <div className="text-right">
                                  <p className="text-[11.5px] font-bold text-[#002848] tabular-nums">
                                    {fmt(inv.total_amount)}
                                  </p>
                                  <p className="text-[9.5px] text-[#64748B] tabular-nums">
                                    {inv.status === 'draft'
                                      ? 'Draft ready'
                                      : inv.outstanding_amount > 0
                                      ? `Due ${fmt(inv.outstanding_amount)}`
                                      : 'Settled'}
                                  </p>
                                </div>

                                {isTopHighlight && inv.status === 'draft' && (
                                  <span
                                    data-demo-target="invoices-issue-btn"
                                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-[8px] bg-[#009898] text-white text-[10px] font-semibold shadow-2xs transition-all ${
                                      isTargetHighlighted('invoices-issue-btn')
                                        ? 'ring-2 ring-[#00D4D4] scale-[0.94]'
                                        : ''
                                    }`}
                                  >
                                    <Sparkles size={10} />
                                    Issue
                                  </span>
                                )}
                              </div>
                            </motion.div>
                          );
                        })}
                      </AnimatePresence>
                    </div>
                  </div>
                )}

                {currentStep.screen === 'design-studio' && (
                  <div className="space-y-2.5">
                    {/* Header */}
                    <div className="flex items-center justify-between gap-2 bg-white rounded-[12px] border border-[#E5E7EB] px-3 py-2">
                      <div>
                        <p className="text-[12px] font-bold text-[#002848]">
                          Invoice Design Studio
                        </p>
                        <p className="text-[9.5px] text-[#64748B]">
                          {activeTheme.name} • {activeTheme.header_text}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-[#002848] bg-[#F8FAFC] border border-[#E5E7EB] px-2 py-1 rounded-[8px]">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: activeTheme.primary_color }}
                        />
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: activeTheme.accent_color }}
                        />
                        Live Theme
                      </span>
                    </div>

                    {/* Studio Split */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-start">
                      {/* Controls */}
                      <div className="sm:col-span-5 space-y-2">
                        <div className="bg-white rounded-[11px] border border-[#E5E7EB] p-2.5">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] mb-1.5">
                            Templates
                          </p>
                          <div className="flex sm:flex-col gap-1.5">
                            {demo.themes.map((theme) => {
                              const selected = theme.id === activeTheme.id;
                              const isBold =
                                theme.template_key === 'bold_ledger';
                              const targetId = isBold
                                ? 'studio-theme-bold'
                                : undefined;
                              return (
                                <div
                                  key={theme.id}
                                  data-demo-target={targetId}
                                  className={`flex-1 sm:flex-none px-2 py-1.5 rounded-[8px] border text-[10.5px] font-semibold flex items-center justify-between gap-1.5 transition-all ${
                                    selected
                                      ? 'border-[#009898] bg-[#E6F7F7]/75 text-[#002848]'
                                      : 'border-[#E5E7EB] bg-[#F8FAFC] text-[#475569]'
                                  } ${
                                    targetId && isTargetHighlighted(targetId)
                                      ? 'ring-2 ring-[#009898] scale-[0.97]'
                                      : ''
                                  }`}
                                >
                                  <span className="truncate">{theme.name}</span>
                                  <span
                                    className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/10"
                                    style={{
                                      backgroundColor: theme.accent_color,
                                    }}
                                  />
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        <div className="bg-white rounded-[11px] border border-[#E5E7EB] p-2.5">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] mb-1.5">
                            Brand Colors
                          </p>
                          <div className="flex items-center gap-2">
                            {HERO_DEMO_COLOR_PALETTES.map((palette) => {
                              const selected =
                                machine.selectedPaletteId === palette.id;
                              const isTarget = palette.id === 'emerald-amber';
                              const targetId = isTarget
                                ? 'studio-color-emerald'
                                : undefined;
                              return (
                                <div
                                  key={palette.id}
                                  data-demo-target={targetId}
                                  title={palette.name}
                                  className={`w-7 h-7 rounded-full p-0.5 border-2 flex items-center justify-center transition-all ${
                                    selected
                                      ? 'border-[#009898] scale-110'
                                      : 'border-[#E2E8F0]'
                                  } ${
                                    targetId && isTargetHighlighted(targetId)
                                      ? 'ring-2 ring-[#009898] scale-95'
                                      : ''
                                  }`}
                                >
                                  <span
                                    className="w-full h-full rounded-full flex items-center justify-center"
                                    style={{
                                      background: `linear-gradient(135deg, ${palette.primary_color} 55%, ${palette.accent_color} 55%)`,
                                    }}
                                  />
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {/* Live A4 Preview */}
                      <div
                        data-demo-target="studio-preview-sheet"
                        className="sm:col-span-7 bg-white rounded-[11px] border border-[#E5E7EB] p-2"
                      >
                        <div className="h-[175px] sm:h-[285px] overflow-hidden rounded-[8px] border border-[#E2E8F0]">
                          <InvoiceA4Preview
                            invoice={{
                              ...studioPreviewInvoice,
                              theme_snapshot: activeTheme,
                            }}
                            items={studioPreviewInvoice.items}
                            business={demo.business}
                            settings={demo.settings}
                            theme={activeTheme}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}
                </motion.div>
              </div>

              {/* Short Contextual Action Pill (docked cleanly below content so it never overlaps rows) */}
              <div className="pointer-events-none shrink-0 flex items-center justify-start pt-0.5">
                <motion.div
                  key={currentStep.id}
                  initial={prefersReducedMotion ? false : { opacity: 0.4, y: 3 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : { duration: 0.15, ease: EASE }
                  }
                  className="inline-flex items-center gap-2 max-w-full px-3 py-1.5 rounded-full bg-[#002848] text-white shadow-[0_6px_16px_rgba(0,40,72,0.18)] border border-[#0A385E]"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-[#00D4D4] shrink-0" />
                  <span className="text-[10.5px] font-semibold truncate">
                    {currentStep.actionLabel}
                  </span>
                </motion.div>
              </div>
            </div>
          </div>

          {/* Custom Simulated Cursor inside Preview Frame */}
          <SimulatedCursor
            x={cursorPos.x}
            y={cursorPos.y}
            visible={cursorPos.visible}
            isClicking={isClicking}
            reducedMotion={Boolean(prefersReducedMotion)}
          />
        </div>
      </div>

      {/* Restrained Floating Receivables Snapshot Card on Dashboard View */}
      <AnimatePresence>
        {currentStep.screen === 'dashboard' && (
          <motion.div
            initial={
              prefersReducedMotion
                ? { opacity: 1, y: 0 }
                : { opacity: 0, y: 10, scale: 0.98 }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1, y: 0 }
                : { opacity: 1, y: 0, scale: 1 }
            }
            exit={
              prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }
            }
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { duration: 0.25, ease: EASE }
            }
            className="hidden sm:block absolute -bottom-1 -right-3 xl:-right-5 w-[235px] rounded-[15px] bg-white border border-[#E2E8F0] shadow-[0_18px_40px_rgba(0,40,72,0.14)] p-3 pointer-events-none z-20"
          >
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#002848]">
                <Wallet size={13} className="text-[#009898]" />
                Receivables Snapshot
              </span>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#E6F7F7] text-[#007A7A]">
                {analytics.collectionRatePercent}% Paid
              </span>
            </div>
            <div className="h-2 rounded-full bg-[#F1F5F9] overflow-hidden mb-1.5">
              <div
                className="h-full bg-[#009898] rounded-full transition-all duration-300"
                style={{ width: `${analytics.collectionRatePercent}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[10.5px] text-[#64748B]">
              <span>Outstanding</span>
              <span className="font-bold text-[#C26700] tabular-nums">
                {fmt(analytics.outstandingAmount)}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
