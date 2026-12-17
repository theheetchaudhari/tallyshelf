import { useMemo, useState } from 'react';
import {
  BadgeIndianRupee,
  CheckCircle2,
  Package,
  Plus,
  Search,
  SlidersHorizontal,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { useDemo } from '../DemoContext';
import {
  calculateInventorySummary,
  computeProductValuation,
  formatCurrency,
  formatQuantity,
  getStockStatus,
} from '../../utils/inventoryMetrics';

function DemoStockModal({ mode, products, initialProductId, onClose, onSubmit }) {
  const [productId, setProductId] = useState(initialProductId || products[0]?.id || '');
  const [qtyInput, setQtyInput] = useState(mode === 'stock_in' ? '10' : '5');
  const [adjustDirection, setAdjustDirection] = useState('add');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  const selectedProduct = products.find((p) => p.id === productId) || products[0];

  const handleFormSubmit = (e) => {
    e.preventDefault();
    setError('');
    try {
      const numeric = Number(qtyInput);
      if (mode === 'stock_in') {
        onSubmit({ productId, quantity: numeric, reason });
      } else {
        const delta = adjustDirection === 'remove' ? -Math.abs(numeric) : Math.abs(numeric);
        onSubmit({ productId, delta, reason });
      }
      onClose();
    } catch (err) {
      setError(err.message || 'Invalid quantity.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#002848]/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white rounded-[20px] border border-[#E5E7EB] shadow-2xl w-full max-w-[440px] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
          <h3 className="text-[16px] font-bold text-[#002848]">
            {mode === 'stock_in' ? 'Sample Stock In' : 'Sample Stock Adjustment'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-[9px] text-[#64748B] hover:bg-[#F1F5F9]"
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="p-5 space-y-4">
          {error && (
            <div className="rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-[12px] font-medium text-[#DC2626]">
              {error}
            </div>
          )}

          <div>
            <label className="block text-[12px] font-semibold text-[#002848] mb-1">Product</label>
            <select
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              className="w-full h-[42px] px-3 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] text-[13px] text-[#111827]"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku}) — Current: {p.quantity} {p.stock_unit}
                </option>
              ))}
            </select>
          </div>

          {mode === 'adjust' && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setAdjustDirection('add')}
                className={`py-2 rounded-[10px] border text-[12px] font-semibold ${
                  adjustDirection === 'add'
                    ? 'bg-[#DCFCE7] border-[#BBF7D0] text-[#16A34A]'
                    : 'bg-white border-[#E5E7EB] text-[#64748B]'
                }`}
              >
                + Increase Stock
              </button>
              <button
                type="button"
                onClick={() => setAdjustDirection('remove')}
                className={`py-2 rounded-[10px] border text-[12px] font-semibold ${
                  adjustDirection === 'remove'
                    ? 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
                    : 'bg-white border-[#E5E7EB] text-[#64748B]'
                }`}
              >
                − Reduce Stock
              </button>
            </div>
          )}

          <div>
            <label className="block text-[12px] font-semibold text-[#002848] mb-1">
              Quantity ({selectedProduct?.stock_unit || 'units'})
            </label>
            <input
              type="number"
              min="0.001"
              step="any"
              required
              value={qtyInput}
              onChange={(e) => setQtyInput(e.target.value)}
              className="w-full h-[42px] px-3 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] text-[14px] text-[#111827]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-[#002848] mb-1">
              Reason (Optional)
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={mode === 'stock_in' ? 'Supplier restock delivery' : 'Shelf count correction'}
              className="w-full h-[42px] px-3 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] text-[13px] text-[#111827]"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-[10px] border border-[#E5E7EB] text-[13px] font-semibold text-[#475569] hover:bg-[#F8FAFC]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-[10px] bg-[#F88800] hover:bg-[#DC7600] text-white text-[13px] font-semibold"
            >
              {mode === 'stock_in' ? 'Record Stock In' : 'Save Adjustment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function DemoInventoryPage() {
  const { products, categories, settings, recordDemoStockIn, recordDemoAdjustment } = useDemo();
  const currencyCode = settings.currency_code;
  const currencyLocale = settings.currency_locale;

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [modalState, setModalState] = useState(null);
  const [toast, setToast] = useState('');

  const enriched = useMemo(
    () =>
      products.map((p) => ({
        ...p,
        ...computeProductValuation(p.quantity, p.purchase_price, p.price),
        stockStatus: getStockStatus(p.quantity, p.low_stock_threshold),
      })),
    [products]
  );

  const metrics = useMemo(() => calculateInventorySummary(enriched), [enriched]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enriched.filter((item) => {
      const matchesQ =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.category_name.toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'all' || item.stockStatus.key === statusFilter;
      const matchesCat = categoryFilter === 'all' || item.category_id === categoryFilter;
      return matchesQ && matchesStatus && matchesCat;
    });
  }, [enriched, searchQuery, statusFilter, categoryFilter]);

  const statusChips = [
    { key: 'all', label: 'All', count: metrics.totalProducts },
    { key: 'in_stock', label: 'In Stock', count: metrics.inStockCount },
    { key: 'low_stock', label: 'Low Stock', count: metrics.lowStockCount },
    { key: 'out_of_stock', label: 'Out of Stock', count: metrics.outOfStockCount },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-widest text-[#64748B] mb-1">
            Stock &amp; Valuation
          </p>
          <h2 className="text-[22px] sm:text-[26px] font-bold text-[#002848] leading-tight">
            Inventory Balances
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setModalState({ mode: 'stock_in', productId: products[0]?.id })}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[12px] text-[13px] font-semibold bg-[#F88800] hover:bg-[#DC7600] text-white shadow-sm"
          >
            <Plus size={16} />
            Stock In
          </button>
          <button
            type="button"
            onClick={() => setModalState({ mode: 'adjust', productId: products[0]?.id })}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[12px] text-[13px] font-semibold bg-white text-[#002848] border border-[#E5E7EB] hover:bg-[#F8FAFC]"
          >
            <SlidersHorizontal size={15} />
            Adjust Stock
          </button>
        </div>
      </div>

      {toast && (
        <div className="flex items-center justify-between gap-3 bg-[#DCFCE7] border border-[#BBF7D0] rounded-[14px] px-4 py-3 text-[13px] font-semibold text-[#16A34A]">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 size={17} />
            {toast}
          </span>
          <button type="button" onClick={() => setToast('')} aria-label="Dismiss">
            <X size={16} />
          </button>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-4 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[12px] font-semibold text-[#64748B]">Total Products</span>
            <Package size={17} className="text-[#002848]" />
          </div>
          <p className="text-[22px] font-bold text-[#002848] tabular-nums">{metrics.totalProducts}</p>
          <p className="text-[11px] text-[#64748B] mt-1">
            {metrics.lowStockCount} low • {metrics.outOfStockCount} out of stock
          </p>
        </div>

        <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-4 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[12px] font-semibold text-[#64748B]">Stock Purchase Value</span>
            <Wallet size={17} className="text-[#009898]" />
          </div>
          <p className="text-[22px] font-bold text-[#002848] tabular-nums">
            {formatCurrency(metrics.stockPurchaseValue, currencyCode, currencyLocale)}
          </p>
          <p className="text-[11px] text-[#64748B] mt-1">Purchase price × stock</p>
        </div>

        <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-4 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[12px] font-semibold text-[#64748B]">Potential Sales Value</span>
            <BadgeIndianRupee size={17} className="text-[#16A34A]" />
          </div>
          <p className="text-[22px] font-bold text-[#002848] tabular-nums">
            {formatCurrency(metrics.potentialSalesValue, currencyCode, currencyLocale)}
          </p>
          <p className="text-[11px] text-[#64748B] mt-1">Selling price × stock</p>
        </div>

        <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-4 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[12px] font-semibold text-[#64748B]">Est. Gross Margin</span>
            <TrendingUp size={17} className="text-[#F88800]" />
          </div>
          <p className="text-[22px] font-bold text-[#16A34A] tabular-nums">
            {formatCurrency(metrics.potentialGrossMargin, currencyCode, currencyLocale)}
          </p>
          <p className="text-[11px] text-[#64748B] mt-1">Estimate before taxes</p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-4 shadow-sm space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {statusChips.map((chip) => {
              const active = statusFilter === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setStatusFilter(chip.key)}
                  className={`px-3 py-1.5 rounded-full border text-[12px] font-semibold transition-colors ${
                    active
                      ? 'bg-[#002848] text-white border-[#002848]'
                      : 'bg-[#F8FAFC] text-[#475569] border-[#E5E7EB] hover:bg-[#F1F5F9]'
                  }`}
                >
                  {chip.label} ({chip.count})
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="h-[38px] px-3 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] text-[13px] font-medium text-[#002848]"
            >
              <option value="all">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search SKU or product…"
                className="w-full sm:w-[220px] h-[38px] pl-9 pr-3 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] text-[13px]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Inventory Table */}
      <div className="bg-white rounded-[16px] border border-[#E5E7EB] shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E5E7EB] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                <th className="py-3.5 px-4">Product</th>
                <th className="py-3.5 px-4">Category</th>
                <th className="py-3.5 px-4 text-right">On Hand</th>
                <th className="py-3.5 px-4 text-right">Threshold</th>
                <th className="py-3.5 px-4 text-right">Purchase / Sell</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Quick Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] text-[13px]">
              {filtered.map((item) => (
                <tr key={item.id} className="hover:bg-[#F8FAFC]">
                  <td className="py-3.5 px-4">
                    <p className="font-bold text-[#002848]">{item.name}</p>
                    <p className="font-mono text-[11px] text-[#64748B]">{item.sku}</p>
                  </td>
                  <td className="py-3.5 px-4 text-[#475569]">{item.category_name}</td>
                  <td className="py-3.5 px-4 text-right font-bold text-[#002848] tabular-nums">
                    {formatQuantity(item.quantity, item.stock_unit, currencyLocale)}
                  </td>
                  <td className="py-3.5 px-4 text-right text-[#64748B] tabular-nums">
                    {formatQuantity(item.low_stock_threshold, item.stock_unit, currencyLocale)}
                  </td>
                  <td className="py-3.5 px-4 text-right tabular-nums">
                    <span className="text-[#64748B]">
                      {formatCurrency(item.purchase_price, currencyCode, currencyLocale)}
                    </span>{' '}
                    /{' '}
                    <span className="font-semibold text-[#002848]">
                      {formatCurrency(item.price, currencyCode, currencyLocale)}
                    </span>
                  </td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full whitespace-nowrap ${item.stockStatus.badgeClass}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${item.stockStatus.dotClass}`} />
                      {item.stockStatus.label}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setModalState({ mode: 'stock_in', productId: item.id })}
                        className="px-2.5 py-1.5 rounded-[8px] bg-[#002848] hover:bg-[#002040] text-white text-[11px] font-semibold whitespace-nowrap"
                      >
                        + Stock
                      </button>
                      <button
                        type="button"
                        onClick={() => setModalState({ mode: 'adjust', productId: item.id })}
                        className="px-2.5 py-1.5 rounded-[8px] border border-[#E5E7EB] bg-white hover:bg-[#F1F5F9] text-[#002848] text-[11px] font-semibold whitespace-nowrap"
                      >
                        Adjust
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[13px] text-[#64748B]">
                    No sample products match your filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalState && (
        <DemoStockModal
          mode={modalState.mode}
          products={products}
          initialProductId={modalState.productId}
          onClose={() => setModalState(null)}
          onSubmit={(payload) => {
            if (modalState.mode === 'stock_in') {
              recordDemoStockIn(payload);
              setToast('Sample stock addition recorded. Check Stock History to see the new ledger entry.');
            } else {
              recordDemoAdjustment(payload);
              setToast('Sample stock adjustment recorded in Stock History.');
            }
          }}
        />
      )}
    </div>
  );
}
