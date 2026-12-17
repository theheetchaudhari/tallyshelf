/**
 * Pure inventory status, valuation, fractional numeric(12,3) math,
 * formatting, and input validation helpers.
 *
 * Valuation note:
 * Stock Purchase Value and Potential Gross Margin are calculated using each
 * product's current configured purchase_price and selling price (products.price)
 * per selected stock unit. This is a current-cost snapshot, NOT FIFO or
 * weighted-average costing, and gross margin is an estimate before expenses and taxes.
 */

export const MOVEMENTS_PAGE_SIZE = 20;

export const MAX_QUANTITY = 999999999.999;

export const STOCK_UNIT_OPTIONS = [
  { label: 'Pieces (pcs)', value: 'pcs' },
  { label: 'Box', value: 'Box' },
  { label: 'Bottle', value: 'Bottle' },
  { label: 'Carton', value: 'Carton' },
  { label: 'Packet', value: 'Packet' },
  { label: 'Dozen', value: 'Dozen' },
  { label: 'Kilogram (kg)', value: 'kg' },
  { label: 'Gram (g)', value: 'g' },
  { label: 'Litre (L)', value: 'L' },
  { label: 'Metre (m)', value: 'm' },
];

export const CUSTOM_UNIT_VALUE = '__custom__';

const DECIMAL_3DP_UNSIGNED = /^\d+(?:\.\d{1,3})?$/;
const DECIMAL_3DP_SIGNED = /^[+-]?\d+(?:\.\d{1,3})?$/;

/**
 * Convert a numeric(12,3)-compatible number into exact integer thousandths
 * so addition/subtraction never accumulates IEEE-754 floating-point drift.
 */
export function toThousandths(value) {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return 0;
  const rounded = Math.round(Number(num.toFixed(3)) * 1000);
  return rounded === 0 ? 0 : rounded;
}

/**
 * Round a numeric value cleanly to at most 3 decimal places.
 */
export function roundQuantity(value) {
  return toThousandths(value) / 1000;
}

/**
 * Add two numeric(12,3) quantities accurately using integer thousandths.
 */
export function addQuantities(a, b) {
  const sum = toThousandths(a) + toThousandths(b);
  return sum === 0 ? 0 : sum / 1000;
}

/**
 * Format a numeric value in the active workspace currency & locale.
 * Returns null if the value is null, undefined, empty, or non-finite so
 * missing prices are never silently formatted as 0.00.
 */
export function formatCurrency(value, currencyCode = 'INR', locale = 'en-IN') {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  const safeCode = currencyCode || 'INR';
  const safeLocale = locale || 'en-IN';
  try {
    return new Intl.NumberFormat(safeLocale, {
      style: 'currency',
      currency: safeCode,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(num);
  } catch {
    const absFormatted = Math.abs(num).toFixed(2);
    return num < 0 ? `-${safeCode} ${absFormatted}` : `${safeCode} ${absFormatted}`;
  }
}

/**
 * Format a numeric value as INR (convenience wrapper over formatCurrency).
 */
export function formatINR(value) {
  return formatCurrency(value, 'INR', 'en-IN');
}

/**
 * Format a numeric(12,3) stock quantity cleanly (up to 3 decimals, no trailing zeros).
 */
export function formatQuantity(value, unit = '', locale = 'en-IN') {
  if (value === null || value === undefined || value === '') return '—';
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  const clean = roundQuantity(num);
  let formatted;
  try {
    formatted = clean.toLocaleString(locale || 'en-IN', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 3,
    });
  } catch {
    formatted = String(clean);
  }
  return unit ? `${formatted} ${unit}` : formatted;
}

/**
 * Normalize a nullable numeric price field. Returns null if unconfigured or invalid.
 */
export function parseNullablePrice(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? Math.round(num * 100) / 100 : null;
}

/**
 * Validate an optional non-negative price input string/number.
 * Empty values normalize to null (never 0).
 */
export function validateNullablePrice(input, label = 'Price') {
  if (input === null || input === undefined || String(input).trim() === '') {
    return { valid: true, value: null, error: null };
  }
  const trimmed = String(input).trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) {
    return {
      valid: false,
      value: null,
      error: `${label} must be a non-negative number with up to 2 decimal places.`,
    };
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0) {
    return {
      valid: false,
      value: null,
      error: `${label} must be 0 or greater.`,
    };
  }
  return { valid: true, value: Math.round(num * 100) / 100, error: null };
}

/**
 * Validate a positive Stock-In quantity (numeric(12,3), > 0, up to 3 decimal places).
 */
export function validateStockInQuantity(input) {
  const trimmed = String(input ?? '').trim();
  if (!trimmed) {
    return { valid: false, value: null, error: 'Quantity to add is required.' };
  }
  if (!DECIMAL_3DP_UNSIGNED.test(trimmed)) {
    return {
      valid: false,
      value: null,
      error: 'Enter a positive number with up to 3 decimal places (e.g. 50 or 12.5).',
    };
  }
  const num = roundQuantity(Number(trimmed));
  if (!Number.isFinite(num) || num <= 0) {
    return {
      valid: false,
      value: null,
      error: 'Quantity to add must be greater than 0.',
    };
  }
  if (num > MAX_QUANTITY) {
    return {
      valid: false,
      value: null,
      error: `Quantity cannot exceed ${MAX_QUANTITY.toLocaleString('en-IN')}.`,
    };
  }
  return { valid: true, value: num, error: null };
}

/**
 * Validate a Stock Adjustment delta (numeric(12,3), non-zero + or -, up to 3 decimal places,
 * and prevents resulting stock from dropping below 0).
 */
export function validateAdjustmentDelta(input, currentQuantity = 0, unit = 'units') {
  const trimmed = String(input ?? '').trim();
  if (!trimmed) {
    return {
      valid: false,
      value: null,
      resultingStock: null,
      error: 'Adjustment quantity is required.',
    };
  }
  if (!DECIMAL_3DP_SIGNED.test(trimmed)) {
    return {
      valid: false,
      value: null,
      resultingStock: null,
      error: 'Enter a non-zero number with up to 3 decimal places (e.g. 5, -3, or -0.5).',
    };
  }
  const delta = roundQuantity(Number(trimmed));
  if (!Number.isFinite(delta) || delta === 0) {
    return {
      valid: false,
      value: null,
      resultingStock: null,
      error: 'Adjustment quantity cannot be 0.',
    };
  }
  if (Math.abs(delta) > MAX_QUANTITY) {
    return {
      valid: false,
      value: null,
      resultingStock: null,
      error: `Adjustment cannot exceed ±${MAX_QUANTITY.toLocaleString('en-IN')}.`,
    };
  }

  const current = roundQuantity(currentQuantity);
  const resultingStock = addQuantities(current, delta);

  if (resultingStock < 0) {
    return {
      valid: false,
      value: delta,
      resultingStock,
      error: `Insufficient stock: current balance is ${formatQuantity(current, unit)}, cannot adjust by ${delta}.`,
    };
  }

  return { valid: true, value: delta, resultingStock, error: null };
}

/**
 * Validate a low-stock threshold (numeric(12,3), >= 0, up to 3 decimal places).
 */
export function validateLowStockThreshold(input) {
  const trimmed = String(input ?? '').trim();
  if (!trimmed) {
    return { valid: false, value: null, error: 'Threshold is required.' };
  }
  if (!DECIMAL_3DP_UNSIGNED.test(trimmed)) {
    return {
      valid: false,
      value: null,
      error: 'Threshold must be 0 or greater with up to 3 decimal places.',
    };
  }
  const num = roundQuantity(Number(trimmed));
  if (!Number.isFinite(num) || num < 0) {
    return {
      valid: false,
      value: null,
      error: 'Threshold must be 0 or greater.',
    };
  }
  if (num > MAX_QUANTITY) {
    return {
      valid: false,
      value: null,
      error: `Threshold cannot exceed ${MAX_QUANTITY.toLocaleString('en-IN')}.`,
    };
  }
  return { valid: true, value: num, error: null };
}

/**
 * Compute stock status badge metadata from current quantity and configured threshold.
 * - Out of Stock: quantity <= 0
 * - Low Stock: quantity > 0 && quantity <= low_stock_threshold
 * - In Stock: quantity > low_stock_threshold
 */
export function getStockStatus(quantity, lowStockThreshold) {
  const qty = toThousandths(quantity ?? 0);
  const threshold = toThousandths(lowStockThreshold ?? 0);

  if (qty <= 0) {
    return {
      key: 'out_of_stock',
      label: 'Out of Stock',
      badgeClass: 'bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]',
      dotClass: 'bg-[#DC2626]',
    };
  }

  if (qty <= threshold) {
    return {
      key: 'low_stock',
      label: 'Low Stock',
      badgeClass: 'bg-[#FFF4E5] text-[#C26700] border border-[#FED7AA]',
      dotClass: 'bg-[#F88800]',
    };
  }

  return {
    key: 'in_stock',
    label: 'In Stock',
    badgeClass: 'bg-[#DCFCE7] text-[#16A34A] border border-[#BBF7D0]',
    dotClass: 'bg-[#16A34A]',
  };
}

/**
 * Compute per-product valuation fields without treating missing prices as zero.
 * Uses scaled integer math to avoid floating-point drift on fractional numeric(12,3) quantities.
 */
export function computeProductValuation(quantity, purchasePrice, sellingPrice) {
  const qtyThousandths = toThousandths(quantity ?? 0);
  const buy = parseNullablePrice(purchasePrice);
  const sell = parseNullablePrice(sellingPrice);

  const stockPurchaseValue =
    buy !== null ? Math.round((qtyThousandths * Math.round(buy * 100)) / 1000) / 100 : null;
  const potentialSalesValue =
    sell !== null ? Math.round((qtyThousandths * Math.round(sell * 100)) / 1000) / 100 : null;
  const potentialGrossMargin =
    stockPurchaseValue !== null && potentialSalesValue !== null
      ? Math.round((potentialSalesValue - stockPurchaseValue) * 100) / 100
      : null;

  return {
    purchasePrice: buy,
    sellingPrice: sell,
    stockPurchaseValue,
    potentialSalesValue,
    potentialGrossMargin,
    hasCompletePricing: buy !== null && sell !== null,
  };
}

/**
 * Group stock quantities strictly by stock_unit so incompatible units
 * (e.g. pcs + kg + Box) are NEVER summed together.
 */
export function groupStockByUnit(items = []) {
  const map = new Map();

  for (const item of items) {
    const unit = (item.stock_unit || 'pcs').trim() || 'pcs';
    const qty = roundQuantity(item.quantity ?? 0);
    const existing = map.get(unit);
    if (existing) {
      existing.totalQuantity = addQuantities(existing.totalQuantity, qty);
      existing.productCount += 1;
    } else {
      map.set(unit, {
        unit,
        totalQuantity: qty,
        productCount: 1,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => a.unit.localeCompare(b.unit));
}

/**
 * Aggregate dashboard KPIs across inventory items.
 * - Never combines quantities across incompatible units (exposes unitBreakdown instead).
 * - Tracks products with missing purchase or selling prices transparently.
 * - Computes Potential Gross Margin only over products with both prices set
 *   so missing purchase prices never falsely inflate gross margin.
 */
export function calculateInventorySummary(items = []) {
  const totalProducts = items.length;
  let inStockCount = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;

  let stockPurchaseValueCents = 0;
  let purchaseValuedCount = 0;
  let missingPurchasePriceCount = 0;

  let potentialSalesValueCents = 0;
  let salesValuedCount = 0;
  let missingSellingPriceCount = 0;

  let potentialGrossMarginCents = 0;
  let marginValuedCount = 0;
  let incompletePricingCount = 0;

  for (const item of items) {
    const statusKey = item.stockStatus?.key ?? getStockStatus(item.quantity, item.low_stock_threshold).key;
    if (statusKey === 'in_stock') inStockCount += 1;
    else if (statusKey === 'low_stock') lowStockCount += 1;
    else if (statusKey === 'out_of_stock') outOfStockCount += 1;

    if (item.stockPurchaseValue !== null && item.stockPurchaseValue !== undefined) {
      stockPurchaseValueCents += Math.round(item.stockPurchaseValue * 100);
      purchaseValuedCount += 1;
    } else {
      missingPurchasePriceCount += 1;
    }

    if (item.potentialSalesValue !== null && item.potentialSalesValue !== undefined) {
      potentialSalesValueCents += Math.round(item.potentialSalesValue * 100);
      salesValuedCount += 1;
    } else {
      missingSellingPriceCount += 1;
    }

    if (item.potentialGrossMargin !== null && item.potentialGrossMargin !== undefined) {
      potentialGrossMarginCents += Math.round(item.potentialGrossMargin * 100);
      marginValuedCount += 1;
    } else {
      incompletePricingCount += 1;
    }
  }

  return {
    totalProducts,
    inStockCount,
    lowStockCount,
    outOfStockCount,
    unitBreakdown: groupStockByUnit(items),
    stockPurchaseValue: purchaseValuedCount > 0 ? stockPurchaseValueCents / 100 : null,
    purchaseValuedCount,
    missingPurchasePriceCount,
    potentialSalesValue: salesValuedCount > 0 ? potentialSalesValueCents / 100 : null,
    salesValuedCount,
    missingSellingPriceCount,
    potentialGrossMargin: marginValuedCount > 0 ? potentialGrossMarginCents / 100 : null,
    marginValuedCount,
    incompletePricingCount,
  };
}
