import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Printer,
  Download,
  Trash2,
  Pencil,
  IndianRupee,
  Wallet,
  Ban,
  CheckCircle2,
  Loader2,
  AlertTriangle,
  History,
  CreditCard,
  X,
  Lock,
  ShieldAlert,
  Info,
} from 'lucide-react';
import { useWorkspace } from '../contexts/WorkspaceContext';
import InvoiceA4Preview from '../components/invoices/InvoiceA4Preview';
import RecordPaymentModal from '../components/invoices/RecordPaymentModal';
import CancelInvoiceModal from '../components/invoices/CancelInvoiceModal';
import {
  INVOICE_STATUS_META,
  PAYMENT_STATUS_META,
  formatMoney,
  formatDateIN,
  formatDateTimeIN,
} from '../utils/invoiceCalculations';
import { fetchInvoiceDetail, deleteInvoiceDraft } from '../services/invoiceService';
import { downloadInvoicePdf } from '../utils/invoicePdfExport';

const AUDIT_LABELS = {
  draft_created: 'Draft Created',
  draft_updated: 'Draft Updated',
  issued: 'Invoice Issued & Stock Deducted',
  payment_recorded: 'Payment Recorded',
  cancelled: 'Invoice Cancelled & Stock Restored',
};

export default function InvoiceDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { activeBusinessId, activeBusiness, activeSettings, activeRole, hasRole } = useWorkspace();

  const canManage =
    ['owner', 'admin', 'staff'].includes(activeRole) ||
    (typeof hasRole === 'function' && hasRole(['owner', 'admin', 'staff']));
  const canCancel =
    ['owner', 'admin'].includes(activeRole) ||
    (typeof hasRole === 'function' && hasRole(['owner', 'admin']));

  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [toast, setToast] = useState(null);

  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showDeleteDraftModal, setShowDeleteDraftModal] = useState(false);
  const [deletingDraft, setDeletingDraft] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!activeBusinessId || !id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await fetchInvoiceDetail(activeBusinessId, id);
      if (!data) {
        setError('Invoice not found in this workspace.');
        setDetail(null);
      } else {
        setDetail(data);
      }
    } catch (err) {
      setError(err.message || 'Failed to load invoice.');
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId, id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const invoice = detail?.invoice || null;
  const items = detail?.items || [];
  const payments = detail?.payments || [];
  const auditLogs = detail?.auditLogs || [];

  const currencyCode =
    invoice?.business_snapshot?.currency_code || activeSettings?.currency_code || 'INR';
  const currencyLocale =
    invoice?.business_snapshot?.currency_locale || activeSettings?.currency_locale || 'en-IN';
  const fmt = (val) => formatMoney(val, currencyCode, currencyLocale);

  const statusMeta = invoice
    ? INVOICE_STATUS_META[invoice.status] || INVOICE_STATUS_META.draft
    : null;
  const payMeta = invoice
    ? PAYMENT_STATUS_META[invoice.payment_status] || PAYMENT_STATUS_META.unpaid
    : null;

  const hasRecordedPayments = Number(invoice?.amount_received || 0) > 0;
  const canOpenPayment =
    invoice?.status === 'issued' && Number(invoice?.outstanding_amount) > 0 && canManage;

  const handlePaymentRecorded = async (amt, method) => {
    setToast(`Recorded ${fmt(amt)} payment via ${method}.`);
    await loadDetail();
  };

  const handleInvoiceCancelled = async () => {
    setToast(`Invoice ${invoice?.invoice_number || ''} cancelled and stock restored.`);
    await loadDetail();
  };

  const handleDownloadPdf = async () => {
    if (!invoice || downloadingPdf) return;
    setDownloadingPdf(true);
    setActionError(null);
    try {
      const result = await downloadInvoicePdf({
        invoice,
        items,
        business: invoice.business_snapshot || activeBusiness,
        settings: activeSettings,
        theme: invoice.theme_snapshot || detail?.theme,
      });
      setToast(`Downloaded ${result.filename}`);
    } catch (err) {
      setActionError(err.message || 'Failed to generate invoice PDF.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDeleteDraft = async () => {
    if (!invoice || invoice.status !== 'draft' || deletingDraft) return;
    setDeletingDraft(true);
    setActionError(null);
    try {
      await deleteInvoiceDraft(activeBusinessId, invoice.id);
      setShowDeleteDraftModal(false);
      navigate('/app/invoices', { replace: true });
    } catch (err) {
      setActionError(err.message || 'Failed to delete draft invoice.');
      setShowDeleteDraftModal(false);
    } finally {
      setDeletingDraft(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar (hidden in print) */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/app/invoices')}
            className="w-10 h-10 rounded-[12px] bg-white border border-[#E5E7EB] flex items-center justify-center text-[#002848] hover:bg-[#F8FAFC] transition-colors"
            aria-label="Back to Invoices"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-[20px] sm:text-[24px] font-heading font-bold text-[#002848]">
                {invoice?.invoice_number || 'Draft Invoice'}
              </h1>
              {statusMeta && (
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${statusMeta.badgeClass}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
                  {statusMeta.label}
                </span>
              )}
              {invoice?.status === 'issued' && payMeta && (
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${payMeta.badgeClass}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${payMeta.dotClass}`} />
                  {payMeta.label}
                </span>
              )}
            </div>
            <p className="text-[12px] text-[#64748B] mt-0.5">
              {invoice
                ? `${
                    invoice.business_snapshot?.name || activeBusiness?.name || ''
                  } • ${formatDateIN(invoice.invoice_date, currencyLocale)}`
                : 'Loading invoice…'}
            </p>
          </div>
        </div>

        {invoice && (
          <div className="flex flex-wrap items-center gap-2">
            {invoice.status === 'draft' && canManage && (
              <>
                <button
                  type="button"
                  onClick={() => navigate(`/app/invoices/${invoice.id}/edit`)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-[12px] bg-[#002848] hover:bg-[#002040] text-white text-[13px] font-semibold transition-colors"
                >
                  <Pencil size={15} />
                  Edit / Issue Draft
                </button>
                <button
                  id="detail-delete-draft-btn"
                  type="button"
                  onClick={() => setShowDeleteDraftModal(true)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[12px] bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] text-[13px] font-semibold hover:bg-[#FEE2E2] transition-colors"
                >
                  <Trash2 size={15} />
                  Delete Draft
                </button>
              </>
            )}
            {canOpenPayment && (
              <button
                id="detail-record-payment-btn"
                type="button"
                onClick={() => setShowPaymentModal(true)}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-[12px] bg-[#16A34A] hover:bg-[#15803d] text-white text-[13px] font-semibold shadow-sm transition-colors"
              >
                {currencyCode === 'INR' ? <IndianRupee size={15} /> : <Wallet size={15} />}
                Record Payment
              </button>
            )}
            <button
              id="detail-download-pdf-btn"
              type="button"
              disabled={downloadingPdf}
              onClick={handleDownloadPdf}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-[12px] bg-[#009898] hover:bg-[#007e7e] text-white text-[13px] font-semibold shadow-sm disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
            >
              {downloadingPdf ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
              {downloadingPdf ? 'Generating PDF…' : 'Download PDF'}
            </button>
            <button
              id="detail-print-pdf-btn"
              type="button"
              onClick={() => window.print()}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-[12px] bg-white border border-[#E5E7EB] text-[#002848] text-[13px] font-semibold hover:bg-[#F8FAFC] transition-colors"
            >
              <Printer size={15} />
              Print A4
            </button>
            {invoice.status === 'issued' && canCancel && (
              <button
                id="detail-cancel-invoice-btn"
                type="button"
                disabled={hasRecordedPayments}
                title={
                  hasRecordedPayments
                    ? 'Invoices with recorded payments cannot be cancelled.'
                    : 'Cancel issued invoice and restore stock'
                }
                onClick={() => !hasRecordedPayments && setShowCancelModal(true)}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[12px] bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] text-[13px] font-semibold hover:bg-[#FEE2E2] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                <Ban size={15} />
                Cancel Invoice
              </button>
            )}
          </div>
        )}
      </div>

      {/* Action Error Alert */}
      {actionError && (
        <div
          role="alert"
          className="no-print flex items-center justify-between gap-2 bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] rounded-[14px] px-4 py-3 text-[13px] font-semibold"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle size={17} className="shrink-0" />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="p-1"
            aria-label="Dismiss error"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="no-print flex items-center justify-between gap-2 bg-[#DCFCE7] border border-[#BBF7D0] text-[#16A34A] rounded-[14px] px-4 py-3 text-[13px] font-semibold">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={17} />
            <span>{toast}</span>
          </div>
          <button type="button" onClick={() => setToast(null)} className="p-1">
            <X size={15} />
          </button>
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-[16px] border border-[#E5E7EB] py-20 flex flex-col items-center justify-center gap-3">
          <Loader2 size={28} className="animate-spin text-[#002848]" />
          <p className="text-[13px] text-[#64748B]">Loading invoice details…</p>
        </div>
      ) : error ? (
        <div className="bg-white rounded-[16px] border border-[#FECACA] p-8 text-center">
          <AlertTriangle size={28} className="text-[#DC2626] mx-auto mb-2" />
          <p className="text-[15px] font-bold text-[#002848]">{error}</p>
          <button
            type="button"
            onClick={() => navigate('/app/invoices')}
            className="mt-4 px-4 py-2 rounded-[12px] bg-[#002848] text-white text-[13px] font-semibold"
          >
            Back to Invoices
          </button>
        </div>
      ) : (
        <div className="invoice-print-grid grid grid-cols-1 xl:grid-cols-12 gap-5 items-start print:block">
          {/* Canonical A4 Sheet (Print Target) */}
          <div className="xl:col-span-8 invoice-print-shell">
            <div className="no-print mb-2 flex items-center justify-between text-[12px] text-[#64748B]">
              <span className="inline-flex items-center gap-1.5">
                {invoice.status !== 'draft' && <Lock size={13} className="text-[#002848]" />}
                {invoice.status === 'draft'
                  ? 'Draft preview — edit before issuing'
                  : 'Immutable snapshot preserved at issuance'}
              </span>
              <span className="font-mono">A4 • 210 × 297 mm</span>
            </div>
            <div className="bg-[#E2E8F0]/60 rounded-[16px] p-2 sm:p-4 invoice-preview-viewport">
              <InvoiceA4Preview
                invoice={invoice}
                items={items}
                business={invoice.business_snapshot || activeBusiness}
                settings={activeSettings}
                theme={invoice.theme_snapshot || detail.theme}
                responsiveScale
              />
            </div>
          </div>

          {/* Right Sidebar: Notices, Payments & Audit Log (hidden on print) */}
          <div className="no-print xl:col-span-4 space-y-4">
            {/* Cancellation Banner */}
            {invoice.status === 'cancelled' && (
              <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-[16px] p-4 space-y-1.5">
                <p className="text-[13px] font-bold text-[#DC2626] flex items-center gap-1.5">
                  <ShieldAlert size={16} />
                  Invoice Cancelled
                </p>
                <p className="text-[12px] text-[#7F1D1D]">
                  <span className="font-semibold">Reason:</span> {invoice.cancellation_reason}
                </p>
                <p className="text-[11px] text-[#991B1B]">
                  Cancelled on {formatDateTimeIN(invoice.cancelled_at, currencyLocale)} • Stock
                  restored: {invoice.stock_restored ? 'Yes' : 'No'}
                </p>
              </div>
            )}

            {/* Blocked Cancellation Notice when payments exist */}
            {invoice.status === 'issued' && hasRecordedPayments && (
              <div
                id="payment-cancellation-lock-notice"
                className="bg-[#FFF4E5] border border-[#FED7AA] rounded-[16px] p-4 flex items-start gap-2.5 text-[12px] text-[#C26700]"
              >
                <Info size={16} className="shrink-0 mt-0.5 text-[#F88800]" />
                <div>
                  <p className="font-bold">Cancellation Locked</p>
                  <p className="mt-0.5 leading-snug">
                    Invoices with recorded payments cannot be cancelled. This invoice already has{' '}
                    <span className="font-bold tabular-nums">{fmt(invoice.amount_received)}</span>{' '}
                    recorded against it.
                  </p>
                </div>
              </div>
            )}

            {/* Payment Summary & History */}
            <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-4 sm:p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[14px] font-bold text-[#002848] flex items-center gap-2">
                  <CreditCard size={16} />
                  Payment History
                </h2>
                {canOpenPayment && (
                  <button
                    type="button"
                    onClick={() => setShowPaymentModal(true)}
                    className="text-[12px] font-semibold text-[#009898] hover:underline"
                  >
                    + Add Payment
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] p-3 text-center">
                <div>
                  <p className="text-[10px] font-semibold uppercase text-[#64748B]">Total</p>
                  <p className="text-[13px] font-bold text-[#002848] tabular-nums mt-0.5">
                    {fmt(invoice.total_amount)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase text-[#64748B]">Received</p>
                  <p className="text-[13px] font-bold text-[#16A34A] tabular-nums mt-0.5">
                    {fmt(invoice.amount_received)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase text-[#64748B]">Due</p>
                  <p className="text-[13px] font-bold text-[#C26700] tabular-nums mt-0.5">
                    {fmt(invoice.outstanding_amount)}
                  </p>
                </div>
              </div>

              {payments.length === 0 ? (
                <p className="text-[12px] text-[#64748B] text-center py-4">
                  {invoice.status === 'draft'
                    ? 'Issue this invoice before recording payments.'
                    : 'No payments recorded yet.'}
                </p>
              ) : (
                <div className="divide-y divide-[#F1F5F9]">
                  {payments.map((p) => (
                    <div key={p.id} className="py-2.5 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-bold text-[#002848] tabular-nums">
                          {fmt(p.amount)}
                        </span>
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#475569]">
                          {p.payment_method}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#64748B]">
                        {formatDateIN(p.payment_date, currencyLocale)}
                        {p.reference_number && ` • Ref: ${p.reference_number}`}
                      </p>
                      {p.notes && <p className="text-[11px] text-[#111827]">{p.notes}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Audit Trail */}
            <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-4 sm:p-5 shadow-sm space-y-3">
              <h2 className="text-[14px] font-bold text-[#002848] flex items-center gap-2">
                <History size={16} />
                Audit History
              </h2>
              {auditLogs.length === 0 ? (
                <p className="text-[12px] text-[#64748B]">No audit entries yet.</p>
              ) : (
                <div className="space-y-3">
                  {auditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="pl-3 border-l-2 border-[#E5E7EB] space-y-0.5"
                    >
                      <p className="text-[12px] font-bold text-[#002848]">
                        {AUDIT_LABELS[log.action] || log.action}
                      </p>
                      <p className="text-[11px] text-[#64748B]">
                        {formatDateTimeIN(log.created_at, currencyLocale)}
                      </p>
                      {log.details?.reason && (
                        <p className="text-[11px] text-[#DC2626]">Reason: {log.details.reason}</p>
                      )}
                      {log.details?.amount !== undefined && log.action === 'payment_recorded' && (
                        <p className="text-[11px] text-[#16A34A] tabular-nums">
                          {fmt(log.details.amount)} via {log.details.payment_method}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <RecordPaymentModal
        open={showPaymentModal}
        invoice={invoice}
        currencyCode={currencyCode}
        currencyLocale={currencyLocale}
        onClose={() => setShowPaymentModal(false)}
        onRecorded={handlePaymentRecorded}
      />

      <CancelInvoiceModal
        open={showCancelModal}
        invoice={invoice}
        items={items}
        onClose={() => setShowCancelModal(false)}
        onCancelled={handleInvoiceCancelled}
      />

      {/* Delete Draft Confirmation Modal */}
      {showDeleteDraftModal && invoice?.status === 'draft' && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="bg-white rounded-[20px] border border-[#E5E7EB] shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-[12px] bg-[#FEF2F2] border border-[#FECACA] flex items-center justify-center text-[#DC2626] shrink-0">
                <Trash2 size={18} />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-[17px] font-heading font-bold text-[#002848]">
                  Delete Draft Invoice?
                </h2>
                <p className="text-[13px] text-[#64748B] mt-1 leading-relaxed">
                  This will permanently remove the draft for{' '}
                  <span className="font-semibold text-[#111827]">
                    {invoice.customer_name || 'Walk-in Customer'}
                  </span>{' '}
                  ({fmt(invoice.total_amount)}). No stock was deducted for this draft.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deletingDraft}
                onClick={() => setShowDeleteDraftModal(false)}
                className="min-h-[40px] px-4 py-2 rounded-[12px] border border-[#E5E7EB] text-[#475569] text-[13px] font-semibold hover:bg-[#F8FAFC] disabled:opacity-50"
              >
                Keep Draft
              </button>
              <button
                id="confirm-delete-draft-btn"
                type="button"
                disabled={deletingDraft}
                onClick={handleDeleteDraft}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-[12px] bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[13px] font-semibold disabled:opacity-60"
              >
                {deletingDraft ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
                {deletingDraft ? 'Deleting…' : 'Delete Draft'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
