import { useState, useEffect, useRef } from 'react';
import { X, Ban, AlertCircle, Loader2 } from 'lucide-react';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { cancelInvoice } from '../../services/invoiceService';
import { formatQty, createClientRequestId } from '../../utils/invoiceCalculations';

export default function CancelInvoiceModal({
  open,
  invoice,
  items = [],
  onClose,
  onCancelled,
}) {
  const { activeBusinessId } = useWorkspace();

  const [reason, setReason] = useState('');
  const [confirmRestoreStock, setConfirmRestoreStock] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const submittingRef = useRef(false);
  const cancelRequestIdRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setReason('');
    setConfirmRestoreStock(false);
    setError(null);
    submittingRef.current = false;
    cancelRequestIdRef.current = null;
  }, [open, invoice?.id]);

  if (!open || !invoice) return null;

  const hasRecordedPayments = Number(invoice.amount_received || 0) > 0;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submittingRef.current) return;

    if (hasRecordedPayments) {
      setError('Invoices with recorded payments cannot be cancelled.');
      return;
    }
    if (!reason.trim()) {
      setError('A cancellation reason is mandatory.');
      return;
    }
    if (!confirmRestoreStock) {
      setError('Please check the confirmation box to restore stock into inventory.');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setError(null);

    if (!cancelRequestIdRef.current) {
      cancelRequestIdRef.current = createClientRequestId();
    }

    try {
      await cancelInvoice({
        businessId: activeBusinessId,
        invoiceId: invoice.id,
        reason: reason.trim(),
        confirmRestoreStock: true,
        cancelRequestId: cancelRequestIdRef.current,
      });
      cancelRequestIdRef.current = null;
      if (onCancelled) await onCancelled();
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to cancel invoice.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cancel-invoice-modal-title"
      onClick={() => !submitting && onClose()}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-t-[24px] sm:rounded-[24px] border border-[#E5E7EB] shadow-2xl w-full max-w-[500px] max-h-[90vh] overflow-y-auto"
      >
        <div className="px-6 pt-5 pb-4 border-b border-[#F1F5F9] flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[12px] bg-[#FEF2F2] border border-[#FECACA] flex items-center justify-center shrink-0">
              <Ban size={19} className="text-[#DC2626]" />
            </div>
            <div>
              <h3 id="cancel-invoice-modal-title" className="text-[16px] font-bold text-[#002848]">
                Cancel Invoice {invoice.invoice_number}
              </h3>
              <p className="text-[12px] text-[#64748B]">
                Voids the invoice and creates compensating stock-restoration movements
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-[10px] text-[#64748B] hover:bg-[#F1F5F9]"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] rounded-[12px] px-3.5 py-2.5 text-[12px] font-medium"
            >
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="cancel-reason-input"
              className="block text-[12px] font-semibold text-[#111827] mb-1"
            >
              Cancellation Reason *
            </label>
            <textarea
              id="cancel-reason-input"
              rows={3}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                cancelRequestIdRef.current = null;
              }}
              placeholder="Explain why this issued invoice is being cancelled…"
              className="w-full bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] p-3 text-[13px] text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
              required
            />
          </div>

          <div>
            <p className="text-[12px] font-bold text-[#002848] mb-1.5">
              Stock quantities to restore:
            </p>
            <div className="border border-[#E5E7EB] rounded-[12px] divide-y divide-[#F1F5F9] max-h-40 overflow-y-auto">
              {items.map((it) => (
                <div
                  key={it.id}
                  className="px-3.5 py-2 flex items-center justify-between text-[12px]"
                >
                  <span className="font-medium text-[#111827] truncate">
                    {it.product_name_snapshot}
                  </span>
                  <span className="font-mono font-bold text-[#16A34A] shrink-0 tabular-nums">
                    +{formatQty(it.quantity, it.stock_unit_snapshot)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-[12px] bg-[#FFF4E5] border border-[#FED7AA] text-[12px] text-[#C26700] cursor-pointer">
            <input
              id="cancel-confirm-restore-checkbox"
              type="checkbox"
              checked={confirmRestoreStock}
              onChange={(e) => setConfirmRestoreStock(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded border-[#F88800] accent-[#DC2626]"
            />
            <span className="font-semibold leading-snug">
              I confirm cancelling this issued invoice and restoring the deducted stock quantities
              back into inventory.
            </span>
          </label>
        </div>

        <div className="px-6 py-4 border-t border-[#F1F5F9] bg-[#F8FAFC] flex justify-end gap-2.5">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="h-10 px-4 rounded-[12px] border border-[#E5E7EB] bg-white text-[13px] font-semibold text-[#002848] disabled:opacity-50"
          >
            Keep Invoice
          </button>
          <button
            id="confirm-cancel-invoice-btn"
            type="submit"
            disabled={submitting || !confirmRestoreStock || hasRecordedPayments}
            className="h-10 px-5 rounded-[12px] bg-[#DC2626] hover:bg-[#b91c1c] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            {submitting && <Loader2 size={14} className="animate-spin" />}
            Confirm Cancellation
          </button>
        </div>
      </form>
    </div>
  );
}
