/**
 * Pure invoice calculation, validation, formatting, and aggregation helpers.
 * Safe for both browser React components and Node.js unit tests.
 */

export const PAYMENT_METHODS = ['Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Other'];

export const FONT_FAMILY_OPTIONS = [
  { value: 'manrope', label: 'Manrope (Modern Sans)', css: "'Manrope', sans-serif" },
  { value: 'space_grotesk', label: 'Space Grotesk (Geometric)', css: "'Space Grotesk', sans-serif" },
  { value: 'classic_serif', label: 'Classic Serif (Editorial)', css: "Georgia, 'Times New Roman', serif" },
  { value: 'system_sans', label: 'System Sans (Clean Neutral)', css: "system-ui, -apple-system, 'Segoe UI', sans-serif" },
];

export const POSITION_OPTIONS = [
  { value: 'left', label: 'Left' },
  { value: 'center', label: 'Center' },
  { value: 'right', label: 'Right' },
];

export const WATERMARK_POSITIONS = [
  { value: 'center', label: 'Center' },
  { value: 'diagonal', label: 'Center Diagonal (-30°)' },
  { value: 'top_right', label: 'Top Right' },
  { value: 'bottom_right', label: 'Bottom Right' },
  { value: 'top_left', label: 'Top Left' },
  { value: 'bottom_left', label: 'Bottom Left' },
];

export const TEMPLATE_PRESETS = [
  {
    key: 'classic_corporate',
    name: 'Classic Corporate',
    description: 'Deep warehouse navy header band, structured table grid, and executive footer.',
    defaults: {
      primary_color: '#002848',
      accent_color: '#009898',
      text_color: '#111827',
      muted_color: '#64748B',
      surface_color: '#F8FAFC',
      header_text: 'COMMERCIAL SALE INVOICE',
    },
  },
  {
    key: 'modern_minimal',
    name: 'Modern Minimal',
    description: 'Airy Swiss layout with crisp rules, teal accent bar, and clean spacing.',
    defaults: {
      primary_color: '#002848',
      accent_color: '#00A0A0',
      text_color: '#111827',
      muted_color: '#64748B',
      surface_color: '#F8FAFC',
      header_text: 'BILL OF SALE',
    },
  },
  {
    key: 'bold_ledger',
    name: 'Bold Ledger',
    description: 'High-contrast wholesale ledger format built for bulk item invoices.',
    defaults: {
      primary_color: '#002848',
      accent_color: '#F88800',
      text_color: '#111827',
      muted_color: '#4B5563',
      surface_color: '#F1F5F9',
      header_text: 'WHOLESALE SUPPLY MEMO',
    },
  },
];

export const INVOICE_STATUS_META = {
  draft: {
    label: 'Draft',
    badgeClass: 'bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1]',
    dotClass: 'bg-[#64748B]',
  },
  issued: {
    label: 'Issued',
    badgeClass: 'bg-[#E6F7F7] text-[#007A7A] border border-[#99E2E2]',
    dotClass: 'bg-[#009898]',
  },
  cancelled: {
    label: 'Cancelled',
    badgeClass: 'bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]',
    dotClass: 'bg-[#DC2626]',
  },
};

export const PAYMENT_STATUS_META = {
  unpaid: {
    label: 'Unpaid',
    badgeClass: 'bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]',
    dotClass: 'bg-[#DC2626]',
  },
  partial: {
    label: 'Partially Paid',
    badgeClass: 'bg-[#FFF4E5] text-[#C26700] border border-[#FED7AA]',
    dotClass: 'bg-[#F88800]',
  },
  paid: {
    label: 'Paid',
    badgeClass: 'bg-[#DCFCE7] text-[#16A34A] border border-[#BBF7D0]',
    dotClass: 'bg-[#16A34A]',
  },
};

export function roundMoney(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export function roundQuantity(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 1000) / 1000;
}

export function parseQuantity(value) {
  if (value === null || value === undefined || value === '') return 0;
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return roundQuantity(num);
}

export function isValidQuantityInput(value) {
  if (value === null || value === undefined || String(value).trim() === '') return false;
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0 || num > 999999999.999) return false;
  return Math.abs(num - roundQuantity(num)) <= 1e-6;
}

export function formatMoney(
  value,
  currencyCode = 'INR',
  locale = 'en-IN',
  fallback = '—'
) {
  if (value === null || value === undefined || value === '') return fallback;
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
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
    return `${safeCode} ${num.toFixed(2)}`;
  }
}

export function formatINR(value, fallback = '₹0.00') {
  return formatMoney(value, 'INR', 'en-IN', fallback);
}

export function formatQty(quantity, unit = '') {
  if (quantity === null || quantity === undefined || quantity === '') return '—';
  const num = Number(quantity);
  if (!Number.isFinite(num)) return '—';
  const formatted = Number.isInteger(num)
    ? String(num)
    : roundQuantity(num).toFixed(3).replace(/\.?0+$/, '');
  return unit ? `${formatted} ${unit}` : formatted;
}

export function formatDateIN(dateStr, locale = 'en-IN') {
  if (!dateStr) return '—';
  const normalized = String(dateStr).length === 10 ? `${dateStr}T00:00:00` : dateStr;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(locale || 'en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTimeIN(isoStr, locale = 'en-IN') {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(locale || 'en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getTodayISODate() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getFinancialYear(dateStr, fyType = 'apr_mar') {
  const d = dateStr ? new Date(`${String(dateStr).slice(0, 10)}T00:00:00`) : new Date();
  const safeDate = Number.isNaN(d.getTime()) ? new Date() : d;
  const year = safeDate.getFullYear();
  if (fyType === 'jan_dec') {
    return String(year);
  }
  const month = safeDate.getMonth() + 1;
  const startYear = month >= 4 ? year : year - 1;
  const startShort = String(startYear % 100).padStart(2, '0');
  const endShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startShort}-${endShort}`;
}

export function getIndianFinancialYear(dateStr) {
  return getFinancialYear(dateStr, 'apr_mar');
}

export function calculateLineTotals({
  unitPrice = 0,
  quantity = 1,
  discountType = 'none',
  discountValue = 0,
}) {
  const qty = Math.max(0, roundQuantity(quantity));
  const price = Math.max(0, roundMoney(unitPrice));
  const lineGross = roundMoney(price * qty);

  let discountAmount = 0;
  const cleanVal = Math.max(0, roundMoney(discountValue));
  if (discountType === 'percent') {
    const pct = Math.min(100, cleanVal);
    discountAmount = roundMoney((lineGross * pct) / 100);
  } else if (discountType === 'fixed') {
    discountAmount = Math.min(lineGross, cleanVal);
  }

  const lineTotal = Math.max(0, roundMoney(lineGross - discountAmount));
  return {
    quantity: qty,
    unitPrice: price,
    lineGross,
    discountAmount,
    lineTotal,
  };
}

export function calculateInvoiceTotals({
  items = [],
  overallDiscountType = 'none',
  overallDiscountValue = 0,
  taxEnabled = false,
  taxRate = 0,
}) {
  let grossAmount = 0;
  let itemDiscountTotal = 0;
  let subtotal = 0;

  for (const item of items) {
    const calc = calculateLineTotals({
      unitPrice: item.unit_price ?? item.unitPrice ?? 0,
      quantity: item.quantity ?? 0,
      discountType: item.discount_type ?? item.discountType ?? 'none',
      discountValue: item.discount_value ?? item.discountValue ?? 0,
    });
    grossAmount = roundMoney(grossAmount + calc.lineGross);
    itemDiscountTotal = roundMoney(itemDiscountTotal + calc.discountAmount);
    subtotal = roundMoney(subtotal + calc.lineTotal);
  }

  let overallDiscountAmount = 0;
  const cleanOverallVal = Math.max(0, roundMoney(overallDiscountValue));
  if (overallDiscountType === 'percent') {
    const pct = Math.min(100, cleanOverallVal);
    overallDiscountAmount = roundMoney((subtotal * pct) / 100);
  } else if (overallDiscountType === 'fixed') {
    overallDiscountAmount = Math.min(subtotal, cleanOverallVal);
  }

  const taxableAmount = Math.max(0, roundMoney(subtotal - overallDiscountAmount));
  const effectiveTaxRate =
    taxEnabled === true ? Math.min(100, Math.max(0, roundMoney(taxRate))) : 0;
  const taxAmount =
    effectiveTaxRate > 0 ? roundMoney((taxableAmount * effectiveTaxRate) / 100) : 0;
  const totalAmount = Math.max(0, roundMoney(taxableAmount + taxAmount));

  return {
    grossAmount,
    itemDiscountTotal,
    subtotal,
    overallDiscountAmount,
    taxableAmount,
    taxRate: effectiveTaxRate,
    taxAmount,
    totalAmount,
  };
}

export function computeStockShortfalls(lines = [], productMap = new Map()) {
  const requestedByProduct = new Map();
  for (const line of lines) {
    const qty = parseQuantity(line.parsedQty ?? line.quantity);
    if (!line.product_id || qty <= 0) continue;
    requestedByProduct.set(
      line.product_id,
      roundQuantity((requestedByProduct.get(line.product_id) || 0) + qty)
    );
  }

  const warnings = [];
  for (const [prodId, reqQty] of requestedByProduct.entries()) {
    const prod = productMap.get(prodId);
    if (!prod) continue;
    const available = roundQuantity(prod.available_quantity ?? 0);
    if (reqQty > available) {
      warnings.push({
        productId: prodId,
        name: prod.name,
        requested: reqQty,
        available,
        unit: prod.stock_unit || 'pcs',
      });
    }
  }
  return warnings;
}

export function validateInvoiceDraftInput({
  businessId,
  invoiceDate,
  dueDate,
  isWalkIn,
  customerName,
  lines = [],
  overallDiscountType = 'none',
  overallDiscountValue = 0,
  taxEnabled = false,
  taxRate = 0,
}) {
  if (!businessId) return 'No active business workspace selected.';
  if (!invoiceDate) return 'Please select an invoice date.';
  if (dueDate && dueDate < invoiceDate) {
    return 'Due date cannot be earlier than invoice date.';
  }
  if (!isWalkIn && !String(customerName || '').trim()) {
    return 'Enter customer name or mark this sale as a Walk-in Customer.';
  }
  if (!Array.isArray(lines) || lines.length === 0) {
    return 'Add at least one product line.';
  }

  for (let i = 0; i < lines.length; i += 1) {
    const l = lines[i];
    if (!l.product_id) return `Select a product for line #${i + 1}.`;
    if (!isValidQuantityInput(l.quantity)) {
      return `Quantity for "${l.product_name_snapshot || `Line #${i + 1}`}" must be greater than 0 (up to 3 decimal places).`;
    }
    const rawPrice = l.unit_price;
    if (rawPrice === null || rawPrice === undefined || String(rawPrice).trim() === '') {
      return `Enter a unit price for "${l.product_name_snapshot || `Line #${i + 1}`}".`;
    }
    const priceNum = Number(rawPrice);
    if (!Number.isFinite(priceNum) || priceNum < 0) {
      return `Enter a valid unit price for "${l.product_name_snapshot || `Line #${i + 1}`}".`;
    }
    const discType = l.discount_type || 'none';
    const lineDiscNum = Number(l.discount_value || 0);
    if (discType !== 'none' && (!Number.isFinite(lineDiscNum) || lineDiscNum < 0)) {
      return `Discount value cannot be negative on line #${i + 1}.`;
    }
    if (discType === 'percent' && lineDiscNum > 100) {
      return `Discount percentage cannot exceed 100% on line #${i + 1}.`;
    }
  }

  const overallDiscNum = Number(overallDiscountValue || 0);
  if (overallDiscountType !== 'none' && (!Number.isFinite(overallDiscNum) || overallDiscNum < 0)) {
    return 'Overall discount value cannot be negative.';
  }
  if (overallDiscountType === 'percent' && overallDiscNum > 100) {
    return 'Overall discount percentage cannot exceed 100%.';
  }

  if (taxEnabled === true) {
    const taxNum = Number(taxRate);
    if (!Number.isFinite(taxNum) || taxNum < 0 || taxNum > 100) {
      return 'Tax rate must be between 0% and 100%.';
    }
  }

  return null;
}

export function computeInvoiceDashboardMetrics(invoices = []) {
  let issuedCount = 0;
  let draftCount = 0;
  let cancelledCount = 0;
  let totalSales = 0;
  let amountReceived = 0;
  let outstandingAmount = 0;
  let unpaidCount = 0;
  let partialCount = 0;
  let paidCount = 0;

  for (const inv of invoices) {
    if (inv.status === 'draft') {
      draftCount += 1;
      continue;
    }
    if (inv.status === 'cancelled') {
      cancelledCount += 1;
      continue;
    }
    if (inv.status === 'issued') {
      issuedCount += 1;
      totalSales = roundMoney(totalSales + Number(inv.total_amount || 0));
      amountReceived = roundMoney(amountReceived + Number(inv.amount_received || 0));
      outstandingAmount = roundMoney(outstandingAmount + Number(inv.outstanding_amount || 0));
      if (inv.payment_status === 'paid') paidCount += 1;
      else if (inv.payment_status === 'partial') partialCount += 1;
      else unpaidCount += 1;
    }
  }

  return {
    totalInvoices: invoices.length,
    issuedCount,
    draftCount,
    cancelledCount,
    totalSales,
    amountReceived,
    outstandingAmount,
    unpaidCount,
    partialCount,
    paidCount,
  };
}

export function computeMonthlySalesSummary(invoices = [], locale = 'en-IN') {
  const buckets = new Map();

  for (const inv of invoices) {
    if (inv.status !== 'issued' || !inv.invoice_date) continue;
    const monthKey = String(inv.invoice_date).slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(monthKey)) continue;

    if (!buckets.has(monthKey)) {
      const [y, m] = monthKey.split('-').map(Number);
      const labelDate = new Date(y, m - 1, 1);
      buckets.set(monthKey, {
        monthKey,
        monthLabel: labelDate.toLocaleDateString(locale || 'en-IN', {
          month: 'short',
          year: 'numeric',
        }),
        invoiceCount: 0,
        totalSales: 0,
        amountReceived: 0,
        outstandingAmount: 0,
      });
    }

    const row = buckets.get(monthKey);
    row.invoiceCount += 1;
    row.totalSales = roundMoney(row.totalSales + Number(inv.total_amount || 0));
    row.amountReceived = roundMoney(row.amountReceived + Number(inv.amount_received || 0));
    row.outstandingAmount = roundMoney(
      row.outstandingAmount + Number(inv.outstanding_amount || 0)
    );
  }

  return Array.from(buckets.values()).sort((a, b) => b.monthKey.localeCompare(a.monthKey));
}

export function formatBusinessAddress(biz) {
  if (!biz) return '';
  const line1 = [biz.address_line1, biz.address_line2].filter(Boolean).join(', ');
  const postal = biz.postal_code || biz.pincode;
  const line2 = [biz.city, biz.state, postal, biz.country].filter(Boolean).join(', ');
  return [line1, line2].filter(Boolean).join(' • ');
}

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
