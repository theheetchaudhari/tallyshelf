import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { createInitialDemoState } from './demoSeedData';
import { addQuantities, roundQuantity } from '../utils/inventoryMetrics';
import {
  calculateInvoiceTotals,
  calculateLineTotals,
  computeStockShortfalls,
  getTodayISODate,
  roundMoney,
} from '../utils/invoiceCalculations';

const DemoContext = createContext(null);

export function DemoProvider({ children }) {
  const [state, setState] = useState(() => createInitialDemoState());

  const resetDemo = useCallback(() => {
    setState(createInitialDemoState());
  }, []);

  const activeTheme = useMemo(
    () => state.themes.find((t) => t.id === state.activeThemeId) || state.themes[0],
    [state.themes, state.activeThemeId]
  );

  const recordDemoStockIn = useCallback(({ productId, quantity, reason }) => {
    const qty = roundQuantity(quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new Error('Stock-in quantity must be greater than zero.');
    }

    setState((prev) => {
      const target = prev.products.find((p) => p.id === productId);
      if (!target) throw new Error('Product not found in demo catalog.');

      const before = roundQuantity(target.quantity);
      const after = addQuantities(before, qty);

      const updatedProducts = prev.products.map((p) =>
        p.id === productId ? { ...p, quantity: after } : p
      );

      const movement = {
        id: `mov-demo-${Date.now()}`,
        product_id: target.id,
        product_name: target.name,
        sku: target.sku,
        stock_unit: target.stock_unit,
        movement_type: 'stock_in',
        quantity_delta: qty,
        quantity_before: before,
        quantity_after: after,
        reason: (reason || '').trim() || 'Demo stock replenishment',
        created_at: new Date().toISOString(),
        actor_label: 'Demo Visitor',
      };

      return {
        ...prev,
        products: updatedProducts,
        movements: [movement, ...prev.movements],
      };
    });
  }, []);

  const recordDemoAdjustment = useCallback(({ productId, delta, reason }) => {
    const cleanDelta = roundQuantity(delta);
    if (!Number.isFinite(cleanDelta) || cleanDelta === 0) {
      throw new Error('Adjustment quantity cannot be zero.');
    }

    setState((prev) => {
      const target = prev.products.find((p) => p.id === productId);
      if (!target) throw new Error('Product not found in demo catalog.');

      const before = roundQuantity(target.quantity);
      const after = addQuantities(before, cleanDelta);
      if (after < 0) {
        throw new Error(`Adjustment would bring ${target.name} below 0 ${target.stock_unit}.`);
      }

      const updatedProducts = prev.products.map((p) =>
        p.id === productId ? { ...p, quantity: after } : p
      );

      const movement = {
        id: `mov-demo-${Date.now()}`,
        product_id: target.id,
        product_name: target.name,
        sku: target.sku,
        stock_unit: target.stock_unit,
        movement_type: 'adjustment',
        quantity_delta: cleanDelta,
        quantity_before: before,
        quantity_after: after,
        reason: (reason || '').trim() || 'Demo stock count adjustment',
        created_at: new Date().toISOString(),
        actor_label: 'Demo Visitor',
      };

      return {
        ...prev,
        products: updatedProducts,
        movements: [movement, ...prev.movements],
      };
    });
  }, []);

  const addDemoCustomer = useCallback((input) => {
    const name = String(input.name || '').trim();
    if (!name) throw new Error('Customer name is required.');

    const newCustomer = {
      id: `cust-demo-${Date.now()}`,
      name,
      company_name: String(input.company_name || '').trim(),
      email: String(input.email || '').trim(),
      phone: String(input.phone || '').trim(),
      tax_id: String(input.tax_id || '').trim(),
      billing_address: String(input.billing_address || '').trim(),
      city: String(input.city || '').trim(),
      state: String(input.state || '').trim(),
      postal_code: String(input.postal_code || '').trim(),
      is_active: true,
      created_at: new Date().toISOString(),
    };

    setState((prev) => ({
      ...prev,
      customers: [newCustomer, ...prev.customers],
    }));
    return newCustomer;
  }, []);

  const recordDemoPayment = useCallback(({ invoiceId, amount, paymentMethod, referenceNote }) => {
    const payAmount = roundMoney(amount);
    if (!Number.isFinite(payAmount) || payAmount <= 0) {
      throw new Error('Payment amount must be greater than zero.');
    }

    setState((prev) => {
      const target = prev.invoices.find((inv) => inv.id === invoiceId);
      if (!target) throw new Error('Invoice not found.');
      if (target.status !== 'issued') {
        throw new Error('Payments can only be recorded on issued invoices.');
      }
      if (payAmount > target.outstanding_amount + 0.001) {
        throw new Error('Payment exceeds the remaining outstanding balance.');
      }

      const nextReceived = roundMoney(target.amount_received + payAmount);
      const nextOutstanding = Math.max(0, roundMoney(target.total_amount - nextReceived));
      const nextPaymentStatus = nextOutstanding <= 0 ? 'paid' : 'partial';

      const paymentRow = {
        id: `pay-demo-${Date.now()}`,
        amount: payAmount,
        payment_date: getTodayISODate(),
        payment_method: paymentMethod || 'Bank Transfer',
        reference_note: (referenceNote || '').trim() || 'Sample payment entry',
      };

      const auditRow = {
        id: `aud-demo-${Date.now()}`,
        action: 'payment_recorded',
        created_at: new Date().toISOString(),
        note: `Recorded ${payAmount.toFixed(2)} via ${paymentRow.payment_method}`,
      };

      return {
        ...prev,
        invoices: prev.invoices.map((inv) =>
          inv.id === invoiceId
            ? {
                ...inv,
                amount_received: nextReceived,
                outstanding_amount: nextOutstanding,
                payment_status: nextPaymentStatus,
                payments: [...(inv.payments || []), paymentRow],
                auditLogs: [...(inv.auditLogs || []), auditRow],
              }
            : inv
        ),
      };
    });
  }, []);

  const issueDemoInvoice = useCallback((invoiceId) => {
    setState((prev) => {
      const target = prev.invoices.find((inv) => inv.id === invoiceId);
      if (!target) throw new Error('Invoice not found.');
      if (target.status !== 'draft') {
        throw new Error('Only draft invoices can be issued.');
      }

      const productMap = new Map(
        prev.products.map((p) => [p.id, { ...p, available_quantity: p.quantity }])
      );
      const shortfalls = computeStockShortfalls(target.items, productMap);
      if (shortfalls.length > 0) {
        const first = shortfalls[0];
        throw new Error(
          `Insufficient stock for ${first.name}: need ${first.requested} ${first.unit}, available ${first.available} ${first.unit}.`
        );
      }

      const seqStr = String(prev.nextInvoiceSeq).padStart(4, '0');
      const nextNumber = `INV/26-27/${seqStr}`;
      const themeSnap =
        prev.themes.find((t) => t.id === prev.activeThemeId) || prev.themes[0];

      const newMovements = [];
      let updatedProducts = [...prev.products];

      for (const item of target.items) {
        const prodIndex = updatedProducts.findIndex((p) => p.id === item.product_id);
        if (prodIndex === -1) continue;
        const prod = updatedProducts[prodIndex];
        const before = roundQuantity(prod.quantity);
        const after = Math.max(0, addQuantities(before, -roundQuantity(item.quantity)));
        updatedProducts[prodIndex] = { ...prod, quantity: after };
        newMovements.push({
          id: `mov-demo-${Date.now()}-${item.product_id}`,
          product_id: prod.id,
          product_name: prod.name,
          sku: prod.sku,
          stock_unit: prod.stock_unit,
          movement_type: 'invoice_sale',
          quantity_delta: -roundQuantity(item.quantity),
          quantity_before: before,
          quantity_after: after,
          reason: `Invoice ${nextNumber} issued to ${target.customer_name}`,
          created_at: new Date().toISOString(),
          actor_label: 'Demo Visitor',
        });
      }

      const issuedInvoice = {
        ...target,
        invoice_number: nextNumber,
        status: 'issued',
        payment_status: 'unpaid',
        business_snapshot: { ...prev.business, ...prev.settings },
        theme_snapshot: themeSnap,
        outstanding_amount: target.total_amount,
        auditLogs: [
          ...(target.auditLogs || []),
          {
            id: `aud-demo-${Date.now()}`,
            action: 'issued',
            created_at: new Date().toISOString(),
            note: `Issued ${nextNumber} and deducted stocked quantities`,
          },
        ],
      };

      return {
        ...prev,
        products: updatedProducts,
        movements: [...newMovements, ...prev.movements],
        invoices: prev.invoices.map((inv) => (inv.id === invoiceId ? issuedInvoice : inv)),
        nextInvoiceSeq: prev.nextInvoiceSeq + 1,
      };
    });
  }, []);

  const createDemoDraftInvoice = useCallback(({ customerId, productId, quantity, notes }) => {
    const qty = roundQuantity(quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new Error('Quantity must be greater than zero.');
    }

    let createdId = null;
    setState((prev) => {
      const customer = prev.customers.find((c) => c.id === customerId) || prev.customers[0];
      const product = prev.products.find((p) => p.id === productId);
      if (!product) throw new Error('Please choose a product.');

      const rawItems = [
        {
          product_id: product.id,
          product_name_snapshot: product.name,
          sku_snapshot: product.sku,
          stock_unit_snapshot: product.stock_unit,
          quantity: qty,
          unit_price: product.price,
          master_unit_price: product.price,
          discount_type: 'none',
          discount_value: 0,
        },
      ];

      const computed = calculateInvoiceTotals({
        items: rawItems,
        overallDiscountType: 'none',
        overallDiscountValue: 0,
        taxEnabled: true,
        taxRate: prev.settings.default_tax_rate,
      });

      const id = `inv-demo-${Date.now()}`;
      createdId = id;
      const seqStr = String(prev.nextInvoiceSeq).padStart(4, '0');
      const customerAddress = [
        customer.billing_address,
        customer.city,
        customer.state,
        customer.postal_code,
      ]
        .filter(Boolean)
        .join(', ');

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

      const draft = {
        id,
        business_id: prev.business.id,
        invoice_number: `DRAFT-${seqStr}`,
        status: 'draft',
        payment_status: 'unpaid',
        invoice_date: getTodayISODate(),
        due_date: getTodayISODate(),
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
        tax_label: prev.settings.tax_label,
        tax_rate: computed.taxRate,
        tax_amount: computed.taxAmount,
        total_amount: computed.totalAmount,
        amount_received: 0,
        outstanding_amount: computed.totalAmount,
        notes: (notes || '').trim() || 'Sample draft invoice created in demo',
        terms_and_conditions: prev.settings.default_terms,
        items: computedItems,
        payments: [],
        auditLogs: [
          {
            id: `aud-demo-${Date.now()}`,
            action: 'draft_created',
            created_at: new Date().toISOString(),
            note: 'Sample draft created in browser demo',
          },
        ],
      };

      return {
        ...prev,
        invoices: [draft, ...prev.invoices],
        nextInvoiceSeq: prev.nextInvoiceSeq + 1,
      };
    });

    return createdId;
  }, []);

  const selectDemoTheme = useCallback((themeId) => {
    setState((prev) => ({
      ...prev,
      activeThemeId: themeId,
    }));
  }, []);

  const updateDemoTheme = useCallback((themeId, patch) => {
    setState((prev) => ({
      ...prev,
      themes: prev.themes.map((t) => (t.id === themeId ? { ...t, ...patch } : t)),
    }));
  }, []);

  const value = useMemo(
    () => ({
      ...state,
      activeTheme,
      resetDemo,
      recordDemoStockIn,
      recordDemoAdjustment,
      addDemoCustomer,
      recordDemoPayment,
      issueDemoInvoice,
      createDemoDraftInvoice,
      selectDemoTheme,
      updateDemoTheme,
    }),
    [
      state,
      activeTheme,
      resetDemo,
      recordDemoStockIn,
      recordDemoAdjustment,
      addDemoCustomer,
      recordDemoPayment,
      issueDemoInvoice,
      createDemoDraftInvoice,
      selectDemoTheme,
      updateDemoTheme,
    ]
  );

  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>;
}

export function useDemo() {
  const ctx = useContext(DemoContext);
  if (!ctx) {
    throw new Error('useDemo must be used inside DemoProvider');
  }
  return ctx;
}
