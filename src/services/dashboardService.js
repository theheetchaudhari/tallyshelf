import { supabase } from '../lib/supabase';
import { getUserErrorMessage } from '../utils/formatters';
import { fetchInventoryItems } from './inventoryService';
import { fetchInvoices } from './invoiceService';
import {
  computeDashboardAnalytics,
  computeDashboardMonthlySummary,
} from '../utils/dashboardMetrics';

/**
 * Fetch and aggregate all database-backed analytics for a business workspace dashboard.
 */
export async function fetchDashboardAnalytics(businessId, { locale = 'en-IN' } = {}) {
  if (!businessId) {
    throw new Error('No active business workspace selected.');
  }

  const [inventoryItems, invoices, customersRes] = await Promise.all([
    fetchInventoryItems(businessId),
    fetchInvoices(businessId),
    supabase
      .from('customers')
      .select('id', { count: 'exact', head: true })
      .eq('business_id', businessId)
      .eq('is_active', true),
  ]);

  if (customersRes.error) {
    throw new Error(
      getUserErrorMessage(customersRes.error, 'Failed to load active customer count.')
    );
  }

  const customersCount = customersRes.count ?? 0;
  const analytics = computeDashboardAnalytics({
    inventoryItems,
    invoices,
    customersCount,
    locale,
  });

  const monthlySummary =
    analytics.monthlySummary ?? computeDashboardMonthlySummary(invoices, locale);

  return {
    ...analytics,
    monthlySummary,
  };
}
