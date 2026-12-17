import { supabase } from '../lib/supabase.js';
import { getUserErrorMessage } from '../utils/formatters.js';

export const ACTIVE_WORKSPACE_STORAGE_KEY = 'tallyshelf_active_business_id';

const ALLOWED_BUSINESS_FIELDS = [
  'name',
  'legal_name',
  'tagline',
  'address_line1',
  'address_line2',
  'city',
  'state',
  'postal_code',
  'country',
  'phone',
  'email',
  'website',
  'tax_id',
  'pan',
  'state_code',
  'bank_name',
  'bank_account_name',
  'bank_account_number',
  'bank_routing_code',
  'upi_id',
];

const ALLOWED_SETTINGS_FIELDS = [
  'sku_prefix',
  'invoice_prefix',
  'financial_year_type',
  'currency_code',
  'currency_locale',
  'is_tax_registered',
  'tax_enabled',
  'tax_confirmed_with_accountant',
  'tax_label',
  'default_tax_rate',
  'default_terms',
  'default_footer',
];

/**
 * Converts a business name into a valid lowercase hyphenated slug matching
 * `^[a-z0-9]+(?:-[a-z0-9]+)*$`.
 */
export function slugifyBusinessName(name) {
  const base = String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');

  return base || 'workspace';
}

/**
 * Extracts a created business UUID from varied Supabase RPC return shapes.
 */
export function extractCreatedBusinessId(rpcData) {
  if (!rpcData) return null;
  if (typeof rpcData === 'string') return rpcData;
  if (Array.isArray(rpcData)) {
    return extractCreatedBusinessId(rpcData[0]);
  }
  if (typeof rpcData === 'object') {
    return (
      rpcData.business_id ||
      rpcData.id ||
      rpcData.business?.id ||
      null
    );
  }
  return null;
}

/**
 * Normalizes a `business_memberships` row joined with `businesses` and `business_settings`.
 */
export function normalizeWorkspaceRow(row) {
  if (!row) return null;
  const rawBusiness = Array.isArray(row.businesses)
    ? row.businesses[0]
    : row.businesses;

  if (!rawBusiness) return null;

  const rawSettings = Array.isArray(rawBusiness.business_settings)
    ? rawBusiness.business_settings[0] || null
    : rawBusiness.business_settings || null;

  const { business_settings: _ignoredSettings, ...business } = rawBusiness;

  const membership = {
    id: row.id,
    business_id: row.business_id ?? business.id,
    user_id: row.user_id,
    role: row.role,
    status: row.status,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };

  return {
    membershipId: row.id,
    businessId: membership.business_id,
    userId: row.user_id,
    role: row.role,
    status: row.status,
    business,
    settings: rawSettings,
    membership,
  };
}

/**
 * Resolves the active workspace from ordered candidate business IDs, falling back to the first workspace.
 */
export function resolveActiveWorkspace(workspaces = [], candidateIds = []) {
  if (!Array.isArray(workspaces) || workspaces.length === 0) {
    return null;
  }

  for (const candidateId of candidateIds) {
    if (!candidateId) continue;
    const match = workspaces.find((w) => w.businessId === candidateId);
    if (match) return match;
  }

  return workspaces[0];
}

/**
 * Checks whether `activeRole` satisfies a required role string or list of allowed roles.
 */
export function checkWorkspaceRole(activeRole, roles) {
  if (!activeRole || !roles) return false;
  const normalizedActive = String(activeRole).trim().toLowerCase();
  const allowedList = Array.isArray(roles) ? roles : [roles];
  return allowedList.some(
    (role) => String(role).trim().toLowerCase() === normalizedActive
  );
}

/**
 * Filters a business update object to allowed mutable columns.
 */
export function cleanBusinessPayload(payload = {}) {
  const cleaned = {};
  for (const key of ALLOWED_BUSINESS_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(payload, key) && payload[key] !== undefined) {
      const value = payload[key];
      cleaned[key] = typeof value === 'string' ? value.trim() : value;
    }
  }
  return cleaned;
}

/**
 * Filters a business settings update object to allowed mutable columns.
 */
export function cleanBusinessSettingsPayload(payload = {}) {
  const cleaned = {};
  for (const key of ALLOWED_SETTINGS_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(payload, key) && payload[key] !== undefined) {
      const value = payload[key];
      if (key === 'default_tax_rate') {
        cleaned[key] = Number(value);
      } else if (typeof value === 'string') {
        cleaned[key] = value.trim();
      } else {
        cleaned[key] = value;
      }
    }
  }
  return cleaned;
}

/**
 * Maps Supabase / Postgres workspace errors to clear user-facing messages.
 */
export function mapWorkspaceError(error, fallback = 'Workspace operation failed.') {
  if (!error) return fallback;
  const raw = error.message || error.details || error.error_description || '';
  if (error.code === '23505' && /slug/i.test(raw)) {
    return 'A workspace with this URL slug already exists. Please choose a different slug.';
  }
  if (/last.*owner|sole.*owner|at least one.*owner/i.test(raw)) {
    return 'A workspace must keep at least one active owner.';
  }
  if (/tax_id|tax_confirmed|is_tax_registered/i.test(raw)) {
    return 'Enabling tax requires tax registration, accountant confirmation, and a valid Tax ID.';
  }
  return getUserErrorMessage(error, fallback);
}

/**
 * Loads all active business memberships (with business + settings) for the authenticated user.
 */
export async function fetchUserWorkspaces(userId) {
  let query = supabase
    .from('business_memberships')
    .select(
      `
      id,
      business_id,
      user_id,
      role,
      status,
      created_at,
      updated_at,
      businesses!inner (
        *,
        business_settings (*)
      )
    `
    )
    .eq('status', 'active')
    .eq('businesses.is_active', true)
    .order('created_at', { ascending: true });

  if (userId) {
    query = query.eq('user_id', userId);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(mapWorkspaceError(error, 'Failed to load workspaces.'));
  }

  return (data || []).map(normalizeWorkspaceRow).filter(Boolean);
}

/**
 * Atomically provisions a new business workspace via `create_business_workspace`.
 */
export async function createBusinessWorkspace(payload = {}) {
  const name = String(payload.p_name ?? payload.name ?? '').trim();
  if (!name) {
    throw new Error('Business name is required.');
  }

  const legalName = String(
    payload.p_legal_name ?? payload.legalName ?? payload.legal_name ?? name
  ).trim() || name;

  const rawSlug = payload.p_slug ?? payload.slug;
  const slug = rawSlug ? slugifyBusinessName(rawSlug) : slugifyBusinessName(name);

  const rpcPayload = {
    p_name: name,
    p_legal_name: legalName,
    p_slug: slug,
    p_currency_code: String(
      payload.p_currency_code ?? payload.currencyCode ?? payload.currency_code ?? 'INR'
    )
      .trim()
      .toUpperCase(),
    p_financial_year_type:
      payload.p_financial_year_type ??
      payload.financialYearType ??
      payload.financial_year_type ??
      'apr_mar',
    p_sku_prefix: String(
      payload.p_sku_prefix ?? payload.skuPrefix ?? payload.sku_prefix ?? 'SKU-'
    ).trim(),
    p_invoice_prefix: String(
      payload.p_invoice_prefix ?? payload.invoicePrefix ?? payload.invoice_prefix ?? 'INV'
    ).trim(),
  };

  const { data, error } = await supabase.rpc('create_business_workspace', rpcPayload);
  if (error) {
    throw new Error(mapWorkspaceError(error, 'Failed to create business workspace.'));
  }

  return data;
}

/**
 * Persists the user's default business ID via `set_default_business`.
 */
export async function setDefaultBusiness(businessId) {
  if (!businessId) {
    throw new Error('Business ID is required.');
  }
  const { data, error } = await supabase.rpc('set_default_business', {
    p_business_id: businessId,
  });
  if (error) {
    throw new Error(mapWorkspaceError(error, 'Failed to set default workspace.'));
  }
  return data;
}

/**
 * Updates business legal/contact/bank profile fields via `update_business`.
 */
export async function updateBusiness(businessId, payload) {
  if (!businessId) {
    throw new Error('Business ID is required.');
  }
  const cleaned = cleanBusinessPayload(payload);
  const { data, error } = await supabase.rpc('update_business', {
    p_business_id: businessId,
    p_payload: cleaned,
  });
  if (error) {
    throw new Error(mapWorkspaceError(error, 'Failed to update business profile.'));
  }
  return data;
}

/**
 * Updates operational and tax settings via `update_business_settings`.
 */
export async function updateBusinessSettings(businessId, payload) {
  if (!businessId) {
    throw new Error('Business ID is required.');
  }
  const cleaned = cleanBusinessSettingsPayload(payload);
  const { data, error } = await supabase.rpc('update_business_settings', {
    p_business_id: businessId,
    p_payload: cleaned,
  });
  if (error) {
    throw new Error(mapWorkspaceError(error, 'Failed to update workspace settings.'));
  }
  return data;
}

/**
 * Lists workspace team members via `list_business_members`.
 */
export async function listBusinessMembers(businessId) {
  if (!businessId) {
    throw new Error('Business ID is required.');
  }
  const { data, error } = await supabase.rpc('list_business_members', {
    p_business_id: businessId,
  });
  if (error) {
    throw new Error(mapWorkspaceError(error, 'Failed to load workspace members.'));
  }
  return Array.isArray(data) ? data : [];
}

/**
 * Invites, updates roles/status, or removes a workspace member via `manage_business_membership`.
 */
export async function manageBusinessMembership(paramsOrBusinessId, maybePayload) {
  const params =
    typeof paramsOrBusinessId === 'string'
      ? { businessId: paramsOrBusinessId, ...(maybePayload || {}) }
      : { ...(paramsOrBusinessId || {}) };

  const businessId = params.p_business_id ?? params.businessId ?? params.business_id;
  const action = params.p_action ?? params.action;

  if (!businessId || !action) {
    throw new Error('Business ID and membership action are required.');
  }

  const rpcArgs = {
    p_business_id: businessId,
    p_action: action,
  };

  const userId = params.p_user_id ?? params.userId ?? params.user_id;
  const email = params.p_email ?? params.email;
  const role = params.p_role ?? params.role;
  const status = params.p_status ?? params.status;

  if (userId !== undefined && userId !== null && userId !== '') {
    rpcArgs.p_user_id = userId;
  }
  if (email !== undefined && email !== null && String(email).trim() !== '') {
    rpcArgs.p_email = String(email).trim().toLowerCase();
  }
  if (role !== undefined && role !== null && role !== '') {
    rpcArgs.p_role = role;
  }
  if (status !== undefined && status !== null && status !== '') {
    rpcArgs.p_status = status;
  }

  const { data, error } = await supabase.rpc('manage_business_membership', rpcArgs);
  if (error) {
    throw new Error(mapWorkspaceError(error, 'Failed to update workspace membership.'));
  }
  return data;
}
