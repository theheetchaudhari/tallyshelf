import { useState, useEffect, useRef } from 'react';
import {
  X,
  Package,
  Loader2,
  AlertCircle,
  UploadCloud,
  Trash2,
  CheckCircle2,
  Tag,
  Hash,
} from 'lucide-react';
import {
  STOCK_UNIT_OPTIONS,
  CUSTOM_UNIT_VALUE,
  validateNullablePrice,
  createProduct,
  updateProduct,
  uploadProductImage,
  removeProductImage,
  extractStoragePath,
} from '../../services/inventoryService';
import { validateImageFile } from '../../utils/imageCompression';

function buildInitialForm(product) {
  if (!product) {
    return {
      name: '',
      sku: '',
      category_id: '',
      description: '',
      stock_unit: 'pcs',
      custom_stock_unit: '',
      purchase_price: '',
      price: '',
    };
  }

  const savedUnit = (product.stock_unit || 'pcs').trim();
  const isPresetUnit = STOCK_UNIT_OPTIONS.some((opt) => opt.value === savedUnit);

  return {
    name: product.name || '',
    sku: product.sku || '',
    category_id: product.category_id || '',
    description: product.description || '',
    stock_unit: isPresetUnit ? savedUnit : CUSTOM_UNIT_VALUE,
    custom_stock_unit: isPresetUnit ? '' : savedUnit,
    purchase_price:
      product.purchase_price !== null && product.purchase_price !== undefined
        ? String(product.purchase_price)
        : '',
    price:
      product.price !== null && product.price !== undefined
        ? String(product.price)
        : '',
  };
}

export default function ProductFormModal({
  open,
  product = null,
  categories = [],
  businessId,
  currencyCode = 'INR',
  onClose,
  onSuccess,
}) {
  const isEditing = Boolean(product);
  const [form, setForm] = useState(() => buildInitialForm(product));
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(product?.signed_image_url || null);
  const [imageRemoved, setImageRemoved] = useState(false);
  const [uploadStatus, setUploadStatus] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fileInputRef = useRef(null);
  const isSubmittingRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    setForm(buildInitialForm(product));
    setImageFile(null);
    setImagePreview(product?.signed_image_url || null);
    setImageRemoved(false);
    setUploadStatus('');
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, [open, product]);

  useEffect(() => {
    return () => {
      if (imagePreview && imagePreview.startsWith('blob:')) {
        URL.revokeObjectURL(imagePreview);
      }
    };
  }, [imagePreview]);

  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape' && !loading) onClose?.();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, loading, onClose]);

  if (!open) return null;

  const availableCategories = categories.filter(
    (c) => c.is_active || c.id === form.category_id
  );

  const activeUnitLabel =
    form.stock_unit === CUSTOM_UNIT_VALUE
      ? form.custom_stock_unit.trim() || 'unit'
      : form.stock_unit;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setError(null);
  };

  const handleImageSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validation = validateImageFile(file);
    if (!validation.valid) {
      setError(validation.error);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (imagePreview && imagePreview.startsWith('blob:')) {
      URL.revokeObjectURL(imagePreview);
    }

    setError(null);
    setImageFile(file);
    setImageRemoved(false);
    setImagePreview(URL.createObjectURL(file));
  };

  const handleRemoveImage = () => {
    if (imagePreview && imagePreview.startsWith('blob:')) {
      URL.revokeObjectURL(imagePreview);
    }
    setImageFile(null);
    setImagePreview(null);
    setImageRemoved(true);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmittingRef.current) return;

    setError(null);

    const trimmedName = form.name.trim();
    if (!trimmedName) {
      setError('Product name is required.');
      return;
    }

    const trimmedSku = form.sku.trim();
    if (isEditing && !trimmedSku) {
      setError('SKU cannot be blank when editing a product.');
      return;
    }

    const resolvedUnit =
      form.stock_unit === CUSTOM_UNIT_VALUE
        ? form.custom_stock_unit.trim()
        : form.stock_unit;

    if (!resolvedUnit) {
      setError('Please enter a custom stock unit.');
      return;
    }

    const purchaseCheck = validateNullablePrice(form.purchase_price, 'Purchase price');
    if (!purchaseCheck.valid) {
      setError(purchaseCheck.error);
      return;
    }

    const sellingCheck = validateNullablePrice(form.price, 'Selling price');
    if (!sellingCheck.valid) {
      setError(sellingCheck.error);
      return;
    }

    isSubmittingRef.current = true;
    setLoading(true);

    const previousStoragePath = extractStoragePath(product?.image_url);
    let nextStoragePath = isEditing && !imageRemoved ? previousStoragePath : null;
    let uploadedNewPath = null;

    try {
      if (imageFile) {
        setUploadStatus('Compressing & uploading image…');
        const uploaded = await uploadProductImage(businessId, imageFile);
        nextStoragePath = uploaded.path;
        uploadedNewPath = uploaded.path;
      }

      setUploadStatus(isEditing ? 'Updating product…' : 'Creating product…');

      const payload = {
        name: trimmedName,
        sku: trimmedSku,
        category_id: form.category_id || null,
        description: form.description,
        stock_unit: resolvedUnit,
        purchase_price: purchaseCheck.value,
        price: sellingCheck.value,
        image_url: nextStoragePath,
      };

      const saved = isEditing
        ? await updateProduct(businessId, product.id, payload)
        : await createProduct(businessId, payload);

      // Clean up superseded image only AFTER DB mutation succeeds
      if (
        isEditing &&
        previousStoragePath &&
        (uploadedNewPath || imageRemoved) &&
        previousStoragePath !== nextStoragePath
      ) {
        await removeProductImage(previousStoragePath);
      }

      onSuccess?.(
        saved,
        isEditing
          ? `Updated "${saved.name}" (${saved.sku}).`
          : `Created "${saved.name}" (${saved.sku}).`
      );
      onClose?.();
    } catch (err) {
      // Roll back newly uploaded orphan image if DB write failed
      if (uploadedNewPath) {
        await removeProductImage(uploadedNewPath);
      }
      setError(err.message || 'Failed to save product. Please try again.');
    } finally {
      isSubmittingRef.current = false;
      setLoading(false);
      setUploadStatus('');
    }
  };

  return (
    <div
      id="product-form-modal-backdrop"
      className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => !loading && onClose?.()}
    >
      <div
        id="product-form-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-form-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-t-[24px] sm:rounded-[24px] border border-[#E5E7EB] shadow-xl w-full max-w-[620px] max-h-[92vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-6 pt-6 pb-4 border-b border-[#E5E7EB] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[12px] bg-[#EBF2F7] flex items-center justify-center shrink-0">
              <Package size={20} className="text-[#002848]" />
            </div>
            <div>
              <h3
                id="product-form-modal-title"
                className="text-[17px] font-bold text-[#002848]"
              >
                {isEditing ? 'Edit Product' : 'Add New Product'}
              </h3>
              <p className="text-[12px] text-[#64748B]">
                {isEditing
                  ? 'Update catalog details, pricing, unit, or product image.'
                  : 'Leave SKU blank to auto-generate using workspace settings.'}
              </p>
            </div>
          </div>
          <button
            id="product-form-close-btn"
            type="button"
            onClick={() => !loading && onClose?.()}
            disabled={loading}
            className="p-2 rounded-[10px] text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#002848] transition-colors disabled:opacity-40"
            aria-label="Close product modal"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form id="product-form" onSubmit={handleSubmit} noValidate className="flex flex-col flex-1 min-h-0">
          <div className="px-6 py-5 overflow-y-auto space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Name */}
              <div className="sm:col-span-2 flex flex-col gap-1.5">
                <label htmlFor="product-name-input" className="text-[13px] font-semibold text-[#111827]">
                  Product Name <span className="text-[#DC2626]">*</span>
                </label>
                <div className="relative">
                  <Tag
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8] pointer-events-none"
                  />
                  <input
                    id="product-name-input"
                    name="name"
                    type="text"
                    placeholder="e.g. Stainless Steel Bolt M8"
                    value={form.name}
                    onChange={handleChange}
                    disabled={loading}
                    className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] pl-10 pr-4 text-[14px] text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
                  />
                </div>
              </div>

              {/* SKU */}
              <div className="flex flex-col gap-1.5">
                <label htmlFor="product-sku-input" className="text-[13px] font-semibold text-[#111827]">
                  SKU {isEditing ? <span className="text-[#DC2626]">*</span> : <span className="text-[11px] font-normal text-[#64748B]">(optional)</span>}
                </label>
                <div className="relative">
                  <Hash
                    size={15}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8] pointer-events-none"
                  />
                  <input
                    id="product-sku-input"
                    name="sku"
                    type="text"
                    placeholder={isEditing ? 'SKU-0001' : 'Auto-generate if blank'}
                    value={form.sku}
                    onChange={handleChange}
                    disabled={loading}
                    className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] pl-9 pr-4 font-mono text-[13px] text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
                  />
                </div>
              </div>

              {/* Category */}
              <div className="flex flex-col gap-1.5">
                <label htmlFor="product-category-select" className="text-[13px] font-semibold text-[#111827]">
                  Category
                </label>
                <select
                  id="product-category-select"
                  name="category_id"
                  value={form.category_id}
                  onChange={handleChange}
                  disabled={loading}
                  className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3.5 text-[14px] text-[#111827] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
                >
                  <option value="">Uncategorized</option>
                  {availableCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}{!cat.is_active ? ' (Inactive)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Stock Unit */}
              <div className={form.stock_unit === CUSTOM_UNIT_VALUE ? '' : 'sm:col-span-2'}>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="product-stock-unit-select" className="text-[13px] font-semibold text-[#111827]">
                    Stock Unit <span className="text-[#DC2626]">*</span>
                  </label>
                  <select
                    id="product-stock-unit-select"
                    name="stock_unit"
                    value={form.stock_unit}
                    onChange={handleChange}
                    disabled={loading}
                    className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3.5 text-[14px] text-[#111827] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
                  >
                    {STOCK_UNIT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                    <option value={CUSTOM_UNIT_VALUE}>Custom Unit…</option>
                  </select>
                </div>
              </div>

              {form.stock_unit === CUSTOM_UNIT_VALUE && (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="product-custom-unit-input" className="text-[13px] font-semibold text-[#111827]">
                    Custom Unit Name <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="product-custom-unit-input"
                    name="custom_stock_unit"
                    type="text"
                    placeholder="e.g. Crate, Roll, Tin"
                    value={form.custom_stock_unit}
                    onChange={handleChange}
                    disabled={loading}
                    className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3.5 text-[14px] text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
                  />
                </div>
              )}

              {/* Purchase Price */}
              <div className="flex flex-col gap-1.5">
                <label htmlFor="product-purchase-price-input" className="text-[13px] font-semibold text-[#111827]">
                  Purchase Price ({currencyCode} / {activeUnitLabel})
                </label>
                <input
                  id="product-purchase-price-input"
                  name="purchase_price"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Leave blank if unset"
                  value={form.purchase_price}
                  onChange={handleChange}
                  disabled={loading}
                  className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3.5 text-[14px] tabular-nums text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
                />
              </div>

              {/* Selling Price */}
              <div className="flex flex-col gap-1.5">
                <label htmlFor="product-selling-price-input" className="text-[13px] font-semibold text-[#111827]">
                  Selling Price ({currencyCode} / {activeUnitLabel})
                </label>
                <input
                  id="product-selling-price-input"
                  name="price"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Leave blank if unset"
                  value={form.price}
                  onChange={handleChange}
                  disabled={loading}
                  className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3.5 text-[14px] tabular-nums text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
                />
              </div>

              {/* Description */}
              <div className="sm:col-span-2 flex flex-col gap-1.5">
                <label htmlFor="product-description-input" className="text-[13px] font-semibold text-[#111827]">
                  Description
                </label>
                <textarea
                  id="product-description-input"
                  name="description"
                  rows={2}
                  placeholder="Optional product specifications or notes"
                  value={form.description}
                  onChange={handleChange}
                  disabled={loading}
                  className="w-full bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3.5 py-2.5 text-[14px] text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20 resize-none"
                />
              </div>

              {/* Image Upload */}
              <div className="sm:col-span-2 flex flex-col gap-1.5">
                <label htmlFor="product-image-file-input" className="text-[13px] font-semibold text-[#111827]">
                  Product Image <span className="text-[11px] font-normal text-[#64748B]">(Private workspace storage, WebP &le; 1200px)</span>
                </label>
                {imagePreview ? (
                  <div className="relative inline-flex items-center gap-4 p-3 border border-[#E5E7EB] rounded-[12px] bg-[#F8FAFC]">
                    <img
                      src={imagePreview}
                      alt="Product preview"
                      onError={() => setImagePreview(null)}
                      className="h-24 w-24 rounded-[10px] object-cover border border-[#E5E7EB] bg-white"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-[13px] font-semibold text-[#002848] truncate">
                        {imageFile ? imageFile.name : 'Stored workspace image'}
                      </p>
                      <p className="text-[11px] text-[#64748B] mt-0.5">
                        {imageFile
                          ? 'Will be compressed to WebP before upload'
                          : 'Served securely via signed URL'}
                      </p>
                      <div className="flex items-center gap-2 mt-2">
                        <button
                          type="button"
                          onClick={() => !loading && fileInputRef.current?.click()}
                          disabled={loading}
                          className="text-[12px] font-semibold text-[#009898] hover:text-[#008080]"
                        >
                          Replace
                        </button>
                        <span className="text-[#CBD5E1]">|</span>
                        <button
                          type="button"
                          onClick={handleRemoveImage}
                          disabled={loading}
                          className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#DC2626] hover:text-[#B91C1C]"
                        >
                          <Trash2 size={13} />
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => !loading && fileInputRef.current?.click()}
                    disabled={loading}
                    className="flex flex-col items-center justify-center p-5 border-2 border-dashed border-[#CBD5E1] hover:border-[#009898] rounded-[12px] bg-[#F8FAFC] hover:bg-[#E6F7F7]/40 transition-colors text-center disabled:opacity-50"
                  >
                    <UploadCloud size={26} className="text-[#64748B] mb-1.5" />
                    <span className="text-[13px] font-semibold text-[#002848]">
                      Click to upload product image
                    </span>
                    <span className="text-[11px] text-[#64748B] mt-0.5">
                      JPEG, PNG, or WebP up to 5 MB
                    </span>
                  </button>
                )}
                <input
                  id="product-image-file-input"
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageSelect}
                  disabled={loading}
                  className="hidden"
                />
              </div>
            </div>

            {error && (
              <div
                id="product-form-error"
                role="alert"
                className="flex items-start gap-2.5 bg-[#FEF2F2] border border-[#FECACA] rounded-[12px] px-3.5 py-2.5"
              >
                <AlertCircle size={16} className="text-[#DC2626] shrink-0 mt-0.5" />
                <p className="text-[12px] text-[#991B1B]">{error}</p>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-3 px-6 py-4 bg-[#F8FAFC] border-t border-[#E5E7EB] shrink-0">
            <button
              id="product-form-cancel-btn"
              type="button"
              onClick={() => !loading && onClose?.()}
              disabled={loading}
              className="min-h-[44px] px-4 py-2.5 rounded-[12px] text-[14px] font-semibold text-[#002848] bg-white border border-[#E5E7EB] hover:bg-[#F1F5F9] transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              id="product-form-submit-btn"
              type="submit"
              disabled={loading}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[12px] text-[14px] font-semibold text-white bg-[#002848] hover:bg-[#002040] transition-colors disabled:opacity-60 shadow-sm"
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  {uploadStatus || (isEditing ? 'Saving…' : 'Creating…')}
                </>
              ) : (
                <>
                  <CheckCircle2 size={16} />
                  {isEditing ? 'Save Changes' : 'Create Product'}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
