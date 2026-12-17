import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Palette,
  Plus,
  Search,
  Wallet,
  X,
} from 'lucide-react';
import { useDemo } from '../DemoContext';
import {
  INVOICE_STATUS_META,
  PAYMENT_STATUS_META,
  computeInvoiceDashboardMetrics,
  formatDateIN,
  formatMoney,
} from '../../utils/invoiceCalculations';

export default function DemoInvoicesPage() {
  const navigate = useNavigate();
  const { invoices, customers, products, settings, createDemoDraftInvoice } = useDemo();

  const currencyCode = settings.currency_code;
  const currencyLocale = settings.currency_locale;
  const fmt = (val) => formatMoney(val, currencyCode, currencyLocale);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // all | draft | issued
  const [paymentFilter, setPaymentFilter] = useState('all'); // all | unpaid | partial | paid

  const [newDraftOpen, setNewDraftOpen] = useState(false);
  const [customerId, setCustomerId] = useState(customers[0]?.id || '');
  const [productId, setProductId] = useState(products[0]?.id || '');
  const [quantity, setQuantity] = useState('5');
  const [notes, setNotes] = useState('');
  const [draftError, setDraftError] = useState('');

  const metrics = useMemo(() => computeInvoiceDashboardMetrics(invoices), [invoices]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (statusFilter !== 'all' && inv.status !== statusFilter) return false;
      if (paymentFilter !== 'all') {
        if (inv.status !== 'issued' || inv.payment_status !== paymentFilter) return false;
      }
      if (!q) return true;
      return (
        inv.invoice_number.toLowerCase().includes(q) ||
        inv.customer_name.toLowerCase().includes(q)
      );
    });
  }, [invoices, searchQuery, statusFilter, paymentFilter]);

  const handleCreateDraft = (e) => {
    e.preventDefault();
    setDraftError('');
    try {
      const id = createDemoDraftInvoice({
        customerId,
        productId,
        quantity: Number(quantity),
        notes,
      });
      setNewDraftOpen(false);
      setNotes('');
      if (id) {
        navigate(`/demo/invoices/${id}`);
      }
    } catch (err) {
      setDraftError(err.message || 'Could not create draft.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-widest text-[#64748B] mb-1">
            Billing &amp; Receivables
          </p>
          <h2 className="text-[22px] sm:text-[26px] font-bold text-[#002848] leading-tight">
            Invoices
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/demo/design-studio"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[12px] border border-[#E5E7EB] bg-white hover:bg-[#F8FAFC] text-[#002848] text-[13px] font-semibold"
          >
            <Palette size={15} className="text-[#009898]" />
            Design Studio
          </Link>
          <button
            type="button"
            onClick={() => setNewDraftOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[12px] bg-[#F88800] hover:bg-[#DC7600] text-white text-[13px] font-semibold shadow-sm"
          >
            <Plus size={16} />
            New Sample Draft
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-4 shadow-sm">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[12px] font-semibold text-[#64748B]">Total Invoices</span>
            <FileText size={16} className="text-[#002848]" />
          </div>
          <p className="text-[22px] font-bold text-[#002848] tabular-nums">{invoices.length}</p>
          <p className="text-[11px] text-[#64748B] mt-1">
            {metrics.issuedCount} issued • {metrics.draftCount} draft
          </p>
        </div>

        <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-4 shadow-sm">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[12px] font-semibold text-[#64748B]">Issued Sales</span>
            <Wallet size={16} className="text-[#009898]" />
          </div>
          <p className="text-[22px] font-bold text-[#002848] tabular-nums">{fmt(metrics.totalSales)}</p>
          <p className="text-[11px] text-[#64748B] mt-1">From issued invoices</p>
        </div>

        <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-4 shadow-sm">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[12px] font-semibold text-[#64748B]">Amount Collected</span>
            <CheckCircle2 size={16} className="text-[#16A34A]" />
          </div>
          <p className="text-[22px] font-bold text-[#16A34A] tabular-nums">
            {fmt(metrics.amountReceived)}
          </p>
          <p className="text-[11px] text-[#64748B] mt-1">
            {metrics.paidCount} paid • {metrics.partialCount} partial
          </p>
        </div>

        <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-4 shadow-sm">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[12px] font-semibold text-[#64748B]">Outstanding</span>
            <Clock size={16} className="text-[#F88800]" />
          </div>
          <p className="text-[22px] font-bold text-[#C26700] tabular-nums">
            {fmt(metrics.outstandingAmount)}
          </p>
          <p className="text-[11px] text-[#64748B] mt-1">
            {metrics.unpaidCount + metrics.partialCount} awaiting settlement
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { key: 'all', label: 'All States', status: 'all', pay: 'all' },
            { key: 'draft', label: 'Drafts', status: 'draft', pay: 'all' },
            { key: 'unpaid', label: 'Unpaid', status: 'issued', pay: 'unpaid' },
            { key: 'partial', label: 'Partially Paid', status: 'issued', pay: 'partial' },
            { key: 'paid', label: 'Paid', status: 'issued', pay: 'paid' },
          ].map((chip) => {
            const active = statusFilter === chip.status && paymentFilter === chip.pay;
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => {
                  setStatusFilter(chip.status);
                  setPaymentFilter(chip.pay);
                }}
                className={`px-3 py-1.5 rounded-full border text-[12px] font-semibold transition-colors ${
                  active
                    ? 'bg-[#002848] text-white border-[#002848]'
                    : 'bg-[#F8FAFC] text-[#475569] border-[#E5E7EB] hover:bg-[#F1F5F9]'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        <div className="relative">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search invoice # or customer…"
            className="w-full sm:w-[240px] h-[38px] pl-9 pr-3 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] text-[13px]"
          />
        </div>
      </div>

      {/* Invoices Table */}
      <div className="bg-white rounded-[16px] border border-[#E5E7EB] shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E5E7EB] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                <th className="py-3.5 px-4">Invoice #</th>
                <th className="py-3.5 px-4">Customer</th>
                <th className="py-3.5 px-4">Date</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Payment</th>
                <th className="py-3.5 px-4 text-right">Total</th>
                <th className="py-3.5 px-4 text-right">Balance</th>
                <th className="py-3.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] text-[13px]">
              {filtered.map((inv) => {
                const statusMeta = INVOICE_STATUS_META[inv.status] || INVOICE_STATUS_META.draft;
                const payMeta = PAYMENT_STATUS_META[inv.payment_status] || PAYMENT_STATUS_META.unpaid;
                return (
                  <tr key={inv.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3.5 px-4 font-bold text-[#002848]">
                      <Link to={`/demo/invoices/${inv.id}`} className="hover:text-[#009898]">
                        {inv.invoice_number}
                      </Link>
                    </td>
                    <td className="py-3.5 px-4 font-medium text-[#111827]">{inv.customer_name}</td>
                    <td className="py-3.5 px-4 text-[#64748B] whitespace-nowrap">
                      {formatDateIN(inv.invoice_date, currencyLocale)}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${statusMeta.badgeClass}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
                        {statusMeta.label}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      {inv.status === 'draft' ? (
                        <span className="text-[11px] text-[#94A3B8]">—</span>
                      ) : (
                        <span
                          className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${payMeta.badgeClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${payMeta.dotClass}`} />
                          {payMeta.label}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-bold text-[#002848] tabular-nums">
                      {fmt(inv.total_amount)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-semibold text-[#C26700] tabular-nums">
                      {inv.status === 'draft' ? '—' : fmt(inv.outstanding_amount)}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <Link
                        to={`/demo/invoices/${inv.id}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] border border-[#E5E7EB] bg-white hover:bg-[#F1F5F9] text-[#002848] text-[12px] font-semibold"
                      >
                        <Eye size={13} />
                        Open
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {newDraftOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#002848]/50 backdrop-blur-[1px]">
          <div className="bg-white rounded-[20px] border border-[#E5E7EB] shadow-2xl w-full max-w-[440px] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
              <h3 className="text-[16px] font-bold text-[#002848]">New Sample Draft Invoice</h3>
              <button
                type="button"
                onClick={() => setNewDraftOpen(false)}
                className="p-1.5 rounded-[9px] text-[#64748B] hover:bg-[#F1F5F9]"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateDraft} className="p-5 space-y-4">
              {draftError && (
                <div className="rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#DC2626]">
                  {draftError}
                </div>
              )}
              <div>
                <label className="block text-[12px] font-semibold text-[#002848] mb-1">
                  Customer
                </label>
                <select
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="w-full h-[40px] px-3 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] text-[13px]"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.company_name || c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-[12px] font-semibold text-[#002848] mb-1">
                    Product
                  </label>
                  <select
                    value={productId}
                    onChange={(e) => setProductId(e.target.value)}
                    className="w-full h-[40px] px-3 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] text-[13px]"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.quantity} {p.stock_unit} avail)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[12px] font-semibold text-[#002848] mb-1">Qty</label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full h-[40px] px-3 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] text-[13px]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[12px] font-semibold text-[#002848] mb-1">Notes</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional invoice note"
                  className="w-full h-[40px] px-3 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] text-[13px]"
                />
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setNewDraftOpen(false)}
                  className="px-4 py-2 rounded-[10px] border border-[#E5E7EB] text-[13px] font-semibold text-[#475569]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-[10px] bg-[#F88800] hover:bg-[#DC7600] text-white text-[13px] font-semibold"
                >
                  Create Draft
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
