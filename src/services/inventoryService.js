import { supabase } from '../lib/supabase';
import { getUserErrorMessage } from '../utils/formatters';
import { compressImageToWebP } from '../utils/imageCompression';
import {
  MOVEMENTS_PAGE_SIZE,
  getStockStatus,
  computeProductValuation,
  parseNullablePrice,
  roundQuantity,
} from '../utils/inventoryMetrics';

export {
  MOVEMENTS_PAGE_SIZE,
  STOCK_UNIT_OPTIONS,
  CUSTOM_UNIT_VALUE,
  formatCurrency,
  formatINR,
  formatQuantity,
  parseNullablePrice,
  validateNullablePrice,
  validateStockInQuantity,
  validateAdjustmentDelta,
  validateLowStockThreshold,
  getStockStatus,
  computeProductValuation,
  groupStockByUnit,
  calculateInventorySummary,
  addQuantities,
  roundQuantity,
} from '../utils/inventoryMetrics';

export const PRODUCT_IMAGES_BUCKET = 'product-images';
const SIGNED_URL_TTL_SECONDS = 3600;

function assertBusinessId(businessId) {
  if (!businessId) {
    throw new Error('No active business workspace selected.');
  }
}

/**
 * Generate a unique UUID v4 client request ID (and storage filename ID).
 */
export function createClientRequestId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Normalize a stored image reference to its relative storage object path inside `product-images`.
 */
export function extractStoragePath(imageValue) {
  if (!imageValue || typeof imageValue !== 'string') return null;
  const trimmed = imageValue.trim();
  if (!trimmed) return null;

  const marker = `${PRODUCT_IMAGES_BUCKET}/`;
  const idx = trimmed.indexOf(marker);
  const rawPath = idx !== -1 ? trimmed.slice(idx + marker.length) : trimmed;
  const withoutQuery = rawPath.split('?')[0].replace(/^\/+/, '');
  return withoutQuery || null;
}

/**
 * Generate short-lived signed URLs for a list of storage object paths in one batch call.
 * Never uses getPublicUrl because `product-images` is a private bucket.
 */
export async function createSignedProductImageUrls(paths = [], expiresIn = SIGNED_URL_TTL_SECONDS) {
  const uniquePaths = Array.from(
    new Set(paths.map(extractStoragePath).filter(Boolean))
  );

  const signedMap = new Map();
  if (uniquePaths.length === 0) return signedMap;

  try {
    const { data, error } = await supabase.storage
      .from(PRODUCT_IMAGES_BUCKET)
      .createSignedUrls(uniquePaths, expiresIn);

    if (error) {
      console.warn('Failed to batch-sign product image URLs:', error.message);
      return signedMap;
    }

    for (const entry of data ?? []) {
      if (entry?.path && entry?.signedUrl && !entry?.error) {
        signedMap.set(entry.path, entry.signedUrl);
      }
    }
  } catch (err) {
    console.warn('Unexpected error batch-signing product image URLs:', err);
  }

  return signedMap;
}

/**
 * Generate a single signed URL for a stored product image path.
 */
export async function createSignedProductImageUrl(path, expiresIn = SIGNED_URL_TTL_SECONDS) {
  const cleanPath = extractStoragePath(path);
  if (!cleanPath) return null;

  try {
    const { data, error } = await supabase.storage
      .from(PRODUCT_IMAGES_BUCKET)
      .createSignedUrl(cleanPath, expiresIn);

    if (error) {
      console.warn('Failed to sign product image URL:', error.message);
      return null;
    }
    return data?.signedUrl ?? null;
  } catch (err) {
    console.warn('Unexpected error signing product image URL:', err);
    return null;
  }
}

/**
 * Compress image client-side to WebP (<= 1200px, max 5MB) and upload to
 * private `product-images` bucket under `${businessId}/${uuid}.webp`.
 */
export async function uploadProductImage(businessId, file) {
  assertBusinessId(businessId);

  const webpBlob = await compressImageToWebP(file);
  const storagePath = `${businessId}/${createClientRequestId()}.webp`;

  const { error: uploadError } = await supabase.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .upload(storagePath, webpBlob, {
      contentType: 'image/webp',
      cacheControl: '3600',
      upsert: false,
    });

  if (uploadError) {
    throw new Error(`Image upload failed: ${getUserErrorMessage(uploadError)}`);
  }

  const signedUrl = await createSignedProductImageUrl(storagePath);
  return { path: storagePath, signedUrl };
}

/**
 * Best-effort cleanup of a superseded storage object after DB update succeeds.
 */
export async function removeProductImage(path) {
  const cleanPath = extractStoragePath(path);
  if (!cleanPath) return;

  try {
    const { error } = await supabase.storage
      .from(PRODUCT_IMAGES_BUCKET)
      .remove([cleanPath]);
    if (error) {
      console.warn('Non-fatal image cleanup error:', error.message);
    }
  } catch (err) {
    console.warn('Non-fatal image cleanup error:', err);
  }
}

// ─── Product Categories ──────────────────────────────────────────────────────

export async function fetchCategories(businessId) {
  assertBusinessId(businessId);
  const { data, error } = await supabase
    .from('product_categories')
    .select('id, business_id, name, description, is_active, created_at, updated_at')
    .eq('business_id', businessId)
    .order('name', { ascending: true });

  if (error) throw new Error(getUserErrorMessage(error, 'Failed to load categories.'));
  return data ?? [];
}

export async function createCategory(businessId, { name, description = null, is_active = true }) {
  assertBusinessId(businessId);
  const trimmedName = String(name ?? '').trim();
  if (!trimmedName) throw new Error('Category name is required.');

  const { data, error } = await supabase
    .from('product_categories')
    .insert([
      {
        business_id: businessId,
        name: trimmedName,
        description: description ? String(description).trim() || null : null,
        is_active: Boolean(is_active),
      },
    ])
    .select('id, business_id, name, description, is_active, created_at, updated_at')
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new Error(`Category "${trimmedName}" already exists in this business.`);
    }
    throw new Error(getUserErrorMessage(error, 'Failed to create category.'));
  }
  return data;
}

export async function updateCategory(businessId, categoryId, { name, description = null, is_active }) {
  assertBusinessId(businessId);
  const trimmedName = String(name ?? '').trim();
  if (!trimmedName) throw new Error('Category name is required.');

  const payload = {
    name: trimmedName,
    description: description ? String(description).trim() || null : null,
  };
  if (typeof is_active === 'boolean') {
    payload.is_active = is_active;
  }

  const { data, error } = await supabase
    .from('product_categories')
    .update(payload)
    .eq('id', categoryId)
    .eq('business_id', businessId)
    .select('id, business_id, name, description, is_active, created_at, updated_at')
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new Error(`Category "${trimmedName}" already exists in this business.`);
    }
    throw new Error(getUserErrorMessage(error, 'Failed to update category.'));
  }
  return data;
}

export async function deleteCategory(businessId, categoryId) {
  assertBusinessId(businessId);
  const { error } = await supabase
    .from('product_categories')
    .delete()
    .eq('id', categoryId)
    .eq('business_id', businessId);

  if (error) throw new Error(getUserErrorMessage(error, 'Failed to delete category.'));
}

// ─── Products ────────────────────────────────────────────────────────────────

export async function fetchProducts(businessId, { includeArchived = false } = {}) {
  assertBusinessId(businessId);

  let query = supabase
    .from('products')
    .select(
      'id, business_id, category_id, sku, name, description, stock_unit, price, purchase_price, image_url, is_active, archived_at, archived_by, created_at, updated_at, product_categories(id, name), inventory_balances(id, quantity, low_stock_threshold)'
    )
    .eq('business_id', businessId)
    .order('created_at', { ascending: false });

  if (!includeArchived) {
    query = query.is('archived_at', null);
  }

  const { data, error } = await query;
  if (error) throw new Error(getUserErrorMessage(error, 'Failed to load products.'));

  const rows = data ?? [];
  const signedMap = await createSignedProductImageUrls(rows.map((r) => r.image_url));

  return rows.map((product) => {
    const storagePath = extractStoragePath(product.image_url);
    const balance = Array.isArray(product.inventory_balances)
      ? product.inventory_balances[0]
      : product.inventory_balances;
    const category = Array.isArray(product.product_categories)
      ? product.product_categories[0]
      : product.product_categories;

    const quantity = roundQuantity(balance?.quantity ?? 0);
    const lowStockThreshold = roundQuantity(balance?.low_stock_threshold ?? 0);

    return {
      ...product,
      price: parseNullablePrice(product.price),
      purchase_price: parseNullablePrice(product.purchase_price),
      stock_unit: product.stock_unit || 'pcs',
      category_name: category?.name ?? null,
      image_path: storagePath,
      signed_image_url: storagePath ? signedMap.get(storagePath) ?? null : null,
      quantity,
      low_stock_threshold: lowStockThreshold,
      stockStatus: getStockStatus(quantity, lowStockThreshold),
    };
  });
}

export async function createProduct(businessId, payload) {
  assertBusinessId(businessId);

  const insertRow = {
    business_id: businessId,
    category_id: payload.category_id || null,
    sku: payload.sku ? String(payload.sku).trim() : '',
    name: String(payload.name ?? '').trim(),
    description: payload.description ? String(payload.description).trim() || null : null,
    stock_unit: String(payload.stock_unit ?? 'pcs').trim() || 'pcs',
    price: payload.price ?? null,
    purchase_price: payload.purchase_price ?? null,
    image_url: payload.image_url ? extractStoragePath(payload.image_url) : null,
    is_active: true,
  };

  const { data, error } = await supabase
    .from('products')
    .insert([insertRow])
    .select(
      'id, business_id, category_id, sku, name, description, stock_unit, price, purchase_price, image_url, is_active, archived_at, archived_by, created_at, updated_at'
    )
    .single();

  if (error) throw new Error(getUserErrorMessage(error, 'Failed to create product.'));
  return data;
}

export async function updateProduct(businessId, productId, payload) {
  assertBusinessId(businessId);

  // Do not mutate immutable fields (business_id, created_at, archived_at, archived_by, is_active)
  const updateRow = {
    category_id: payload.category_id || null,
    sku: String(payload.sku ?? '').trim(),
    name: String(payload.name ?? '').trim(),
    description: payload.description ? String(payload.description).trim() || null : null,
    stock_unit: String(payload.stock_unit ?? 'pcs').trim() || 'pcs',
    price: payload.price ?? null,
    purchase_price: payload.purchase_price ?? null,
    image_url: payload.image_url ? extractStoragePath(payload.image_url) : null,
  };

  const { data, error } = await supabase
    .from('products')
    .update(updateRow)
    .eq('id', productId)
    .eq('business_id', businessId)
    .select(
      'id, business_id, category_id, sku, name, description, stock_unit, price, purchase_price, image_url, is_active, archived_at, archived_by, created_at, updated_at'
    )
    .single();

  if (error) throw new Error(getUserErrorMessage(error, 'Failed to update product.'));
  return data;
}

/**
 * Archive a product via SECURITY DEFINER RPC (owner/admin only).
 * Preserves stored images and movement audit history.
 */
export async function archiveProduct(businessId, productId) {
  assertBusinessId(businessId);
  const { data, error } = await supabase.rpc('archive_product', {
    p_business_id: businessId,
    p_product_id: productId,
  });

  if (error) throw new Error(getUserErrorMessage(error, 'Failed to archive product.'));
  return data;
}

// ─── Inventory Balances & Valuation ──────────────────────────────────────────

/**
 * Fetch all non-archived products joined with inventory_balances and categories,
 * batch-sign private product images, and compute valuation & stock status.
 */
export async function fetchInventoryItems(businessId) {
  assertBusinessId(businessId);

  const { data, error } = await supabase
    .from('products')
    .select(
      'id, business_id, category_id, name, sku, stock_unit, price, purchase_price, image_url, is_active, archived_at, created_at, product_categories(id, name), inventory_balances(id, business_id, product_id, quantity, low_stock_threshold, updated_at)'
    )
    .eq('business_id', businessId)
    .is('archived_at', null)
    .order('name', { ascending: true });

  if (error) throw new Error(getUserErrorMessage(error, 'Failed to load inventory.'));

  const rows = data ?? [];
  const signedMap = await createSignedProductImageUrls(rows.map((r) => r.image_url));

  return rows.map((product) => {
    const balance = Array.isArray(product.inventory_balances)
      ? product.inventory_balances[0]
      : product.inventory_balances;
    const category = Array.isArray(product.product_categories)
      ? product.product_categories[0]
      : product.product_categories;

    const quantity = roundQuantity(balance?.quantity ?? 0);
    const lowStockThreshold = roundQuantity(balance?.low_stock_threshold ?? 0);
    const valuation = computeProductValuation(
      quantity,
      product.purchase_price,
      product.price
    );

    const storagePath = extractStoragePath(product.image_url);

    return {
      id: product.id,
      business_id: product.business_id,
      category_id: product.category_id,
      category_name: category?.name ?? null,
      name: product.name,
      sku: product.sku,
      stock_unit: product.stock_unit || 'pcs',
      price: valuation.sellingPrice,
      purchase_price: valuation.purchasePrice,
      stockPurchaseValue: valuation.stockPurchaseValue,
      potentialSalesValue: valuation.potentialSalesValue,
      potentialGrossMargin: valuation.potentialGrossMargin,
      hasCompletePricing: valuation.hasCompletePricing,
      image_url: product.image_url,
      signed_image_url: storagePath ? signedMap.get(storagePath) ?? null : null,
      is_active: product.is_active ?? true,
      quantity,
      low_stock_threshold: lowStockThreshold,
      balance_updated_at: balance?.updated_at ?? null,
      stockStatus: getStockStatus(quantity, lowStockThreshold),
    };
  });
}

// ─── Atomic Stock Mutations (RPCs) ───────────────────────────────────────────

/**
 * Record a stock movement ('stock_in' or 'adjustment') via SECURITY DEFINER RPC.
 */
export async function recordInventoryMovement({
  businessId,
  productId,
  movementType,
  quantityDelta,
  reason,
  clientRequestId,
}) {
  assertBusinessId(businessId);
  const { data, error } = await supabase.rpc('record_inventory_movement', {
    p_business_id: businessId,
    p_product_id: productId,
    p_movement_type: movementType,
    p_quantity_delta: quantityDelta,
    p_reason: reason,
    p_client_request_id: clientRequestId || createClientRequestId(),
  });

  if (error) {
    throw new Error(getUserErrorMessage(error, 'Failed to record inventory movement.'));
  }
  return data;
}

/**
 * Update per-product low-stock threshold via SECURITY DEFINER RPC (owner/admin only).
 */
export async function updateLowStockThreshold({ businessId, productId, threshold }) {
  assertBusinessId(businessId);
  const { data, error } = await supabase.rpc('update_low_stock_threshold', {
    p_business_id: businessId,
    p_product_id: productId,
    p_low_stock_threshold: threshold,
  });

  if (error) {
    throw new Error(getUserErrorMessage(error, 'Failed to update low-stock threshold.'));
  }
  return data;
}

// ─── Paginated Movement Ledger ───────────────────────────────────────────────

/**
 * Fetch paginated read-only stock movement audit history from inventory_movements.
 * Server-side pagination (20 records per page) and server-side filtering scoped to businessId.
 */
export async function fetchStockMovements({
  businessId,
  productId = '',
  movementType = '',
  dateFrom = '',
  dateTo = '',
  searchQuery = '',
  matchingProductIds = [],
  page = 1,
  pageSize = MOVEMENTS_PAGE_SIZE,
} = {}) {
  assertBusinessId(businessId);

  const safePage = Math.max(1, page);
  const from = (safePage - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from('inventory_movements')
    .select(
      'id, business_id, product_id, product_name_snapshot, movement_type, quantity_delta, quantity_before, quantity_after, reason, client_request_id, created_by, created_at, products(sku, stock_unit)',
      { count: 'exact' }
    )
    .eq('business_id', businessId)
    .order('created_at', { ascending: false })
    .range(from, to);

  if (productId) {
    query = query.eq('product_id', productId);
  }

  if (movementType) {
    query = query.eq('movement_type', movementType);
  }

  if (dateFrom) {
    const start = new Date(`${dateFrom}T00:00:00`);
    if (!Number.isNaN(start.getTime())) {
      query = query.gte('created_at', start.toISOString());
    }
  }

  if (dateTo) {
    const end = new Date(`${dateTo}T23:59:59.999`);
    if (!Number.isNaN(end.getTime())) {
      query = query.lte('created_at', end.toISOString());
    }
  }

  const trimmedSearch = searchQuery.trim();
  if (trimmedSearch) {
    const escaped = trimmedSearch.replace(/[%_(),]/g, '\\$&');
    const safeIds = matchingProductIds.filter(Boolean);
    if (safeIds.length > 0) {
      query = query.or(
        `product_name_snapshot.ilike.%${escaped}%,product_id.in.(${safeIds.join(',')})`
      );
    } else {
      query = query.ilike('product_name_snapshot', `%${escaped}%`);
    }
  }

  const { data, count, error } = await query;
  if (error) throw new Error(getUserErrorMessage(error, 'Failed to load stock movement history.'));

  const totalCount = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  const rows = (data ?? []).map((row) => ({
    ...row,
    quantity_delta: roundQuantity(row.quantity_delta),
    quantity_before: roundQuantity(row.quantity_before),
    quantity_after: roundQuantity(row.quantity_after),
  }));

  return {
    rows,
    totalCount,
    page: safePage,
    pageSize,
    totalPages,
  };
}

/**
 * Fetch recent movements for a single product (for detail inspection).
 */
export async function fetchProductMovements(businessId, productId, limit = 10) {
  assertBusinessId(businessId);
  if (!productId) return [];

  const { data, error } = await supabase
    .from('inventory_movements')
    .select(
      'id, business_id, product_id, product_name_snapshot, movement_type, quantity_delta, quantity_before, quantity_after, reason, client_request_id, created_by, created_at'
    )
    .eq('business_id', businessId)
    .eq('product_id', productId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw new Error(getUserErrorMessage(error, 'Failed to load product movements.'));

  return (data ?? []).map((row) => ({
    ...row,
    quantity_delta: roundQuantity(row.quantity_delta),
    quantity_before: roundQuantity(row.quantity_before),
    quantity_after: roundQuantity(row.quantity_after),
  }));
}

/**
 * Fetch all products (including archived) for movement history product filter & SKU search.
 */
export async function fetchAllProductsForFilter(businessId) {
  assertBusinessId(businessId);
  const { data, error } = await supabase
    .from('products')
    .select('id, business_id, name, sku, stock_unit, archived_at')
    .eq('business_id', businessId)
    .order('name', { ascending: true });

  if (error) throw new Error(getUserErrorMessage(error, 'Failed to load products filter.'));
  return data ?? [];
}

/**
 * Get currently authenticated user metadata for attribution display.
 */
export async function getCurrentUser() {
  const { data, error } = await supabase.auth.getUser();
  if (error) return null;
  return data?.user ?? null;
}
