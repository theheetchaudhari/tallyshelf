import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Image as ImageIcon,
  Loader2,
  Lock,
  Palette,
  Plus,
  Save,
  Sparkles,
  Star,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { useWorkspace } from '../contexts/WorkspaceContext';
import InvoiceA4Preview from '../components/invoices/InvoiceA4Preview';
import {
  FONT_FAMILY_OPTIONS,
  POSITION_OPTIONS,
  TEMPLATE_PRESETS,
  WATERMARK_POSITIONS,
  calculateInvoiceTotals,
  getFinancialYear,
  getTodayISODate,
} from '../utils/invoiceCalculations';
import {
  deleteInvoiceTheme,
  fetchInvoiceThemesWithUrls,
  saveInvoiceTheme,
  setDefaultInvoiceTheme,
  uploadInvoiceAsset,
} from '../services/invoiceThemeService';

const SAMPLE_ITEMS = [
  {
    id: 'sample-1',
    product_name_snapshot: 'Industrial Packaging Tape 48mm (Box of 24)',
    sku_snapshot: 'TS-0014',
    stock_unit_snapshot: 'Box',
    quantity: 12,
    unit_price: 420,
    master_unit_price: 420,
    discount_type: 'none',
    discount_value: 0,
    discount_amount: 0,
    line_gross: 5040,
    line_total: 5040,
  },
  {
    id: 'sample-2',
    product_name_snapshot: 'Corrugated Shipping Cartons 18x12x10 (Bundle)',
    sku_snapshot: 'TS-0029',
    stock_unit_snapshot: 'Bundle',
    quantity: 20,
    unit_price: 185,
    master_unit_price: 190,
    discount_type: 'fixed',
    discount_value: 100,
    discount_amount: 100,
    line_gross: 3700,
    line_total: 3600,
  },
];

const TEMPLATE_LABELS = {
  classic_corporate: 'Classic Corporate',
  modern_minimal: 'Modern Minimal',
  bold_ledger: 'Bold Ledger',
  custom: 'Custom',
};

function normalizeHexForPicker(value, fallback = '#002848') {
  if (typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.trim())) {
    return value.trim();
  }
  return fallback;
}

function createDraftTemplate({ businessId, settings, count = 0, baseTheme = null }) {
  return {
    business_id: businessId,
    name: `Custom Design ${count + 1}`,
    template_key: 'custom',
    is_default: false,
    primary_color: baseTheme?.primary_color || '#002848',
    accent_color: baseTheme?.accent_color || '#009898',
    text_color: baseTheme?.text_color || '#111827',
    muted_color: baseTheme?.muted_color || '#64748B',
    surface_color: baseTheme?.surface_color || '#F8FAFC',
    font_family: baseTheme?.font_family || 'manrope',
    logo_url: baseTheme?.logo_url || null,
    logo_position: baseTheme?.logo_position || 'left',
    signature_url: baseTheme?.signature_url || null,
    signature_position: baseTheme?.signature_position || 'right',
    signature_label: baseTheme?.signature_label || 'Authorised Signatory',
    background_image_url: null,
    background_opacity: 0.08,
    watermark_logo_url: baseTheme?.watermark_logo_url || baseTheme?.logo_url || null,
    watermark_opacity: 0.06,
    watermark_size: 260,
    watermark_position: 'center',
    header_text: baseTheme?.header_text || 'COMMERCIAL SALE INVOICE',
    footer_text: settings?.default_footer || 'Thank you for your business.',
    terms_and_conditions: settings?.default_terms || '',
    show_bank_details: true,
    show_upi_details: true,
    show_sku_column: true,
  };
}

function AssetUploader({
  id,
  label,
  businessId,
  value,
  folder,
  disabled,
  onUploaded,
  onClear,
  hint,
}) {
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState(null);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || disabled || !businessId) return;
    setUploading(true);
    setErr(null);
    try {
      const result = await uploadInvoiceAsset(businessId, file, folder);
      onUploaded(result);
    } catch (error) {
      setErr(error.message || 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-[12px] font-semibold text-[#111827]">
          {label}
        </label>
        {value && !disabled && (
          <button
            type="button"
            onClick={() => {
              setErr(null);
              onClear();
            }}
            className="text-[11px] font-semibold text-[#DC2626] hover:underline"
          >
            Remove
          </button>
        )}
      </div>

      <div className="flex items-center gap-3">
        {value ? (
          <img
            src={value}
            alt={label}
            className="w-12 h-12 rounded-[10px] object-contain border border-[#E5E7EB] bg-[#F8FAFC] p-1 shrink-0"
          />
        ) : (
          <div className="w-12 h-12 rounded-[10px] border border-dashed border-[#CBD5E1] bg-[#F8FAFC] flex items-center justify-center shrink-0">
            <ImageIcon size={18} className="text-[#94A3B8]" />
          </div>
        )}

        <label
          htmlFor={disabled ? undefined : id}
          className={`flex-1 min-h-[42px] px-3 py-2 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] flex items-center justify-center gap-2 text-[12px] font-semibold transition-colors ${
            disabled
              ? 'opacity-60 cursor-not-allowed text-[#64748B]'
              : 'hover:bg-[#F1F5F9] cursor-pointer text-[#002848]'
          }`}
        >
          {uploading ? (
            <>
              <Loader2 size={14} className="animate-spin text-[#009898]" />
              Uploading…
            </>
          ) : (
            <>
              <UploadCloud size={14} className="text-[#009898]" />
              {value ? 'Replace Image' : 'Upload PNG / JPG / WebP'}
            </>
          )}
          <input
            id={id}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={disabled || uploading}
            onChange={handleFileChange}
            className="hidden"
          />
        </label>
      </div>
      {hint && <p className="text-[11px] text-[#64748B]">{hint}</p>}
      {err && <p className="text-[11px] text-[#DC2626] font-medium">{err}</p>}
    </div>
  );
}

function ColorPickerField({ id, label, value, fallback, disabled, onChange }) {
  const pickerHex = normalizeHexForPicker(value, fallback);
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-[11px] font-semibold text-[#475569]">
        {label}
      </label>
      <div
        className={`flex items-center gap-2 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[10px] px-2.5 h-10 focus-within:border-[#009898] ${
          disabled ? 'opacity-65' : ''
        }`}
      >
        <input
          id={id}
          type="color"
          disabled={disabled}
          value={pickerHex}
          onChange={(e) => onChange(e.target.value)}
          className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer p-0 shrink-0 disabled:cursor-not-allowed"
        />
        <input
          type="text"
          disabled={disabled}
          aria-label={`${label} hex value`}
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          className="w-full min-w-0 bg-transparent text-[12px] font-mono text-[#111827] focus:outline-none uppercase disabled:cursor-not-allowed"
        />
      </div>
    </div>
  );
}

export default function InvoiceDesignStudioPage() {
  const navigate = useNavigate();
  const { activeBusinessId, activeBusiness, activeSettings, activeRole, hasRole } = useWorkspace();

  const canEdit =
    typeof hasRole === 'function'
      ? hasRole(['owner', 'admin'])
      : ['owner', 'admin'].includes(String(activeRole || '').toLowerCase());

  const [themes, setThemes] = useState([]);
  const [selectedThemeId, setSelectedThemeId] = useState('');
  const [draftTheme, setDraftTheme] = useState(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  const loadThemes = useCallback(
    async (preferredThemeId = null) => {
      if (!activeBusinessId) {
        setThemes([]);
        setSelectedThemeId('');
        setDraftTheme(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const list = await fetchInvoiceThemesWithUrls(activeBusinessId);
        setThemes(list);

        const chosen =
          (preferredThemeId && list.find((t) => t.id === preferredThemeId)) ||
          list.find((t) => t.is_default) ||
          list[0] ||
          null;

        setSelectedThemeId(chosen?.id || '');
        setDraftTheme(chosen ? { ...chosen } : null);
      } catch (err) {
        setError(err.message || 'Failed to load invoice designs.');
      } finally {
        setLoading(false);
      }
    },
    [activeBusinessId]
  );

  useEffect(() => {
    let cancelled = false;

    if (!activeBusinessId) {
      setThemes([]);
      setSelectedThemeId('');
      setDraftTheme(null);
      setLoading(false);
      return undefined;
    }

    setLoading(true);
    setError(null);
    setSuccessMsg(null);
    setConfirmDeleteOpen(false);

    (async () => {
      try {
        const list = await fetchInvoiceThemesWithUrls(activeBusinessId);
        if (cancelled) return;
        setThemes(list);

        const chosen = list.find((t) => t.is_default) || list[0] || null;
        setSelectedThemeId(chosen?.id || '');
        setDraftTheme(chosen ? { ...chosen } : null);
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Failed to load invoice designs.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeBusinessId]);

  const updateDraft = useCallback((patch) => {
    setDraftTheme((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const handleSelectTheme = (themeId) => {
    const found = themes.find((t) => t.id === themeId);
    if (!found) return;
    setSelectedThemeId(found.id);
    setDraftTheme({ ...found });
    setConfirmDeleteOpen(false);
    setError(null);
    setSuccessMsg(null);
  };

  const handleNewCustomDesign = () => {
    if (!canEdit || !activeBusinessId) return;
    setSelectedThemeId('');
    setDraftTheme(
      createDraftTemplate({
        businessId: activeBusinessId,
        settings: activeSettings,
        count: themes.length,
        baseTheme: draftTheme,
      })
    );
    setConfirmDeleteOpen(false);
    setError(null);
    setSuccessMsg(null);
  };

  const handleApplyPreset = (preset) => {
    if (!canEdit || !draftTheme) return;
    updateDraft({
      template_key: preset.key,
      ...preset.defaults,
    });
    setSuccessMsg(null);
  };

  const handleSave = async (e) => {
    if (e) e.preventDefault();
    if (!canEdit || !activeBusinessId || !draftTheme) return;
    if (!draftTheme.name?.trim()) {
      setError('Design name is required.');
      return;
    }

    setSaving(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const saved = await saveInvoiceTheme(activeBusinessId, draftTheme);
      setSuccessMsg(`Saved design "${saved.name}".`);
      await loadThemes(saved.id);
    } catch (err) {
      setError(err.message || 'Failed to save invoice design.');
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async () => {
    if (!canEdit || !activeBusinessId || !draftTheme?.id || draftTheme.is_default) return;

    setSaving(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const updated = await setDefaultInvoiceTheme(activeBusinessId, draftTheme.id);
      setSuccessMsg(
        `"${updated.name}" is now the default invoice design for ${activeBusiness?.name || 'this workspace'}.`
      );
      await loadThemes(updated.id);
    } catch (err) {
      setError(err.message || 'Failed to set default invoice design.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!canEdit || !activeBusinessId || !draftTheme?.id) return;
    if (draftTheme.is_default || themes.length <= 1) {
      setError('Cannot delete the default or only design in this workspace.');
      setConfirmDeleteOpen(false);
      return;
    }

    const deletedName = draftTheme.name;
    setSaving(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await deleteInvoiceTheme(activeBusinessId, draftTheme.id);
      setConfirmDeleteOpen(false);
      setSuccessMsg(`Deleted "${deletedName}".`);
      await loadThemes(null);
    } catch (err) {
      setError(err.message || 'Failed to delete invoice design.');
    } finally {
      setSaving(false);
    }
  };

  const sampleInvoice = useMemo(() => {
    const today = getTodayISODate();
    const prefix = activeSettings?.invoice_prefix || 'INV';
    const fy = getFinancialYear(today, activeSettings?.financial_year_type || 'apr_mar');
    const taxEnabled = activeSettings?.tax_enabled === true;
    const taxRate = taxEnabled ? Number(activeSettings?.default_tax_rate ?? 18) : 0;

    const totals = calculateInvoiceTotals({
      items: SAMPLE_ITEMS,
      overallDiscountType: 'fixed',
      overallDiscountValue: 140,
      taxEnabled,
      taxRate,
    });

    const amountReceived = Math.min(5000, totals.totalAmount);
    const outstandingAmount = Math.max(0, totals.totalAmount - amountReceived);

    return {
      invoice_number: `${prefix}/${fy}/0042`,
      invoice_date: today,
      due_date: today,
      status: 'issued',
      payment_status:
        outstandingAmount === 0 ? 'paid' : amountReceived > 0 ? 'partial' : 'unpaid',
      is_walk_in: false,
      customer_name: 'Patel Super Mart',
      customer_company: 'Patel Retail Ventures LLP',
      customer_phone: '+91 98250 12345',
      customer_email: 'accounts@patelsupermart.in',
      customer_address: 'Station Road, Ankleshwar, Gujarat 393001',
      gross_amount: totals.grossAmount,
      item_discount_total: totals.itemDiscountTotal,
      subtotal: totals.subtotal,
      overall_discount_type: 'fixed',
      overall_discount_value: 140,
      overall_discount_amount: totals.overallDiscountAmount,
      tax_rate: totals.taxRate,
      tax_amount: totals.taxAmount,
      total_amount: totals.totalAmount,
      amount_received: amountReceived,
      outstanding_amount: outstandingAmount,
      notes: 'Deliver before 5 PM at loading bay #2.',
    };
  }, [activeSettings]);

  const canDeleteSelected = Boolean(
    canEdit && draftTheme?.id && !draftTheme.is_default && themes.length > 1
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            id="studio-back-btn"
            type="button"
            onClick={() => navigate('/app/invoices')}
            className="w-10 h-10 rounded-[12px] bg-white border border-[#E5E7EB] flex items-center justify-center text-[#002848] hover:bg-[#F8FAFC] transition-colors shrink-0"
            aria-label="Back to Invoices"
          >
            <ArrowLeft size={18} />
          </button>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-[#009898] truncate">
              {activeBusiness?.name || 'Workspace'} • Templates &amp; Branding
            </p>
            <h1 className="text-[20px] sm:text-[24px] font-heading font-bold text-[#002848] truncate">
              Invoice Design Studio
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            id="studio-new-theme-btn"
            type="button"
            onClick={handleNewCustomDesign}
            disabled={loading || saving || !canEdit || !activeBusinessId}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[12px] bg-white border border-[#E5E7EB] text-[13px] font-semibold text-[#002848] hover:bg-[#F8FAFC] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Plus size={15} />
            New Custom Design
          </button>
          <button
            id="studio-save-btn"
            type="button"
            onClick={handleSave}
            disabled={loading || saving || !canEdit || !draftTheme}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-[12px] bg-[#002848] text-white text-[13px] font-semibold hover:bg-[#00365f] transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
            Save Design
          </button>
        </div>
      </div>

      {/* Staff Read-Only Banner */}
      {!canEdit && (
        <div
          id="studio-readonly-banner"
          className="flex items-start gap-2.5 bg-[#FFF4E5] border border-[#FED7AA] text-[#9A4B00] rounded-[14px] px-4 py-3 text-[13px]"
        >
          <Lock size={17} className="shrink-0 mt-0.5 text-[#F88800]" />
          <div>
            <p className="font-bold">Read-only access ({activeRole || 'staff'})</p>
            <p className="text-[12px] mt-0.5">
              Only workspace Owners and Admins can create, edit, upload branding assets, or change the default invoice design.
            </p>
          </div>
        </div>
      )}

      {/* Feedback Banners */}
      {error && (
        <div
          role="alert"
          className="flex items-center gap-2.5 bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] rounded-[14px] px-4 py-3 text-[13px] font-medium"
        >
          <AlertCircle size={17} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {successMsg && (
        <div className="flex items-center gap-2.5 bg-[#F0FDF4] border border-[#86EFAC] text-[#166534] rounded-[14px] px-4 py-3 text-[13px] font-semibold">
          <CheckCircle2 size={17} className="shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-[16px] border border-[#E5E7EB] py-20 flex flex-col items-center justify-center gap-3">
          <Loader2 size={28} className="animate-spin text-[#009898]" />
          <p className="text-[13px] text-[#64748B]">Loading saved invoice designs…</p>
        </div>
      ) : !draftTheme ? (
        <div className="bg-white rounded-[16px] border border-[#E5E7EB] py-16 px-6 text-center space-y-3">
          <p className="text-[15px] font-bold text-[#002848]">No invoice designs found</p>
          <p className="text-[13px] text-[#64748B] max-w-md mx-auto">
            Create a custom invoice design for {activeBusiness?.name || 'this workspace'} to customize colors, logo, signature, and layout.
          </p>
          {canEdit && (
            <button
              type="button"
              onClick={handleNewCustomDesign}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[12px] bg-[#002848] text-white text-[13px] font-semibold hover:bg-[#00365f] transition-colors"
            >
              <Plus size={15} />
              Create First Design
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left Controls Column */}
          <form onSubmit={handleSave} className="xl:col-span-5 space-y-4">
            {/* Saved Designs & Presets */}
            <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-4 sm:p-5 shadow-sm space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <p className="text-[12px] font-bold uppercase tracking-wider text-[#64748B]">
                    Saved Designs ({themes.length})
                  </p>
                  {canEdit && draftTheme.id && !draftTheme.is_default && (
                    <button
                      id="studio-set-default-btn"
                      type="button"
                      onClick={handleSetDefault}
                      disabled={saving}
                      className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#009898] hover:text-[#007A7A] hover:underline disabled:opacity-50"
                    >
                      <Star size={13} />
                      Set as Default
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {themes.map((t) => {
                    const active = t.id === selectedThemeId;
                    const tplLabel = TEMPLATE_LABELS[t.template_key] || 'Custom';
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handleSelectTheme(t.id)}
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-[10px] border text-[12px] font-semibold transition-all ${
                          active
                            ? 'bg-[#002848] text-white border-[#002848] shadow-sm'
                            : 'bg-[#F8FAFC] text-[#111827] border-[#E5E7EB] hover:bg-[#F1F5F9]'
                        }`}
                      >
                        <span className="truncate max-w-[160px]">{t.name}</span>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded-md font-medium ${
                            active
                              ? 'bg-white/15 text-white/90'
                              : 'bg-[#E2E8F0] text-[#475569]'
                          }`}
                        >
                          {tplLabel}
                        </span>
                        {t.is_default && (
                          <span
                            className={`inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                              active
                                ? 'bg-[#F88800] text-white'
                                : 'bg-[#FFF4E5] text-[#C26700] border border-[#FED7AA]'
                            }`}
                          >
                            <Star size={10} className="fill-current" />
                            Default
                          </span>
                        )}
                      </button>
                    );
                  })}
                  {!draftTheme.id && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] border border-[#009898] bg-[#E6F7F7] text-[#007A7A] text-[12px] font-semibold">
                      Unsaved Draft
                    </span>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-[#F1F5F9] space-y-3">
                <div className="flex items-end gap-2">
                  <div className="flex-1 min-w-0">
                    <label
                      htmlFor="studio-theme-name"
                      className="block text-[12px] font-semibold text-[#111827] mb-1"
                    >
                      Design Name
                    </label>
                    <input
                      id="studio-theme-name"
                      type="text"
                      disabled={!canEdit}
                      value={draftTheme.name || ''}
                      onChange={(e) => updateDraft({ name: e.target.value })}
                      placeholder="e.g. Executive Navy Theme"
                      className="w-full h-10 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[10px] px-3 text-[13px] text-[#111827] focus:outline-none focus:border-[#009898] disabled:opacity-65 disabled:cursor-not-allowed"
                    />
                  </div>
                  {canEdit && draftTheme.id && (
                    <button
                      id="studio-delete-btn"
                      type="button"
                      onClick={() => setConfirmDeleteOpen(true)}
                      disabled={saving || !canDeleteSelected}
                      className="h-10 px-3 rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] text-[#DC2626] hover:bg-[#FEE2E2] transition-colors disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                      title={
                        draftTheme.is_default
                          ? 'Default design cannot be deleted'
                          : themes.length <= 1
                          ? 'At least one design must remain'
                          : 'Delete design'
                      }
                      aria-label="Delete design"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>

                {/* Template Presets */}
                <div>
                  <p className="text-[12px] font-semibold text-[#111827] mb-1.5 flex items-center gap-1.5">
                    <Sparkles size={13} className="text-[#F88800]" />
                    Template Presets
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {TEMPLATE_PRESETS.map((preset) => {
                      const isMatch = draftTheme.template_key === preset.key;
                      return (
                        <button
                          key={preset.key}
                          type="button"
                          disabled={!canEdit}
                          onClick={() => handleApplyPreset(preset)}
                          title={preset.description}
                          className={`p-2.5 rounded-[10px] border text-left transition-all disabled:opacity-65 disabled:cursor-not-allowed ${
                            isMatch
                              ? 'border-[#009898] bg-[#E6F7F7]/50 ring-1 ring-[#009898]'
                              : 'border-[#E5E7EB] bg-white hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 mb-1.5">
                            <span
                              className="w-3 h-3 rounded-full border border-black/10"
                              style={{ backgroundColor: preset.defaults.primary_color }}
                            />
                            <span
                              className="w-3 h-3 rounded-full border border-black/10"
                              style={{ backgroundColor: preset.defaults.accent_color }}
                            />
                          </div>
                          <p className="text-[11px] font-bold text-[#002848] leading-tight">
                            {preset.name}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Brand Colors & Typography */}
            <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-4 sm:p-5 shadow-sm space-y-4">
              <p className="text-[12px] font-bold uppercase tracking-wider text-[#64748B] flex items-center gap-1.5">
                <Palette size={13} className="text-[#009898]" />
                Brand Colors &amp; Typography
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <ColorPickerField
                  id="color-primary"
                  label="Primary"
                  value={draftTheme.primary_color}
                  fallback="#002848"
                  disabled={!canEdit}
                  onChange={(val) => updateDraft({ primary_color: val })}
                />
                <ColorPickerField
                  id="color-accent"
                  label="Accent"
                  value={draftTheme.accent_color}
                  fallback="#009898"
                  disabled={!canEdit}
                  onChange={(val) => updateDraft({ accent_color: val })}
                />
                <ColorPickerField
                  id="color-surface"
                  label="Surface"
                  value={draftTheme.surface_color}
                  fallback="#F8FAFC"
                  disabled={!canEdit}
                  onChange={(val) => updateDraft({ surface_color: val })}
                />
                <ColorPickerField
                  id="color-text"
                  label="Body Text"
                  value={draftTheme.text_color}
                  fallback="#111827"
                  disabled={!canEdit}
                  onChange={(val) => updateDraft({ text_color: val })}
                />
                <ColorPickerField
                  id="color-muted"
                  label="Muted Text"
                  value={draftTheme.muted_color}
                  fallback="#64748B"
                  disabled={!canEdit}
                  onChange={(val) => updateDraft({ muted_color: val })}
                />
              </div>

              <div>
                <label
                  htmlFor="studio-font-family"
                  className="block text-[12px] font-semibold text-[#111827] mb-1"
                >
                  Invoice Font Family
                </label>
                <select
                  id="studio-font-family"
                  disabled={!canEdit}
                  value={draftTheme.font_family || 'manrope'}
                  onChange={(e) => updateDraft({ font_family: e.target.value })}
                  className="w-full h-10 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[10px] px-3 text-[13px] text-[#111827] focus:outline-none focus:border-[#009898] disabled:opacity-65 disabled:cursor-not-allowed"
                >
                  {FONT_FAMILY_OPTIONS.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Logo, Signature, Watermark & Page Background */}
            <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-4 sm:p-5 shadow-sm space-y-4">
              <p className="text-[12px] font-bold uppercase tracking-wider text-[#64748B]">
                Logo, Signature &amp; Watermark
              </p>

              <AssetUploader
                id="upload-logo"
                label="Business Logo"
                businessId={activeBusinessId}
                folder="logo"
                value={draftTheme.logo_url}
                disabled={!canEdit}
                onUploaded={({ signedUrl }) => updateDraft({ logo_url: signedUrl })}
                onClear={() => updateDraft({ logo_url: null })}
              />

              <div>
                <p className="text-[11px] font-semibold text-[#475569] mb-1">Logo Alignment</p>
                <div className="grid grid-cols-3 gap-2">
                  {POSITION_OPTIONS.map((pos) => {
                    const active = (draftTheme.logo_position || 'left') === pos.value;
                    return (
                      <button
                        key={pos.value}
                        id={`studio-logo-pos-${pos.value}`}
                        type="button"
                        disabled={!canEdit}
                        onClick={() => updateDraft({ logo_position: pos.value })}
                        className={`h-9 rounded-[9px] border text-[12px] font-semibold transition-all disabled:opacity-65 disabled:cursor-not-allowed ${
                          active
                            ? 'bg-[#002848] text-white border-[#002848]'
                            : 'bg-[#F8FAFC] text-[#111827] border-[#E5E7EB] hover:bg-[#F1F5F9]'
                        }`}
                      >
                        {pos.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 border-t border-[#F1F5F9] space-y-3">
                <AssetUploader
                  id="upload-signature"
                  label="Authorised Signature"
                  businessId={activeBusinessId}
                  folder="signature"
                  value={draftTheme.signature_url}
                  disabled={!canEdit}
                  onUploaded={({ signedUrl }) => updateDraft({ signature_url: signedUrl })}
                  onClear={() => updateDraft({ signature_url: null })}
                  hint="Transparent PNG recommended; WebP compression preserves transparency."
                />

                <div>
                  <p className="text-[11px] font-semibold text-[#475569] mb-1">
                    Signature Alignment
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {POSITION_OPTIONS.map((pos) => {
                      const active = (draftTheme.signature_position || 'right') === pos.value;
                      return (
                        <button
                          key={pos.value}
                          id={`studio-sig-pos-${pos.value}`}
                          type="button"
                          disabled={!canEdit}
                          onClick={() => updateDraft({ signature_position: pos.value })}
                          className={`h-9 rounded-[9px] border text-[12px] font-semibold transition-all disabled:opacity-65 disabled:cursor-not-allowed ${
                            active
                              ? 'bg-[#002848] text-white border-[#002848]'
                              : 'bg-[#F8FAFC] text-[#111827] border-[#E5E7EB] hover:bg-[#F1F5F9]'
                          }`}
                        >
                          {pos.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="studio-signatory-label"
                    className="block text-[12px] font-semibold text-[#111827] mb-1"
                  >
                    Signatory Label
                  </label>
                  <input
                    id="studio-signatory-label"
                    type="text"
                    disabled={!canEdit}
                    value={draftTheme.signature_label || ''}
                    onChange={(e) => updateDraft({ signature_label: e.target.value })}
                    placeholder="Authorised Signatory"
                    className="w-full h-10 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[10px] px-3 text-[13px] text-[#111827] focus:outline-none focus:border-[#009898] disabled:opacity-65 disabled:cursor-not-allowed"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-[#F1F5F9] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold text-[#111827]">
                    Watermark Logo
                  </span>
                  {canEdit && draftTheme.logo_url && (
                    <button
                      type="button"
                      onClick={() => updateDraft({ watermark_logo_url: draftTheme.logo_url })}
                      className="text-[11px] font-semibold text-[#009898] hover:underline"
                    >
                      Use Business Logo
                    </button>
                  )}
                </div>

                <AssetUploader
                  id="upload-watermark"
                  label="Watermark Image"
                  businessId={activeBusinessId}
                  folder="watermark"
                  value={draftTheme.watermark_logo_url}
                  disabled={!canEdit}
                  onUploaded={({ signedUrl }) => updateDraft({ watermark_logo_url: signedUrl })}
                  onClear={() => updateDraft({ watermark_logo_url: null })}
                />

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[#475569] mb-1">
                      <span>Watermark Opacity</span>
                      <span className="tabular-nums">
                        {Math.round(Number(draftTheme.watermark_opacity ?? 0.06) * 100)}%
                      </span>
                    </div>
                    <input
                      id="studio-watermark-opacity"
                      type="range"
                      min="0"
                      max="0.4"
                      step="0.01"
                      disabled={!canEdit}
                      value={Math.min(0.4, Math.max(0, Number(draftTheme.watermark_opacity ?? 0.06)))}
                      onChange={(e) =>
                        updateDraft({ watermark_opacity: Number(e.target.value) })
                      }
                      className="w-full accent-[#009898] disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[#475569] mb-1">
                      <span>Watermark Size</span>
                      <span className="tabular-nums">
                        {Number(draftTheme.watermark_size ?? 260)}px
                      </span>
                    </div>
                    <input
                      id="studio-watermark-size"
                      type="range"
                      min="60"
                      max="600"
                      step="10"
                      disabled={!canEdit}
                      value={Math.min(600, Math.max(60, Number(draftTheme.watermark_size ?? 260)))}
                      onChange={(e) =>
                        updateDraft({ watermark_size: Number(e.target.value) })
                      }
                      className="w-full accent-[#009898] disabled:opacity-50"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="studio-watermark-position"
                    className="block text-[11px] font-semibold text-[#475569] mb-1"
                  >
                    Watermark Position
                  </label>
                  <select
                    id="studio-watermark-position"
                    disabled={!canEdit}
                    value={draftTheme.watermark_position || 'center'}
                    onChange={(e) => updateDraft({ watermark_position: e.target.value })}
                    className="w-full h-10 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[10px] px-3 text-[13px] text-[#111827] focus:outline-none focus:border-[#009898] disabled:opacity-65 disabled:cursor-not-allowed"
                  >
                    {WATERMARK_POSITIONS.map((pos) => (
                      <option key={pos.value} value={pos.value}>
                        {pos.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pt-3 border-t border-[#F1F5F9] space-y-3">
                <AssetUploader
                  id="upload-background"
                  label="Page Background Image"
                  businessId={activeBusinessId}
                  folder="background"
                  value={draftTheme.background_image_url}
                  disabled={!canEdit}
                  onUploaded={({ signedUrl }) =>
                    updateDraft({ background_image_url: signedUrl })
                  }
                  onClear={() => updateDraft({ background_image_url: null })}
                />

                {draftTheme.background_image_url && (
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[#475569] mb-1">
                      <span>Background Opacity</span>
                      <span className="tabular-nums">
                        {Math.round(Number(draftTheme.background_opacity ?? 0.08) * 100)}%
                      </span>
                    </div>
                    <input
                      id="studio-background-opacity"
                      type="range"
                      min="0"
                      max="0.4"
                      step="0.01"
                      disabled={!canEdit}
                      value={Math.min(
                        0.4,
                        Math.max(0, Number(draftTheme.background_opacity ?? 0.08))
                      )}
                      onChange={(e) =>
                        updateDraft({ background_opacity: Number(e.target.value) })
                      }
                      className="w-full accent-[#009898] disabled:opacity-50"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Header, Footer, Terms & Visibility Toggles */}
            <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-4 sm:p-5 shadow-sm space-y-3">
              <p className="text-[12px] font-bold uppercase tracking-wider text-[#64748B]">
                Header, Footer &amp; Visibility
              </p>

              <div>
                <label
                  htmlFor="studio-header-text"
                  className="block text-[12px] font-semibold text-[#111827] mb-1"
                >
                  Document Header Text
                </label>
                <input
                  id="studio-header-text"
                  type="text"
                  disabled={!canEdit}
                  value={draftTheme.header_text || ''}
                  onChange={(e) => updateDraft({ header_text: e.target.value })}
                  placeholder="COMMERCIAL SALE INVOICE"
                  className="w-full h-10 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[10px] px-3 text-[13px] text-[#111827] focus:outline-none focus:border-[#009898] disabled:opacity-65 disabled:cursor-not-allowed"
                />
              </div>

              <div>
                <label
                  htmlFor="studio-footer-text"
                  className="block text-[12px] font-semibold text-[#111827] mb-1"
                >
                  Footer Note
                </label>
                <input
                  id="studio-footer-text"
                  type="text"
                  disabled={!canEdit}
                  value={draftTheme.footer_text || ''}
                  onChange={(e) => updateDraft({ footer_text: e.target.value })}
                  placeholder="Thank you for your business."
                  className="w-full h-10 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[10px] px-3 text-[13px] text-[#111827] focus:outline-none focus:border-[#009898] disabled:opacity-65 disabled:cursor-not-allowed"
                />
              </div>

              <div>
                <label
                  htmlFor="studio-terms-text"
                  className="block text-[12px] font-semibold text-[#111827] mb-1"
                >
                  Terms &amp; Conditions
                </label>
                <textarea
                  id="studio-terms-text"
                  rows={3}
                  disabled={!canEdit}
                  value={draftTheme.terms_and_conditions || ''}
                  onChange={(e) => updateDraft({ terms_and_conditions: e.target.value })}
                  placeholder="Payment due within 15 days. Goods once sold will not be taken back."
                  className="w-full bg-[#F8FAFC] border border-[#E5E7EB] rounded-[10px] p-3 text-[13px] text-[#111827] focus:outline-none focus:border-[#009898] disabled:opacity-65 disabled:cursor-not-allowed"
                />
              </div>

              <div className="pt-2 space-y-2.5">
                {[
                  { key: 'show_bank_details', label: 'Show Bank Details on Invoice' },
                  { key: 'show_upi_details', label: 'Show UPI Details on Invoice' },
                  { key: 'show_sku_column', label: 'Show SKU Column in Line Items' },
                ].map((opt) => (
                  <label
                    key={opt.key}
                    className={`flex items-center gap-2.5 text-[13px] font-medium text-[#111827] ${
                      canEdit ? 'cursor-pointer' : 'cursor-not-allowed opacity-65'
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={draftTheme[opt.key] !== false}
                      onChange={(e) => updateDraft({ [opt.key]: e.target.checked })}
                      className="w-4 h-4 rounded border-[#CBD5E1] accent-[#002848]"
                    />
                    {opt.label}
                  </label>
                ))}
              </div>
            </div>
          </form>

          {/* Right Live A4 Preview Column */}
          <div className="xl:col-span-7 xl:sticky xl:top-[84px]">
            <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-3 sm:p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="text-[14px] font-bold text-[#002848]">Live A4 Preview</h2>
                  <p className="text-[11px] text-[#64748B]">
                    Issued invoices freeze an immutable snapshot of the selected design.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-[11px] font-semibold px-2.5 py-1 rounded-full ${
                      activeSettings?.tax_enabled === true
                        ? 'bg-[#E6F7F7] text-[#007A7A]'
                        : 'bg-[#F1F5F9] text-[#475569]'
                    }`}
                  >
                    {activeSettings?.tax_enabled === true
                      ? `${activeSettings?.tax_label || 'GST'} Enabled (${Number(
                          activeSettings?.default_tax_rate ?? 0
                        )}%)`
                      : 'Non-Tax Mode'}
                  </span>
                  <span className="text-[11px] font-mono bg-[#F1F5F9] text-[#475569] px-2.5 py-1 rounded-full">
                    210 × 297 mm
                  </span>
                </div>
              </div>

              <div className="bg-[#F1F5F9] rounded-[12px] p-2 sm:p-4">
                <InvoiceA4Preview
                  invoice={sampleInvoice}
                  items={SAMPLE_ITEMS}
                  business={activeBusiness}
                  settings={activeSettings}
                  theme={draftTheme}
                  responsiveScale
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteOpen && draftTheme && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-theme-modal-title"
        >
          <div className="bg-white rounded-[16px] border border-[#E5E7EB] shadow-xl max-w-md w-full p-5 space-y-4">
            <div className="space-y-1.5">
              <h2
                id="delete-theme-modal-title"
                className="text-[17px] font-heading font-bold text-[#002848]"
              >
                Delete Invoice Design?
              </h2>
              <p className="text-[13px] text-[#64748B] leading-relaxed">
                Are you sure you want to delete{' '}
                <span className="font-semibold text-[#111827]">{draftTheme.name}</span>? Existing
                issued invoices will keep their saved snapshots untouched.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setConfirmDeleteOpen(false)}
                className="px-4 py-2 rounded-[10px] border border-[#E5E7EB] bg-white text-[13px] font-semibold text-[#111827] hover:bg-[#F8FAFC] transition-colors"
              >
                Cancel
              </button>
              <button
                id="studio-confirm-delete-btn"
                type="button"
                disabled={saving}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#DC2626] text-white text-[13px] font-semibold hover:bg-[#B91C1C] transition-colors disabled:opacity-60"
              >
                {saving && <Loader2 size={14} className="animate-spin" />}
                Delete Design
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
