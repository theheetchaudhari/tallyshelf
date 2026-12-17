import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MOVEMENTS_PAGE_SIZE,
  toThousandths,
  roundQuantity,
  addQuantities,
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
} from '../src/utils/inventoryMetrics.js';
import {
  validateImageFile,
  MAX_IMAGE_FILE_SIZE_BYTES,
} from '../src/utils/imageCompression.js';

describe('numeric(12,3) fractional math & formatting', () => {
  it('avoids IEEE-754 float drift on 3-decimal quantities', () => {
    assert.equal(addQuantities(0.1, 0.2), 0.3);
    assert.equal(addQuantities(10.125, 2.375), 12.5);
    assert.equal(addQuantities(1.5, -1.5), 0);
    assert.equal(addQuantities(5.003, -0.002), 5.001);
    assert.equal(toThousandths(1.005), 1005);
    assert.equal(roundQuantity(12.3456), 12.346);
  });

  it('formats quantities up to 3 decimal places without trailing zeros', () => {
    assert.equal(formatQuantity(10, 'pcs', 'en-IN'), '10 pcs');
    assert.equal(formatQuantity(12.5, 'kg', 'en-IN'), '12.5 kg');
    assert.equal(formatQuantity(0.125, 'L', 'en-IN'), '0.125 L');
    assert.equal(formatQuantity(null, 'pcs'), '—');
  });

  it('never formats null/empty prices as zero', () => {
    assert.equal(formatINR(null), null);
    assert.equal(formatINR(undefined), null);
    assert.equal(formatINR(''), null);
    assert.equal(formatCurrency(NaN, 'USD', 'en-US'), null);
    assert.ok(formatINR(0).includes('0.00'));
    assert.ok(formatCurrency(1234.5, 'USD', 'en-US').includes('1,234.50'));
  });
});

describe('null cost handling & product valuation', () => {
  it('preserves null for empty prices and never coerces to 0', () => {
    assert.equal(parseNullablePrice(''), null);
    assert.equal(parseNullablePrice(null), null);
    assert.equal(parseNullablePrice(undefined), null);
    assert.equal(parseNullablePrice(-5), null);
    assert.equal(parseNullablePrice(0), 0);
    assert.equal(parseNullablePrice('149.95'), 149.95);
  });

  it('computes null valuation/margin when purchase_price or price is missing', () => {
    const missingCost = computeProductValuation(10, null, 200);
    assert.equal(missingCost.purchasePrice, null);
    assert.equal(missingCost.stockPurchaseValue, null);
    assert.equal(missingCost.potentialSalesValue, 2000);
    assert.equal(missingCost.potentialGrossMargin, null);
    assert.equal(missingCost.hasCompletePricing, false);

    const missingSell = computeProductValuation(10, 120, null);
    assert.equal(missingSell.stockPurchaseValue, 1200);
    assert.equal(missingSell.potentialSalesValue, null);
    assert.equal(missingSell.potentialGrossMargin, null);
    assert.equal(missingSell.hasCompletePricing, false);
  });

  it('computes exact valuation on fractional numeric(12,3) quantities', () => {
    const val = computeProductValuation(2.5, 100, 150.4);
    assert.equal(val.stockPurchaseValue, 250);
    assert.equal(val.potentialSalesValue, 376);
    assert.equal(val.potentialGrossMargin, 126);
    assert.equal(val.hasCompletePricing, true);

    const small = computeProductValuation(0.1, 0.2, 0.5);
    assert.equal(small.stockPurchaseValue, 0.02);
    assert.equal(small.potentialSalesValue, 0.05);
    assert.equal(small.potentialGrossMargin, 0.03);
  });
});

describe('stock status classification', () => {
  it('classifies out_of_stock, low_stock, and in_stock accurately including decimals', () => {
    assert.equal(getStockStatus(0, 5).key, 'out_of_stock');
    assert.equal(getStockStatus(-1, 5).key, 'out_of_stock');
    assert.equal(getStockStatus(0.5, 0.5).key, 'low_stock');
    assert.equal(getStockStatus(5, 5).key, 'low_stock');
    assert.equal(getStockStatus(5.001, 5).key, 'in_stock');
    assert.equal(getStockStatus(0.5, 0).key, 'in_stock');
  });
});

describe('unit-grouping & inventory summary aggregation', () => {
  it('groups quantities strictly by stock_unit and never sums across different units', () => {
    const items = [
      { stock_unit: 'kg', quantity: 12.25 },
      { stock_unit: 'kg', quantity: 2.75 },
      { stock_unit: 'pcs', quantity: 50 },
      { stock_unit: 'Box', quantity: 4 },
    ];
    const grouped = groupStockByUnit(items);
    assert.deepEqual(grouped, [
      { unit: 'Box', totalQuantity: 4, productCount: 1 },
      { unit: 'kg', totalQuantity: 15, productCount: 2 },
      { unit: 'pcs', totalQuantity: 50, productCount: 1 },
    ]);
  });

  it('excludes incomplete items from Potential Gross Margin instead of inflating margin', () => {
    const priced = {
      stock_unit: 'pcs',
      quantity: 10,
      low_stock_threshold: 2,
      stockStatus: getStockStatus(10, 2),
      ...computeProductValuation(10, 50, 80), // cost 500, sales 800, margin 300
    };
    const missingCost = {
      stock_unit: 'kg',
      quantity: 5,
      low_stock_threshold: 10,
      stockStatus: getStockStatus(5, 10),
      ...computeProductValuation(5, null, 200), // cost null, sales 1000, margin null
    };
    const zeroQtyOut = {
      stock_unit: 'pcs',
      quantity: 0,
      low_stock_threshold: 5,
      stockStatus: getStockStatus(0, 5),
      ...computeProductValuation(0, 40, null), // cost 0, sales null, margin null
    };

    const summary = calculateInventorySummary([priced, missingCost, zeroQtyOut]);
    assert.equal(summary.totalProducts, 3);
    assert.equal(summary.inStockCount, 1);
    assert.equal(summary.lowStockCount, 1);
    assert.equal(summary.outOfStockCount, 1);
    assert.equal(summary.stockPurchaseValue, 500);
    assert.equal(summary.missingPurchasePriceCount, 1);
    assert.equal(summary.potentialSalesValue, 1800);
    assert.equal(summary.missingSellingPriceCount, 1);
    assert.equal(summary.potentialGrossMargin, 300);
    assert.equal(summary.marginValuedCount, 1);
    assert.equal(summary.incompletePricingCount, 2);
    assert.equal(summary.unitBreakdown.length, 2);
  });

  it('uses page size 20 for stock movement pagination', () => {
    assert.equal(MOVEMENTS_PAGE_SIZE, 20);
  });
});

describe('input validation helpers', () => {
  it('validates nullable prices without coercing empty to 0', () => {
    assert.deepEqual(validateNullablePrice(''), { valid: true, value: null, error: null });
    assert.deepEqual(validateNullablePrice('0'), { valid: true, value: 0, error: null });
    assert.deepEqual(validateNullablePrice('99.5'), { valid: true, value: 99.5, error: null });
    assert.equal(validateNullablePrice('-10').valid, false);
    assert.equal(validateNullablePrice('10.123').valid, false);
  });

  it('validates Stock-In quantities up to 3 decimals and rejects <= 0', () => {
    assert.deepEqual(validateStockInQuantity('25'), { valid: true, value: 25, error: null });
    assert.deepEqual(validateStockInQuantity('12.375'), {
      valid: true,
      value: 12.375,
      error: null,
    });
    assert.equal(validateStockInQuantity('0').valid, false);
    assert.equal(validateStockInQuantity('-5').valid, false);
    assert.equal(validateStockInQuantity('1.2345').valid, false);
    assert.equal(validateStockInQuantity('').valid, false);
  });

  it('validates Stock Adjustment deltas and blocks negative resulting stock', () => {
    const pos = validateAdjustmentDelta('+2.5', 10, 'kg');
    assert.equal(pos.valid, true);
    assert.equal(pos.value, 2.5);
    assert.equal(pos.resultingStock, 12.5);

    const negValid = validateAdjustmentDelta('-1.25', 1.5, 'kg');
    assert.equal(negValid.valid, true);
    assert.equal(negValid.resultingStock, 0.25);

    const zeroExact = validateAdjustmentDelta('-0.5', 0.5, 'kg');
    assert.equal(zeroExact.valid, true);
    assert.equal(zeroExact.resultingStock, 0);

    const negBlocked = validateAdjustmentDelta('-5.001', 5, 'kg');
    assert.equal(negBlocked.valid, false);
    assert.match(negBlocked.error, /Insufficient stock/i);

    assert.equal(validateAdjustmentDelta('0', 10, 'pcs').valid, false);
    assert.equal(validateAdjustmentDelta('1.2345', 10, 'pcs').valid, false);
  });

  it('validates low-stock threshold >= 0 up to 3 decimals', () => {
    assert.deepEqual(validateLowStockThreshold('0'), { valid: true, value: 0, error: null });
    assert.deepEqual(validateLowStockThreshold('4.25'), {
      valid: true,
      value: 4.25,
      error: null,
    });
    assert.equal(validateLowStockThreshold('-1').valid, false);
    assert.equal(validateLowStockThreshold('1.1234').valid, false);
  });

  it('validates product image MIME types and 5 MB max size', () => {
    assert.equal(validateImageFile({ type: 'image/webp', size: 1024 }).valid, true);
    assert.equal(validateImageFile({ type: 'image/jpeg', size: MAX_IMAGE_FILE_SIZE_BYTES }).valid, true);
    assert.equal(validateImageFile({ type: 'image/png', size: 500 }).valid, true);
    assert.equal(validateImageFile({ type: 'image/gif', size: 500 }).valid, false);
    assert.equal(
      validateImageFile({ type: 'image/jpeg', size: MAX_IMAGE_FILE_SIZE_BYTES + 1 }).valid,
      false
    );
  });
});
