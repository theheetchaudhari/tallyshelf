import test from 'node:test';
import assert from 'node:assert/strict';
import {
  roundMoney,
  roundQuantity,
  isValidQuantityInput,
  calculateLineTotals,
  calculateInvoiceTotals,
  computeStockShortfalls,
  validateInvoiceDraftInput,
  computeInvoiceDashboardMetrics,
  computeMonthlySalesSummary,
  getFinancialYear,
  formatBusinessAddress,
  formatMoney,
} from '../src/utils/invoiceCalculations.js';

test('roundMoney and roundQuantity handle floating-point precision cleanly', () => {
  assert.equal(roundMoney(10.005), 10.01);
  assert.equal(roundMoney(19.99 * 3), 59.97);
  assert.equal(roundMoney('not-a-number'), 0);

  assert.equal(roundQuantity(1.2345), 1.235);
  assert.equal(roundQuantity(0.25), 0.25);
  assert.equal(roundQuantity('1.500'), 1.5);
});

test('isValidQuantityInput validates fractional numeric(12,3) quantities', () => {
  assert.equal(isValidQuantityInput('1'), true);
  assert.equal(isValidQuantityInput('1.5'), true);
  assert.equal(isValidQuantityInput('0.250'), true);
  assert.equal(isValidQuantityInput('0.001'), true);

  assert.equal(isValidQuantityInput('0'), false);
  assert.equal(isValidQuantityInput('-2'), false);
  assert.equal(isValidQuantityInput('1.2345'), false);
  assert.equal(isValidQuantityInput(''), false);
  assert.equal(isValidQuantityInput('abc'), false);
});

test('calculateLineTotals computes fractional quantities and line discounts accurately', () => {
  const noDisc = calculateLineTotals({
    unitPrice: 250.5,
    quantity: 1.5,
    discountType: 'none',
    discountValue: 0,
  });
  assert.deepEqual(noDisc, {
    quantity: 1.5,
    unitPrice: 250.5,
    lineGross: 375.75,
    discountAmount: 0,
    lineTotal: 375.75,
  });

  const pctDisc = calculateLineTotals({
    unitPrice: 100,
    quantity: 0.25,
    discountType: 'percent',
    discountValue: 10,
  });
  assert.deepEqual(pctDisc, {
    quantity: 0.25,
    unitPrice: 100,
    lineGross: 25,
    discountAmount: 2.5,
    lineTotal: 22.5,
  });

  const cappedPct = calculateLineTotals({
    unitPrice: 100,
    quantity: 2,
    discountType: 'percent',
    discountValue: 150,
  });
  assert.equal(cappedPct.discountAmount, 200);
  assert.equal(cappedPct.lineTotal, 0);

  const cappedFixed = calculateLineTotals({
    unitPrice: 40,
    quantity: 1.5,
    discountType: 'fixed',
    discountValue: 100,
  });
  assert.equal(cappedFixed.lineGross, 60);
  assert.equal(cappedFixed.discountAmount, 60);
  assert.equal(cappedFixed.lineTotal, 0);
});

test('calculateInvoiceTotals handles overall fixed/percent discounts and optional tax', () => {
  const items = [
    { unit_price: 200, quantity: 2.5, discount_type: 'fixed', discount_value: 50 }, // gross 500, disc 50, net 450
    { unit_price: 100, quantity: 1.5, discount_type: 'percent', discount_value: 10 }, // gross 150, disc 15, net 135
  ];

  // Tax disabled even if taxRate passed -> taxAmount and taxRate must be 0
  const noTax = calculateInvoiceTotals({
    items,
    overallDiscountType: 'fixed',
    overallDiscountValue: 85,
    taxEnabled: false,
    taxRate: 18,
  });
  assert.deepEqual(noTax, {
    grossAmount: 650,
    itemDiscountTotal: 65,
    subtotal: 585,
    overallDiscountAmount: 85,
    taxableAmount: 500,
    taxRate: 0,
    taxAmount: 0,
    totalAmount: 500,
  });

  // Tax enabled -> 18% on taxableAmount (subtotal - overallDiscountAmount)
  const withTaxPercentOverall = calculateInvoiceTotals({
    items,
    overallDiscountType: 'percent',
    overallDiscountValue: 10, // 10% of 585 = 58.50 -> taxable 526.50 -> 18% = 94.77 -> total 621.27
    taxEnabled: true,
    taxRate: 18,
  });
  assert.deepEqual(withTaxPercentOverall, {
    grossAmount: 650,
    itemDiscountTotal: 65,
    subtotal: 585,
    overallDiscountAmount: 58.5,
    taxableAmount: 526.5,
    taxRate: 18,
    taxAmount: 94.77,
    totalAmount: 621.27,
  });

  // Fixed overall discount capped at subtotal
  const cappedOverall = calculateInvoiceTotals({
    items,
    overallDiscountType: 'fixed',
    overallDiscountValue: 9999,
    taxEnabled: true,
    taxRate: 18,
  });
  assert.equal(cappedOverall.overallDiscountAmount, 585);
  assert.equal(cappedOverall.taxableAmount, 0);
  assert.equal(cappedOverall.taxAmount, 0);
  assert.equal(cappedOverall.totalAmount, 0);
});

test('computeStockShortfalls aggregates duplicate product lines with fractional quantities', () => {
  const productMap = new Map([
    ['p1', { id: 'p1', name: 'Copper Wire', available_quantity: 2.5, stock_unit: 'kg' }],
    ['p2', { id: 'p2', name: 'PVC Pipe', available_quantity: 10, stock_unit: 'pcs' }],
  ]);

  const warnings = computeStockShortfalls(
    [
      { product_id: 'p1', quantity: '1.25' },
      { product_id: 'p1', quantity: '1.5' }, // combined 2.75 > 2.5
      { product_id: 'p2', quantity: '10' }, // exact match -> no shortfall
    ],
    productMap
  );

  assert.equal(warnings.length, 1);
  assert.deepEqual(warnings[0], {
    productId: 'p1',
    name: 'Copper Wire',
    requested: 2.75,
    available: 2.5,
    unit: 'kg',
  });
});

test('validateInvoiceDraftInput catches invalid fields and missing explicit unit_price', () => {
  const baseValid = {
    businessId: 'biz-1',
    invoiceDate: '2026-06-15',
    dueDate: '2026-06-30',
    isWalkIn: false,
    customerName: 'Acme Traders',
    lines: [
      {
        product_id: 'p1',
        product_name_snapshot: 'Bolt',
        quantity: '1.5',
        unit_price: '12.50',
        discount_type: 'none',
        discount_value: '0',
      },
    ],
    overallDiscountType: 'none',
    overallDiscountValue: '0',
    taxEnabled: true,
    taxRate: 18,
  };

  assert.equal(validateInvoiceDraftInput(baseValid), null);

  // Missing explicit unit_price (e.g. product.price was null)
  assert.match(
    validateInvoiceDraftInput({
      ...baseValid,
      lines: [{ ...baseValid.lines[0], unit_price: '' }],
    }),
    /unit price/i
  );

  // Invalid fractional precision (>3 decimal places)
  assert.match(
    validateInvoiceDraftInput({
      ...baseValid,
      lines: [{ ...baseValid.lines[0], quantity: '1.2345' }],
    }),
    /3 decimal places/i
  );

  // Walk-in allows blank customerName
  assert.equal(
    validateInvoiceDraftInput({
      ...baseValid,
      isWalkIn: true,
      customerName: '',
    }),
    null
  );

  // Due date earlier than invoice date
  assert.match(
    validateInvoiceDraftInput({
      ...baseValid,
      dueDate: '2026-06-01',
    }),
    /Due date/i
  );
});

test('computeInvoiceDashboardMetrics and computeMonthlySalesSummary aggregate issued invoices only', () => {
  const invoices = [
    { status: 'draft', total_amount: 500, amount_received: 0, outstanding_amount: 500, invoice_date: '2026-06-01' },
    { status: 'cancelled', total_amount: 900, amount_received: 0, outstanding_amount: 0, invoice_date: '2026-06-02' },
    { status: 'issued', payment_status: 'paid', total_amount: 1000, amount_received: 1000, outstanding_amount: 0, invoice_date: '2026-06-03' },
    { status: 'issued', payment_status: 'partial', total_amount: 500.5, amount_received: 200.25, outstanding_amount: 300.25, invoice_date: '2026-06-15' },
    { status: 'issued', payment_status: 'unpaid', total_amount: 250, amount_received: 0, outstanding_amount: 250, invoice_date: '2026-05-20' },
  ];

  const metrics = computeInvoiceDashboardMetrics(invoices);
  assert.deepEqual(metrics, {
    totalInvoices: 5,
    issuedCount: 3,
    draftCount: 1,
    cancelledCount: 1,
    totalSales: 1750.5,
    amountReceived: 1200.25,
    outstandingAmount: 550.25,
    unpaidCount: 1,
    partialCount: 1,
    paidCount: 1,
  });

  const monthly = computeMonthlySalesSummary(invoices);
  assert.equal(monthly.length, 2);
  assert.equal(monthly[0].monthKey, '2026-06');
  assert.equal(monthly[0].totalSales, 1500.5);
  assert.equal(monthly[1].monthKey, '2026-05');
  assert.equal(monthly[1].totalSales, 250);
});

test('getFinancialYear and formatBusinessAddress support apr_mar, jan_dec, and postal_code', () => {
  assert.equal(getFinancialYear('2026-03-31', 'apr_mar'), '25-26');
  assert.equal(getFinancialYear('2026-04-01', 'apr_mar'), '26-27');
  assert.equal(getFinancialYear('2026-02-10', 'jan_dec'), '2026');

  assert.equal(
    formatBusinessAddress({
      address_line1: 'Plot 12',
      city: 'Pune',
      state: 'MH',
      postal_code: '411001',
      country: 'India',
    }),
    'Plot 12 • Pune, MH, 411001, India'
  );

  assert.match(formatMoney(1234.5, 'USD', 'en-US'), /\$1,234\.50/);
});
