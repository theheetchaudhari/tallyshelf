import { useState, useEffect, useRef } from 'react';
import { X, AlertCircle, Loader2, IndianRupee, Wallet } from 'lucide-react';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { recordInvoicePayment } from '../../services/invoiceService';
import {
  PAYMENT_METHODS,
  formatMoney,
  getTodayISODate,
  roundMoney,
  createClientRequestId,
} from '../../utils/invoiceCalculations';

export default function RecordPaymentModal({
  open,
  invoice,
  currencyCode = 'INR',
  currencyLocale = 'en-IN',
  onClose,
  onRecorded,
}) {
  const { activeBusinessId } = useWorkspace();

  const [amount, setAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(getTodayISODate());
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const submittingRef = useRef(false);
  const clientRequestIdRef = useRef(null);

  useEffect(() => {
    if (!open || !invoice) return;
    setAmount(String(invoice.outstanding_amount || ''));
    setPaymentDate(getTodayISODate());
    setPaymentMethod('Cash');
    setReferenceNumber('');
    setNotes('');
    setError(null);
    submittingRef.current = false;
    clientRequestIdRef.current = null;
  }, [open, invoice]);

  if (!open || !invoice) return null;

  const fmt = (val) => formatMoney(val, currencyCode, currencyLocale);
  const maxAllowed = roundMoney(invoice.outstanding_amount);

  const resetRequestId = () => {
    clientRequestIdRef.current = null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submittingRef.current) return;

    const amt = roundMoney(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setError('Enter a valid payment amount greater than 0.');
      return;
    }
    if (amt > maxAllowed) {
      setError(`Payment exceeds remaining balance of ${fmt(maxAllowed)}.`);
      return;
    }
    if (!paymentDate) {
      setError('Select a payment date.');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setError(null);

    if (!clientRequestIdRef.current) {
      clientRequestIdRef.current = createClientRequestId();
    }

    try {
      await recordInvoicePayment({
        businessId: activeBusinessId,
        invoiceId: invoice.id,
        amount: amt,
        paymentDate,
        paymentMethod,
        referenceNumber: referenceNumber.trim() || null,
        notes: notes.trim() || null,
        clientRequestId: clientRequestIdRef.current,
      });
      clientRequestIdRef.current = null;
      if (onRecorded) await onRecorded(amt, paymentMethod);
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to record payment.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-payment-modal-title"
      onClick={() => !submitting && onClose()}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-t-[24px] sm:rounded-[24px] border border-[#E5E7EB] shadow-2xl w-full max-w-[460px] max-h-[90vh] overflow-y-auto"
      >
        <div className="px-6 pt-5 pb-4 border-b border-[#F1F5F9] flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[12px] bg-[#DCFCE7] text-[#16A34A] flex items-center justify-center shrink-0">
              {currencyCode === 'INR' ? <IndianRupee size={18} /> : <Wallet size={18} />}
            </div>
            <div>
              <h3 id="record-payment-modal-title" className="text-[16px] font-bold text-[#002848]">
                Record Payment
              </h3>
              <p className="text-[12px] text-[#64748B]">
                Remaining balance:{' '}
                <span className="font-bold text-[#C26700] tabular-nums">
                  {fmt(invoice.outstanding_amount)}
                </span>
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

        <div className="p-6 space-y-3.5">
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
              htmlFor="payment-amount-input"
              className="block text-[12px] font-semibold text-[#111827] mb-1"
            >
              Amount ({currencyCode}) *
            </label>
            <input
              id="payment-amount-input"
              type="number"
              min="0.01"
              max={maxAllowed}
              step="0.01"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                resetRequestId();
              }}
              className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3.5 text-[14px] font-bold tabular-nums text-[#002848] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="payment-date-input"
                className="block text-[12px] font-semibold text-[#111827] mb-1"
              >
                Payment Date *
              </label>
              <input
                id="payment-date-input"
                type="date"
                value={paymentDate}
                onChange={(e) => {
                  setPaymentDate(e.target.value);
                  resetRequestId();
                }}
                className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3 text-[13px] text-[#111827] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
                required
              />
            </div>

            <div>
              <label
                htmlFor="payment-method-select"
                className="block text-[12px] font-semibold text-[#111827] mb-1"
              >
                Method *
              </label>
              <select
                id="payment-method-select"
                value={paymentMethod}
                onChange={(e) => {
                  setPaymentMethod(e.target.value);
                  resetRequestId();
                }}
                className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3 text-[13px] font-medium text-[#111827] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="payment-ref-input"
              className="block text-[12px] font-semibold text-[#111827] mb-1"
            >
              Reference Number (Optional)
            </label>
            <input
              id="payment-ref-input"
              type="text"
              value={referenceNumber}
              onChange={(e) => {
                setReferenceNumber(e.target.value);
                resetRequestId();
              }}
              placeholder="UTR / Cheque # / Transaction ID"
              className="w-full h-10 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3.5 text-[13px] text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
            />
          </div>

          <div>
            <label
              htmlFor="payment-notes-input"
              className="block text-[12px] font-semibold text-[#111827] mb-1"
            >
              Notes (Optional)
            </label>
            <textarea
              id="payment-notes-input"
              rows={2}
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                resetRequestId();
              }}
              placeholder="Installment note or remarks…"
              className="w-full bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] p-3 text-[13px] text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
            />
          </div>
        </div>

        <div className="px-6 py-4 border-t border-[#F1F5F9] bg-[#F8FAFC] flex justify-end gap-2.5">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="h-10 px-4 rounded-[12px] border border-[#E5E7EB] bg-white text-[13px] font-semibold text-[#002848] hover:bg-[#F8FAFC] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            id="submit-payment-btn"
            type="submit"
            disabled={submitting}
            className="h-10 px-5 rounded-[12px] bg-[#16A34A] hover:bg-[#15803d] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            {submitting && <Loader2 size={14} className="animate-spin" />}
            Save Payment
          </button>
        </div>
      </form>
    </div>
  );
}
