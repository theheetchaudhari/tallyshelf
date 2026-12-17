import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Loader2,
  LogOut,
  Rocket,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useWorkspace } from '../contexts/WorkspaceContext';
import { slugifyBusinessName } from '../services/workspaceService';

export default function OnboardingWorkspacePage() {
  const navigate = useNavigate();
  const { user, profile, signOut } = useAuth();
  const { workspaces, createWorkspace } = useWorkspace();

  const [name, setName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [currencyCode, setCurrencyCode] = useState('INR');
  const [financialYearType, setFinancialYearType] = useState('apr_mar');
  const [skuPrefix, setSkuPrefix] = useState('SKU-');
  const [invoicePrefix, setInvoicePrefix] = useState('INV');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleNameChange = (value) => {
    setName(value);
    if (!slugEdited) {
      setSlug(value.trim() ? slugifyBusinessName(value) : '');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const trimmedName = name.trim();
    const trimmedSku = skuPrefix.trim();
    const trimmedInv = invoicePrefix.trim();

    if (!trimmedName) {
      setError('Business display name is required.');
      return;
    }
    if (!trimmedSku || /\s/.test(trimmedSku) || trimmedSku.length > 12) {
      setError('SKU prefix must be 1-12 characters with no spaces.');
      return;
    }
    if (!trimmedInv || /[\s/]/.test(trimmedInv) || trimmedInv.length > 12) {
      setError('Invoice prefix must be 1-12 characters without spaces or "/".');
      return;
    }

    setSubmitting(true);
    try {
      await createWorkspace({
        p_name: trimmedName,
        p_legal_name: (legalName || trimmedName).trim(),
        p_slug: slugifyBusinessName(slug || trimmedName),
        p_currency_code: currencyCode,
        p_financial_year_type: financialYearType,
        p_sku_prefix: trimmedSku,
        p_invoice_prefix: trimmedInv,
      });
      navigate('/app', { replace: true });
    } catch (err) {
      setError(err.message || 'Failed to create workspace.');
    } finally {
      setSubmitting(false);
    }
  };

  const displayName =
    profile?.full_name || user?.user_metadata?.full_name || user?.email || 'User';

  return (
    <div className="min-h-screen bg-[#F1F5F9] flex flex-col">
      {/* Top Bar */}
      <header className="bg-white border-b border-[#E5E7EB] px-4 sm:px-8 h-[64px] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-[10px] bg-[#002848] text-white flex items-center justify-center font-bold text-[14px]">
            TS
          </div>
          <div>
            <p className="text-[14px] font-bold text-[#002848] leading-tight">
              Talley Shelf
            </p>
            <p className="text-[11px] text-[#64748B] leading-tight">
              Workspace Setup
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {workspaces.length > 0 && (
            <Link
              to="/app"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] border border-[#E5E7EB] text-[13px] font-semibold text-[#002848] hover:bg-[#F8FAFC]"
            >
              <ArrowLeft size={14} />
              Back to App
            </Link>
          )}
          <span className="hidden sm:inline text-[13px] text-[#64748B]">
            {displayName}
          </span>
          <button
            type="button"
            onClick={async () => {
              await signOut();
              navigate('/login', { replace: true });
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] border border-[#E5E7EB] text-[13px] font-semibold text-[#475569] hover:text-[#DC2626] hover:bg-[#FEF2F2]"
          >
            <LogOut size={14} />
            Sign Out
          </button>
        </div>
      </header>

      {/* Main Onboarding Card */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="bg-white rounded-[24px] border border-[#E5E7EB] shadow-sm w-full max-w-[640px] overflow-hidden">
          <div className="bg-[#002848] px-6 sm:px-8 py-6 text-white flex items-center gap-4">
            <div className="w-12 h-12 rounded-[14px] bg-[#009898] flex items-center justify-center shrink-0">
              <Building2 size={24} className="text-white" />
            </div>
            <div>
              <h1 className="text-[20px] sm:text-[22px] font-bold leading-tight">
                {workspaces.length === 0
                  ? 'Create Your First Business Workspace'
                  : 'Create Another Business Workspace'}
              </h1>
              <p className="text-[13px] text-[#CBD5E1] mt-1">
                Each workspace isolates products, stock ledgers, customers, and invoice sequences.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-5">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[13px] font-medium text-[#DC2626]"
              >
                <AlertCircle size={17} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label
                  htmlFor="onboarding-business-name"
                  className="block text-[13px] font-semibold text-[#002848] mb-1.5"
                >
                  Business Name *
                </label>
                <input
                  id="onboarding-business-name"
                  type="text"
                  required
                  disabled={submitting}
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="e.g. Northwind Hardware Co."
                  className="w-full h-[46px] px-4 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[15px] text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#009898]"
                />
              </div>

              <div>
                <label
                  htmlFor="onboarding-legal-name"
                  className="block text-[13px] font-semibold text-[#002848] mb-1.5"
                >
                  Legal Entity Name
                </label>
                <input
                  id="onboarding-legal-name"
                  type="text"
                  disabled={submitting}
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                  placeholder="Defaults to Business Name"
                  className="w-full h-[46px] px-4 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[14px] text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#009898]"
                />
              </div>

              <div>
                <label
                  htmlFor="onboarding-slug"
                  className="block text-[13px] font-semibold text-[#002848] mb-1.5"
                >
                  Workspace Slug *
                </label>
                <input
                  id="onboarding-slug"
                  type="text"
                  required
                  disabled={submitting}
                  value={slug}
                  onChange={(e) => {
                    setSlugEdited(true);
                    setSlug(e.target.value);
                  }}
                  placeholder="northwind-hardware-co"
                  className="w-full h-[46px] px-4 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[14px] font-mono text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#009898]"
                />
              </div>

              <div>
                <label
                  htmlFor="onboarding-currency"
                  className="block text-[13px] font-semibold text-[#002848] mb-1.5"
                >
                  Currency
                </label>
                <select
                  id="onboarding-currency"
                  disabled={submitting}
                  value={currencyCode}
                  onChange={(e) => setCurrencyCode(e.target.value)}
                  className="w-full h-[46px] px-3.5 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[14px] text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#009898]"
                >
                  <option value="INR">INR (₹) — Indian Rupee</option>
                  <option value="USD">USD ($) — US Dollar</option>
                  <option value="EUR">EUR (€) — Euro</option>
                  <option value="GBP">GBP (£) — British Pound</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="onboarding-fy"
                  className="block text-[13px] font-semibold text-[#002848] mb-1.5"
                >
                  Financial Year
                </label>
                <select
                  id="onboarding-fy"
                  disabled={submitting}
                  value={financialYearType}
                  onChange={(e) => setFinancialYearType(e.target.value)}
                  className="w-full h-[46px] px-3.5 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[14px] text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#009898]"
                >
                  <option value="apr_mar">Apr – Mar (e.g. 26-27)</option>
                  <option value="jan_dec">Jan – Dec (e.g. 2026)</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="onboarding-sku-prefix"
                  className="block text-[13px] font-semibold text-[#002848] mb-1.5"
                >
                  SKU Prefix
                </label>
                <input
                  id="onboarding-sku-prefix"
                  type="text"
                  maxLength={12}
                  disabled={submitting}
                  value={skuPrefix}
                  onChange={(e) => setSkuPrefix(e.target.value)}
                  className="w-full h-[46px] px-4 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[14px] font-mono text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#009898]"
                />
              </div>

              <div>
                <label
                  htmlFor="onboarding-invoice-prefix"
                  className="block text-[13px] font-semibold text-[#002848] mb-1.5"
                >
                  Invoice Prefix
                </label>
                <input
                  id="onboarding-invoice-prefix"
                  type="text"
                  maxLength={12}
                  disabled={submitting}
                  value={invoicePrefix}
                  onChange={(e) => setInvoicePrefix(e.target.value)}
                  className="w-full h-[46px] px-4 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[14px] font-mono text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#009898]"
                />
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end">
              <button
                id="onboarding-submit-btn"
                type="submit"
                disabled={submitting}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 h-[48px] rounded-[12px] bg-[#F88800] hover:bg-[#DC7600] text-white text-[15px] font-semibold transition-colors shadow-sm disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    Provisioning Workspace…
                  </>
                ) : (
                  <>
                    <Rocket size={18} />
                    Launch Workspace
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
