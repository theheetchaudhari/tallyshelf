/**
 * Pure, Node-testable dashboard analytics aggregation helpers.
 * Reuses inventoryMetrics and invoiceCalculations as the single source of truth.
 */

import {
  calculateInventorySummary,
  computeProductValuation,
  getStockStatus,
  roundQuantity,
} from './inventoryMetrics.js';
import {
  computeInvoiceDashboardMetrics,
  computeMonthlySalesSummary,
  roundMoney,
} from './invoiceCalculations.js';

function normalizeInventoryItem(item = {}) {
  const quantity = roundQuantity(item.quantity ?? 0);
  const lowStockThreshold = roundQuantity(item.low_stock_threshold ?? 0);
  const stockUnit = String(item.stock_unit || 'pcs').trim() || 'pcs';
  const stockStatus = item.stockStatus ?? getStockStatus(quantity, lowStockThreshold);

  const hasPrecomputedValuation =
    'stockPurchaseValue' in item ||
    'potentialSalesValue' in item ||
    'potentialGrossMargin' in item;

  if (hasPrecomputedValuation) {
    return {
      ...item,
      stock_unit: stockUnit,
      quantity,
      low_stock_threshold: lowStockThreshold,
      stockStatus,
    };
  }

  const valuation = computeProductValuation(
    quantity,
    item.purchase_price,
    item.price
  );

  return {
    ...item,
    stock_unit: stockUnit,
    quantity,
    low_stock_threshold: lowStockThreshold,
    price: valuation.sellingPrice,
    purchase_price: valuation.purchasePrice,
    stockPurchaseValue: valuation.stockPurchaseValue,
    potentialSalesValue: valuation.potentialSalesValue,
    potentialGrossMargin: valuation.potentialGrossMargin,
    hasCompletePricing: valuation.hasCompletePricing,
    stockStatus,
  };
}

function getStockUrgencyRatio(item) {
  const qty = roundQuantity(item.quantity ?? 0);
  const threshold = roundQuantity(item.low_stock_threshold ?? 0);
  return qty / Math.max(threshold, 1);
}

function compareLowStockItems(a, b) {
  const aIsOut = a.stockStatus?.key === 'out_of_stock';
  const bIsOut = b.stockStatus?.key === 'out_of_stock';
  if (aIsOut !== bIsOut) {
    return aIsOut ? -1 : 1;
  }

  const ratioDiff = getStockUrgencyRatio(a) - getStockUrgencyRatio(b);
  if (Math.abs(ratioDiff) > 1e-9) {
    return ratioDiff;
  }

  return String(a.name || '').localeCompare(String(b.name || ''));
}

function compareOutstandingInvoices(a, b) {
  const aDue = a.due_date ? String(a.due_date).slice(0, 10) : '';
  const bDue = b.due_date ? String(b.due_date).slice(0, 10) : '';

  if (aDue && bDue && aDue !== bDue) {
    return aDue.localeCompare(bDue);
  }
  if (aDue && !bDue) return -1;
  if (!aDue && bDue) return 1;

  const aInvDate = a.invoice_date ? String(a.invoice_date).slice(0, 10) : '';
  const bInvDate = b.invoice_date ? String(b.invoice_date).slice(0, 10) : '';
  if (aInvDate !== bInvDate) {
    return bInvDate.localeCompare(aInvDate);
  }

  return String(b.created_at || '').localeCompare(String(a.created_at || ''));
}

function compareRecentInvoices(a, b) {
  const aInvDate = a.invoice_date ? String(a.invoice_date).slice(0, 10) : '';
  const bInvDate = b.invoice_date ? String(b.invoice_date).slice(0, 10) : '';
  if (aInvDate !== bInvDate) {
    return bInvDate.localeCompare(aInvDate);
  }

  return String(b.created_at || '').localeCompare(String(a.created_at || ''));
}

/**
 * Compute monthly issued sales vs collections summary for dashboard breakdown.
 */
export function computeDashboardMonthlySummary(invoices = [], locale = 'en-IN') {
  const safeInvoices = Array.isArray(invoices) ? invoices : [];
  return computeMonthlySalesSummary(safeInvoices, locale);
}

/**
 * Aggregate inventory, invoice, payment, and customer analytics for the workspace dashboard.
 */
export function computeDashboardAnalytics({
  inventoryItems = [],
  invoices = [],
  customersCount = 0,
  locale = 'en-IN',
} = {}) {
  const normalizedItems = (Array.isArray(inventoryItems) ? inventoryItems : []).map(
    normalizeInventoryItem
  );
  const safeInvoices = Array.isArray(invoices) ? invoices : [];
  const safeCustomersCount =
    Number.isFinite(Number(customersCount)) && Number(customersCount) >= 0
      ? Number(customersCount)
      : 0;

  const inventorySummary = calculateInventorySummary(normalizedItems);

  const lowStockProducts = normalizedItems
    .filter(
      (item) =>
        item.stockStatus?.key === 'out_of_stock' ||
        item.stockStatus?.key === 'low_stock'
    )
    .sort(compareLowStockItems);

  const invoiceMetrics = computeInvoiceDashboardMetrics(safeInvoices);

  const totalSales = roundMoney(invoiceMetrics.totalSales);
  const amountReceived = roundMoney(invoiceMetrics.amountReceived);
  const outstandingAmount = roundMoney(invoiceMetrics.outstandingAmount);

  const collectionRatePercent =
    totalSales > 0
      ? Math.min(100, Math.round((amountReceived / totalSales) * 1000) / 10)
      : 0;

  const outstandingInvoices = safeInvoices
    .filter(
      (inv) =>
        inv &&
        inv.status === 'issued' &&
        roundMoney(inv.outstanding_amount) > 0
    )
    .sort(compareOutstandingInvoices);

  const recentInvoices = [...safeInvoices]
    .sort(compareRecentInvoices)
    .slice(0, 6);

  const monthlySummary = computeDashboardMonthlySummary(safeInvoices, locale);

  return {
    // Inventory metrics
    totalActiveProducts: inventorySummary.totalProducts,
    inStockCount: inventorySummary.inStockCount,
    lowStockCount: inventorySummary.lowStockCount,
    outOfStockCount: inventorySummary.outOfStockCount,
    lowStockAlertsCount:
      inventorySummary.lowStockCount + inventorySummary.outOfStockCount,
    stockPurchaseValue: inventorySummary.stockPurchaseValue,
    potentialSalesValue: inventorySummary.potentialSalesValue,
    potentialGrossMargin: inventorySummary.potentialGrossMargin,
    valuedItemsCount: inventorySummary.purchaseValuedCount,
    purchaseValuedCount: inventorySummary.purchaseValuedCount,
    salesValuedCount: inventorySummary.salesValuedCount,
    marginValuedCount: inventorySummary.marginValuedCount,
    missingPurchasePriceCount: inventorySummary.missingPurchasePriceCount,
    missingSellingPriceCount: inventorySummary.missingSellingPriceCount,
    incompletePricingCount: inventorySummary.incompletePricingCount,
    unitTotals: inventorySummary.unitBreakdown,
    lowStockProducts,

    // Invoice & payment metrics (issued invoices only for totals)
    totalInvoices: invoiceMetrics.totalInvoices,
    issuedCount: invoiceMetrics.issuedCount,
    draftCount: invoiceMetrics.draftCount,
    cancelledCount: invoiceMetrics.cancelledCount,
    totalSales,
    amountReceived,
    outstandingAmount,
    unpaidCount: invoiceMetrics.unpaidCount,
    partialCount: invoiceMetrics.partialCount,
    paidCount: invoiceMetrics.paidCount,
    collectionRatePercent,
    outstandingInvoices,
    recentInvoices,
    monthlySummary,

    // Customer metrics
    customersCount: safeCustomersCount,
  };
}
