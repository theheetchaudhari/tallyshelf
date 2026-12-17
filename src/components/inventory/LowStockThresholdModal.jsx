import { useState, useEffect, useRef } from 'react';
import { X, BellRing, Loader2, AlertCircle, CheckCircle2, Lock } from 'lucide-react';
import {
  updateLowStockThreshold,
  validateLowStockThreshold,
  formatQuantity,
} from '../../services/inventoryService';

export default function LowStockThresholdModal({
  open,
  businessId,
  product = null,
  canEdit = true,
  onClose,
  onSuccess,
}) {
  const [thresholdInput, setThresholdInput] = useState(
    product ? String(product.low_stock_threshold ?? 0) : '0'
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const isSubmittingRef = useRef(false);

  useEffect(() => {
    if (!open || !product) return;
    setThresholdInput(String(product.low_stock_threshold ?? 0));
    setError(null);
  }, [open, product]);

  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape' && !loading) onClose?.();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, loading, onClose]);

  if (!open || !product) return null;

  const thresholdCheck = validateLowStockThreshold(thresholdInput);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canEdit || isSubmittingRef.current) return;
    setError(null);

    if (!thresholdCheck.valid) {
      setError(thresholdCheck.error);
      return;
    }

    isSubmittingRef.current = true;
    setLoading(true);
    try {
      await updateLowStockThreshold({
        businessId,
        productId: product.id,
        threshold: thresholdCheck.value,
      });

      onSuccess?.(
        `Low-stock threshold for ${product.name} updated to ${formatQuantity(
          thresholdCheck.value,
          product.stock_unit
        )}.`
      );
      onClose?.();
    } catch (err) {
      setError(err.message || 'Failed to update low-stock threshold.');
    } finally {
      isSubmittingRef.current = false;
      setLoading(false);
    }
  };

  return (
    <div
      id="low-stock-threshold-backdrop"
      className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => !loading && onClose?.()}
    >
      <div
        id="low-stock-threshold-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="low-stock-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-t-[24px] sm:rounded-[24px] border border-[#E5E7EB] shadow-xl w-full max-w-[420px] max-h-[92vh] overflow-y-auto"
      >
        {/* Header */}
        <div className="flex items-start justify-between px-6 pt-6 pb-4 border-b border-[#E5E7EB]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[12px] bg-[#E6F7F7] border border-[#99E2E2] flex items-center justify-center shrink-0">
              <BellRing size={20} className="text-[#009898]" />
            </div>
            <div>
              <h3 id="low-stock-modal-title" className="text-[16px] font-bold text-[#002848]">
                Low-Stock Threshold
              </h3>
              <p className="text-[12px] text-[#64748B] truncate max-w-[250px]">
                {product.name} ({product.sku})
              </p>
            </div>
          </div>
          <button
            id="threshold-close-btn"
            type="button"
            onClick={() => !loading && onClose?.()}
            disabled={loading}
            className="p-1.5 rounded-[8px] text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#002848] transition-colors disabled:opacity-40"
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        <form id="low-stock-threshold-form" onSubmit={handleSubmit} noValidate>
          <div className="px-6 py-5 space-y-4">
            <div className="flex items-center justify-between bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-4 py-2.5 text-[13px]">
              <span className="text-[#64748B] font-medium">Current Stock</span>
              <span className="font-bold text-[#002848] tabular-nums">
                {formatQuantity(product.quantity, product.stock_unit)}
              </span>
            </div>

            {!canEdit && (
              <div className="flex items-start gap-2.5 bg-[#FFF4E5] border border-[#FED7AA] rounded-[12px] px-3.5 py-2.5 text-[12px] text-[#C26700]">
                <Lock size={15} className="shrink-0 mt-0.5" />
                <span>Only workspace owners and admins can update low-stock thresholds.</span>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label htmlFor="low-stock-threshold-input" className="text-[13px] font-semibold text-[#111827]">
                Threshold ({product.stock_unit}) <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="low-stock-threshold-input"
                type="number"
                min="0"
                step="0.001"
                value={thresholdInput}
                onChange={(e) => {
                  setThresholdInput(e.target.value);
                  setError(null);
                }}
                disabled={loading || !canEdit}
                className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-4 text-[15px] tabular-nums text-[#111827] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20 disabled:opacity-60"
              />
              <p className="text-[12px] text-[#64748B] leading-relaxed">
                Product is marked <span className="font-semibold text-[#C26700]">Low Stock</span> when current
                stock is less than or equal to this threshold (set <span className="font-mono">0</span> to only
                alert when out of stock).
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 bg-[#FEF2F2] border border-[#FECACA] rounded-[12px] px-3.5 py-2.5"
              >
                <AlertCircle size={16} className="text-[#DC2626] shrink-0 mt-0.5" />
                <p className="text-[12px] text-[#991B1B]">{error}</p>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 px-6 py-4 bg-[#F8FAFC] border-t border-[#E5E7EB]">
            <button
              type="button"
              onClick={() => !loading && onClose?.()}
              disabled={loading}
              className="min-h-[44px] px-4 py-2.5 rounded-[12px] text-[14px] font-semibold text-[#002848] bg-white border border-[#E5E7EB] hover:bg-[#F1F5F9] transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            {canEdit && (
              <button
                id="threshold-save-btn"
                type="submit"
                disabled={loading}
                className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] text-[14px] font-semibold text-white bg-[#002848] hover:bg-[#002040] transition-colors disabled:opacity-60 shadow-sm"
              >
                {loading ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Saving…
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={16} />
                    Save Threshold
                  </>
                )}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
