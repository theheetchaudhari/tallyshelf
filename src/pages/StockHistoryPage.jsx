import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  History,
  Loader2,
  AlertTriangle,
  Search,
  RefreshCw,
  ArrowUpRight,
  ArrowDownRight,
  RotateCcw,
  SlidersHorizontal,
  UserCheck,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { useWorkspace } from '../contexts/WorkspaceContext';
import {
  MOVEMENTS_PAGE_SIZE,
  fetchStockMovements,
  fetchAllProductsForFilter,
  getCurrentUser,
  formatQuantity,
} from '../services/inventoryService';

function formatDateTime(isoString, locale = 'en-IN') {
  if (!isoString) return '—';
  return new Date(isoString).toLocaleString(locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function MovementTypeBadge({ type }) {
  if (type === 'stock_in') {
    return (
      <span className="inline-flex items-center gap-1 text-[12px] font-semibold px-2.5 py-1 rounded-full bg-[#DCFCE7] text-[#16A34A] border border-[#BBF7D0] whitespace-nowrap">
        <ArrowUpRight size={13} />
        Stock In
      </span>
    );
  }
  if (type === 'invoice_sale') {
    return (
      <span className="inline-flex items-center gap-1 text-[12px] font-semibold px-2.5 py-1 rounded-full bg-[#E6F7F7] text-[#007A7A] border border-[#99E2E2] whitespace-nowrap">
        <ArrowDownRight size={13} />
        Invoice Sale
      </span>
    );
  }
  if (type === 'invoice_cancellation') {
    return (
      <span className="inline-flex items-center gap-1 text-[12px] font-semibold px-2.5 py-1 rounded-full bg-[#DCFCE7] text-[#16A34A] border border-[#BBF7D0] whitespace-nowrap">
        <RotateCcw size={12} />
        Invoice Cancel
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[12px] font-semibold px-2.5 py-1 rounded-full bg-[#FFF4E5] text-[#C26700] border border-[#FED7AA] whitespace-nowrap">
      <SlidersHorizontal size={12} />
      Adjustment
    </span>
  );
}

function formatActorLabel(createdBy, currentUser) {
  if (!createdBy) return 'Workspace Member';
  if (currentUser && createdBy === currentUser.id) {
    return currentUser.email ? `You (${currentUser.email})` : 'You';
  }
  return `User (${createdBy.slice(0, 8)}…)`;
}

export default function StockHistoryPage() {
  const { activeBusinessId, activeSettings } = useWorkspace();
  const currencyLocale = activeSettings?.currency_locale || 'en-IN';

  const [movements, setMovements] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);

  const [products, setProducts] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [productFilter, setProductFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Debounce product search input for server-side query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Load product filter options (including archived) & current user
  useEffect(() => {
    if (!activeBusinessId) return undefined;
    let cancelled = false;
    Promise.all([fetchAllProductsForFilter(activeBusinessId), getCurrentUser()])
      .then(([prodData, user]) => {
        if (!cancelled) {
          setProducts(prodData);
          setCurrentUser(user);
        }
      })
      .catch(() => {
        // Non-fatal; main movement fetch handles errors
      });
    return () => {
      cancelled = true;
    };
  }, [activeBusinessId]);

  const matchingProductIds = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.sku && p.sku.toLowerCase().includes(q))
      )
      .map((p) => p.id);
  }, [products, debouncedSearch]);

  const loadMovements = useCallback(async () => {
    if (!activeBusinessId) return;
    setLoading(true);
    setError(null);
    try {
      const result = await fetchStockMovements({
        businessId: activeBusinessId,
        productId: productFilter,
        movementType: typeFilter,
        dateFrom,
        dateTo,
        searchQuery: debouncedSearch,
        matchingProductIds,
        page,
        pageSize: MOVEMENTS_PAGE_SIZE,
      });
      setMovements(result.rows);
      setTotalCount(result.totalCount);
      setTotalPages(result.totalPages);
    } catch (err) {
      setError(err.message || 'Failed to load stock movement history.');
    } finally {
      setLoading(false);
    }
  }, [
    activeBusinessId,
    productFilter,
    typeFilter,
    dateFrom,
    dateTo,
    debouncedSearch,
    matchingProductIds,
    page,
  ]);

  useEffect(() => {
    loadMovements();
  }, [loadMovements]);

  const hasFilters = Boolean(
    productFilter || typeFilter || dateFrom || dateTo || searchInput.trim()
  );

  const handleClearFilters = () => {
    setProductFilter('');
    setTypeFilter('');
    setDateFrom('');
    setDateTo('');
    setSearchInput('');
    setDebouncedSearch('');
    setPage(1);
  };

  const rangeStart = totalCount === 0 ? 0 : (page - 1) * MOVEMENTS_PAGE_SIZE + 1;
  const rangeEnd = Math.min(page * MOVEMENTS_PAGE_SIZE, totalCount);

  return (
    <div id="stock-history-page" className="space-y-4 sm:space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-widest text-[#64748B] mb-1">
            Append-Only Audit Ledger
          </p>
          <h1 className="text-[22px] sm:text-[26px] font-bold text-[#002848] leading-tight">
            Stock Movement History
          </h1>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-4 shadow-sm space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-3">
          {/* Search by product name or SKU */}
          <div className="relative lg:col-span-4">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8] pointer-events-none"
            />
            <input
              id="history-search-input"
              type="text"
              placeholder="Search by product name or SKU…"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] pl-10 pr-4 text-[14px] text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
            />
          </div>

          {/* Product Filter */}
          <div className="lg:col-span-3">
            <select
              id="history-product-filter"
              value={productFilter}
              onChange={(e) => {
                setProductFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by product"
              className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3.5 text-[13px] font-medium text-[#111827] focus:outline-none focus:border-[#009898]"
            >
              <option value="">All Products</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku}){p.archived_at ? ' • Archived' : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Movement Type Filter */}
          <div className="lg:col-span-2">
            <select
              id="history-type-filter"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by movement type"
              className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3.5 text-[13px] font-medium text-[#111827] focus:outline-none focus:border-[#009898]"
            >
              <option value="">All Types</option>
              <option value="stock_in">Stock In</option>
              <option value="adjustment">Adjustment</option>
              <option value="invoice_sale">Invoice Sale</option>
              <option value="invoice_cancellation">Invoice Cancel</option>
            </select>
          </div>

          {/* Date Range */}
          <div className="grid grid-cols-2 gap-2 md:col-span-2 lg:col-span-3">
            <input
              id="history-date-from"
              type="date"
              value={dateFrom}
              max={dateTo || undefined}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              aria-label="From date"
              className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3 text-[13px] text-[#111827] focus:outline-none focus:border-[#009898]"
            />
            <input
              id="history-date-to"
              type="date"
              value={dateTo}
              min={dateFrom || undefined}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              aria-label="To date"
              className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3 text-[13px] text-[#111827] focus:outline-none focus:border-[#009898]"
            />
          </div>
        </div>

        {/* Footer row: count + clear + refresh */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F1F5F9]">
          <p className="text-[12px] text-[#64748B] tabular-nums">
            {loading ? (
              'Loading movement ledger…'
            ) : (
              <>
                Showing{' '}
                <span className="font-semibold text-[#002848]">
                  {rangeStart}–{rangeEnd}
                </span>{' '}
                of{' '}
                <span className="font-semibold text-[#002848]">
                  {totalCount.toLocaleString(currencyLocale)}
                </span>{' '}
                permanent audit records
              </>
            )}
          </p>

          <div className="flex items-center gap-2">
            {hasFilters && (
              <button
                id="history-clear-filters-btn"
                type="button"
                onClick={handleClearFilters}
                className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-[10px] bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA] text-[12px] font-semibold hover:bg-[#FEE2E2] transition-colors"
              >
                <X size={13} />
                Clear Filters
              </button>
            )}
            <button
              id="history-refresh-btn"
              type="button"
              onClick={loadMovements}
              disabled={loading}
              className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-[10px] bg-[#F8FAFC] border border-[#E5E7EB] text-[12px] font-semibold text-[#002848] hover:bg-[#F1F5F9] transition-colors disabled:opacity-50"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              Refresh
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div
          id="history-loading"
          className="bg-white rounded-[16px] border border-[#E5E7EB] shadow-sm flex flex-col items-center justify-center py-20 gap-3"
        >
          <Loader2 size={32} className="animate-spin text-[#002848]" />
          <p className="text-[14px] font-medium text-[#64748B]">
            Loading stock movement history…
          </p>
        </div>
      ) : error ? (
        <div
          id="history-error"
          className="bg-white rounded-[16px] border border-[#FECACA] shadow-sm flex flex-col items-center justify-center py-16 px-4 text-center"
        >
          <div className="w-12 h-12 rounded-full bg-[#FEF2F2] flex items-center justify-center mb-3">
            <AlertTriangle size={24} className="text-[#DC2626]" />
          </div>
          <h3 className="text-[16px] font-bold text-[#002848] mb-1">Failed to load history</h3>
          <p className="text-[13px] text-[#64748B] max-w-md mb-4">{error}</p>
          <button
            type="button"
            onClick={loadMovements}
            className="min-h-[42px] px-5 py-2 rounded-[12px] bg-[#002848] text-white text-[13px] font-semibold hover:bg-[#002040]"
          >
            Try Again
          </button>
        </div>
      ) : movements.length === 0 ? (
        <div
          id="history-empty"
          className="bg-white rounded-[16px] border border-[#E5E7EB] shadow-sm flex flex-col items-center justify-center py-16 px-4 text-center"
        >
          <div className="w-14 h-14 rounded-[16px] bg-[#EBF2F7] flex items-center justify-center mb-4">
            <History size={26} className="text-[#002848]" />
          </div>
          <h3 className="text-[16px] font-bold text-[#002848] mb-1">No movements found</h3>
          <p className="text-[13px] text-[#64748B] max-w-sm mb-4">
            {hasFilters
              ? 'No movement records match the selected filters.'
              : 'Stock movements will appear here as a permanent audit log whenever stock is added, adjusted, or invoiced.'}
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="min-h-[42px] px-5 py-2 rounded-[12px] bg-[#F1F5F9] text-[#002848] text-[13px] font-semibold hover:bg-[#E2E8F0]"
            >
              Clear Filters
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden lg:block bg-white rounded-[16px] border border-[#E5E7EB] shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table id="stock-history-table" className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E5E7EB]">
                    <th className="px-5 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Product
                    </th>
                    <th className="px-4 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Type
                    </th>
                    <th className="px-4 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Change
                    </th>
                    <th className="px-4 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Before → After
                    </th>
                    <th className="px-4 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Reason
                    </th>
                    <th className="px-4 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Actor
                    </th>
                    <th className="px-5 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Date &amp; Time
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {movements.map((m) => {
                    const prodRel = Array.isArray(m.products) ? m.products[0] : m.products;
                    const unit = prodRel?.stock_unit || '';
                    const sku = prodRel?.sku || '';
                    return (
                      <tr
                        key={m.id}
                        className="hover:bg-[#F8FAFC] transition-colors border-b border-[#F1F5F9] last:border-b-0"
                      >
                        <td className="px-5 py-3.5">
                          <p className="text-[14px] font-semibold text-[#002848] max-w-[210px] truncate">
                            {m.product_name_snapshot}
                          </p>
                          {sku && (
                            <span className="inline-block mt-0.5 font-mono text-[11px] font-semibold text-[#002848] bg-[#F1F5F9] px-1.5 py-0.5 rounded-[5px]">
                              {sku}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <MovementTypeBadge type={m.movement_type} />
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span
                            className={`text-[14px] font-bold tabular-nums ${
                              m.quantity_delta > 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                            }`}
                          >
                            {m.quantity_delta > 0 ? '+' : ''}
                            {formatQuantity(m.quantity_delta, '', currencyLocale)}
                          </span>
                          {unit && <span className="ml-1 text-[11px] text-[#64748B]">{unit}</span>}
                        </td>
                        <td className="px-4 py-3.5 text-[13px] text-[#111827] tabular-nums whitespace-nowrap">
                          <span className="text-[#64748B]">
                            {formatQuantity(m.quantity_before, '', currencyLocale)}
                          </span>
                          <span className="mx-1.5 text-[#94A3B8]">→</span>
                          <span className="font-bold text-[#002848]">
                            {formatQuantity(m.quantity_after, '', currencyLocale)}
                          </span>
                          {unit && <span className="ml-1 text-[11px] text-[#64748B]">{unit}</span>}
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="text-[13px] text-[#111827] max-w-[240px] line-clamp-2">
                            {m.reason}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#64748B] whitespace-nowrap">
                            <UserCheck size={13} className="text-[#94A3B8]" />
                            {formatActorLabel(m.created_by, currentUser)}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-[12px] text-[#64748B] whitespace-nowrap">
                          {formatDateTime(m.created_at, currencyLocale)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile / Tablet Cards */}
          <div className="lg:hidden space-y-3">
            {movements.map((m) => {
              const prodRel = Array.isArray(m.products) ? m.products[0] : m.products;
              const unit = prodRel?.stock_unit || '';
              const sku = prodRel?.sku || '';
              return (
                <div
                  key={m.id}
                  className="bg-white border border-[#E5E7EB] rounded-[16px] p-4 shadow-sm space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[14px] font-bold text-[#002848] break-words">
                        {m.product_name_snapshot}
                      </p>
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                        {sku && (
                          <span className="font-mono text-[11px] font-semibold text-[#002848] bg-[#F1F5F9] px-1.5 py-0.5 rounded-[5px]">
                            {sku}
                          </span>
                        )}
                        <p className="text-[12px] text-[#64748B]">
                          {formatDateTime(m.created_at, currencyLocale)}
                        </p>
                      </div>
                    </div>
                    <MovementTypeBadge type={m.movement_type} />
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-[#F1F5F9]">
                    <div>
                      <p className="text-[11px] text-[#64748B] uppercase font-semibold">Change</p>
                      <p
                        className={`text-[14px] font-bold tabular-nums ${
                          m.quantity_delta > 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                        }`}
                      >
                        {m.quantity_delta > 0 ? '+' : ''}
                        {formatQuantity(m.quantity_delta, unit, currencyLocale)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#64748B] uppercase font-semibold">Before</p>
                      <p className="text-[13px] text-[#111827] tabular-nums">
                        {formatQuantity(m.quantity_before, unit, currencyLocale)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#64748B] uppercase font-semibold">After</p>
                      <p className="text-[13px] font-bold text-[#002848] tabular-nums">
                        {formatQuantity(m.quantity_after, unit, currencyLocale)}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-[#F1F5F9] space-y-1">
                    <p className="text-[13px] text-[#111827] break-words">{m.reason}</p>
                    <p className="text-[11px] text-[#64748B] flex items-center gap-1">
                      <UserCheck size={12} />
                      {formatActorLabel(m.created_by, currentUser)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Server-Side Pagination Controls */}
          <div
            id="history-pagination"
            className="bg-white rounded-[16px] border border-[#E5E7EB] px-4 py-3 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3"
          >
            <p className="text-[13px] text-[#64748B] tabular-nums">
              Page <span className="font-bold text-[#002848]">{page}</span> of{' '}
              <span className="font-bold text-[#002848]">{totalPages}</span>
            </p>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                id="history-prev-page-btn"
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="flex-1 sm:flex-initial min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[12px] text-[13px] font-semibold bg-[#F8FAFC] border border-[#E5E7EB] text-[#002848] hover:bg-[#F1F5F9] transition-colors disabled:opacity-40"
              >
                <ChevronLeft size={16} />
                Previous
              </button>
              <button
                id="history-next-page-btn"
                type="button"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="flex-1 sm:flex-initial min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[12px] text-[13px] font-semibold bg-[#002848] text-white hover:bg-[#002040] transition-colors disabled:opacity-40"
              >
                Next
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
