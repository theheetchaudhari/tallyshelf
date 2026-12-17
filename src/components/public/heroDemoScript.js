/**
 * Deterministic state machine and scripted walkthrough sequence for the
 * homepage Hero Product Demo.
 *
 * Pure ES module with zero browser/DOM/Supabase dependencies so it can be
 * verified directly in Node unit tests as well as rendered in React.
 */

import { createInitialDemoState } from '../../demo/demoSeedData.js';
import { addQuantities, roundQuantity } from '../../utils/inventoryMetrics.js';
import {
  calculateInvoiceTotals,
  calculateLineTotals,
} from '../../utils/invoiceCalculations.js';

export const HERO_DEMO_NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'inventory', label: 'Inventory' },
  { id: 'customers', label: 'Customers' },
  { id: 'invoices', label: 'Invoices' },
  { id: 'design-studio', label: 'Design Studio' },
];

export const HERO_DEMO_COLOR_PALETTES = [
  {
    id: 'navy-teal',
    name: 'Warehouse Navy',
    primary_color: '#002848',
    accent_color: '#009898',
  },
  {
    id: 'emerald-amber',
    name: 'Emerald & Amber',
    primary_color: '#0F766E',
    accent_color: '#F88800',
  },
  {
    id: 'indigo-sky',
    name: 'Royal Indigo',
    primary_color: '#1E3A8A',
    accent_color: '#0284C7',
  },
  {
    id: 'slate-copper',
    name: 'Slate & Copper',
    primary_color: '#1E293B',
    accent_color: '#D97706',
  },
];

export const SCRIPTED_STOCK_IN = {
  productId: 'prod-office-paper',
  quantity: 25,
  reason: 'Supplier restock batch #PO-418 received',
};

export const SCRIPTED_CUSTOMER = {
  id: 'cust-demo-horizon',
  name: 'Meera Nair',
  company_name: 'Horizon Traders',
  email: 'orders@horizontraders-sample.invalid',
  phone: '+91 00000 55505',
  tax_id: 'SAMPLE-CUST-105',
  billing_address: '27 Market Yard Road, Gultekdi',
  city: 'Pune',
  state: 'Maharashtra',
  postal_code: '411037',
  is_active: true,
  created_at: '2026-12-18T09:15:00.000Z',
};

export const SCRIPTED_INVOICE_SPEC = {
  customerId: SCRIPTED_CUSTOMER.id,
  invoiceDate: '2026-12-18',
  dueDate: '2027-01-01',
  notes: 'Initial dispatch order for Horizon Traders.',
  items: [
    { productId: 'prod-office-paper', quantity: 10 },
    { productId: 'prod-led-bulbs', quantity: 12 },
  ],
};

/**
 * Ordered 9-part scripted walkthrough sequence.
 * Each beat defines the visible screen, target DOM element id, click timing,
 * contextual action label, and optional deterministic state mutation when advancing.
 */
export const HERO_DEMO_STEPS = [
  {
    id: 'dashboard-open',
    stepNumber: 1,
    screen: 'dashboard',
    activeNav: 'dashboard',
    targetId: 'dashboard-kpi',
    targetKind: 'inspect',
    clickBeforeAdvance: false,
    durationMs: 2000,
    actionLabel: 'Dashboard • Live stock & invoice totals',
    onAdvance: null,
  },
  {
    id: 'cursor-to-inventory',
    stepNumber: 2,
    screen: 'dashboard',
    activeNav: 'dashboard',
    targetId: 'nav-inventory',
    targetKind: 'button',
    clickBeforeAdvance: true,
    durationMs: 1350,
    actionLabel: 'Moving to Inventory',
    onAdvance: null,
  },
  {
    id: 'inventory-move-stock-btn',
    stepNumber: 3,
    screen: 'inventory',
    activeNav: 'inventory',
    targetId: 'inventory-stock-btn',
    targetKind: 'button',
    clickBeforeAdvance: true,
    durationMs: 1450,
    actionLabel: 'Adding +25 Ream to Office Paper',
    onAdvance: 'stock_in',
  },
  {
    id: 'inventory-stock-updated',
    stepNumber: 3,
    screen: 'inventory',
    activeNav: 'inventory',
    targetId: 'inventory-row-paper',
    targetKind: 'inspect',
    clickBeforeAdvance: false,
    durationMs: 2100,
    actionLabel: 'Office Paper restocked: 0 → 25 Ream (In Stock)',
    onAdvance: null,
  },
  {
    id: 'cursor-to-customers',
    stepNumber: 4,
    screen: 'inventory',
    activeNav: 'inventory',
    targetId: 'nav-customers',
    targetKind: 'button',
    clickBeforeAdvance: true,
    durationMs: 1200,
    actionLabel: 'Opening Customers',
    onAdvance: null,
  },
  {
    id: 'customers-move-add-btn',
    stepNumber: 4,
    screen: 'customers',
    activeNav: 'customers',
    targetId: 'customers-add-btn',
    targetKind: 'button',
    clickBeforeAdvance: true,
    durationMs: 1350,
    actionLabel: 'Adding sample customer: Horizon Traders',
    onAdvance: 'add_customer',
  },
  {
    id: 'customers-added',
    stepNumber: 4,
    screen: 'customers',
    activeNav: 'customers',
    targetId: 'customers-new-row',
    targetKind: 'inspect',
    clickBeforeAdvance: false,
    durationMs: 1950,
    actionLabel: 'Horizon Traders added to directory',
    onAdvance: null,
  },
  {
    id: 'cursor-to-invoices',
    stepNumber: 5,
    screen: 'customers',
    activeNav: 'customers',
    targetId: 'nav-invoices',
    targetKind: 'button',
    clickBeforeAdvance: true,
    durationMs: 1200,
    actionLabel: 'Opening Invoices',
    onAdvance: null,
  },
  {
    id: 'invoices-move-new-btn',
    stepNumber: 5,
    screen: 'invoices',
    activeNav: 'invoices',
    targetId: 'invoices-new-btn',
    targetKind: 'button',
    clickBeforeAdvance: true,
    durationMs: 1350,
    actionLabel: 'Creating draft invoice for Horizon Traders',
    onAdvance: 'create_draft',
  },
  {
    id: 'invoices-move-issue-btn',
    stepNumber: 5,
    screen: 'invoices',
    activeNav: 'invoices',
    targetId: 'invoices-issue-btn',
    targetKind: 'button',
    clickBeforeAdvance: true,
    durationMs: 1500,
    actionLabel: 'Issuing DRAFT-0006 & deducting stock',
    onAdvance: 'issue_invoice',
  },
  {
    id: 'invoices-issued',
    stepNumber: 5,
    screen: 'invoices',
    activeNav: 'invoices',
    targetId: 'invoices-top-row',
    targetKind: 'inspect',
    clickBeforeAdvance: false,
    durationMs: 1950,
    actionLabel: 'Issued INV/26-27/0006 • Stock updated',
    onAdvance: null,
  },
  {
    id: 'cursor-to-studio',
    stepNumber: 6,
    screen: 'invoices',
    activeNav: 'invoices',
    targetId: 'nav-design-studio',
    targetKind: 'button',
    clickBeforeAdvance: true,
    durationMs: 1250,
    actionLabel: 'Opening Invoice Design Studio',
    onAdvance: null,
  },
  {
    id: 'studio-select-theme',
    stepNumber: 7,
    screen: 'design-studio',
    activeNav: 'design-studio',
    targetId: 'studio-theme-bold',
    targetKind: 'button',
    clickBeforeAdvance: true,
    durationMs: 1500,
    actionLabel: 'Selecting Bold Ledger invoice theme',
    onAdvance: 'select_theme',
  },
  {
    id: 'studio-select-color',
    stepNumber: 7,
    screen: 'design-studio',
    activeNav: 'design-studio',
    targetId: 'studio-color-emerald',
    targetKind: 'button',
    clickBeforeAdvance: true,
    durationMs: 1550,
    actionLabel: 'Applying Emerald & Amber brand colors',
    onAdvance: 'select_color',
  },
  {
    id: 'studio-preview-updated',
    stepNumber: 8,
    screen: 'design-studio',
    activeNav: 'design-studio',
    targetId: 'studio-preview-sheet',
    targetKind: 'inspect',
    clickBeforeAdvance: false,
    durationMs: 2400,
    actionLabel: 'Updated A4 invoice preview ready',
    onAdvance: null,
  },
  {
    id: 'cursor-to-dashboard',
    stepNumber: 9,
    screen: 'design-studio',
    activeNav: 'design-studio',
    targetId: 'nav-dashboard',
    targetKind: 'button',
    clickBeforeAdvance: true,
    durationMs: 1200,
    actionLabel: 'Returning to Dashboard',
    onAdvance: null,
  },
  {
    id: 'dashboard-loop-summary',
    stepNumber: 9,
    screen: 'dashboard',
    activeNav: 'dashboard',
    targetId: 'dashboard-kpi',
    targetKind: 'inspect',
    clickBeforeAdvance: false,
    durationMs: 2100,
    actionLabel: 'Dashboard synced • Restarting sequence',
    onAdvance: 'reset_demo',
  },
];

export function createHeroDemoState() {
  return {
    demo: createInitialDemoState(),
    stepIndex: 0,
    selectedPaletteId: 'navy-teal',
    highlightedProductId: null,
    highlightedCustomerId: null,
    highlightedInvoiceId: null,
    draftInvoiceId: null,
    stockInNotice: null,
  };
}

export function applyHeroStockIn(state) {
  const { demo } = state;
  const target = demo.products.find((p) => p.id === SCRIPTED_STOCK_IN.productId);
  if (!target) return state;

  const before = roundQuantity(target.quantity);
  const qty = roundQuantity(SCRIPTED_STOCK_IN.quantity);
  const after = addQuantities(before, qty);

  const updatedProducts = demo.products.map((p) =>
    p.id === target.id ? { ...p, quantity: after } : p
  );

  const movement = {
    id: 'mov-hero-stockin-1',
    product_id: target.id,
    product_name: target.name,
    sku: target.sku,
    stock_unit: target.stock_unit,
    movement_type: 'stock_in',
    quantity_delta: qty,
    quantity_before: before,
    quantity_after: after,
    reason: SCRIPTED_STOCK_IN.reason,
    created_at: '2026-12-18T09:10:00.000Z',
    actor_label: 'Demo Walkthrough',
  };

  return {
    ...state,
    highlightedProductId: target.id,
    stockInNotice: `+${qty} ${target.stock_unit} added to ${target.name} (${target.sku})`,
    demo: {
      ...demo,
      products: updatedProducts,
      movements: [movement, ...demo.movements],
    },
  };
}

export function applyHeroAddCustomer(state) {
  const { demo } = state;
  if (demo.customers.some((c) => c.id === SCRIPTED_CUSTOMER.id)) {
    return state;
  }

  return {
    ...state,
    highlightedCustomerId: SCRIPTED_CUSTOMER.id,
    demo: {
      ...demo,
      customers: [{ ...SCRIPTED_CUSTOMER }, ...demo.customers],
    },
  };
}

export function applyHeroCreateDraftInvoice(state) {
  const { demo } = state;
  const customer =
    demo.customers.find((c) => c.id === SCRIPTED_INVOICE_SPEC.customerId) ||
    demo.customers[0];

  const rawItems = SCRIPTED_INVOICE_SPEC.items
    .map((spec) => {
      const product = demo.products.find((p) => p.id === spec.productId);
      if (!product) return null;
      return {
        product_id: product.id,
        product_name_snapshot: product.name,
        sku_snapshot: product.sku,
        stock_unit_snapshot: product.stock_unit,
        quantity: spec.quantity,
        unit_price: product.price,
        master_unit_price: product.price,
        discount_type: 'none',
        discount_value: 0,
      };
    })
    .filter(Boolean);

  if (rawItems.length === 0) return state;

  const computed = calculateInvoiceTotals({
    items: rawItems,
    overallDiscountType: 'none',
    overallDiscountValue: 0,
    taxEnabled: true,
    taxRate: demo.settings.default_tax_rate,
  });

  const seqStr = String(demo.nextInvoiceSeq).padStart(4, '0');
  const id = `inv-hero-demo-${seqStr}`;

  const computedItems = rawItems.map((item, idx) => {
    const calc = calculateLineTotals({
      unitPrice: item.unit_price,
      quantity: item.quantity,
      discountType: item.discount_type,
      discountValue: item.discount_value,
    });
    return {
      ...item,
      id: `${id}-item-${idx + 1}`,
      invoice_id: id,
      discount_amount: calc.discountAmount,
      line_gross: calc.lineGross,
      line_total: calc.lineTotal,
    };
  });

  const customerAddress = [
    customer.billing_address,
    customer.city,
    customer.state,
    customer.postal_code,
  ]
    .filter(Boolean)
    .join(', ');

  const draft = {
    id,
    business_id: demo.business.id,
    invoice_number: `DRAFT-${seqStr}`,
    status: 'draft',
    payment_status: 'unpaid',
    invoice_date: SCRIPTED_INVOICE_SPEC.invoiceDate,
    due_date: SCRIPTED_INVOICE_SPEC.dueDate,
    customer_id: customer.id,
    customer_name: customer.company_name || customer.name,
    customer_company: customer.company_name || '',
    customer_email: customer.email || '',
    customer_phone: customer.phone || '',
    customer_address: customerAddress,
    customer_tax_id: customer.tax_id || '',
    customer_snapshot: {
      name: customer.name,
      company_name: customer.company_name,
      email: customer.email,
      phone: customer.phone,
      tax_id: customer.tax_id,
      billing_address: customer.billing_address,
      city: customer.city,
      state: customer.state,
      postal_code: customer.postal_code,
    },
    business_snapshot: null,
    theme_snapshot: null,
    subtotal: computed.subtotal,
    overall_discount_type: 'none',
    overall_discount_value: 0,
    overall_discount_amount: computed.overallDiscountAmount,
    discount_amount: computed.overallDiscountAmount,
    tax_enabled: true,
    tax_label: demo.settings.tax_label,
    tax_rate: computed.taxRate,
    tax_amount: computed.taxAmount,
    total_amount: computed.totalAmount,
    amount_received: 0,
    outstanding_amount: computed.totalAmount,
    notes: SCRIPTED_INVOICE_SPEC.notes,
    terms_and_conditions: demo.settings.default_terms,
    items: computedItems,
    payments: [],
    auditLogs: [
      {
        id: `aud-${id}-draft`,
        action: 'draft_created',
        created_at: '2026-12-18T09:20:00.000Z',
        note: 'Draft prepared during interactive walkthrough',
      },
    ],
  };

  return {
    ...state,
    draftInvoiceId: id,
    highlightedInvoiceId: id,
    demo: {
      ...demo,
      invoices: [draft, ...demo.invoices],
      nextInvoiceSeq: demo.nextInvoiceSeq + 1,
    },
  };
}

export function applyHeroIssueInvoice(state) {
  const { demo, draftInvoiceId } = state;
  const target =
    demo.invoices.find((inv) => inv.id === draftInvoiceId) ||
    demo.invoices.find((inv) => inv.status === 'draft');
  if (!target || target.status !== 'draft') return state;

  const seqNumber = target.invoice_number.replace('DRAFT-', '');
  const issuedNumber = `INV/26-27/${seqNumber}`;
  const themeSnap =
    demo.themes.find((t) => t.id === demo.activeThemeId) || demo.themes[0];

  let updatedProducts = [...demo.products];
  const newMovements = [];

  for (const item of target.items) {
    const idx = updatedProducts.findIndex((p) => p.id === item.product_id);
    if (idx === -1) continue;
    const prod = updatedProducts[idx];
    const before = roundQuantity(prod.quantity);
    const after = Math.max(0, addQuantities(before, -roundQuantity(item.quantity)));
    updatedProducts[idx] = { ...prod, quantity: after };
    newMovements.push({
      id: `mov-hero-issue-${item.product_id}`,
      product_id: prod.id,
      product_name: prod.name,
      sku: prod.sku,
      stock_unit: prod.stock_unit,
      movement_type: 'invoice_sale',
      quantity_delta: -roundQuantity(item.quantity),
      quantity_before: before,
      quantity_after: after,
      reason: `Invoice ${issuedNumber} issued to ${target.customer_name}`,
      created_at: '2026-12-18T09:22:00.000Z',
      actor_label: 'Demo Walkthrough',
    });
  }

  const issuedInvoice = {
    ...target,
    invoice_number: issuedNumber,
    status: 'issued',
    payment_status: 'unpaid',
    business_snapshot: { ...demo.business, ...demo.settings },
    theme_snapshot: themeSnap,
    outstanding_amount: target.total_amount,
    auditLogs: [
      ...(target.auditLogs || []),
      {
        id: `aud-${target.id}-issued`,
        action: 'issued',
        created_at: '2026-12-18T09:22:00.000Z',
        note: `Issued ${issuedNumber} and deducted stocked quantities`,
      },
    ],
  };

  return {
    ...state,
    highlightedInvoiceId: target.id,
    demo: {
      ...demo,
      products: updatedProducts,
      movements: [...newMovements, ...demo.movements],
      invoices: demo.invoices.map((inv) =>
        inv.id === target.id ? issuedInvoice : inv
      ),
    },
  };
}

export function applyHeroSelectTheme(state, themeId = 'theme-bold_ledger') {
  const { demo } = state;
  const targetTheme = demo.themes.find((t) => t.id === themeId);
  if (!targetTheme) return state;

  return {
    ...state,
    demo: {
      ...demo,
      activeThemeId: targetTheme.id,
    },
  };
}

export function applyHeroSelectPalette(state, paletteId = 'emerald-amber') {
  const { demo } = state;
  const palette = HERO_DEMO_COLOR_PALETTES.find((p) => p.id === paletteId);
  if (!palette) return state;

  const updatedThemes = demo.themes.map((t) =>
    t.id === demo.activeThemeId
      ? {
          ...t,
          primary_color: palette.primary_color,
          accent_color: palette.accent_color,
        }
      : t
  );

  return {
    ...state,
    selectedPaletteId: palette.id,
    demo: {
      ...demo,
      themes: updatedThemes,
    },
  };
}

export function advanceHeroDemoStep(state) {
  const currentStep = HERO_DEMO_STEPS[state.stepIndex] || HERO_DEMO_STEPS[0];
  let nextState = state;

  switch (currentStep.onAdvance) {
    case 'stock_in':
      nextState = applyHeroStockIn(state);
      break;
    case 'add_customer':
      nextState = applyHeroAddCustomer(state);
      break;
    case 'create_draft':
      nextState = applyHeroCreateDraftInvoice(state);
      break;
    case 'issue_invoice':
      nextState = applyHeroIssueInvoice(state);
      break;
    case 'select_theme':
      nextState = applyHeroSelectTheme(state, 'theme-bold_ledger');
      break;
    case 'select_color':
      nextState = applyHeroSelectPalette(state, 'emerald-amber');
      break;
    case 'reset_demo':
      return createHeroDemoState();
    default:
      break;
  }

  const nextIndex = (state.stepIndex + 1) % HERO_DEMO_STEPS.length;
  return {
    ...nextState,
    stepIndex: nextIndex,
  };
}
