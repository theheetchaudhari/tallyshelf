import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createInitialDemoState } from '../src/demo/demoSeedData.js';
import { computeDashboardAnalytics } from '../src/utils/dashboardMetrics.js';
import {
  calculateInventorySummary,
  computeProductValuation,
  getStockStatus,
} from '../src/utils/inventoryMetrics.js';

function collectJsFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectJsFiles(full));
    } else if (entry.name.endsWith('.js') || entry.name.endsWith('.jsx')) {
      files.push(full);
    }
  }
  return files;
}

test('Greenfield Supplies demo seed data includes required categories, products, stock states, and invoice states', () => {
  const state = createInitialDemoState();
  assert.equal(state.business.name, 'Greenfield Supplies');

  const categoryNames = state.categories.map((c) => c.name);
  for (const req of ['Hardware', 'Electrical', 'Office Supplies']) {
    assert.ok(categoryNames.includes(req), `Missing category ${req}`);
  }

  const productNames = state.products.map((p) => p.name);
  for (const req of ['Screws', 'Copper Wire', 'LED Bulbs', 'Office Paper']) {
    assert.ok(productNames.includes(req), `Missing product ${req}`);
  }

  const stockKeys = new Set(
    state.products.map((p) => getStockStatus(p.quantity, p.low_stock_threshold).key)
  );
  assert.ok(stockKeys.has('in_stock'), 'Expected available/in_stock product');
  assert.ok(stockKeys.has('low_stock'), 'Expected low_stock product');
  assert.ok(stockKeys.has('out_of_stock'), 'Expected out_of_stock product');

  assert.ok(state.invoices.some((i) => i.status === 'draft'), 'Expected draft invoice');
  assert.ok(
    state.invoices.some((i) => i.status === 'issued' && i.payment_status === 'unpaid'),
    'Expected unpaid invoice'
  );
  assert.ok(
    state.invoices.some((i) => i.status === 'issued' && i.payment_status === 'partial'),
    'Expected partially paid invoice'
  );
  assert.ok(
    state.invoices.some((i) => i.status === 'issued' && i.payment_status === 'paid'),
    'Expected paid invoice'
  );

  const analytics = computeDashboardAnalytics({
    inventoryItems: state.products,
    invoices: state.invoices,
    customersCount: state.customers.length,
    locale: state.settings.currency_locale,
  });

  assert.ok(analytics.totalActiveProducts >= 4);
  assert.ok(analytics.stockPurchaseValue > 0);
  assert.ok(analytics.totalSales > 0);
  assert.ok(analytics.amountReceived > 0);
  assert.ok(analytics.outstandingAmount > 0);

  const invSummary = calculateInventorySummary(
    state.products.map((p) => ({
      ...p,
      ...computeProductValuation(p.quantity, p.purchase_price, p.price),
      stockStatus: getStockStatus(p.quantity, p.low_stock_threshold),
    }))
  );
  assert.equal(invSummary.stockPurchaseValue, 24420);
  assert.equal(invSummary.potentialSalesValue, 37410);
  assert.equal(invSummary.potentialGrossMargin, 12990);
});

test('Public demo and marketing modules contain zero Supabase or live backend service imports', () => {
  const dirs = [
    path.resolve(process.cwd(), 'src/demo'),
    path.resolve(process.cwd(), 'src/components/public'),
  ];
  const publicPages = [
    'HomePage.jsx',
    'AboutPage.jsx',
    'ContactPage.jsx',
    'PrivacyPolicyPage.jsx',
    'TermsOfServicePage.jsx',
  ].map((name) => path.resolve(process.cwd(), 'src/pages', name));

  const files = [...dirs.flatMap(collectJsFiles), ...publicPages];
  for (const filePath of files) {
    const content = fs.readFileSync(filePath, 'utf8');
    assert.ok(
      !content.includes('lib/supabase') && !content.includes('@supabase/supabase-js'),
      `Public/demo file ${filePath} must not import Supabase`
    );
    assert.ok(
      !content.includes('/services/'),
      `Public/demo file ${filePath} must not import production Supabase services`
    );
  }
});

test('Required routes, logo assets, and vercel.json SPA rewrite are intact', () => {
  const appSource = fs.readFileSync(path.resolve(process.cwd(), 'src/App.jsx'), 'utf8');
  for (const expectedRoute of [
    'path="/"',
    'path="/about"',
    'path="/contact"',
    'path="/privacy"',
    'path="/terms"',
    'path="/demo"',
    'path="/login"',
    'path="/signup"',
    'path="/app"',
  ]) {
    assert.ok(appSource.includes(expectedRoute), `Missing route ${expectedRoute} in App.jsx`);
  }

  assert.ok(fs.existsSync(path.resolve(process.cwd(), 'public/logo.svg')));
  assert.ok(fs.existsSync(path.resolve(process.cwd(), 'public/logo.png')));

  const vercel = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'vercel.json'), 'utf8'));
  assert.equal(vercel.rewrites?.[0]?.destination, '/index.html');
});
