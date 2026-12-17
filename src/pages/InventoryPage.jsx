import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Package,
  Wallet,
  TrendingUp,
  BadgeIndianRupee,
  Plus,
  SlidersHorizontal,
  Search,
  CheckCircle2,
  X,
  RefreshCw,
  Info,
  AlertTriangle,
  BellRing,
  Eye,
  Loader2,
  SearchX,
  History,
  ArrowUpRight,
  ArrowDownRight,
  RotateCcw,
} from 'lucide-react';
import { useWorkspace } from '../contexts/WorkspaceContext';
import {
  fetchInventoryItems,
  fetchCategories,
  fetchProductMovements,
  calculateInventorySummary,
  formatCurrency,
  formatQuantity,
} from '../services/inventoryService';
import StockInModal from '../components/inventory/StockInModal';
import StockAdjustmentModal from '../components/inventory/StockAdjustmentModal';
import LowStockThresholdModal from '../components/inventory/LowStockThresholdModal';
import ProductFormModal from '../components/inventory/ProductFormModal';

function SummaryCard({
  id,
  label,
  value,
  note,
  badge,
  icon: Icon,
  iconBg,
  iconColor,
  valueColor = 'text-[#002848]',
}) {
  return (
    <div
      id={id}
      className="bg-white rounded-[16px] border border-[#E5E7EB] p-3.5 sm:p-5 shadow-sm hover:shadow-md transition-shadow duration-200 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5 sm:gap-3"
    >
      <div className="min-w-0 flex-1 flex flex-col justify-between">
        <div className="flex items-start justify-between gap-1.5 mb-1">
          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
            <p className="text-[11px] sm:text-[13px] font-semibold text-[#64748B] leading-tight">
              {label}
            </p>
            {badge && (
              <span className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-wide px-1.5 sm:px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#475569]">
                {badge}
              </span>
            )}
          </div>
          <div
            className={`sm:hidden w-7 h-7 rounded-[8px] ${iconBg} flex items-center justify-center shrink-0`}
          >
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
      <div
        className={`hidden sm:flex w-11 h-11 rounded-[12px] ${iconBg} items-center justify-center shrink-0`}
      >
        <Icon size={21} className={iconColor} />
      </div>
    </div>
  );
}

function ProductThumb({ src, name, sizeClass = 'w-11 h-11' }) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [src]);

  if (src && !imgError) {
    return (
      <img
        src={src}
        alt={name}
        onError={() => setImgError(true)}
        className={`${sizeClass} rounded-[10px] object-cover border border-[#E5E7EB] bg-[#F8FAFC] shrink-0`}
      />
    );
  }

  return (
    <div className={`${sizeClass} rounded-[10px] bg-[#F1F5F9] border border-[#E5E7EB] flex items-center justify-center shrink-0`}>
      <Package size={18} className="text-[#94A3B8]" />
    </div>
  );
}

function StockStatusBadge({ status, compact = false }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 font-semibold rounded-full whitespace-nowrap ${
        compact ? 'text-[11px] px-2 py-0.5' : 'text-[11px] sm:text-[12px] px-2.5 py-1'
      } ${status.badgeClass}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${status.dotClass}`} />
      {status.label}
    </span>
  );
}

function PriceDisplay({ value, currencyCode, currencyLocale, suffix = '', compact = false }) {
  const formatted = formatCurrency(value, currencyCode, currencyLocale);
  if (formatted === null) {
    return (
      <span className="inline-flex items-center text-[11px] font-semibold text-[#C26700] bg-[#FFF4E5] border border-[#FED7AA] px-2 py-0.5 rounded-full whitespace-nowrap">
        Not set
      </span>
    );
  }
  return (
    <span
      className={`${
        compact ? 'text-[12px]' : 'text-[13px]'
      } font-semibold text-[#002848] tabular-nums whitespace-nowrap`}
    >
      {formatted}
      {suffix && <span className="text-[11px] font-normal text-[#64748B]">{suffix}</span>}
    </span>
  );
}

function ValueDisplay({ value, currencyCode, currencyLocale, compact = false }) {
  const formatted = formatCurrency(value, currencyCode, currencyLocale);
  if (formatted === null) {
    return (
      <span className="text-[12px] font-medium text-[#C26700] whitespace-nowrap">
        Incomplete
      </span>
    );
  }
  return (
    <span
      className={`${
        compact ? 'text-[12px]' : 'text-[13px]'
      } font-bold text-[#002848] tabular-nums whitespace-nowrap`}
    >
      {formatted}
    </span>
  );
}

function getStockBarProps(item) {
  const qty = Number(item.quantity) || 0;
  const threshold = Number(item.low_stock_threshold) || 0;
  const key = item.stockStatus?.key;

  const barColor =
    key === 'out_of_stock'
      ? 'bg-[#DC2626]'
      : key === 'low_stock'
      ? 'bg-[#F88800]'
      : 'bg-[#16A34A]';

  let percent;
  if (qty <= 0) {
    percent = 0;
  } else if (threshold <= 0) {
    percent = 100;
  } else {
    percent = Math.min(100, Math.max(8, Math.round((qty / (threshold * 2)) * 100)));
  }

  return { barColor, percent };
}

function ProductDetailModal({
  businessId,
  product,
  currencyCode,
  currencyLocale,
  canEditThreshold,
  onClose,
  onStockIn,
  onAdjust,
  onEditThreshold,
}) {
  const [movements, setMovements] = useState([]);
  const [loadingMovements, setLoadingMovements] = useState(true);
  const [movementsError, setMovementsError] = useState(null);

  useEffect(() => {
    if (!businessId || !product?.id) return undefined;
    let cancelled = false;
    setLoadingMovements(true);
    setMovementsError(null);

    fetchProductMovements(businessId, product.id, 10)
      .then((rows) => {
        if (!cancelled) {
          setMovements(rows);
          setLoadingMovements(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setMovementsError(err.message || 'Failed to load recent movements.');
          setLoadingMovements(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [businessId, product?.id]);

  if (!product) return null;

  const buyPriceText = formatCurrency(product.purchase_price, currencyCode, currencyLocale);
  const sellPriceText = formatCurrency(product.price, currencyCode, currencyLocale);
  const buyValText = formatCurrency(product.stockPurchaseValue, currencyCode, currencyLocale);
  const sellValText = formatCurrency(product.potentialSalesValue, currencyCode, currencyLocale);
  const marginText = formatCurrency(product.potentialGrossMargin, currencyCode, currencyLocale);

  return (
    <div
      id="product-detail-backdrop"
      className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        id="product-detail-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-detail-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-t-[24px] sm:rounded-[24px] border border-[#E5E7EB] shadow-xl w-full max-w-[640px] max-h-[92vh] flex flex-col overflow-hidden"
      >
        <div className="flex items-start justify-between gap-3 px-6 pt-5 pb-4 border-b border-[#E5E7EB] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <ProductThumb src={product.signed_image_url} name={product.name} />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <span className="font-mono text-[11px] font-semibold text-[#002848] bg-[#F1F5F9] border border-[#E5E7EB] px-2 py-0.5 rounded-[6px]">
                  {product.sku}
                </span>
                <StockStatusBadge status={product.stockStatus} />
              </div>
              <h3 id="product-detail-title" className="text-[17px] font-bold text-[#002848] truncate">
                {product.name}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-[10px] text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#002848]"
            aria-label="Close product details"
          >
            <X size={18} />
          </button>
        </div>

        <div className="px-6 py-5 overflow-y-auto space-y-5 flex-1">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-1">
                Current Stock
              </p>
              <p className="text-[16px] font-bold text-[#002848] tabular-nums">
                {formatQuantity(product.quantity, product.stock_unit, currencyLocale)}
              </p>
            </div>
            <div className="bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-1">
                Min Threshold
              </p>
              <p className="text-[16px] font-bold text-[#002848] tabular-nums">
                {formatQuantity(product.low_stock_threshold, product.stock_unit, currencyLocale)}
              </p>
            </div>
            <div className="col-span-2 sm:col-span-1 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-1">
                Category
              </p>
              <p className="text-[14px] font-bold text-[#002848] truncate">
                {product.category_name || 'Uncategorized'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-1">
                Purchase Price / {product.stock_unit}
              </p>
              <p className={`text-[15px] font-bold tabular-nums ${buyPriceText ? 'text-[#002848]' : 'text-[#C26700]'}`}>
                {buyPriceText ?? 'Not set'}
              </p>
              <p className="text-[11px] text-[#64748B] mt-0.5 tabular-nums">
                Cost Val: {buyValText ?? 'Incomplete'}
              </p>
            </div>
            <div className="bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-1">
                Selling Price / {product.stock_unit}
              </p>
              <p className={`text-[15px] font-bold tabular-nums ${sellPriceText ? 'text-[#002848]' : 'text-[#C26700]'}`}>
                {sellPriceText ?? 'Not set'}
              </p>
              <p className="text-[11px] text-[#64748B] mt-0.5 tabular-nums">
                Sales Val: {sellValText ?? 'Incomplete'}
              </p>
            </div>
          </div>

          <div className="bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] p-3.5 flex items-center justify-between gap-3">
            <div>
              <p className="text-[12px] font-semibold text-[#002848]">
                Potential Gross Margin (Estimate)
              </p>
              <p className="text-[11px] text-[#64748B]">
                Current-cost snapshot before expenses &amp; taxes
              </p>
            </div>
            <p
              className={`text-[16px] font-bold tabular-nums ${
                marginText === null
                  ? 'text-[#C26700] text-[13px]'
                  : product.potentialGrossMargin >= 0
                  ? 'text-[#16A34A]'
                  : 'text-[#DC2626]'
              }`}
            >
              {marginText ?? 'Incomplete pricing'}
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-[13px] font-bold text-[#002848] flex items-center gap-1.5">
                <History size={15} className="text-[#009898]" />
                Recent Movements
              </h4>
              <span className="text-[11px] text-[#64748B]">Last 10 records</span>
            </div>

            {loadingMovements ? (
              <div className="flex items-center justify-center py-6 bg-[#F8FAFC] rounded-[12px] border border-[#E5E7EB]">
                <Loader2 size={20} className="animate-spin text-[#002848]" />
              </div>
            ) : movementsError ? (
              <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-[12px] p-3 text-[12px] text-[#991B1B]">
                {movementsError}
              </div>
            ) : movements.length === 0 ? (
              <div className="bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] py-6 text-center text-[13px] text-[#64748B]">
                No stock movements recorded for this product yet.
              </div>
            ) : (
              <div className="space-y-2">
                {movements.map((m) => (
                  <div
                    key={m.id}
                    className="bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] p-3 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                            m.movement_type === 'stock_in'
                              ? 'bg-[#DCFCE7] text-[#16A34A]'
                              : m.movement_type === 'invoice_sale'
                              ? 'bg-[#E6F7F7] text-[#007A7A]'
                              : m.movement_type === 'invoice_cancellation'
                              ? 'bg-[#DCFCE7] text-[#16A34A]'
                              : 'bg-[#FFF4E5] text-[#C26700]'
                          }`}
                        >
                          {m.movement_type === 'stock_in' ? (
                            <ArrowUpRight size={11} />
                          ) : m.movement_type === 'invoice_sale' ? (
                            <ArrowDownRight size={11} />
                          ) : m.movement_type === 'invoice_cancellation' ? (
                            <RotateCcw size={10} />
                          ) : (
                            <SlidersHorizontal size={10} />
                          )}
                          {m.movement_type === 'stock_in'
                            ? 'Stock In'
                            : m.movement_type === 'invoice_sale'
                            ? 'Invoice Sale'
                            : m.movement_type === 'invoice_cancellation'
                            ? 'Invoice Cancel'
                            : 'Adjustment'}
                        </span>
                        <span className="text-[11px] text-[#64748B]">
                          {new Date(m.created_at).toLocaleString(currencyLocale, {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <p className="text-[12px] text-[#111827] mt-1 break-words">{m.reason}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p
                        className={`text-[13px] font-bold tabular-nums ${
                          m.quantity_delta > 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                        }`}
                      >
                        {m.quantity_delta > 0 ? `+${m.quantity_delta}` : m.quantity_delta}
                      </p>
                      <p className="text-[11px] text-[#64748B] tabular-nums">
                        {m.quantity_before} → {m.quantity_after}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div
          className={`px-6 py-4 bg-[#F8FAFC] border-t border-[#E5E7EB] grid gap-2.5 shrink-0 ${
            canEditThreshold ? 'grid-cols-3' : 'grid-cols-2'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              onClose();
              onStockIn(product);
            }}
            className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[12px] text-[13px] font-semibold bg-[#002848] text-white hover:bg-[#002040]"
          >
            <Plus size={15} />
            Add Stock
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onAdjust(product);
            }}
            className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[12px] text-[13px] font-semibold bg-white text-[#002848] border border-[#E5E7EB] hover:bg-[#F1F5F9]"
          >
            <SlidersHorizontal size={14} />
            Adjust
          </button>
          {canEditThreshold && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onEditThreshold(product);
              }}
              className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[12px] text-[13px] font-semibold bg-white text-[#002848] border border-[#E5E7EB] hover:bg-[#F1F5F9]"
            >
              <BellRing size={14} className="text-[#009898]" />
              Threshold
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function InventoryPage() {
  const { activeBusinessId, activeSettings, activeRole, hasRole } = useWorkspace();

  const currencyCode = activeSettings?.currency_code || 'INR';
  const currencyLocale = activeSettings?.currency_locale || 'en-IN';
  const canEditThreshold =
    typeof hasRole === 'function'
      ? hasRole(['owner', 'admin'])
      : ['owner', 'admin'].includes(activeRole);

  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const [stockInTarget, setStockInTarget] = useState(null);
  const [adjustTarget, setAdjustTarget] = useState(null);
  const [thresholdProduct, setThresholdProduct] = useState(null);
  const [detailProduct, setDetailProduct] = useState(null);
  const [createProductOpen, setCreateProductOpen] = useState(false);

  const [successMessage, setSuccessMessage] = useState(null);

  const loadInventory = useCallback(async () => {
    if (!activeBusinessId) return;
    setLoading(true);
    setError(null);
    try {
      const [invItems, catList] = await Promise.all([
        fetchInventoryItems(activeBusinessId),
        fetchCategories(activeBusinessId),
      ]);
      setItems(invItems);
      setCategories(catList);
    } catch (err) {
      setError(err.message || 'Failed to load inventory.');
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId]);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  useEffect(() => {
    if (!successMessage) return undefined;
    const timer = setTimeout(() => setSuccessMessage(null), 5000);
    return () => clearTimeout(timer);
  }, [successMessage]);

  const metrics = useMemo(() => calculateInventorySummary(items), [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const matchesQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        (item.sku && item.sku.toLowerCase().includes(q));
      const matchesStatus =
        statusFilter === 'all' || item.stockStatus.key === statusFilter;
      const matchesCategory =
        categoryFilter === 'all' ||
        (categoryFilter === 'uncategorized'
          ? !item.category_id
          : item.category_id === categoryFilter);
      return matchesQuery && matchesStatus && matchesCategory;
    });
  }, [items, searchQuery, statusFilter, categoryFilter]);

  const hasFilters = Boolean(
    searchQuery.trim() || statusFilter !== 'all' || categoryFilter !== 'all'
  );

  const handleOperationSuccess = (message) => {
    setSuccessMessage(message);
    loadInventory();
  };

  const statusChips = [
    {
      key: 'all',
      label: 'All',
      count: metrics.totalProducts,
      activeClass: 'bg-[#002848] text-white border-[#002848]',
      idleClass: 'bg-white text-[#002848] border-[#E5E7EB] hover:bg-[#F8FAFC]',
    },
    {
      key: 'in_stock',
      label: 'In Stock',
      count: metrics.inStockCount,
      activeClass: 'bg-[#16A34A] text-white border-[#16A34A]',
      idleClass: 'bg-[#DCFCE7]/50 text-[#16A34A] border-[#BBF7D0] hover:bg-[#DCFCE7]',
    },
    {
      key: 'low_stock',
      label: 'Low Stock',
      count: metrics.lowStockCount,
      activeClass: 'bg-[#F88800] text-white border-[#F88800]',
      idleClass: 'bg-[#FFF4E5] text-[#C26700] border-[#FED7AA] hover:bg-[#FFE8CC]',
    },
    {
      key: 'out_of_stock',
      label: 'Out of Stock',
      count: metrics.outOfStockCount,
      activeClass: 'bg-[#DC2626] text-white border-[#DC2626]',
      idleClass: 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA] hover:bg-[#FEE2E2]',
    },
  ];

  const purchaseCardValue = loading
    ? '…'
    : error
    ? '—'
    : metrics.totalProducts === 0
    ? formatCurrency(0, currencyCode, currencyLocale)
    : metrics.stockPurchaseValue !== null
    ? formatCurrency(metrics.stockPurchaseValue, currencyCode, currencyLocale)
    : 'Not configured';

  const purchaseCardNote = loading
    ? 'Calculating current-cost value…'
    : error
    ? 'Unable to load inventory valuation'
    : metrics.missingPurchasePriceCount > 0
    ? `Current cost • ${metrics.missingPurchasePriceCount} missing cost price`
    : 'Current purchase price × stock on hand';

  const salesCardValue = loading
    ? '…'
    : error
    ? '—'
    : metrics.totalProducts === 0
    ? formatCurrency(0, currencyCode, currencyLocale)
    : metrics.potentialSalesValue !== null
    ? formatCurrency(metrics.potentialSalesValue, currencyCode, currencyLocale)
    : 'Not configured';

  const salesCardNote = loading
    ? 'Calculating potential sales…'
    : error
    ? 'Unable to load sales valuation'
    : metrics.missingSellingPriceCount > 0
    ? `${metrics.missingSellingPriceCount} missing selling price`
    : 'Selling price × stock on hand';

  const marginCardValue = loading
    ? '…'
    : error
    ? '—'
    : metrics.totalProducts === 0
    ? formatCurrency(0, currencyCode, currencyLocale)
    : metrics.potentialGrossMargin !== null
    ? formatCurrency(metrics.potentialGrossMargin, currencyCode, currencyLocale)
    : 'Incomplete pricing';

  const marginCardNote = loading
    ? 'Calculating estimated margin…'
    : error
    ? 'Unable to load margin estimate'
    : metrics.incompletePricingCount > 0
    ? `Excludes ${metrics.incompletePricingCount} unpriced item(s)`
    : 'Estimate before expenses & taxes';

  const marginValueColor =
    !loading && metrics.potentialGrossMargin !== null
      ? metrics.potentialGrossMargin >= 0
        ? 'text-[#16A34A]'
        : 'text-[#DC2626]'
      : 'text-[#002848]';

  return (
    <div id="inventory-page" className="space-y-4 sm:space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-widest text-[#64748B] mb-1">
            Stock &amp; Valuation
          </p>
          <h1 className="text-[22px] sm:text-[26px] font-bold text-[#002848] leading-tight">
            Inventory Balances
          </h1>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5">
          <button
            id="inventory-stock-in-global-btn"
            type="button"
            disabled={loading || items.length === 0}
            onClick={() => setStockInTarget({ product: items[0] || null })}
            className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[12px] text-[13px] font-semibold bg-[#F88800] hover:bg-[#DC7600] text-white transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Plus size={16} />
            Stock In
          </button>
          <button
            id="inventory-adjust-global-btn"
            type="button"
            disabled={loading || items.length === 0}
            onClick={() => setAdjustTarget({ product: items[0] || null })}
            className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[12px] text-[13px] font-semibold bg-white text-[#002848] border border-[#E5E7EB] hover:bg-[#F8FAFC] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <SlidersHorizontal size={15} />
            Adjust Stock
          </button>
        </div>
      </div>

      {/* Success Banner */}
      {successMessage && (
        <div
          id="inventory-success-banner"
          className="flex items-center justify-between gap-3 bg-[#DCFCE7] border border-[#BBF7D0] rounded-[14px] px-4 py-3"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 size={18} className="text-[#16A34A] shrink-0" />
            <p className="text-[13px] font-semibold text-[#16A34A]">{successMessage}</p>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMessage(null)}
            className="p-1 rounded-lg text-[#16A34A] hover:bg-black/5"
            aria-label="Dismiss notification"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <SummaryCard
          id="inv-kpi-total-products"
          label="Total Products"
          value={loading ? '…' : error ? '—' : metrics.totalProducts.toLocaleString(currencyLocale)}
          note={
            loading
              ? 'Loading tracked SKUs…'
              : error
              ? 'Inventory failed to load'
              : `${metrics.lowStockCount} low stock • ${metrics.outOfStockCount} out of stock`
          }
          icon={Package}
          iconBg="bg-[#EBF2F7]"
          iconColor="text-[#002848]"
        />
        <SummaryCard
          id="inv-kpi-purchase-value"
          label="Stock Purchase Value"
          value={purchaseCardValue}
          note={purchaseCardNote}
          icon={Wallet}
          iconBg="bg-[#E6F7F7]"
          iconColor="text-[#009898]"
        />
        <SummaryCard
          id="inv-kpi-sales-value"
          label="Potential Sales Value"
          value={salesCardValue}
          note={salesCardNote}
          icon={BadgeIndianRupee}
          iconBg="bg-[#DCFCE7]"
          iconColor="text-[#16A34A]"
        />
        <SummaryCard
          id="inv-kpi-gross-margin"
          label="Potential Gross Margin"
          badge="Estimate"
          value={marginCardValue}
          note={marginCardNote}
          valueColor={marginValueColor}
          icon={TrendingUp}
          iconBg="bg-[#FFF4E5]"
          iconColor="text-[#F88800]"
        />
      </div>

      {/* Valuation & Unit-Grouped Breakdown Notice */}
      {!loading && !error && items.length > 0 && (
        <div className="space-y-2.5">
          <div
            id="inventory-valuation-note"
            className={`flex items-start gap-2.5 rounded-[14px] border px-4 py-3 text-[12px] leading-relaxed ${
              metrics.incompletePricingCount > 0
                ? 'bg-[#FFF4E5] border-[#FED7AA] text-[#C26700]'
                : 'bg-[#F8FAFC] border-[#E5E7EB] text-[#64748B]'
            }`}
          >
            {metrics.incompletePricingCount > 0 ? (
              <AlertTriangle size={15} className="text-[#F88800] shrink-0 mt-0.5" />
            ) : (
              <Info size={15} className="text-[#009898] shrink-0 mt-0.5" />
            )}
            <div>
              <span className="font-semibold">Valuation method:</span> Calculated from current product
              purchase &amp; selling prices per stock unit (not FIFO or weighted-average costing). Gross
              margin is an estimate before expenses and taxes.
              {metrics.incompletePricingCount > 0 && (
                <span className="font-semibold">
                  {' '}
                  {metrics.incompletePricingCount} product(s) have incomplete pricing and are excluded
                  from margin totals rather than treated as 0.
                </span>
              )}
            </div>
          </div>

          {metrics.unitBreakdown.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 bg-white border border-[#E5E7EB] rounded-[14px] px-4 py-2.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Stock by Unit:
              </span>
              {metrics.unitBreakdown.map((u) => (
                <span
                  key={u.unit}
                  className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#002848] bg-[#F8FAFC] border border-[#E5E7EB] px-2.5 py-1 rounded-full tabular-nums"
                >
                  <span>{formatQuantity(u.totalQuantity, u.unit, currencyLocale)}</span>
                  <span className="text-[11px] font-normal text-[#64748B]">
                    ({u.productCount} {u.productCount === 1 ? 'SKU' : 'SKUs'})
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-3.5 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search
              size={15}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8] pointer-events-none"
            />
            <input
              id="inventory-search-input"
              type="text"
              placeholder="Search by product name or SKU…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-10 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] pl-10 pr-4 text-[13px] text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              id="inventory-category-filter"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="h-10 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3 text-[13px] font-medium text-[#111827] focus:outline-none focus:border-[#009898]"
            >
              <option value="all">All Categories</option>
              <option value="uncategorized">Uncategorized</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>

            <button
              id="inventory-refresh-btn"
              type="button"
              onClick={loadInventory}
              disabled={loading}
              aria-label="Refresh inventory"
              className="h-10 px-3.5 rounded-[12px] bg-[#F8FAFC] border border-[#E5E7EB] text-[12px] font-semibold text-[#002848] hover:bg-[#F1F5F9] inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </div>

        {/* Status Chips */}
        <div className="flex flex-wrap items-center gap-2">
          {statusChips.map((chip) => {
            const isActive = statusFilter === chip.key;
            return (
              <button
                key={chip.key}
                id={`inventory-status-chip-${chip.key}`}
                type="button"
                onClick={() => setStatusFilter(chip.key)}
                className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[12px] font-semibold transition-colors ${
                  isActive ? chip.activeClass : chip.idleClass
                }`}
              >
                <span>{chip.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[11px] tabular-nums ${
                    isActive ? 'bg-white/20 text-white' : 'bg-black/5'
                  }`}
                >
                  {loading ? '…' : chip.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Table / Cards / Empty / Error */}
      {loading ? (
        <div
          id="inventory-loading"
          className="bg-white rounded-[16px] border border-[#E5E7EB] shadow-sm flex flex-col items-center justify-center py-20 gap-3"
        >
          <Loader2 size={32} className="animate-spin text-[#002848]" />
          <p className="text-[14px] font-medium text-[#64748B]">Loading inventory balances…</p>
        </div>
      ) : error ? (
        <div
          id="inventory-error"
          className="bg-white rounded-[16px] border border-[#FECACA] shadow-sm flex flex-col items-center justify-center py-16 px-4 text-center"
        >
          <div className="w-12 h-12 rounded-full bg-[#FEF2F2] flex items-center justify-center mb-3">
            <AlertTriangle size={24} className="text-[#DC2626]" />
          </div>
          <h3 className="text-[16px] font-bold text-[#002848] mb-1">Failed to load inventory</h3>
          <p className="text-[13px] text-[#64748B] max-w-md mb-4">{error}</p>
          <button
            type="button"
            onClick={loadInventory}
            className="min-h-[42px] px-5 py-2 rounded-[12px] bg-[#002848] text-white text-[13px] font-semibold hover:bg-[#002040]"
          >
            Try Again
          </button>
        </div>
      ) : items.length === 0 ? (
        <div
          id="inventory-zero-products"
          className="bg-white rounded-[16px] border border-[#E5E7EB] shadow-sm flex flex-col items-center justify-center py-16 px-4 text-center"
        >
          <div className="w-14 h-14 rounded-[16px] bg-[#EBF2F7] flex items-center justify-center mb-4">
            <Package size={26} className="text-[#002848]" />
          </div>
          <h3 className="text-[16px] font-bold text-[#002848] mb-1.5">
            No active products in inventory
          </h3>
          <p className="text-[13px] text-[#64748B] max-w-md mb-5 leading-relaxed">
            Archived products cannot receive stock movements. Add a new product to initialize its inventory balance and begin tracking stock.
          </p>
          <button
            id="inventory-add-first-product-btn"
            type="button"
            onClick={() => setCreateProductOpen(true)}
            className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] bg-[#F88800] hover:bg-[#DC7600] text-white text-[14px] font-semibold shadow-sm"
          >
            <Plus size={16} />
            Add First Product
          </button>
        </div>
      ) : filteredItems.length === 0 ? (
        <div
          id="inventory-filtered-empty"
          className="bg-white rounded-[16px] border border-[#E5E7EB] shadow-sm flex flex-col items-center justify-center py-16 px-4 text-center"
        >
          <div className="w-14 h-14 rounded-[16px] bg-[#F1F5F9] flex items-center justify-center mb-4">
            <SearchX size={26} className="text-[#94A3B8]" />
          </div>
          <h3 className="text-[16px] font-bold text-[#002848] mb-1.5">No matching products</h3>
          <p className="text-[13px] text-[#64748B] max-w-sm mb-4">
            Try adjusting your search query, category, or stock status filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setStatusFilter('all');
              setCategoryFilter('all');
            }}
            className="min-h-[42px] px-5 py-2 rounded-[12px] bg-[#F1F5F9] text-[#002848] text-[13px] font-semibold hover:bg-[#E2E8F0]"
          >
            Clear Filters
          </button>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden lg:block bg-white rounded-[16px] border border-[#E5E7EB] shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table id="inventory-table" className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E5E7EB]">
                    <th className="px-3 xl:px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Product &amp; SKU
                    </th>
                    <th className="px-2 xl:px-2.5 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#64748B] leading-tight">
                      Stock &amp; Min
                    </th>
                    <th className="px-2 xl:px-2.5 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#64748B] leading-tight">
                      Unit Prices
                    </th>
                    <th className="px-2 xl:px-2.5 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#64748B] leading-tight">
                      Purchase Value
                    </th>
                    <th className="px-2 xl:px-2.5 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#64748B] leading-tight">
                      Potential Sales
                    </th>
                    <th className="px-2 xl:px-2.5 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Status
                    </th>
                    <th className="px-3 xl:px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#64748B] text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredItems.map((item) => (
                    <tr
                      key={item.id}
                      id={`inventory-row-${item.id}`}
                      className="hover:bg-[#F8FAFC] transition-colors border-b border-[#F1F5F9] last:border-b-0"
                    >
                      <td className="px-3 xl:px-4 py-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ProductThumb
                            src={item.signed_image_url}
                            name={item.name}
                            sizeClass="w-9 h-9 xl:w-10 xl:h-10"
                          />
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => setDetailProduct(item)}
                              className="text-left text-[13px] font-semibold text-[#002848] hover:text-[#009898] transition-colors truncate max-w-[140px] xl:max-w-[165px] block"
                            >
                              {item.name}
                            </button>
                            <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                              <span className="font-mono text-[11px] font-semibold text-[#002848] bg-[#F1F5F9] border border-[#E5E7EB] px-1.5 py-0.5 rounded-[6px] tabular-nums">
                                {item.sku}
                              </span>
                              {item.category_name && (
                                <span className="text-[11px] font-medium text-[#007A7A] bg-[#E6F7F7] px-1.5 py-0.5 rounded-full truncate max-w-[110px]">
                                  {item.category_name}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-2 xl:px-2.5 py-3">
                        <div className="flex flex-col gap-1">
                          <div className="whitespace-nowrap">
                            <span className="text-[14px] font-bold text-[#002848] tabular-nums">
                              {formatQuantity(item.quantity, '', currencyLocale)}
                            </span>
                            <span className="ml-1 text-[11.5px] text-[#64748B]">{item.stock_unit}</span>
                          </div>
                          {canEditThreshold ? (
                            <button
                              id={`threshold-btn-${item.id}`}
                              type="button"
                              onClick={() => setThresholdProduct(item)}
                              className="inline-flex items-center gap-1 self-start text-[11px] font-semibold text-[#64748B] hover:text-[#002848] bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E5E7EB] px-2 py-0.5 rounded-[6px] transition-colors tabular-nums whitespace-nowrap"
                              title="Configure low-stock threshold"
                            >
                              <span>Min: {formatQuantity(item.low_stock_threshold, '', currencyLocale)}</span>
                              <BellRing size={11} className="text-[#009898] shrink-0" />
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 self-start text-[11px] font-medium text-[#64748B] tabular-nums whitespace-nowrap">
                              Min: {formatQuantity(item.low_stock_threshold, '', currencyLocale)}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-2 xl:px-2.5 py-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1">
                            <span className="text-[11px] text-[#64748B] w-6 shrink-0">Buy:</span>
                            <PriceDisplay
                              value={item.purchase_price}
                              currencyCode={currencyCode}
                              currencyLocale={currencyLocale}
                              suffix={`/${item.stock_unit}`}
                              compact
                            />
                          </div>
                          <div className="flex items-center gap-1">
                            <span className="text-[11px] text-[#64748B] w-6 shrink-0">Sell:</span>
                            <PriceDisplay
                              value={item.price}
                              currencyCode={currencyCode}
                              currencyLocale={currencyLocale}
                              suffix={`/${item.stock_unit}`}
                              compact
                            />
                          </div>
                        </div>
                      </td>

                      <td className="px-2 xl:px-2.5 py-3">
                        <ValueDisplay
                          value={item.stockPurchaseValue}
                          currencyCode={currencyCode}
                          currencyLocale={currencyLocale}
                          compact
                        />
                      </td>

                      <td className="px-2 xl:px-2.5 py-3">
                        <ValueDisplay
                          value={item.potentialSalesValue}
                          currencyCode={currencyCode}
                          currencyLocale={currencyLocale}
                          compact
                        />
                      </td>

                      <td className="px-2 xl:px-2.5 py-3">
                        <StockStatusBadge status={item.stockStatus} compact />
                      </td>

                      <td className="px-3 xl:px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                          <button
                            id={`stock-detail-btn-${item.id}`}
                            type="button"
                            onClick={() => setDetailProduct(item)}
                            title="View product details"
                            aria-label={`View details for ${item.name}`}
                            className="inline-flex items-center gap-1 px-2 2xl:px-2.5 py-1.5 rounded-[10px] text-[12px] font-semibold bg-white text-[#002848] border border-[#E5E7EB] hover:bg-[#F1F5F9]"
                          >
                            <Eye size={13} />
                            <span className="hidden 2xl:inline">Details</span>
                          </button>
                          <button
                            id={`stock-in-btn-${item.id}`}
                            type="button"
                            onClick={() => setStockInTarget({ product: item })}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[10px] text-[12px] font-semibold bg-[#002848] text-white hover:bg-[#002040]"
                          >
                            <Plus size={12} />
                            Add
                          </button>
                          <button
                            id={`stock-adjust-btn-${item.id}`}
                            type="button"
                            onClick={() => setAdjustTarget({ product: item })}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[10px] text-[12px] font-semibold bg-white text-[#002848] border border-[#E5E7EB] hover:bg-[#F1F5F9]"
                          >
                            <SlidersHorizontal size={12} />
                            Adjust
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile / Tablet Cards */}
          <div className="lg:hidden grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filteredItems.map((item) => {
              const { barColor, percent } = getStockBarProps(item);
              return (
                <div
                  key={item.id}
                  id={`inventory-card-${item.id}`}
                  className="bg-white border border-[#E5E7EB] rounded-[16px] p-4 shadow-sm flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <ProductThumb src={item.signed_image_url} name={item.name} />
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => setDetailProduct(item)}
                          className="text-left text-[14px] font-bold text-[#002848] hover:text-[#009898] line-clamp-1 w-full"
                        >
                          {item.name}
                        </button>
                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                          <span className="font-mono text-[10px] font-semibold text-[#002848] bg-[#F1F5F9] px-1.5 py-0.5 rounded-[5px]">
                            {item.sku}
                          </span>
                          <span className="text-[11px] font-medium text-[#64748B]">
                            {item.stock_unit}
                          </span>
                        </div>
                      </div>
                    </div>
                    <StockStatusBadge status={item.stockStatus} />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="flex items-baseline gap-1">
                        <span className="text-[18px] font-bold text-[#002848] tabular-nums">
                          {formatQuantity(item.quantity, '', currencyLocale)}
                        </span>
                        <span className="text-[11px] font-medium text-[#64748B]">
                          {item.stock_unit} in stock
                        </span>
                      </div>
                      {canEditThreshold ? (
                        <button
                          type="button"
                          onClick={() => setThresholdProduct(item)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#64748B] bg-[#F8FAFC] border border-[#E5E7EB] px-2 py-0.5 rounded-[6px] tabular-nums"
                        >
                          <span>Min: {formatQuantity(item.low_stock_threshold, '', currencyLocale)}</span>
                          <BellRing size={10} className="text-[#009898]" />
                        </button>
                      ) : (
                        <span className="text-[11px] text-[#64748B] tabular-nums">
                          Min: {formatQuantity(item.low_stock_threshold, '', currencyLocale)}
                        </span>
                      )}
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#F1F5F9] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 bg-[#F8FAFC] rounded-[12px] px-3 py-2 border border-[#E5E7EB]">
                    <div className="flex items-center justify-between gap-1 min-w-0">
                      <span className="text-[11px] text-[#64748B] font-medium">Buy</span>
                      <PriceDisplay
                        value={item.purchase_price}
                        currencyCode={currencyCode}
                        currencyLocale={currencyLocale}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-1 min-w-0">
                      <span className="text-[11px] text-[#64748B] font-medium">Sell</span>
                      <PriceDisplay
                        value={item.price}
                        currencyCode={currencyCode}
                        currencyLocale={currencyLocale}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-1 min-w-0">
                      <span className="text-[11px] text-[#64748B] font-medium">Cost Val</span>
                      <ValueDisplay
                        value={item.stockPurchaseValue}
                        currencyCode={currencyCode}
                        currencyLocale={currencyLocale}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-1 min-w-0">
                      <span className="text-[11px] text-[#64748B] font-medium">Sale Val</span>
                      <ValueDisplay
                        value={item.potentialSalesValue}
                        currencyCode={currencyCode}
                        currencyLocale={currencyLocale}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setStockInTarget({ product: item })}
                      className="min-h-[38px] inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-[10px] text-[12px] font-semibold bg-[#002848] text-white hover:bg-[#002040]"
                    >
                      <Plus size={14} />
                      Add
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdjustTarget({ product: item })}
                      className="min-h-[38px] inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-[10px] text-[12px] font-semibold bg-white text-[#002848] border border-[#E5E7EB] hover:bg-[#F8FAFC]"
                    >
                      <SlidersHorizontal size={13} />
                      Adjust
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailProduct(item)}
                      className="min-h-[38px] inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-[10px] text-[12px] font-semibold bg-[#F8FAFC] text-[#002848] border border-[#E5E7EB] hover:bg-[#F1F5F9]"
                    >
                      <Eye size={13} />
                      Details
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Modals */}
      <ProductDetailModal
        businessId={activeBusinessId}
        product={detailProduct}
        currencyCode={currencyCode}
        currencyLocale={currencyLocale}
        canEditThreshold={canEditThreshold}
        onClose={() => setDetailProduct(null)}
        onStockIn={(prod) => setStockInTarget({ product: prod })}
        onAdjust={(prod) => setAdjustTarget({ product: prod })}
        onEditThreshold={(prod) => setThresholdProduct(prod)}
      />

      <StockInModal
        open={Boolean(stockInTarget)}
        businessId={activeBusinessId}
        products={items}
        initialProduct={stockInTarget?.product ?? null}
        onClose={() => setStockInTarget(null)}
        onSuccess={handleOperationSuccess}
      />

      <StockAdjustmentModal
        open={Boolean(adjustTarget)}
        businessId={activeBusinessId}
        products={items}
        initialProduct={adjustTarget?.product ?? null}
        onClose={() => setAdjustTarget(null)}
        onSuccess={handleOperationSuccess}
      />

      <LowStockThresholdModal
        open={Boolean(thresholdProduct)}
        businessId={activeBusinessId}
        product={thresholdProduct}
        canEdit={canEditThreshold}
        onClose={() => setThresholdProduct(null)}
        onSuccess={handleOperationSuccess}
      />

      <ProductFormModal
        open={createProductOpen}
        product={null}
        categories={categories}
        businessId={activeBusinessId}
        currencyCode={currencyCode}
        onClose={() => setCreateProductOpen(false)}
        onSuccess={(_saved, message) => {
          setSuccessMessage(message);
          loadInventory();
        }}
      />
    </div>
  );
}
