import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Package,
  Plus,
  Search,
  Pencil,
  Archive,
  FolderKanban,
  ImageOff,
  Loader2,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  X,
  RefreshCw,
  SearchX,
} from 'lucide-react';
import { useWorkspace } from '../contexts/WorkspaceContext';
import {
  fetchProducts,
  fetchCategories,
  archiveProduct,
  formatCurrency,
  formatQuantity,
} from '../services/inventoryService';
import ProductFormModal from '../components/inventory/ProductFormModal';
import CategoryManagerModal from '../components/inventory/CategoryManagerModal';

function ProductCard({
  product,
  currencyCode,
  currencyLocale,
  canArchive,
  onEdit,
  onArchive,
}) {
  const [imgError, setImgError] = useState(false);
  const isArchived = Boolean(product.archived_at);

  useEffect(() => {
    setImgError(false);
  }, [product.signed_image_url]);

  const sellingPriceText = formatCurrency(product.price, currencyCode, currencyLocale);
  const purchasePriceText = formatCurrency(
    product.purchase_price,
    currencyCode,
    currencyLocale
  );

  return (
    <div
      id={`product-card-${product.id}`}
      className="bg-white rounded-[16px] border border-[#E5E7EB] shadow-sm hover:shadow-md transition-shadow duration-200 overflow-hidden flex flex-col"
    >
      {/* Image */}
      <div className="relative h-40 bg-[#F1F5F9] flex items-center justify-center overflow-hidden">
        {product.signed_image_url && !imgError ? (
          <img
            src={product.signed_image_url}
            alt={product.name}
            onError={() => setImgError(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="flex flex-col items-center gap-1.5 text-[#94A3B8]">
            <ImageOff size={28} />
            <span className="text-[11px] font-medium">No image</span>
          </div>
        )}

        <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
          {isArchived ? (
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1]">
              Archived
            </span>
          ) : (
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${product.stockStatus.badgeClass}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${product.stockStatus.dotClass}`} />
              {product.stockStatus.label}
            </span>
          )}
        </div>
      </div>

      {/* Info */}
      <div className="p-4 flex flex-col gap-2 flex-1">
        <div className="flex items-center justify-between gap-1.5 flex-wrap">
          <span className="font-mono text-[11px] font-semibold text-[#002848] bg-[#F1F5F9] border border-[#E5E7EB] px-2 py-0.5 rounded-[6px] tabular-nums">
            {product.sku}
          </span>
          {product.category_name && (
            <span className="text-[11px] font-semibold text-[#007A7A] bg-[#E6F7F7] border border-[#99E2E2] px-2 py-0.5 rounded-full truncate max-w-[140px]">
              {product.category_name}
            </span>
          )}
        </div>

        <h3 className="text-[15px] font-bold text-[#002848] leading-snug line-clamp-2">
          {product.name}
        </h3>

        {product.description && (
          <p className="text-[12px] text-[#64748B] leading-relaxed line-clamp-2">
            {product.description}
          </p>
        )}

        <div className="text-[12px] text-[#64748B] tabular-nums">
          On hand:{' '}
          <span className="font-semibold text-[#111827]">
            {formatQuantity(product.quantity, product.stock_unit, currencyLocale)}
          </span>
        </div>

        {/* Footer pricing + actions */}
        <div className="mt-auto pt-3 border-t border-[#F1F5F9] flex items-end justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] font-medium uppercase tracking-wide text-[#64748B]">
              Sell / {product.stock_unit}
            </p>
            {sellingPriceText ? (
              <p className="text-[16px] font-bold text-[#002848] tabular-nums truncate">
                {sellingPriceText}
              </p>
            ) : (
              <span className="inline-block mt-0.5 text-[11px] font-semibold text-[#C26700] bg-[#FFF4E5] border border-[#FED7AA] px-2 py-0.5 rounded-full">
                Not set
              </span>
            )}
            <p className="text-[11px] text-[#64748B] mt-0.5 tabular-nums truncate">
              Cost: {purchasePriceText ?? 'Not set'}
            </p>
          </div>

          {!isArchived && (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                id={`edit-product-btn-${product.id}`}
                type="button"
                onClick={() => onEdit(product)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[10px] text-[12px] font-semibold text-[#002848] bg-white border border-[#E5E7EB] hover:bg-[#F8FAFC] transition-colors"
                aria-label={`Edit ${product.name}`}
              >
                <Pencil size={13} />
                Edit
              </button>
              {canArchive && (
                <button
                  id={`archive-product-btn-${product.id}`}
                  type="button"
                  onClick={() => onArchive(product)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[10px] text-[12px] font-semibold text-[#64748B] hover:bg-[#FEF2F2] hover:text-[#DC2626] border border-transparent hover:border-[#FECACA] transition-colors"
                  aria-label={`Archive ${product.name}`}
                >
                  <Archive size={13} />
                  Archive
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ProductsPage() {
  const { activeBusinessId, activeSettings, activeRole, hasRole } = useWorkspace();

  const currencyCode = activeSettings?.currency_code || 'INR';
  const currencyLocale = activeSettings?.currency_locale || 'en-IN';
  const canArchive =
    typeof hasRole === 'function'
      ? hasRole(['owner', 'admin'])
      : ['owner', 'admin'].includes(activeRole);

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [includeArchived, setIncludeArchived] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);

  const [confirmArchive, setConfirmArchive] = useState(null);
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [archiveError, setArchiveError] = useState(null);
  const archiveLockRef = useRef(false);

  const [successMessage, setSuccessMessage] = useState(null);

  const loadData = useCallback(async () => {
    if (!activeBusinessId) return;
    setLoading(true);
    setError(null);
    try {
      const [prodList, catList] = await Promise.all([
        fetchProducts(activeBusinessId, { includeArchived }),
        fetchCategories(activeBusinessId),
      ]);
      setProducts(prodList);
      setCategories(catList);
    } catch (err) {
      setError(err.message || 'Failed to load products.');
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId, includeArchived]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!successMessage) return undefined;
    const timer = setTimeout(() => setSuccessMessage(null), 5000);
    return () => clearTimeout(timer);
  }, [successMessage]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const matchesCategory =
        categoryFilter === 'all' ||
        (categoryFilter === 'uncategorized' ? !p.category_id : p.category_id === categoryFilter);
      if (!matchesCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.sku && p.sku.toLowerCase().includes(q)) ||
        (p.description && p.description.toLowerCase().includes(q)) ||
        (p.category_name && p.category_name.toLowerCase().includes(q))
      );
    });
  }, [products, searchQuery, categoryFilter]);

  const hasFilters = Boolean(searchQuery.trim() || categoryFilter !== 'all');

  const handleOpenCreate = () => {
    setEditingProduct(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (product) => {
    setEditingProduct(product);
    setFormOpen(true);
  };

  const handleProductSaved = (_saved, message) => {
    setSuccessMessage(message);
    loadData();
  };

  const handleArchiveConfirm = async () => {
    if (!confirmArchive || !canArchive || archiveLockRef.current) return;
    archiveLockRef.current = true;
    setArchiveLoading(true);
    setArchiveError(null);
    try {
      await archiveProduct(activeBusinessId, confirmArchive.id);
      setSuccessMessage(`Archived "${confirmArchive.name}". History and images are preserved.`);
      setConfirmArchive(null);
      await loadData();
    } catch (err) {
      setArchiveError(err.message || 'Failed to archive product.');
    } finally {
      archiveLockRef.current = false;
      setArchiveLoading(false);
    }
  };

  const handleClearFilters = () => {
    setSearchQuery('');
    setCategoryFilter('all');
  };

  return (
    <div id="products-page" className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-widest text-[#64748B] mb-1">
            Catalog Management
          </p>
          <h1 className="text-[22px] sm:text-[26px] font-bold text-[#002848] leading-tight">
            Products
            {!loading && !error && (
              <span className="ml-2 text-[15px] font-medium text-[#64748B] tabular-nums">
                ({filteredProducts.length}
                {hasFilters ? ` of ${products.length}` : ''})
              </span>
            )}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            id="manage-categories-btn"
            type="button"
            onClick={() => setCategoryModalOpen(true)}
            className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-[12px] text-[13px] font-semibold bg-white text-[#002848] border border-[#E5E7EB] hover:bg-[#F8FAFC] transition-colors"
          >
            <FolderKanban size={16} className="text-[#009898]" />
            Categories
          </button>
          <button
            id="add-product-btn"
            type="button"
            onClick={handleOpenCreate}
            className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-[12px] text-[13px] font-semibold bg-[#F88800] hover:bg-[#DC7600] text-white transition-colors shadow-sm"
          >
            <Plus size={16} />
            Add Product
          </button>
        </div>
      </div>

      {/* Success Banner */}
      {successMessage && (
        <div
          id="products-success-banner"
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

      {/* Search & Filter Bar */}
      <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-3.5 shadow-sm flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1 min-w-0">
          <Search
            size={16}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8] pointer-events-none"
          />
          <input
            id="products-search-input"
            type="text"
            placeholder="Search by product name, SKU, or category…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full h-10 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] pl-10 pr-4 text-[13px] text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            id="products-category-filter"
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
            id="products-toggle-archived-btn"
            type="button"
            onClick={() => setIncludeArchived((v) => !v)}
            className={`h-10 px-3 rounded-[12px] text-[12px] font-semibold border transition-colors ${
              includeArchived
                ? 'bg-[#E6F7F7] text-[#007A7A] border-[#99E2E2]'
                : 'bg-[#F8FAFC] text-[#64748B] border-[#E5E7EB] hover:bg-[#F1F5F9]'
            }`}
          >
            {includeArchived ? 'Showing Archived' : 'Show Archived'}
          </button>

          <button
            id="products-refresh-btn"
            type="button"
            onClick={loadData}
            disabled={loading}
            aria-label="Refresh products"
            className="h-10 px-3.5 rounded-[12px] bg-[#F8FAFC] border border-[#E5E7EB] text-[12px] font-semibold text-[#002848] hover:bg-[#F1F5F9] inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span className="hidden md:inline">Refresh</span>
          </button>
        </div>
      </div>

      {/* Content States */}
      {loading ? (
        <div
          id="products-loading"
          className="bg-white rounded-[16px] border border-[#E5E7EB] shadow-sm flex flex-col items-center justify-center py-20 gap-3"
        >
          <Loader2 size={32} className="animate-spin text-[#002848]" />
          <p className="text-[14px] font-medium text-[#64748B]">Loading workspace products…</p>
        </div>
      ) : error ? (
        <div
          id="products-error"
          className="bg-white rounded-[16px] border border-[#FECACA] shadow-sm flex flex-col items-center justify-center py-16 px-4 text-center"
        >
          <div className="w-12 h-12 rounded-full bg-[#FEF2F2] flex items-center justify-center mb-3">
            <AlertTriangle size={24} className="text-[#DC2626]" />
          </div>
          <h3 className="text-[16px] font-bold text-[#002848] mb-1">Failed to load products</h3>
          <p className="text-[13px] text-[#64748B] max-w-md mb-4">{error}</p>
          <button
            type="button"
            onClick={loadData}
            className="min-h-[42px] px-5 py-2 rounded-[12px] bg-[#002848] text-white text-[13px] font-semibold hover:bg-[#002040]"
          >
            Try Again
          </button>
        </div>
      ) : products.length === 0 ? (
        <div
          id="products-empty"
          className="bg-white rounded-[16px] border border-[#E5E7EB] shadow-sm flex flex-col items-center justify-center py-20 px-4 text-center"
        >
          <div className="w-16 h-16 rounded-[16px] bg-[#EBF2F7] flex items-center justify-center mb-4">
            <Package size={30} className="text-[#002848]" />
          </div>
          <h3 className="text-[17px] font-bold text-[#002848] mb-1.5">No products yet</h3>
          <p className="text-[13px] text-[#64748B] max-w-sm mb-5">
            Your workspace catalog is empty. Add your first product to track inventory and create invoices.
          </p>
          <button
            id="empty-add-product-btn"
            type="button"
            onClick={handleOpenCreate}
            className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] bg-[#F88800] hover:bg-[#DC7600] text-white text-[14px] font-semibold shadow-sm transition-colors"
          >
            <Plus size={17} />
            Add First Product
          </button>
        </div>
      ) : filteredProducts.length === 0 ? (
        <div
          id="products-filtered-empty"
          className="bg-white rounded-[16px] border border-[#E5E7EB] shadow-sm flex flex-col items-center justify-center py-16 px-4 text-center"
        >
          <div className="w-14 h-14 rounded-[16px] bg-[#F1F5F9] flex items-center justify-center mb-4">
            <SearchX size={26} className="text-[#94A3B8]" />
          </div>
          <h3 className="text-[16px] font-bold text-[#002848] mb-1">No matching products</h3>
          <p className="text-[13px] text-[#64748B] max-w-sm mb-4">
            No products matched your current search or category filters.
          </p>
          <button
            type="button"
            onClick={handleClearFilters}
            className="min-h-[42px] px-5 py-2 rounded-[12px] bg-[#F1F5F9] text-[#002848] text-[13px] font-semibold hover:bg-[#E2E8F0]"
          >
            Clear Filters
          </button>
        </div>
      ) : (
        <div
          id="products-grid"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
        >
          {filteredProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              currencyCode={currencyCode}
              currencyLocale={currencyLocale}
              canArchive={canArchive}
              onEdit={handleOpenEdit}
              onArchive={(prod) => {
                setArchiveError(null);
                setConfirmArchive(prod);
              }}
            />
          ))}
        </div>
      )}

      {/* Product Create / Edit Modal */}
      <ProductFormModal
        open={formOpen}
        product={editingProduct}
        categories={categories}
        businessId={activeBusinessId}
        currencyCode={currencyCode}
        onClose={() => {
          setFormOpen(false);
          setEditingProduct(null);
        }}
        onSuccess={handleProductSaved}
      />

      {/* Category Manager Modal */}
      <CategoryManagerModal
        open={categoryModalOpen}
        businessId={activeBusinessId}
        categories={categories}
        onClose={() => setCategoryModalOpen(false)}
        onChanged={loadData}
      />

      {/* Archive Confirmation Modal */}
      {confirmArchive && (
        <div
          id="archive-confirm-backdrop"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => !archiveLoading && setConfirmArchive(null)}
        >
          <div
            id="archive-confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="archive-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-[24px] border border-[#E5E7EB] shadow-xl w-full max-w-[420px] overflow-hidden"
          >
            <div className="flex items-start justify-between px-6 pt-6 pb-4">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-[12px] bg-[#FEF2F2] flex items-center justify-center shrink-0">
                  <AlertTriangle size={22} className="text-[#DC2626]" />
                </div>
                <div>
                  <h3 id="archive-modal-title" className="text-[16px] font-bold text-[#002848] mb-1">
                    Archive Product?
                  </h3>
                  <p className="text-[13px] text-[#64748B] leading-relaxed">
                    Archive{' '}
                    <span className="font-semibold text-[#002848]">
                      &ldquo;{confirmArchive.name}&rdquo;
                    </span>
                    ? It will be hidden from active inventory and new invoices while preserving all movement history and images.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !archiveLoading && setConfirmArchive(null)}
                disabled={archiveLoading}
                className="p-1.5 rounded-[8px] text-[#64748B] hover:bg-[#F1F5F9]"
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            {archiveError && (
              <div className="mx-6 mb-3 flex items-start gap-2 bg-[#FEF2F2] border border-[#FECACA] rounded-[12px] px-3.5 py-2.5">
                <AlertCircle size={15} className="text-[#DC2626] shrink-0 mt-0.5" />
                <p className="text-[12px] text-[#991B1B]">{archiveError}</p>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 px-6 py-4 bg-[#F8FAFC] border-t border-[#E5E7EB]">
              <button
                type="button"
                onClick={() => setConfirmArchive(null)}
                disabled={archiveLoading}
                className="min-h-[42px] px-4 py-2 rounded-[12px] text-[13px] font-semibold text-[#002848] bg-white border border-[#E5E7EB] hover:bg-[#F1F5F9]"
              >
                Cancel
              </button>
              <button
                id="confirm-archive-btn"
                type="button"
                onClick={handleArchiveConfirm}
                disabled={archiveLoading}
                className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-[12px] text-[13px] font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] disabled:opacity-60"
              >
                {archiveLoading ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    Archiving…
                  </>
                ) : (
                  <>
                    <Archive size={15} />
                    Archive Product
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
