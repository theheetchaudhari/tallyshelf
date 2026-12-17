import { supabase } from '../lib/supabase';
import { getUserErrorMessage } from '../utils/formatters';

const CUSTOMER_COLUMNS =
  'id, business_id, name, company_name, phone, email, billing_address, tax_id, notes, is_active, created_by, created_at, updated_at';

function mapCustomerError(error, fallback) {
  if (!error) return new Error(fallback);
  if (error.code === '23505') {
    return new Error(
      'A customer with this name and phone number already exists in this workspace.'
    );
  }
  return new Error(getUserErrorMessage(error, fallback));
}

function normalizeCustomerPayload(payload) {
  const name = String(payload?.name || '').trim();
  if (!name) {
    throw new Error('Customer name is required.');
  }
  return {
    name,
    company_name: String(payload?.company_name || '').trim() || null,
    phone: String(payload?.phone || '').trim() || null,
    email: String(payload?.email || '').trim() || null,
    billing_address: String(payload?.billing_address || '').trim() || null,
    tax_id: String(payload?.tax_id || '').trim().toUpperCase() || null,
    notes: String(payload?.notes || '').trim() || null,
    is_active: payload?.is_active !== undefined ? Boolean(payload.is_active) : true,
  };
}

export async function fetchCustomers(businessId, { includeInactive = true } = {}) {
  if (!businessId) throw new Error('No active business workspace selected.');

  let query = supabase
    .from('customers')
    .select(CUSTOMER_COLUMNS)
    .eq('business_id', businessId)
    .order('created_at', { ascending: false });

  if (!includeInactive) {
    query = query.eq('is_active', true);
  }

  const { data, error } = await query;
  if (error) throw mapCustomerError(error, 'Failed to load customers.');
  return data ?? [];
}

export async function fetchCustomerInvoices(businessId, customerId) {
  if (!businessId || !customerId) return [];

  const { data, error } = await supabase
    .from('invoices')
    .select(
      'id, invoice_number, status, payment_status, invoice_date, total_amount, amount_received, outstanding_amount'
    )
    .eq('business_id', businessId)
    .eq('customer_id', customerId)
    .order('invoice_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) throw mapCustomerError(error, 'Failed to load customer invoices.');
  return data ?? [];
}

export async function createCustomer(businessId, userId, payload) {
  if (!businessId) throw new Error('No active business workspace selected.');
  if (!userId) throw new Error('You must be signed in to create a customer.');

  const fields = normalizeCustomerPayload(payload);

  const { data, error } = await supabase
    .from('customers')
    .insert({
      ...fields,
      business_id: businessId,
      created_by: userId,
    })
    .select(CUSTOMER_COLUMNS)
    .single();

  if (error) throw mapCustomerError(error, 'Failed to create customer.');
  return data;
}

export async function updateCustomer(businessId, customerId, payload) {
  if (!businessId) throw new Error('No active business workspace selected.');
  if (!customerId) throw new Error('Customer ID is required.');

  const fields = normalizeCustomerPayload(payload);

  const { data, error } = await supabase
    .from('customers')
    .update(fields)
    .eq('id', customerId)
    .eq('business_id', businessId)
    .select(CUSTOMER_COLUMNS)
    .single();

  if (error) throw mapCustomerError(error, 'Failed to update customer.');
  return data;
}

export async function toggleCustomerActive(businessId, customerId, isActive) {
  if (!businessId) throw new Error('No active business workspace selected.');
  if (!customerId) throw new Error('Customer ID is required.');

  const { data, error } = await supabase
    .from('customers')
    .update({ is_active: Boolean(isActive) })
    .eq('id', customerId)
    .eq('business_id', businessId)
    .select(CUSTOMER_COLUMNS)
    .single();

  if (error) throw mapCustomerError(error, 'Failed to update customer status.');
  return data;
}

export async function deleteCustomer(businessId, customerId) {
  if (!businessId) throw new Error('No active business workspace selected.');
  if (!customerId) throw new Error('Customer ID is required.');

  const { error } = await supabase
    .from('customers')
    .delete()
    .eq('id', customerId)
    .eq('business_id', businessId);

  if (error) throw mapCustomerError(error, 'Failed to delete customer.');
  return true;
}
