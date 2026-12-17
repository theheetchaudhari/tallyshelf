import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDashboardAnalytics,
  computeDashboardMonthlySummary,
} from '../src/utils/dashboardMetrics.js';

describe('computeDashboardAnalytics - inventory valuation & null-price safety', () => {
  it('computes stockPurchaseValue and potentialSalesValue without treating null prices as 0', () => {
    const inventoryItems = [
      {
        id: 'p1',
        name: 'Steel Bolt',
        sku: 'SKU-01',
        stock_unit: 'pcs',
        quantity: 10,
        low_stock_threshold: 5,
        purchase_price: 25.5,
        price: 40,
      },
      {
        id: 'p2',
        name: 'Copper Wire',
        sku: 'SKU-02',
        stock_unit: 'kg',
        quantity: 2.5,
        low_stock_threshold: 2,
        purchase_price: null,
        price: 500,
      },
      {
        id: 'p3',
        name: 'Packing Tape',
        sku: 'SKU-03',
        stock_unit: 'Box',
        quantity: 4,
        low_stock_threshold: 1,
        purchase_price: 100,
        price: null,
      },
    ];

    const result = computeDashboardAnalytics({
      inventoryItems,
      invoices: [],
      customersCount: 7,
    });

    assert.equal(result.totalActiveProducts, 3);
    assert.equal(result.customersCount, 7);
    // Only p1 (10 * 25.5 = 255) and p3 (4 * 100 = 400) have purchase_price
    assert.equal(result.stockPurchaseValue, 655);
    // Only p1 (10 * 40 = 400) and p2 (2.5 * 500 = 1250) have selling price
    assert.equal(result.potentialSalesValue, 1650);
    // Only p1 has both prices: 400 - 255 = 145
    assert.equal(result.potentialGrossMargin, 145);
    assert.equal(result.missingPurchasePriceCount, 1);
    assert.equal(result.missingSellingPriceCount, 1);
    assert.equal(result.valuedItemsCount, 2);
  });

  it('returns null stockPurchaseValue and potentialSalesValue when all items have null prices', () => {
    const result = computeDashboardAnalytics({
      inventoryItems: [
        {
          id: 'p-null',
          name: 'Unpriced Item',
          stock_unit: 'pcs',
          quantity: 15,
          low_stock_threshold: 5,
          purchase_price: null,
          price: null,
        },
      ],
    });

    assert.equal(result.stockPurchaseValue, null);
    assert.equal(result.potentialSalesValue, null);
    assert.equal(result.potentialGrossMargin, null);
    assert.equal(result.missingPurchasePriceCount, 1);
    assert.equal(result.missingSellingPriceCount, 1);
  });
});

describe('computeDashboardAnalytics - lowStockProducts sorting', () => {
  it('places out_of_stock first, then sorts by lowest quantity/threshold ratio, then by name', () => {
    const inventoryItems = [
      {
        id: 'healthy',
        name: 'Healthy Item',
        sku: 'SKU-OK',
        stock_unit: 'pcs',
        quantity: 20,
        low_stock_threshold: 5,
      },
      {
        id: 'low-high-ratio',
        name: 'Beta Low',
        sku: 'SKU-L2',
        stock_unit: 'pcs',
        quantity: 4,
        low_stock_threshold: 5, // ratio 0.8
      },
      {
        id: 'low-low-ratio',
        name: 'Alpha Low',
        sku: 'SKU-L1',
        stock_unit: 'pcs',
        quantity: 1,
        low_stock_threshold: 10, // ratio 0.1
      },
      {
        id: 'out-b',
        name: 'Zebra Out',
        sku: 'SKU-O2',
        stock_unit: 'kg',
        quantity: 0,
        low_stock_threshold: 5,
      },
      {
        id: 'out-a',
        name: 'Aardvark Out',
        sku: 'SKU-O1',
        stock_unit: 'kg',
        quantity: 0,
        low_stock_threshold: 3,
      },
    ];

    const result = computeDashboardAnalytics({ inventoryItems });

    assert.equal(result.outOfStockCount, 2);
    assert.equal(result.lowStockCount, 2);
    assert.equal(result.lowStockAlertsCount, 4);
    assert.deepEqual(
      result.lowStockProducts.map((p) => p.id),
      ['out-a', 'out-b', 'low-low-ratio', 'low-high-ratio']
    );
    assert.equal(result.lowStockProducts[0].stockStatus.key, 'out_of_stock');
    assert.equal(result.lowStockProducts[2].stockStatus.key, 'low_stock');
  });
});

describe('computeDashboardAnalytics - invoice, collection, and outstanding metrics', () => {
  it('aggregates totalSales, amountReceived, outstandingAmount, and collectionRatePercent strictly from issued invoices', () => {
    const invoices = [
      {
        id: 'inv-draft',
        invoice_number: 'DRAFT-1',
        status: 'draft',
        payment_status: 'unpaid',
        invoice_date: '2026-12-10',
        due_date: '2026-12-20',
        total_amount: 9999,
        amount_received: 0,
        outstanding_amount: 9999,
      },
      {
        id: 'inv-cancelled',
        invoice_number: 'INV-001',
        status: 'cancelled',
        payment_status: 'unpaid',
        invoice_date: '2026-12-09',
        due_date: '2026-12-15',
        total_amount: 5000,
        amount_received: 1000,
        outstanding_amount: 4000,
      },
      {
        id: 'inv-paid',
        invoice_number: 'INV-002',
        status: 'issued',
        payment_status: 'paid',
        invoice_date: '2026-12-05',
        due_date: '2026-12-12',
        total_amount: 1000,
        amount_received: 1000,
        outstanding_amount: 0,
      },
      {
        id: 'inv-partial',
        invoice_number: 'INV-003',
        status: 'issued',
        payment_status: 'partial',
        invoice_date: '2026-12-11',
        due_date: '2026-12-25',
        total_amount: 500,
        amount_received: 250,
        outstanding_amount: 250,
      },
      {
        id: 'inv-unpaid',
        invoice_number: 'INV-004',
        status: 'issued',
        payment_status: 'unpaid',
        invoice_date: '2026-12-08',
        due_date: '2026-12-18',
        total_amount: 500,
        amount_received: 0,
        outstanding_amount: 500,
      },
    ];

    const result = computeDashboardAnalytics({ invoices });

    assert.equal(result.totalInvoices, 5);
    assert.equal(result.issuedCount, 3);
    assert.equal(result.draftCount, 1);
    assert.equal(result.cancelledCount, 1);
    assert.equal(result.totalSales, 2000);
    assert.equal(result.amountReceived, 1250);
    assert.equal(result.outstandingAmount, 750);
    assert.equal(result.paidCount, 1);
    assert.equal(result.partialCount, 1);
    assert.equal(result.unpaidCount, 1);
    // 1250 / 2000 = 62.5%
    assert.equal(result.collectionRatePercent, 62.5);
  });

  it('filters outstandingInvoices to issued with balance > 0 and sorts due_date asc (nulls last) then invoice_date desc', () => {
    const invoices = [
      {
        id: 'paid',
        status: 'issued',
        payment_status: 'paid',
        invoice_date: '2026-12-01',
        due_date: '2026-12-02',
        outstanding_amount: 0,
      },
      {
        id: 'draft',
        status: 'draft',
        payment_status: 'unpaid',
        invoice_date: '2026-12-01',
        due_date: '2026-12-01',
        outstanding_amount: 300,
      },
      {
        id: 'cancelled',
        status: 'cancelled',
        payment_status: 'unpaid',
        invoice_date: '2026-12-01',
        due_date: '2026-12-01',
        outstanding_amount: 300,
      },
      {
        id: 'no-due-older',
        status: 'issued',
        payment_status: 'unpaid',
        invoice_date: '2026-12-02',
        due_date: null,
        outstanding_amount: 100,
      },
      {
        id: 'no-due-newer',
        status: 'issued',
        payment_status: 'unpaid',
        invoice_date: '2026-12-10',
        due_date: null,
        outstanding_amount: 100,
      },
      {
        id: 'due-later',
        status: 'issued',
        payment_status: 'partial',
        invoice_date: '2026-12-01',
        due_date: '2026-12-20',
        outstanding_amount: 200,
      },
      {
        id: 'due-earliest',
        status: 'issued',
        payment_status: 'unpaid',
        invoice_date: '2026-12-05',
        due_date: '2026-12-12',
        outstanding_amount: 400,
      },
    ];

    const result = computeDashboardAnalytics({ invoices });

    assert.deepEqual(
      result.outstandingInvoices.map((inv) => inv.id),
      ['due-earliest', 'due-later', 'no-due-newer', 'no-due-older']
    );
    assert.equal(result.recentInvoices.length, 6);
  });

  it('returns 0 collectionRatePercent when there are no issued sales and builds monthly summary', () => {
    const empty = computeDashboardAnalytics({ invoices: [] });
    assert.equal(empty.collectionRatePercent, 0);
    assert.deepEqual(empty.monthlySummary, []);

    const monthly = computeDashboardMonthlySummary([
      {
        id: 'm1',
        status: 'issued',
        invoice_date: '2026-11-15',
        total_amount: 300,
        amount_received: 150,
        outstanding_amount: 150,
      },
      {
        id: 'm2',
        status: 'draft',
        invoice_date: '2026-11-20',
        total_amount: 999,
        amount_received: 0,
        outstanding_amount: 999,
      },
    ]);
    assert.equal(monthly.length, 1);
    assert.equal(monthly[0].monthKey, '2026-11');
    assert.equal(monthly[0].totalSales, 300);
    assert.equal(monthly[0].amountReceived, 150);
  });
});

describe('computeDashboardAnalytics - unitTotals grouping', () => {
  it('groups quantities strictly by stock_unit without mixing units', () => {
    const inventoryItems = [
      { id: '1', name: 'Item A', stock_unit: 'kg', quantity: 1.25, low_stock_threshold: 1 },
      { id: '2', name: 'Item B', stock_unit: 'kg', quantity: 2.75, low_stock_threshold: 1 },
      { id: '3', name: 'Item C', stock_unit: 'pcs', quantity: 40, low_stock_threshold: 5 },
      { id: '4', name: 'Item D', stock_unit: 'L', quantity: 0.5, low_stock_threshold: 0.2 },
    ];

    const result = computeDashboardAnalytics({ inventoryItems });

    assert.deepEqual(result.unitTotals, [
      { unit: 'kg', totalQuantity: 4, productCount: 2 },
      { unit: 'L', totalQuantity: 0.5, productCount: 1 },
      { unit: 'pcs', totalQuantity: 40, productCount: 1 },
    ]);
  });
});
