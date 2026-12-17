import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Download,
  History,
  Loader2,
  Send,
  Wallet,
  X,
} from 'lucide-react';
import { useDemo } from '../DemoContext';
import InvoiceA4Preview from '../../components/invoices/InvoiceA4Preview';
import {
  INVOICE_STATUS_META,
  PAYMENT_METHODS,
  PAYMENT_STATUS_META,
  formatDateIN,
  formatDateTimeIN,
  formatMoney,
} from '../../utils/invoiceCalculations';
import { downloadInvoicePdf } from '../../utils/invoicePdfExport';

export default function DemoInvoiceDetailPage() {
  const { id } = useParams();
  const {
    invoices,
    business,
    settings,
    activeTheme,
    recordDemoPayment,
    issueDemoInvoice,
  } = useDemo();

  const invoice = invoices.find((inv) => inv.id === id);

  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState(PAYMENT_METHODS[0]);
  const [payRef, setPayRef] = useState('');
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [actionError, setActionError] = useState('');
  const [toast, setToast] = useState('');

  if (!invoice) {
    return (
      <div className="bg-white rounded-[18px] border border-[#E5E7EB] p-10 text-center space-y-4">
        <AlertTriangle size={28} className="text-[#F88800] mx-auto" />
        <h2 className="text-[18px] font-bold text-[#002848]">Sample Invoice Not Found</h2>
        <Link
          to="/demo/invoices"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#002848] text-white text-[13px] font-semibold"
        >
          <ArrowLeft size={14} />
          Back to Demo Invoices
        </Link>
      </div>
    );
  }

  const currencyCode = settings.currency_code;
  const currencyLocale = settings.currency_locale;
  const fmt = (val) => formatMoney(val, currencyCode, currencyLocale);
  const statusMeta = INVOICE_STATUS_META[invoice.status] || INVOICE_STATUS_META.draft;
  const payMeta = PAYMENT_STATUS_META[invoice.payment_status] || PAYMENT_STATUS_META.unpaid;

  const handleOpenPayment = () => {
    setActionError('');
    setPayAmount(String(invoice.outstanding_amount || ''));
    setPayRef('');
    setPaymentModalOpen(true);
  };

  const handleSubmitPayment = (e) => {
    e.preventDefault();
    setActionError('');
    try {
      recordDemoPayment({
        invoiceId: invoice.id,
        amount: Number(payAmount),
        paymentMethod: payMethod,
        referenceNote: payRef,
      });
      setPaymentModalOpen(false);
      setToast(`Recorded sample payment via ${payMethod}.`);
    } catch (err) {
      setActionError(err.message || 'Could not record payment.');
    }
  };

  const handleIssueDraft = () => {
    setActionError('');
    try {
      issueDemoInvoice(invoice.id);
      setToast('Issued sample invoice and deducted stocked quantities in Inventory & Stock History.');
    } catch (err) {
      setActionError(err.message || 'Could not issue draft invoice.');
    }
  };

  const handleDownloadPdf = async () => {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    setActionError('');
    try {
      const result = await downloadInvoicePdf({
        invoice,
        items: invoice.items,
        business: invoice.business_snapshot || business,
        settings,
        theme: invoice.theme_snapshot || activeTheme,
      });
      setToast(`Downloaded sample PDF: ${result.filename}`);
    } catch (err) {
      setActionError(err.message || 'Could not export PDF.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="no-print flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3">
          <Link
            to="/demo/invoices"
            className="p-2 rounded-[10px] border border-[#E5E7EB] bg-white hover:bg-[#F8FAFC] text-[#002848] shrink-0"
            aria-label="Back to invoices"
          >
            <ArrowLeft size={17} />
          </Link>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-[20px] sm:text-[24px] font-bold text-[#002848]">
                {invoice.invoice_number}
              </h2>
              <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${statusMeta.badgeClass}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
                {statusMeta.label}
              </span>
              {invoice.status === 'issued' && (
                <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${payMeta.badgeClass}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${payMeta.dotClass}`} />
                  {payMeta.label}
                </span>
              )}
            </div>
            <p className="text-[13px] text-[#64748B] mt-0.5">
              {invoice.customer_name} • Date {formatDateIN(invoice.invoice_date, currencyLocale)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {invoice.status === 'draft' && (
            <button
              type="button"
              onClick={handleIssueDraft}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[12px] bg-[#009898] hover:bg-[#008080] text-white text-[13px] font-semibold shadow-sm"
            >
              <Send size={15} />
              Issue Sample Invoice
            </button>
          )}
          {invoice.status === 'issued' && invoice.outstanding_amount > 0 && (
            <button
              type="button"
              onClick={handleOpenPayment}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[12px] bg-[#F88800] hover:bg-[#DC7600] text-white text-[13px] font-semibold shadow-sm"
            >
              <Wallet size={15} />
              Record Sample Payment
            </button>
          )}
          <button
            type="button"
            disabled={downloadingPdf}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[12px] bg-[#002848] hover:bg-[#002040] text-white text-[13px] font-semibold shadow-sm disabled:opacity-60"
          >
            {downloadingPdf ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
            Download A4 PDF
          </button>
        </div>
      </div>

      {toast && (
        <div className="no-print flex items-center justify-between gap-3 bg-[#DCFCE7] border border-[#BBF7D0] rounded-[14px] px-4 py-3 text-[13px] font-semibold text-[#16A34A]">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 size={17} />
            {toast}
          </span>
          <button type="button" onClick={() => setToast('')} aria-label="Dismiss">
            <X size={16} />
          </button>
        </div>
      )}

      {actionError && (
        <div className="no-print rounded-[14px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[13px] font-medium text-[#DC2626]">
          {actionError}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Real A4 Preview */}
        <div className="xl:col-span-8 bg-white rounded-[18px] border border-[#E5E7EB] p-3 sm:p-5 shadow-sm">
          <InvoiceA4Preview
            invoice={invoice}
            items={invoice.items}
            business={invoice.business_snapshot || business}
            settings={settings}
            theme={invoice.theme_snapshot || activeTheme}
          />
        </div>

        {/* Right: Payment Summary & Audit Trail */}
        <div className="no-print xl:col-span-4 space-y-5">
          <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-5 shadow-sm space-y-3">
            <div className="flex items-center gap-2 text-[14px] font-bold text-[#002848]">
              <CreditCard size={17} className="text-[#009898]" />
              Payment Summary
            </div>
            <div className="space-y-2 text-[13px] pt-1">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Invoice Total</span>
                <span className="font-bold text-[#002848] tabular-nums">{fmt(invoice.total_amount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Received</span>
                <span className="font-semibold text-[#16A34A] tabular-nums">
                  {fmt(invoice.amount_received)}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#F1F5F9]">
                <span className="font-semibold text-[#002848]">Outstanding Balance</span>
                <span className="font-bold text-[#C26700] tabular-nums">
                  {invoice.status === 'draft' ? 'Draft' : fmt(invoice.outstanding_amount)}
                </span>
              </div>
            </div>

            {invoice.payments?.length > 0 && (
              <div className="pt-3 border-t border-[#F1F5F9] space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  Recorded Payments
                </p>
                {invoice.payments.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-[10px] bg-[#F8FAFC] border border-[#E5E7EB] px-3 py-2 flex items-center justify-between text-[12px]"
                  >
                    <div>
                      <p className="font-semibold text-[#002848]">{p.payment_method}</p>
                      <p className="text-[11px] text-[#64748B]">{p.reference_note || p.payment_date}</p>
                    </div>
                    <span className="font-bold text-[#16A34A] tabular-nums">{fmt(p.amount)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-5 shadow-sm space-y-3">
            <div className="flex items-center gap-2 text-[14px] font-bold text-[#002848]">
              <History size={17} className="text-[#002848]" />
              Invoice Audit Log
            </div>
            <div className="space-y-3">
              {(invoice.auditLogs || []).map((log) => (
                <div key={log.id} className="text-[12px] border-l-2 border-[#009898] pl-3">
                  <p className="font-semibold text-[#002848]">{log.note}</p>
                  <p className="text-[11px] text-[#64748B]">
                    {formatDateTimeIN(log.created_at, currencyLocale)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {paymentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#002848]/50 backdrop-blur-[1px]">
          <div className="bg-white rounded-[20px] border border-[#E5E7EB] shadow-2xl w-full max-w-[420px] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
              <h3 className="text-[16px] font-bold text-[#002848]">Record Sample Payment</h3>
              <button
                type="button"
                onClick={() => setPaymentModalOpen(false)}
                className="p-1.5 rounded-[9px] text-[#64748B] hover:bg-[#F1F5F9]"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmitPayment} className="p-5 space-y-4">
              <div>
                <label className="block text-[12px] font-semibold text-[#002848] mb-1">
                  Amount (Remaining: {fmt(invoice.outstanding_amount)})
                </label>
                <input
                  type="number"
                  min="0.01"
                  max={invoice.outstanding_amount}
                  step="0.01"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full h-[42px] px-3 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] text-[14px]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-semibold text-[#002848] mb-1">
                  Payment Method
                </label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="w-full h-[42px] px-3 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] text-[13px]"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[12px] font-semibold text-[#002848] mb-1">
                  Reference Note
                </label>
                <input
                  type="text"
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="Optional reference ID"
                  className="w-full h-[42px] px-3 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] text-[13px]"
                />
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setPaymentModalOpen(false)}
                  className="px-4 py-2 rounded-[10px] border border-[#E5E7EB] text-[13px] font-semibold text-[#475569]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-[10px] bg-[#F88800] hover:bg-[#DC7600] text-white text-[13px] font-semibold"
                >
                  Record Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
