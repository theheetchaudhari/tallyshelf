import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HERO_DEMO_STEPS,
  SCRIPTED_CUSTOMER,
  SCRIPTED_STOCK_IN,
  advanceHeroDemoStep,
  createHeroDemoState,
} from '../src/components/public/heroDemoScript.js';
import { createInitialDemoState } from '../src/demo/demoSeedData.js';
import { getStockStatus } from '../src/utils/inventoryMetrics.js';

test('Hero scripted demo follows the 9-step walkthrough order and covers every required screen', () => {
  const stepNumbers = HERO_DEMO_STEPS.map((s) => s.stepNumber);
  for (let n = 1; n <= 9; n += 1) {
    assert.ok(stepNumbers.includes(n), `Missing walkthrough step ${n}`);
  }

  for (let i = 1; i < stepNumbers.length; i += 1) {
    assert.ok(
      stepNumbers[i] >= stepNumbers[i - 1],
      `Step numbers must be monotonically non-decreasing at index ${i}`
    );
  }

  const screens = HERO_DEMO_STEPS.map((s) => s.screen);
  assert.equal(screens[0], 'dashboard');
  assert.equal(screens[screens.length - 1], 'dashboard');
  assert.ok(screens.includes('inventory'));
  assert.ok(screens.includes('customers'));
  assert.ok(screens.includes('invoices'));
  assert.ok(screens.includes('design-studio'));
});

test('Hero scripted demo deterministically updates stock, customers, invoices, theme, and resets cleanly before loop', () => {
  const baseline = createInitialDemoState();
  let state = createHeroDemoState();

  const visitedStepIds = [];
  let sawStockRestocked = false;
  let sawCustomerAdded = false;
  let sawDraftCreated = false;
  let sawInvoiceIssued = false;
  let sawThemeAndColorChanged = false;

  for (let i = 0; i < HERO_DEMO_STEPS.length; i += 1) {
    const currentStep = HERO_DEMO_STEPS[state.stepIndex];
    visitedStepIds.push(currentStep.id);

    if (currentStep.id === 'inventory-stock-updated') {
      const paper = state.demo.products.find((p) => p.id === SCRIPTED_STOCK_IN.productId);
      assert.equal(paper.quantity, 25);
      assert.equal(getStockStatus(paper.quantity, paper.low_stock_threshold).key, 'in_stock');
      assert.ok(state.stockInNotice.includes('+25'));
      sawStockRestocked = true;
    }

    if (currentStep.id === 'customers-added') {
      assert.equal(state.demo.customers.length, baseline.customers.length + 1);
      assert.equal(state.demo.customers[0].company_name, SCRIPTED_CUSTOMER.company_name);
      sawCustomerAdded = true;
    }

    if (currentStep.id === 'invoices-move-issue-btn') {
      const topInv = state.demo.invoices[0];
      assert.equal(topInv.status, 'draft');
      assert.equal(topInv.customer_id, SCRIPTED_CUSTOMER.id);
      sawDraftCreated = true;
    }

    if (currentStep.id === 'invoices-issued') {
      const topInv = state.demo.invoices[0];
      assert.equal(topInv.status, 'issued');
      assert.equal(topInv.invoice_number, 'INV/26-27/0006');
      assert.equal(topInv.payment_status, 'unpaid');
      // Stock deducted: Office Paper 25 -> 15, LED Bulbs 86 -> 74
      const paper = state.demo.products.find((p) => p.id === 'prod-office-paper');
      const bulbs = state.demo.products.find((p) => p.id === 'prod-led-bulbs');
      assert.equal(paper.quantity, 15);
      assert.equal(bulbs.quantity, 74);
      sawInvoiceIssued = true;
    }

    if (currentStep.id === 'studio-preview-updated') {
      const activeTheme = state.demo.themes.find((t) => t.id === state.demo.activeThemeId);
      assert.equal(activeTheme.template_key, 'bold_ledger');
      assert.equal(activeTheme.primary_color, '#0F766E');
      assert.equal(activeTheme.accent_color, '#F88800');
      assert.equal(state.selectedPaletteId, 'emerald-amber');
      sawThemeAndColorChanged = true;
    }

    state = advanceHeroDemoStep(state);
  }

  assert.equal(visitedStepIds.length, HERO_DEMO_STEPS.length);
  assert.ok(sawStockRestocked, 'Expected stock-in transition');
  assert.ok(sawCustomerAdded, 'Expected customer addition');
  assert.ok(sawDraftCreated, 'Expected draft invoice creation');
  assert.ok(sawInvoiceIssued, 'Expected issued invoice and stock deduction');
  assert.ok(sawThemeAndColorChanged, 'Expected Design Studio theme and color update');

  // After full loop, state must reset cleanly to initial sample state at step 0
  assert.equal(state.stepIndex, 0);
  assert.equal(state.selectedPaletteId, 'navy-teal');
  assert.equal(state.highlightedProductId, null);
  assert.equal(state.highlightedCustomerId, null);
  assert.equal(state.highlightedInvoiceId, null);
  assert.equal(state.stockInNotice, null);
  assert.deepEqual(state.demo, baseline);
});
