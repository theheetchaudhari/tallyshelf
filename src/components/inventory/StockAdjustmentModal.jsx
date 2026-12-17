import { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  SlidersHorizontal,
  Loader2,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Search,
  ChevronDown,
  Check,
} from 'lucide-react';
import {
  recordInventoryMovement,
  createClientRequestId,
  validateAdjustmentDelta,
  formatQuantity,
} from '../../services/inventoryService';

export default function StockAdjustmentModal({
  open,
  businessId,
  products = [],
  initialProduct = null,
  onClose,
  onSuccess,
}) {
  const [productId, setProductId] = useState(initialProduct?.id || products[0]?.id || '');
  const [deltaInput, setDeltaInput] = useState('');
  const [reason, setReason] = useState('');
  const [step, setStep] = useState('edit'); // 'edit' | 'review'
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [productSearch, setProductSearch] = useState('');

  const dropdownRef = useRef(null);
  const isSubmittingRef = useRef(false);
  const clientRequestIdRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setProductId(initialProduct?.id || products[0]?.id || '');
    setDeltaInput('');
    setReason('');
    setStep('edit');
    setError(null);
    setDropdownOpen(false);
    setProductSearch('');
    clientRequestIdRef.current = null;
  }, [open, initialProduct, products]);

  useEffect(() => {
    if (!dropdownOpen) return undefined;
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [dropdownOpen]);

  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape' && !loading) {
        if (dropdownOpen) setDropdownOpen(false);
        else onClose?.();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, loading, dropdownOpen, onClose]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === productId) || null,
    [products, productId]
  );

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.sku && p.sku.toLowerCase().includes(q))
    );
  }, [products, productSearch]);

  if (!open) return null;

  const deltaCheck = validateAdjustmentDelta(
    deltaInput,
    selectedProduct?.quantity ?? 0,
    selectedProduct?.stock_unit || 'units'
  );

  const handleReview = (e) => {
    e.preventDefault();
    setError(null);

    if (!selectedProduct) {
      setError('Please select a product.');
      return;
    }

    if (!deltaCheck.valid) {
      setError(deltaCheck.error);
      return;
    }

    if (!reason.trim()) {
      setError('Please enter a mandatory reason for this stock adjustment.');
      return;
    }

    setStep('review');
  };

  const handleConfirm = async () => {
    if (isSubmittingRef.current) return;
    if (!selectedProduct || !deltaCheck.valid || !reason.trim()) return;

    isSubmittingRef.current = true;
    setLoading(true);
    setError(null);

    if (!clientRequestIdRef.current) {
      clientRequestIdRef.current = createClientRequestId();
    }

    try {
      await recordInventoryMovement({
        businessId,
        productId: selectedProduct.id,
        movementType: 'adjustment',
        quantityDelta: deltaCheck.value,
        reason: reason.trim(),
        clientRequestId: clientRequestIdRef.current,
      });

      clientRequestIdRef.current = null;
      const sign = deltaCheck.value > 0 ? `+${deltaCheck.value}` : String(deltaCheck.value);
      onSuccess?.(
        `Adjusted ${selectedProduct.name} by ${sign} ${selectedProduct.stock_unit}.`
      );
      onClose?.();
    } catch (err) {
      setError(err.message || 'Failed to adjust stock. Please try again.');
      setStep('edit');
    } finally {
      isSubmittingRef.current = false;
      setLoading(false);
    }
  };

  return (
    <div
      id="stock-adjust-backdrop"
      className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => !loading && onClose?.()}
    >
      <div
        id="stock-adjustment-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="stock-adjustment-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-t-[24px] sm:rounded-[24px] border border-[#E5E7EB] shadow-xl w-full max-w-[480px] max-h-[92vh] overflow-y-auto"
      >
        {/* Header */}
        <div className="flex items-start justify-between px-6 pt-6 pb-4 border-b border-[#E5E7EB]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[12px] bg-[#FFF4E5] border border-[#FED7AA] flex items-center justify-center shrink-0">
              <SlidersHorizontal size={20} className="text-[#F88800]" />
            </div>
            <div>
              <h3 id="stock-adjustment-modal-title" className="text-[16px] font-bold text-[#002848]">
                {step === 'review' ? 'Review Stock Adjustment' : 'Stock Adjustment'}
              </h3>
              <p className="text-[12px] text-[#64748B]">
                {step === 'review'
                  ? 'Confirm adjustment details before saving'
                  : 'Adjust stock count (+ or -). Negative stock is blocked.'}
              </p>
            </div>
          </div>
          <button
            id="stock-adjust-close-btn"
            type="button"
            onClick={() => !loading && onClose?.()}
            disabled={loading}
            className="p-1.5 rounded-[8px] text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#002848] transition-colors disabled:opacity-40"
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        {step === 'edit' ? (
          <form id="stock-adjustment-form" onSubmit={handleReview} noValidate>
            <div className="px-6 py-5 space-y-4">
              {/* Searchable Product Selector */}
              <div className="flex flex-col gap-1.5" ref={dropdownRef}>
                <label htmlFor="stock-adjust-product-btn" className="text-[13px] font-semibold text-[#111827]">
                  Product <span className="text-[#DC2626]">*</span>
                </label>
                <div className="relative">
                  <button
                    id="stock-adjust-product-btn"
                    type="button"
                    disabled={loading}
                    onClick={() => setDropdownOpen((v) => !v)}
                    aria-expanded={dropdownOpen}
                    className={`w-full h-11 bg-[#F8FAFC] border rounded-[12px] px-3.5 text-left flex items-center justify-between gap-2 transition-colors ${
                      dropdownOpen
                        ? 'border-[#009898] ring-2 ring-[#009898]/20 bg-white'
                        : 'border-[#E5E7EB] hover:border-[#CBD5E1]'
                    }`}
                  >
                    <span className="text-[14px] font-medium text-[#111827] truncate">
                      {selectedProduct
                        ? `${selectedProduct.name} (${selectedProduct.sku})`
                        : 'Select a product…'}
                    </span>
                    <ChevronDown size={16} className="text-[#64748B] shrink-0" />
                  </button>

                  {dropdownOpen && (
                    <div className="absolute left-0 right-0 mt-1.5 bg-white border border-[#E5E7EB] rounded-[14px] shadow-xl z-50 overflow-hidden">
                      <div className="p-2 border-b border-[#E5E7EB] bg-[#F8FAFC]">
                        <div className="relative">
                          <Search
                            size={14}
                            className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8]"
                          />
                          <input
                            type="text"
                            placeholder="Search product or SKU…"
                            value={productSearch}
                            onChange={(e) => setProductSearch(e.target.value)}
                            autoFocus
                            className="w-full h-9 bg-white border border-[#E5E7EB] rounded-[10px] pl-8 pr-3 text-[13px] text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:border-[#009898]"
                          />
                        </div>
                      </div>
                      <div className="max-h-56 overflow-y-auto py-1">
                        {filteredProducts.length === 0 ? (
                          <div className="px-3.5 py-4 text-center text-[12px] text-[#64748B]">
                            No matching products
                          </div>
                        ) : (
                          filteredProducts.map((p) => {
                            const isSelected = p.id === productId;
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => {
                                  setProductId(p.id);
                                  clientRequestIdRef.current = null;
                                  setError(null);
                                  setDropdownOpen(false);
                                  setProductSearch('');
                                }}
                                className={`w-full px-3.5 py-2 text-left flex items-center justify-between gap-2 transition-colors ${
                                  isSelected
                                    ? 'bg-[#E6F7F7] text-[#002848] font-semibold'
                                    : 'text-[#111827] hover:bg-[#F8FAFC]'
                                }`}
                              >
                                <div className="min-w-0">
                                  <p className="text-[13px] truncate">{p.name}</p>
                                  <p className="text-[11px] text-[#64748B] font-mono truncate">
                                    {p.sku} • {formatQuantity(p.quantity, p.stock_unit)}
                                  </p>
                                </div>
                                {isSelected && <Check size={15} className="text-[#009898] shrink-0" />}
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Current stock */}
              {selectedProduct && (
                <div className="flex items-center justify-between bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-4 py-2.5 text-[13px]">
                  <span className="text-[#64748B] font-medium">Current Stock</span>
                  <span className="font-bold text-[#002848] tabular-nums">
                    {formatQuantity(selectedProduct.quantity, selectedProduct.stock_unit)}
                  </span>
                </div>
              )}

              {/* Adjustment delta */}
              <div className="flex flex-col gap-1.5">
                <label htmlFor="stock-adjust-delta" className="text-[13px] font-semibold text-[#111827]">
                  Adjustment Quantity {selectedProduct ? `(${selectedProduct.stock_unit})` : ''}{' '}
                  <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="stock-adjust-delta"
                  type="number"
                  step="0.001"
                  placeholder="Positive (e.g. 5 or 1.5) or negative (e.g. -3 or -0.5)"
                  value={deltaInput}
                  onChange={(e) => {
                    setDeltaInput(e.target.value);
                    clientRequestIdRef.current = null;
                    setError(null);
                  }}
                  disabled={loading}
                  className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-4 text-[15px] tabular-nums text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
                />
                {deltaCheck.resultingStock !== null && (
                  <p
                    className={`text-[12px] font-medium ${
                      deltaCheck.resultingStock < 0 ? 'text-[#DC2626]' : 'text-[#64748B]'
                    }`}
                  >
                    Resulting stock:{' '}
                    <span className="font-bold tabular-nums">
                      {formatQuantity(deltaCheck.resultingStock, selectedProduct?.stock_unit)}
                    </span>
                    {deltaCheck.resultingStock < 0 ? ' — cannot be negative' : ''}
                  </p>
                )}
              </div>

              {/* Reason */}
              <div className="flex flex-col gap-1.5">
                <label htmlFor="stock-adjust-reason" className="text-[13px] font-semibold text-[#111827]">
                  Reason <span className="text-[#DC2626]">*</span>
                </label>
                <textarea
                  id="stock-adjust-reason"
                  rows={2}
                  placeholder="e.g. Damaged items, Physical audit correction"
                  value={reason}
                  onChange={(e) => {
                    setReason(e.target.value);
                    clientRequestIdRef.current = null;
                    setError(null);
                  }}
                  disabled={loading}
                  className="w-full bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-4 py-2.5 text-[14px] text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20 resize-none"
                />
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
                className="min-h-[44px] px-4 py-2.5 rounded-[12px] text-[14px] font-semibold text-[#002848] bg-white border border-[#E5E7EB] hover:bg-[#F1F5F9] transition-colors"
              >
                Cancel
              </button>
              <button
                id="stock-adjust-review-btn"
                type="submit"
                className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] text-[14px] font-semibold text-white bg-[#002848] hover:bg-[#002040] transition-colors shadow-sm"
              >
                Review
                <ArrowRight size={15} />
              </button>
            </div>
          </form>
        ) : (
          <div>
            <div className="px-6 py-5 space-y-4">
              <div className="bg-[#F8FAFC] border border-[#E5E7EB] rounded-[16px] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 text-[13px]">
                  <span className="text-[#64748B]">Product</span>
                  <span className="font-bold text-[#002848] text-right">
                    {selectedProduct?.name}{' '}
                    <span className="font-mono text-[11px] text-[#64748B]">
                      ({selectedProduct?.sku})
                    </span>
                  </span>
                </div>
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-[#64748B]">Current Stock</span>
                  <span className="font-semibold text-[#111827] tabular-nums">
                    {formatQuantity(selectedProduct?.quantity, selectedProduct?.stock_unit)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-[#64748B]">Adjustment</span>
                  <span
                    className={`font-bold tabular-nums ${
                      deltaCheck.value > 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                    }`}
                  >
                    {deltaCheck.value > 0 ? '+' : ''}
                    {formatQuantity(deltaCheck.value, selectedProduct?.stock_unit)}
                  </span>
                </div>
                <div className="pt-2.5 border-t border-[#E5E7EB] flex items-center justify-between text-[14px]">
                  <span className="font-semibold text-[#002848]">New Stock Balance</span>
                  <span className="font-bold text-[#002848] tabular-nums">
                    {formatQuantity(deltaCheck.resultingStock, selectedProduct?.stock_unit)}
                  </span>
                </div>
                <div className="pt-2 border-t border-[#E5E7EB]">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8] mb-1">
                    Reason
                  </p>
                  <p className="text-[13px] text-[#111827] break-words">{reason.trim()}</p>
                </div>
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
                onClick={() => setStep('edit')}
                disabled={loading}
                className="min-h-[44px] px-4 py-2.5 rounded-[12px] text-[14px] font-semibold text-[#002848] bg-white border border-[#E5E7EB] hover:bg-[#F1F5F9] transition-colors disabled:opacity-50"
              >
                Back
              </button>
              <button
                id="stock-adjust-confirm-btn"
                type="button"
                onClick={handleConfirm}
                disabled={loading}
                className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] text-[14px] font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] transition-colors disabled:opacity-60 shadow-sm"
              >
                {loading ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Applying…
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={16} />
                    Confirm Adjustment
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
