import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileText,
  Wallet,
  CheckCircle2,
  Clock,
  Plus,
  Palette,
  Users,
  Search,
  RefreshCw,
  Eye,
  Pencil,
  Trash2,
  Loader2,
  AlertTriangle,
  Calendar,
  X,
} from 'lucide-react';
import { useWorkspace } from '../contexts/WorkspaceContext';
import {
  INVOICE_STATUS_META,
  PAYMENT_STATUS_META,
  formatMoney,
  formatDateIN,
  computeInvoiceDashboardMetrics,
  computeMonthlySalesSummary,
} from '../utils/invoiceCalculations';
import { fetchInvoices, deleteInvoiceDraft } from '../services/invoiceService';

function KPICard({ id, label, value, note, icon: Icon, iconBg, iconColor, valueColor = 'text-[#002848]' }) {
  return (
    <div
      id={id}
      className="bg-white rounded-[14px] sm:rounded-[16px] border border-[#E5E7EB] p-3.5 sm:p-5 shadow-sm hover:shadow-md transition-shadow duration-200 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 sm:gap-3"
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-1.5 mb-1">
          <p className="text-[11px] sm:text-[13px] font-semibold sm:font-medium text-[#64748B] leading-tight">
            {label}
          </p>
          <div className={`sm:hidden w-7 h-7 rounded-[8px] ${iconBg} flex items-center justify-center shrink-0`}>
            <Icon size={14} className={iconColor} />
          </div>
        </div>
        <p className={`text-[18px] sm:text-[24px] font-bold leading-tight tabular-nums break-words ${valueColor}`}>
          {value}
        </p>
        <p className="text-[11px] sm:text-[12px] text-[#64748B] mt-1 leading-snug line-clamp-2">
          {note}
        </p>
      </div>
      <div className={`hidden sm:flex w-11 h-11 rounded-[12px] ${iconBg} items-center justify-center shrink-0`}>
        <Icon size={21} className={iconColor} />
      </div>
    </div>
  );
}

function StatusPill({ status }) {
  const meta = INVOICE_STATUS_META[status] || INVOICE_STATUS_META.draft;
  return (
    <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full whitespace-nowrap ${meta.badgeClass}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
      {meta.label}
    </span>
  );
}

function PaymentPill({ invoice }) {
  if (invoice.status === 'draft') {
    return <span className="text-[11px] font-medium text-[#94A3B8]">—</span>;
  }
  if (invoice.status === 'cancelled') {
    return (
      <span className="inline-flex items-center text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#64748B]">
        Voided
      </span>
    );
  }
  const meta = PAYMENT_STATUS_META[invoice.payment_status] || PAYMENT_STATUS_META.unpaid;
  return (
    <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full whitespace-nowrap ${meta.badgeClass}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
      {meta.label}
    </span>
  );
}

export default function InvoicesPage() {
  const navigate = useNavigate();
  const { activeBusinessId, activeBusiness, activeSettings, activeRole, hasRole } = useWorkspace();

  const currencyCode = activeSettings?.currency_code || 'INR';
  const currencyLocale = activeSettings?.currency_locale || 'en-IN';
  const fmt = useCallback(
    (val) => formatMoney(val, currencyCode, currencyLocale, formatMoney(0, currencyCode, currencyLocale)),
    [currencyCode, currencyLocale]
  );

  const canManage =
    ['owner', 'admin', 'staff'].includes(activeRole) ||
    (typeof hasRole === 'function' && hasRole(['owner', 'admin', 'staff']));

  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [toast, setToast] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // all | issued | draft | cancelled
  const [paymentFilter, setPaymentFilter] = useState('all'); // all | unpaid | partial | paid
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingDraftId, setDeletingDraftId] = useState(null);

  const loadInvoices = useCallback(async () => {
    if (!activeBusinessId) {
      setInvoices([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const list = await fetchInvoices(activeBusinessId);
      setInvoices(list);
    } catch (err) {
      setError(err.message || 'Failed to load invoices.');
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId]);

  useEffect(() => {
    loadInvoices();
  }, [loadInvoices]);

  const metrics = useMemo(() => computeInvoiceDashboardMetrics(invoices), [invoices]);
  const monthlySummary = useMemo(
    () => computeMonthlySalesSummary(invoices, currencyLocale),
    [invoices, currencyLocale]
  );

  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (statusFilter !== 'all' && inv.status !== statusFilter) return false;
      if (paymentFilter !== 'all') {
        if (inv.status !== 'issued' || inv.payment_status !== paymentFilter) return false;
      }
      if (dateFrom && inv.invoice_date < dateFrom) return false;
      if (dateTo && inv.invoice_date > dateTo) return false;

      if (q) {
        const num = (inv.invoice_number || '').toLowerCase();
        const name = (inv.customer_name || '').toLowerCase();
        const company = (inv.customer_company || '').toLowerCase();
        const phone = (inv.customer_phone || '').toLowerCase();
        if (
          !num.includes(q) &&
          !name.includes(q) &&
          !company.includes(q) &&
          !phone.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [invoices, searchQuery, statusFilter, paymentFilter, dateFrom, dateTo]);

  const recentInvoices = useMemo(() => invoices.slice(0, 5), [invoices]);

  const hasFilters = Boolean(
    searchQuery.trim() ||
      statusFilter !== 'all' ||
      paymentFilter !== 'all' ||
      dateFrom ||
      dateTo
  );

  const handleClearFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setPaymentFilter('all');
    setDateFrom('');
    setDateTo('');
  };

  const handleConfirmDeleteDraft = async () => {
    if (!deleteTarget || deleteTarget.status !== 'draft' || !canManage) return;
    setDeletingDraftId(deleteTarget.id);
    setError(null);
    try {
      await deleteInvoiceDraft(activeBusinessId, deleteTarget.id);
      setToast(`Deleted draft invoice for "${deleteTarget.customer_name}".`);
      setDeleteTarget(null);
      await loadInvoices();
    } catch (err) {
      setError(err.message || 'Failed to delete draft.');
      setDeleteTarget(null);
    } finally {
      setDeletingDraftId(null);
    }
  };

  const maxMonthlySales = useMemo(() => {
    if (monthlySummary.length === 0) return 1;
    return Math.max(...monthlySummary.map((m) => m.totalSales), 1);
  }, [monthlySummary]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
        <div>
          <p className="text-[11px] sm:text-[12px] font-semibold uppercase tracking-widest text-[#64748B] mb-0.5">
            {activeBusiness?.name || 'Workspace'} • Billing &amp; Receivables
          </p>
          <h1 className="text-[22px] sm:text-[26px] font-heading font-bold text-[#002848] leading-tight">
            Invoices
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            id="invoices-design-studio-btn"
            type="button"
            onClick={() => navigate('/app/design-studio')}
            className="min-h-[40px] sm:min-h-[44px] inline-flex items-center gap-1.5 bg-white text-[#002848] border border-[#E5E7EB] px-3 sm:px-4 py-2 rounded-[12px] text-[13px] font-semibold hover:bg-[#F8FAFC] transition-colors"
          >
            <Palette size={15} className="text-[#009898]" />
            <span>Design Studio</span>
          </button>
          <button
            id="invoices-customers-btn"
            type="button"
            onClick={() => navigate('/app/customers')}
            className="min-h-[40px] sm:min-h-[44px] inline-flex items-center gap-1.5 bg-white text-[#002848] border border-[#E5E7EB] px-3 sm:px-4 py-2 rounded-[12px] text-[13px] font-semibold hover:bg-[#F8FAFC] transition-colors"
          >
            <Users size={15} />
            <span>Customers</span>
          </button>
          {canManage && (
            <button
              id="invoices-create-btn"
              type="button"
              onClick={() => navigate('/app/invoices/new')}
              className="min-h-[40px] sm:min-h-[44px] inline-flex items-center gap-1.5 bg-[#F88800] hover:bg-[#DC7600] text-white px-4 py-2 rounded-[12px] text-[13px] sm:text-[14px] font-semibold shadow-sm transition-colors"
            >
              <Plus size={16} />
              New Invoice
            </button>
          )}
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div className="flex items-center justify-between gap-2 bg-[#DCFCE7] border border-[#BBF7D0] text-[#16A34A] rounded-[14px] px-4 py-3 text-[13px] font-semibold">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} className="shrink-0" />
            <span>{toast}</span>
          </div>
          <button type="button" onClick={() => setToast(null)} className="p-1 rounded hover:bg-black/5">
            <X size={14} />
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
        <KPICard
          id="inv-kpi-total"
          label="Issued Invoices"
          value={loading ? '…' : error ? '—' : metrics.issuedCount.toLocaleString(currencyLocale)}
          note={
            loading
              ? 'Loading invoice count…'
              : `${metrics.draftCount} draft(s) • ${metrics.cancelledCount} cancelled`
          }
          icon={FileText}
          iconBg="bg-[#EBF2F7]"
          iconColor="text-[#002848]"
        />
        <KPICard
          id="inv-kpi-sales"
          label="Total Sales"
          value={loading ? '…' : error ? '—' : fmt(metrics.totalSales)}
          note="Across active issued invoices"
          icon={Wallet}
          iconBg="bg-[#E6F7F7]"
          iconColor="text-[#009898]"
        />
        <KPICard
          id="inv-kpi-received"
          label="Amount Received"
          value={loading ? '…' : error ? '—' : fmt(metrics.amountReceived)}
          note={`${metrics.paidCount} paid • ${metrics.partialCount} partial`}
          valueColor="text-[#16A34A]"
          icon={CheckCircle2}
          iconBg="bg-[#DCFCE7]"
          iconColor="text-[#16A34A]"
        />
        <KPICard
          id="inv-kpi-outstanding"
          label="Outstanding"
          value={loading ? '…' : error ? '—' : fmt(metrics.outstandingAmount)}
          note={`${metrics.unpaidCount + metrics.partialCount} invoice(s) with balance due`}
          valueColor={metrics.outstandingAmount > 0 ? 'text-[#C26700]' : 'text-[#002848]'}
          icon={Clock}
          iconBg="bg-[#FFF4E5]"
          iconColor="text-[#F88800]"
        />
      </div>

      {/* Monthly Sales Summary + Recent Invoices */}
      {!loading && !error && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 bg-white rounded-[16px] border border-[#E5E7EB] p-4 sm:p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3.5">
              <div>
                <h2 className="text-[15px] font-bold text-[#002848]">Monthly Sales Summary</h2>
                <p className="text-[12px] text-[#64748B]">Issued sales vs collections by month</p>
              </div>
              <Calendar size={16} className="text-[#64748B]" />
            </div>

            {monthlySummary.length === 0 ? (
              <p className="text-[13px] text-[#64748B] py-8 text-center">
                No issued invoices recorded yet. Monthly totals appear once invoices are issued.
              </p>
            ) : (
              <div className="space-y-3">
                {monthlySummary.slice(0, 6).map((m) => {
                  const pct = Math.max(4, Math.round((m.totalSales / maxMonthlySales) * 100));
                  return (
                    <div key={m.monthKey} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[12px]">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-bold text-[#002848] w-20 shrink-0">
                            {m.monthLabel}
                          </span>
                          <span className="text-[#64748B] text-[11px]">
                            {m.invoiceCount} inv.
                          </span>
                        </div>
                        <div className="flex items-center gap-3 tabular-nums text-right">
                          <span className="text-[#16A34A] font-medium hidden sm:inline">
                            Rcvd: {fmt(m.amountReceived)}
                          </span>
                          <span className="font-bold text-[#002848]">{fmt(m.totalSales)}</span>
                        </div>
                      </div>
                      <div className="h-2 rounded-full bg-[#F1F5F9] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#009898] transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 bg-white rounded-[16px] border border-[#E5E7EB] p-4 sm:p-5 shadow-sm flex flex-col">
            <div className="mb-3">
              <h2 className="text-[15px] font-bold text-[#002848]">Recent Invoices</h2>
              <p className="text-[12px] text-[#64748B]">Latest 5 drafts &amp; issued bills</p>
            </div>

            {recentInvoices.length === 0 ? (
              <p className="text-[13px] text-[#64748B] py-8 text-center my-auto">
                No invoices yet. Click “New Invoice” to start.
              </p>
            ) : (
              <div className="divide-y divide-[#F1F5F9]">
                {recentInvoices.map((inv) => (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() =>
                      navigate(
                        inv.status === 'draft' && canManage
                          ? `/app/invoices/${inv.id}/edit`
                          : `/app/invoices/${inv.id}`
                      )
                    }
                    className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#F8FAFC] px-2 -mx-2 rounded-[10px] transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-[13px] font-bold text-[#002848] truncate">
                        {inv.invoice_number || 'Draft Invoice'}
                      </p>
                      <p className="text-[11px] text-[#64748B] truncate">
                        {inv.customer_name} • {formatDateIN(inv.invoice_date, currencyLocale)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[13px] font-bold text-[#002848] tabular-nums">
                        {fmt(inv.total_amount)}
                      </p>
                      <StatusPill status={inv.status} />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-3.5 sm:p-4 shadow-sm space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-2.5 sm:gap-3">
          <div className="relative lg:col-span-5">
            <Search
              size={15}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8] pointer-events-none"
            />
            <input
              id="invoice-search-input"
              type="text"
              placeholder="Search invoice #, customer, company, or phone…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] pl-10 pr-4 text-[13px] sm:text-[14px] text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
            />
          </div>

          <div className="lg:col-span-3">
            <select
              id="invoice-payment-filter"
              aria-label="Filter by payment status"
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3.5 text-[13px] font-medium text-[#111827] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
            >
              <option value="all">All Payment States</option>
              <option value="unpaid">Unpaid</option>
              <option value="partial">Partially Paid</option>
              <option value="paid">Paid</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2 lg:col-span-4">
            <input
              id="invoice-date-from"
              type="date"
              aria-label="Invoice from date"
              value={dateFrom}
              max={dateTo || undefined}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3 text-[12px] sm:text-[13px] text-[#111827] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
            />
            <input
              id="invoice-date-to"
              type="date"
              aria-label="Invoice to date"
              value={dateTo}
              min={dateFrom || undefined}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3 text-[12px] sm:text-[13px] text-[#111827] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
            />
          </div>
        </div>

        {/* Status Chips + Refresh */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F1F5F9]">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { key: 'all', label: 'All', count: metrics.totalInvoices },
              { key: 'issued', label: 'Issued', count: metrics.issuedCount },
              { key: 'draft', label: 'Drafts', count: metrics.draftCount },
              { key: 'cancelled', label: 'Cancelled', count: metrics.cancelledCount },
            ].map((chip) => {
              const active = statusFilter === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setStatusFilter(chip.key)}
                  className={`shrink-0 min-h-[32px] inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[12px] font-semibold transition-colors ${
                    active
                      ? 'bg-[#009898] text-white border-[#009898]'
                      : 'bg-[#F8FAFC] text-[#64748B] border-[#E5E7EB] hover:bg-[#F1F5F9]'
                  }`}
                >
                  <span>{chip.label}</span>
                  <span
                    className={`px-1.5 rounded-full text-[11px] tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-black/5'
                    }`}
                  >
                    {loading ? '…' : chip.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            {hasFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="min-h-[34px] inline-flex items-center gap-1 px-3 py-1 rounded-[10px] bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA] text-[12px] font-semibold hover:bg-[#FEE2E2]"
              >
                <X size={13} />
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={loadInvoices}
              disabled={loading}
              className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-[10px] bg-[#F8FAFC] border border-[#E5E7EB] text-[12px] font-semibold text-[#002848] hover:bg-[#F1F5F9] disabled:opacity-50"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              Refresh
            </button>
          </div>
        </div>
      </div>

      {/* Invoices Listing */}
      {loading ? (
        <div className="bg-white rounded-[16px] border border-[#E5E7EB] py-16 flex flex-col items-center justify-center gap-3">
          <Loader2 size={28} className="animate-spin text-[#002848]" />
          <p className="text-[13px] text-[#64748B]">Loading invoices…</p>
        </div>
      ) : error ? (
        <div className="bg-white rounded-[16px] border border-[#FECACA] p-8 flex flex-col items-center text-center">
          <AlertTriangle size={28} className="text-[#DC2626] mb-2" />
          <p className="text-[15px] font-bold text-[#002848]">Unable to load invoices</p>
          <p className="text-[13px] text-[#64748B] mt-1 mb-4">{error}</p>
          <button
            type="button"
            onClick={loadInvoices}
            className="px-4 py-2 rounded-[12px] bg-[#002848] text-white text-[13px] font-semibold hover:bg-[#002040]"
          >
            Try Again
          </button>
        </div>
      ) : filteredInvoices.length === 0 ? (
        <div className="bg-white rounded-[16px] border border-[#E5E7EB] py-16 px-4 flex flex-col items-center text-center">
          <div className="w-14 h-14 rounded-full bg-[#F1F5F9] flex items-center justify-center mb-3">
            <FileText size={24} className="text-[#94A3B8]" />
          </div>
          <p className="text-[15px] font-bold text-[#002848]">
            {hasFilters ? 'No matching invoices' : 'No invoices created yet'}
          </p>
          <p className="text-[13px] text-[#64748B] mt-1 mb-4 max-w-sm">
            {hasFilters
              ? 'Try adjusting your search term, date range, or status filters.'
              : 'Create your first draft or issued invoice for this workspace.'}
          </p>
          {hasFilters ? (
            <button
              type="button"
              onClick={handleClearFilters}
              className="px-4 py-2 rounded-[12px] border border-[#E5E7EB] text-[13px] font-semibold text-[#002848] hover:bg-[#F8FAFC]"
            >
              Reset Filters
            </button>
          ) : (
            canManage && (
              <button
                type="button"
                onClick={() => navigate('/app/invoices/new')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[12px] bg-[#F88800] hover:bg-[#DC7600] text-white text-[13px] font-semibold"
              >
                <Plus size={15} />
                Create First Invoice
              </button>
            )
          )}
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block bg-white rounded-[16px] border border-[#E5E7EB] shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E5E7EB] text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                    <th className="py-3.5 px-4">Invoice #</th>
                    <th className="py-3.5 px-4">Customer</th>
                    <th className="py-3.5 px-4">Date</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4">Payment</th>
                    <th className="py-3.5 px-4 text-right">Total</th>
                    <th className="py-3.5 px-4 text-right">Balance</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] text-[13px]">
                  {filteredInvoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-3.5 px-4 font-mono font-bold text-[#002848] whitespace-nowrap">
                        {inv.invoice_number || 'DRAFT'}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-[#111827] truncate max-w-[200px]">
                          {inv.customer_name}
                        </p>
                        {(inv.customer_company || inv.customer_phone) && (
                          <p className="text-[11px] text-[#64748B] truncate max-w-[200px]">
                            {[inv.customer_company, inv.customer_phone].filter(Boolean).join(' • ')}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-[#64748B] whitespace-nowrap">
                        {formatDateIN(inv.invoice_date, currencyLocale)}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusPill status={inv.status} />
                      </td>
                      <td className="py-3.5 px-4">
                        <PaymentPill invoice={inv} />
                      </td>
                      <td className="py-3.5 px-4 text-right font-bold text-[#002848] tabular-nums whitespace-nowrap">
                        {fmt(inv.total_amount)}
                      </td>
                      <td className="py-3.5 px-4 text-right tabular-nums whitespace-nowrap font-semibold text-[#C26700]">
                        {inv.status === 'issued' ? fmt(inv.outstanding_amount) : '—'}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => navigate(`/app/invoices/${inv.id}`)}
                            className="p-2 rounded-[8px] text-[#64748B] hover:text-[#002848] hover:bg-[#F1F5F9] transition-colors"
                            title="View / Print Invoice"
                            aria-label={`View invoice ${inv.invoice_number || inv.customer_name}`}
                          >
                            <Eye size={16} />
                          </button>
                          {inv.status === 'draft' && canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => navigate(`/app/invoices/${inv.id}/edit`)}
                                className="p-2 rounded-[8px] text-[#64748B] hover:text-[#009898] hover:bg-[#E6F7F7] transition-colors"
                                title="Edit Draft"
                                aria-label="Edit draft invoice"
                              >
                                <Pencil size={15} />
                              </button>
                              <button
                                type="button"
                                disabled={deletingDraftId === inv.id}
                                onClick={() => setDeleteTarget(inv)}
                                className="p-2 rounded-[8px] text-[#64748B] hover:text-[#DC2626] hover:bg-[#FEF2F2] transition-colors disabled:opacity-40"
                                title="Delete Draft"
                                aria-label="Delete draft invoice"
                              >
                                {deletingDraftId === inv.id ? (
                                  <Loader2 size={15} className="animate-spin" />
                                ) : (
                                  <Trash2 size={15} />
                                )}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-2.5">
            {filteredInvoices.map((inv) => (
              <div
                key={inv.id}
                className="bg-white rounded-[14px] border border-[#E5E7EB] p-4 shadow-sm space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-[13px] font-bold text-[#002848]">
                      {inv.invoice_number || 'DRAFT'}
                    </p>
                    <p className="text-[14px] font-bold text-[#111827] truncate mt-0.5">
                      {inv.customer_name}
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      {formatDateIN(inv.invoice_date, currencyLocale)}
                      {inv.customer_phone ? ` • ${inv.customer_phone}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <StatusPill status={inv.status} />
                    <PaymentPill invoice={inv} />
                  </div>
                </div>

                <div className="pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] text-[#64748B]">
                      Total:{' '}
                      <span className="font-bold text-[#002848] tabular-nums">
                        {fmt(inv.total_amount)}
                      </span>
                    </p>
                    {inv.status === 'issued' && Number(inv.outstanding_amount) > 0 && (
                      <p className="text-[11px] text-[#C26700] font-semibold tabular-nums">
                        Due: {fmt(inv.outstanding_amount)}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {inv.status === 'draft' && canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => navigate(`/app/invoices/${inv.id}/edit`)}
                          className="px-3 py-1.5 rounded-[10px] border border-[#E5E7EB] text-[12px] font-semibold text-[#002848]"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(inv)}
                          className="px-2.5 py-1.5 rounded-[10px] bg-[#FEF2F2] border border-[#FECACA] text-[12px] font-semibold text-[#DC2626]"
                        >
                          Delete
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => navigate(`/app/invoices/${inv.id}`)}
                      className="px-3 py-1.5 rounded-[10px] bg-[#002848] text-white text-[12px] font-semibold"
                    >
                      View
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Delete Draft Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          role="dialog"
          aria-modal="true"
          onClick={() => !deletingDraftId && setDeleteTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-[24px] border border-[#E5E7EB] shadow-2xl w-full max-w-[420px] p-6 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-[12px] bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center shrink-0">
                <Trash2 size={19} />
              </div>
              <div>
                <h3 className="text-[16px] font-bold text-[#002848]">Delete Draft Invoice?</h3>
                <p className="text-[13px] text-[#64748B] mt-1">
                  This permanently deletes the draft for{' '}
                  <span className="font-semibold text-[#111827]">{deleteTarget.customer_name}</span>.
                  No stock was deducted for this draft.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={Boolean(deletingDraftId)}
                onClick={() => setDeleteTarget(null)}
                className="h-10 px-4 rounded-[12px] border border-[#E5E7EB] bg-white text-[13px] font-semibold text-[#002848]"
              >
                Keep Draft
              </button>
              <button
                id="confirm-delete-draft-btn"
                type="button"
                disabled={Boolean(deletingDraftId)}
                onClick={handleConfirmDeleteDraft}
                className="h-10 px-4 rounded-[12px] bg-[#DC2626] hover:bg-[#b91c1c] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {deletingDraftId === deleteTarget.id && (
                  <Loader2 size={14} className="animate-spin" />
                )}
                Delete Draft
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
