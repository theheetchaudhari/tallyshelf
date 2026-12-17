import { supabase } from '../lib/supabase';
import { getUserErrorMessage } from '../utils/formatters';
import { createClientRequestId } from '../utils/invoiceCalculations';

const ASSET_FIELDS = [
  'logo_url',
  'signature_url',
  'background_image_url',
  'watermark_logo_url',
];

function isStoragePath(value) {
  if (!value || typeof value !== 'string') return false;
  return !/^(https?:\/\/|data:|blob:|\/)/i.test(value);
}

async function resolveThemeSignedUrls(theme) {
  if (!theme || typeof theme !== 'object') return theme;
  const paths = [];
  for (const field of ASSET_FIELDS) {
    if (isStoragePath(theme[field])) {
      paths.push(theme[field]);
    }
  }
  if (paths.length === 0) return theme;

  try {
    const { data, error } = await supabase.storage
      .from('invoice-assets')
      .createSignedUrls(paths, 3600);
    if (error || !Array.isArray(data)) return theme;

    const urlByPath = new Map();
    for (const item of data) {
      if (item?.path && item?.signedUrl) {
        urlByPath.set(item.path, item.signedUrl);
      }
    }

    const next = { ...theme };
    for (const field of ASSET_FIELDS) {
      if (isStoragePath(next[field]) && urlByPath.has(next[field])) {
        next[field] = urlByPath.get(next[field]);
      }
    }
    return next;
  } catch {
    return theme;
  }
}

export async function fetchInvoices(businessId) {
  if (!businessId) throw new Error('No active business workspace selected.');

  const { data, error } = await supabase
    .from('invoices')
    .select(
      'id, business_id, theme_id, customer_id, invoice_number, financial_year, status, payment_status, invoice_date, due_date, is_walk_in, customer_name, customer_company, customer_phone, customer_email, subtotal, overall_discount_type, overall_discount_value, overall_discount_amount, tax_rate, tax_amount, total_amount, amount_received, outstanding_amount, stock_deducted, stock_restored, issued_at, cancelled_at, created_at'
    )
    .eq('business_id', businessId)
    .order('invoice_date', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) throw new Error(getUserErrorMessage(error, 'Failed to load invoices.'));
  return data ?? [];
}

export async function fetchInvoiceThemes(businessId) {
  if (!businessId) throw new Error('No active business workspace selected.');

  const { data, error } = await supabase
    .from('invoice_themes')
    .select('*')
    .eq('business_id', businessId)
    .order('is_default', { ascending: false })
    .order('created_at', { ascending: true });

  if (error) throw new Error(getUserErrorMessage(error, 'Failed to load invoice themes.'));
  const themes = data ?? [];
  return Promise.all(themes.map((t) => resolveThemeSignedUrls(t)));
}

export async function fetchInvoiceDetail(businessId, invoiceId) {
  if (!businessId) throw new Error('No active business workspace selected.');
  if (!invoiceId) throw new Error('Invoice ID is required.');

  const [invoiceRes, itemsRes, paymentsRes, auditRes] = await Promise.all([
    supabase
      .from('invoices')
      .select('*')
      .eq('business_id', businessId)
      .eq('id', invoiceId)
      .maybeSingle(),
    supabase
      .from('invoice_items')
      .select(
        'id, business_id, invoice_id, product_id, sort_order, product_name_snapshot, sku_snapshot, stock_unit_snapshot, master_unit_price, unit_price, quantity, discount_type, discount_value, discount_amount, line_gross, line_total, issue_movement_id, restore_movement_id'
      )
      .eq('business_id', businessId)
      .eq('invoice_id', invoiceId)
      .order('sort_order', { ascending: true })
      .order('id', { ascending: true }),
    supabase
      .from('invoice_payments')
      .select(
        'id, business_id, invoice_id, amount, payment_date, payment_method, reference_number, notes, client_request_id, created_by, created_at'
      )
      .eq('business_id', businessId)
      .eq('invoice_id', invoiceId)
      .order('payment_date', { ascending: false })
      .order('created_at', { ascending: false }),
    supabase
      .from('invoice_audit_logs')
      .select('id, business_id, invoice_id, action, actor_id, details, created_at')
      .eq('business_id', businessId)
      .eq('invoice_id', invoiceId)
      .order('created_at', { ascending: false }),
  ]);

  if (invoiceRes.error) {
    throw new Error(getUserErrorMessage(invoiceRes.error, 'Failed to load invoice.'));
  }
  if (!invoiceRes.data) return null;
  if (itemsRes.error) {
    throw new Error(getUserErrorMessage(itemsRes.error, 'Failed to load invoice items.'));
  }
  if (paymentsRes.error) {
    throw new Error(getUserErrorMessage(paymentsRes.error, 'Failed to load invoice payments.'));
  }
  if (auditRes.error) {
    throw new Error(getUserErrorMessage(auditRes.error, 'Failed to load audit logs.'));
  }

  let invoice = invoiceRes.data;
  let draftTheme = null;

  if (invoice.theme_snapshot) {
    invoice = {
      ...invoice,
      theme_snapshot: await resolveThemeSignedUrls(invoice.theme_snapshot),
    };
  } else if (invoice.status === 'draft') {
    const themeQuery = invoice.theme_id
      ? supabase
          .from('invoice_themes')
          .select('*')
          .eq('business_id', businessId)
          .eq('id', invoice.theme_id)
          .maybeSingle()
      : supabase
          .from('invoice_themes')
          .select('*')
          .eq('business_id', businessId)
          .eq('is_default', true)
          .maybeSingle();

    const { data: themeData } = await themeQuery;
    if (themeData) {
      draftTheme = await resolveThemeSignedUrls(themeData);
    }
  }

  return {
    invoice,
    theme: draftTheme,
    items: itemsRes.data ?? [],
    payments: paymentsRes.data ?? [],
    auditLogs: auditRes.data ?? [],
  };
}

export async function fetchSelectableProducts(businessId) {
  if (!businessId) throw new Error('No active business workspace selected.');

  const { data, error } = await supabase
    .from('products')
    .select(
      'id, business_id, name, sku, stock_unit, price, purchase_price, image_url, is_active, archived_at, inventory_balances(quantity, low_stock_threshold)'
    )
    .eq('business_id', businessId)
    .is('archived_at', null)
    .eq('is_active', true)
    .order('name', { ascending: true });

  if (error) throw new Error(getUserErrorMessage(error, 'Failed to load products.'));

  return (data ?? []).map((p) => {
    const bal = Array.isArray(p.inventory_balances)
      ? p.inventory_balances[0]
      : p.inventory_balances;
    return {
      id: p.id,
      name: p.name,
      sku: p.sku,
      stock_unit: p.stock_unit || 'pcs',
      price: p.price !== null && p.price !== undefined ? Number(p.price) : null,
      image_url: p.image_url,
      is_active: p.is_active ?? true,
      available_quantity: bal?.quantity !== undefined && bal?.quantity !== null ? Number(bal.quantity) : 0,
      low_stock_threshold:
        bal?.low_stock_threshold !== undefined && bal?.low_stock_threshold !== null
          ? Number(bal.low_stock_threshold)
          : 0,
    };
  });
}

export async function fetchCustomersForAutofill(businessId) {
  if (!businessId) throw new Error('No active business workspace selected.');

  const { data, error } = await supabase
    .from('customers')
    .select(
      'id, business_id, name, company_name, phone, email, billing_address, tax_id, is_active'
    )
    .eq('business_id', businessId)
    .eq('is_active', true)
    .order('name', { ascending: true })
    .limit(300);

  if (error) throw new Error(getUserErrorMessage(error, 'Failed to load customers.'));
  return data ?? [];
}

export async function saveInvoiceDraft(businessId, payload, invoiceId = null) {
  if (!businessId) throw new Error('No active business workspace selected.');

  const { data, error } = await supabase.rpc('save_invoice_draft', {
    p_business_id: businessId,
    p_payload: payload,
    p_invoice_id: invoiceId || null,
  });

  if (error) {
    throw new Error(getUserErrorMessage(error, 'Failed to save invoice draft.'));
  }
  return data;
}

export async function deleteInvoiceDraft(businessId, invoiceId) {
  if (!businessId) throw new Error('No active business workspace selected.');
  if (!invoiceId) throw new Error('Draft invoice ID is required.');

  const { data, error } = await supabase.rpc('delete_invoice_draft', {
    p_business_id: businessId,
    p_invoice_id: invoiceId,
  });

  if (error) {
    throw new Error(getUserErrorMessage(error, 'Failed to delete draft invoice.'));
  }
  return data;
}

export async function issueInvoice(businessId, invoiceId, issueRequestId) {
  if (!businessId) throw new Error('No active business workspace selected.');
  if (!invoiceId) throw new Error('Invoice ID is required.');

  const { data, error } = await supabase.rpc('issue_invoice', {
    p_business_id: businessId,
    p_invoice_id: invoiceId,
    p_issue_request_id: issueRequestId || createClientRequestId(),
  });

  if (error) {
    throw new Error(getUserErrorMessage(error, 'Failed to issue invoice.'));
  }
  return data;
}

export async function recordInvoicePayment({
  businessId,
  invoiceId,
  amount,
  paymentDate,
  paymentMethod,
  referenceNumber,
  notes,
  clientRequestId,
}) {
  if (!businessId) throw new Error('No active business workspace selected.');
  if (!invoiceId) throw new Error('Invoice ID is required.');

  const { data, error } = await supabase.rpc('record_invoice_payment', {
    p_business_id: businessId,
    p_invoice_id: invoiceId,
    p_amount: Number(amount),
    p_payment_date: paymentDate,
    p_payment_method: paymentMethod,
    p_reference_number: referenceNumber || null,
    p_notes: notes || null,
    p_client_request_id: clientRequestId || createClientRequestId(),
  });

  if (error) {
    throw new Error(getUserErrorMessage(error, 'Failed to record payment.'));
  }
  return data;
}

export async function cancelInvoice({
  businessId,
  invoiceId,
  reason,
  confirmRestoreStock,
  cancelRequestId,
}) {
  if (!businessId) throw new Error('No active business workspace selected.');
  if (!invoiceId) throw new Error('Invoice ID is required.');

  const { data, error } = await supabase.rpc('cancel_invoice', {
    p_business_id: businessId,
    p_invoice_id: invoiceId,
    p_reason: reason,
    p_confirm_restore_stock: Boolean(confirmRestoreStock),
    p_cancel_request_id: cancelRequestId || createClientRequestId(),
  });

  if (error) {
    throw new Error(getUserErrorMessage(error, 'Failed to cancel invoice.'));
  }
  return data;
}
