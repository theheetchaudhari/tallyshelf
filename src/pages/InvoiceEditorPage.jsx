import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  Plus,
  Trash2,
  Save,
  Send,
  Eye,
  Loader2,
  AlertCircle,
  CheckCircle2,
  UserCheck,
  Search,
  X,
  AlertTriangle,
  Boxes,
  ChevronDown,
  Check,
  Building2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useWorkspace } from '../contexts/WorkspaceContext';
import { createCustomer } from '../services/customerService';
import InvoiceA4Preview from '../components/invoices/InvoiceA4Preview';
import {
  calculateLineTotals,
  calculateInvoiceTotals,
  computeStockShortfalls,
  validateInvoiceDraftInput,
  parseQuantity,
  formatMoney,
  formatQty,
  getTodayISODate,
  createClientRequestId,
} from '../utils/invoiceCalculations';
import {
  fetchInvoiceThemes,
  fetchSelectableProducts,
  fetchCustomersForAutofill,
  fetchInvoiceDetail,
  saveInvoiceDraft,
  issueInvoice,
} from '../services/invoiceService';

function createEmptyLine() {
  return {
    tempId: createClientRequestId(),
    product_id: '',
    product_name_snapshot: '',
    sku_snapshot: '',
    stock_unit_snapshot: 'pcs',
    master_unit_price: null,
    unit_price: '',
    quantity: '1',
    discount_type: 'none',
    discount_value: '0',
  };
}

function ProductPicker({ id, value, products, formatCurrency, onChange }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef(null);
  const searchRef = useRef(null);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === value) || null,
    [products, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.sku && p.sku.toLowerCase().includes(q))
    );
  }, [products, query]);

  useEffect(() => {
    if (!open) return undefined;
    const onDocMouseDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
        setQuery('');
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', onDocMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      const t = setTimeout(() => searchRef.current?.focus(), 30);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full h-11 bg-white border rounded-[12px] px-3 text-left flex items-center justify-between gap-2 transition-colors ${
          open
            ? 'border-[#009898] ring-2 ring-[#009898]/20'
            : 'border-[#E5E7EB] hover:border-[#CBD5E1]'
        }`}
      >
        <span
          className={`text-[13px] font-medium truncate ${
            selectedProduct ? 'text-[#111827]' : 'text-[#94A3B8]'
          }`}
        >
          {selectedProduct ? selectedProduct.name : 'Choose product…'}
        </span>
        <ChevronDown
          size={15}
          className={`text-[#64748B] shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute left-0 right-0 mt-1.5 bg-white border border-[#E5E7EB] rounded-[14px] shadow-xl z-40 overflow-hidden"
        >
          <div className="p-2 border-b border-[#F1F5F9] bg-[#F8FAFC]">
            <div className="relative">
              <Search
                size={13}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8] pointer-events-none"
              />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search product or SKU…"
                className="w-full h-9 bg-white border border-[#E5E7EB] rounded-[10px] pl-8 pr-3 text-[12px] text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:border-[#009898]"
              />
            </div>
          </div>

          <div className="max-h-60 overflow-y-auto py-1">
            {filtered.length === 0 ? (
              <p className="px-3.5 py-4 text-center text-[12px] text-[#64748B]">
                No matching active products
              </p>
            ) : (
              filtered.map((p) => {
                const isSelected = p.id === value;
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onChange(p.id);
                      setOpen(false);
                      setQuery('');
                    }}
                    className={`w-full px-3.5 py-2 text-left flex items-center justify-between gap-2 transition-colors ${
                      isSelected ? 'bg-[#E6F7F7] text-[#002848]' : 'hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-[#111827] truncate">{p.name}</p>
                      <p className="text-[11px] text-[#64748B] truncate">
                        {p.sku} • Stock: {formatQty(p.available_quantity, p.stock_unit)} •{' '}
                        {p.price !== null ? formatCurrency(p.price) : 'Price not set'}
                      </p>
                    </div>
                    {isSelected && <Check size={14} className="text-[#009898] shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function InvoiceEditorPage() {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const location = useLocation();
  const prefillCustomer = location.state?.prefillCustomer || null;

  const { user } = useAuth();
  const { activeBusinessId, activeBusiness, activeSettings, activeRole, hasRole } = useWorkspace();

  const canManage =
    ['owner', 'admin', 'staff'].includes(activeRole) ||
    (typeof hasRole === 'function' && hasRole(['owner', 'admin', 'staff']));

  const currencyCode = activeSettings?.currency_code || 'INR';
  const currencyLocale = activeSettings?.currency_locale || 'en-IN';
  const taxEnabled = activeSettings?.tax_enabled === true;
  const taxLabel = activeSettings?.tax_label || 'GST';
  const defaultTaxRate = Number(activeSettings?.default_tax_rate || 0);

  const fmt = (val) =>
    formatMoney(val, currencyCode, currencyLocale, formatMoney(0, currencyCode, currencyLocale));

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [themes, setThemes] = useState([]);
  const [products, setProducts] = useState([]);
  const [savedCustomers, setSavedCustomers] = useState([]);

  // Draft form state
  const [invoiceId, setInvoiceId] = useState(id || null);
  const [themeId, setThemeId] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(getTodayISODate());
  const [dueDate, setDueDate] = useState('');

  const [isWalkIn, setIsWalkIn] = useState(false);
  const [saveNewCustomer, setSaveNewCustomer] = useState(false);
  const [customerId, setCustomerId] = useState(null);
  const [customerName, setCustomerName] = useState('');
  const [customerCompany, setCustomerCompany] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [customerTaxId, setCustomerTaxId] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [showCustomerSuggestions, setShowCustomerSuggestions] = useState(false);

  const [lines, setLines] = useState([createEmptyLine()]);
  const [overallDiscountType, setOverallDiscountType] = useState('none');
  const [overallDiscountValue, setOverallDiscountValue] = useState('0');
  const [taxRate, setTaxRate] = useState('0');
  const [notes, setNotes] = useState('');
  const [termsAndConditions, setTermsAndConditions] = useState('');
  const [footerText, setFooterText] = useState('');

  // Action & modal states
  const [saving, setSaving] = useState(false);
  const [issuing, setIssuing] = useState(false);
  const [formError, setFormError] = useState(null);
  const [successBanner, setSuccessBanner] = useState(null);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [showIssueConfirmModal, setShowIssueConfirmModal] = useState(false);

  const isSubmittingRef = useRef(false);
  const issueRequestIdRef = useRef(null);

  useEffect(() => {
    if (!activeBusinessId) {
      setLoading(false);
      return undefined;
    }

    let cancelled = false;
    setLoading(true);
    setLoadError(null);

    (async () => {
      try {
        const [themeList, prodList, custList, existingDetail] = await Promise.all([
          fetchInvoiceThemes(activeBusinessId),
          fetchSelectableProducts(activeBusinessId),
          fetchCustomersForAutofill(activeBusinessId),
          id ? fetchInvoiceDetail(activeBusinessId, id) : Promise.resolve(null),
        ]);

        if (cancelled) return;

        if (id && !existingDetail) {
          setLoadError('Draft invoice not found in this workspace.');
          setLoading(false);
          return;
        }

        if (existingDetail && existingDetail.invoice.status !== 'draft') {
          navigate(`/app/invoices/${id}`, { replace: true });
          return;
        }

        setThemes(themeList);
        setProducts(prodList);
        setSavedCustomers(custList);

        if (existingDetail) {
          const inv = existingDetail.invoice;
          setInvoiceId(inv.id);
          setThemeId(inv.theme_id || '');
          setInvoiceDate(inv.invoice_date || getTodayISODate());
          setDueDate(inv.due_date || '');
          setIsWalkIn(Boolean(inv.is_walk_in));
          setCustomerId(inv.customer_id || null);
          setCustomerName(inv.customer_name || '');
          setCustomerCompany(inv.customer_company || '');
          setCustomerPhone(inv.customer_phone || '');
          setCustomerEmail(inv.customer_email || '');
          setCustomerAddress(inv.customer_address || '');
          setCustomerTaxId(inv.customer_tax_id || '');
          setOverallDiscountType(inv.overall_discount_type || 'none');
          setOverallDiscountValue(String(inv.overall_discount_value ?? 0));
          setTaxRate(
            taxEnabled
              ? String(inv.tax_rate ?? defaultTaxRate)
              : '0'
          );
          setNotes(inv.notes || '');
          setTermsAndConditions(inv.terms_and_conditions || '');
          setFooterText(inv.footer_text || '');
          setLines(
            existingDetail.items.length > 0
              ? existingDetail.items.map((it) => ({
                  tempId: it.id,
                  product_id: it.product_id,
                  product_name_snapshot: it.product_name_snapshot,
                  sku_snapshot: it.sku_snapshot || '',
                  stock_unit_snapshot: it.stock_unit_snapshot || 'pcs',
                  master_unit_price: it.master_unit_price,
                  unit_price:
                    it.unit_price !== null && it.unit_price !== undefined
                      ? String(it.unit_price)
                      : '',
                  quantity: String(it.quantity),
                  discount_type: it.discount_type || 'none',
                  discount_value: String(it.discount_value ?? 0),
                }))
              : [createEmptyLine()]
          );
        } else {
          const defTheme = themeList.find((t) => t.is_default) || themeList[0] || null;
          setThemeId(defTheme?.id || '');
          setTaxRate(taxEnabled ? String(defaultTaxRate) : '0');
          setTermsAndConditions(activeSettings?.default_terms || defTheme?.terms_and_conditions || '');
          setFooterText(activeSettings?.default_footer || defTheme?.footer_text || '');

          if (prefillCustomer) {
            setIsWalkIn(false);
            setCustomerId(prefillCustomer.id || null);
            setCustomerName(prefillCustomer.name || '');
            setCustomerCompany(prefillCustomer.company_name || '');
            setCustomerPhone(prefillCustomer.phone || '');
            setCustomerEmail(prefillCustomer.email || '');
            setCustomerAddress(prefillCustomer.billing_address || '');
            setCustomerTaxId(prefillCustomer.tax_id || '');
          }
        }

        setLoading(false);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err.message || 'Failed to load invoice builder.');
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeBusinessId, id, navigate, taxEnabled, defaultTaxRate, activeSettings?.default_terms, activeSettings?.default_footer, prefillCustomer]);

  const selectedTheme = useMemo(
    () =>
      themes.find((t) => t.id === themeId) ||
      themes.find((t) => t.is_default) ||
      themes[0] ||
      null,
    [themes, themeId]
  );

  const productMap = useMemo(() => {
    const map = new Map();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const filteredCustomerSuggestions = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return savedCustomers.slice(0, 8);
    return savedCustomers
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.company_name && c.company_name.toLowerCase().includes(q)) ||
          (c.phone && c.phone.toLowerCase().includes(q)) ||
          (c.email && c.email.toLowerCase().includes(q))
      )
      .slice(0, 8);
  }, [savedCustomers, customerSearch]);

  const resetIssueRequestId = () => {
    issueRequestIdRef.current = null;
  };

  const handleApplySavedCustomer = (cust) => {
    resetIssueRequestId();
    setIsWalkIn(false);
    setSaveNewCustomer(false);
    setCustomerId(cust.id);
    setCustomerName(cust.name || '');
    setCustomerCompany(cust.company_name || '');
    setCustomerPhone(cust.phone || '');
    setCustomerEmail(cust.email || '');
    setCustomerAddress(cust.billing_address || '');
    setCustomerTaxId(cust.tax_id || '');
    setCustomerSearch('');
    setShowCustomerSuggestions(false);
  };

  const handleSelectProduct = (tempId, prodId) => {
    const prod = productMap.get(prodId);
    resetIssueRequestId();
    setLines((prev) =>
      prev.map((line) => {
        if (line.tempId !== tempId) return line;
        if (!prod) return { ...line, product_id: '' };
        return {
          ...line,
          product_id: prod.id,
          product_name_snapshot: prod.name,
          sku_snapshot: prod.sku || '',
          stock_unit_snapshot: prod.stock_unit || 'pcs',
          master_unit_price: prod.price,
          // Require explicit unit_price when product.price is null
          unit_price:
            prod.price !== null && prod.price !== undefined ? String(prod.price) : '',
        };
      })
    );
  };

  const handleLineChange = (tempId, field, value) => {
    resetIssueRequestId();
    setLines((prev) =>
      prev.map((line) => (line.tempId === tempId ? { ...line, [field]: value } : line))
    );
  };

  const handleAddLine = () => {
    resetIssueRequestId();
    setLines((prev) => [...prev, createEmptyLine()]);
  };

  const handleRemoveLine = (tempId) => {
    resetIssueRequestId();
    setLines((prev) => (prev.length > 1 ? prev.filter((l) => l.tempId !== tempId) : prev));
  };

  const computedLines = useMemo(
    () =>
      lines.map((line) => {
        const parsedQty = parseQuantity(line.quantity);
        const calc = calculateLineTotals({
          unitPrice: line.unit_price === '' ? 0 : line.unit_price,
          quantity: parsedQty,
          discountType: line.discount_type,
          discountValue: line.discount_value,
        });
        const prod = productMap.get(line.product_id);
        return {
          ...line,
          parsedQty,
          ...calc,
          available_quantity: prod?.available_quantity ?? null,
        };
      }),
    [lines, productMap]
  );

  const totals = useMemo(
    () =>
      calculateInvoiceTotals({
        items: computedLines,
        overallDiscountType,
        overallDiscountValue,
        taxEnabled,
        taxRate: taxEnabled ? taxRate : 0,
      }),
    [computedLines, overallDiscountType, overallDiscountValue, taxEnabled, taxRate]
  );

  // Aggregate requested quantities per product to warn when combined lines exceed available stock
  const stockShortfalls = useMemo(
    () => computeStockShortfalls(computedLines, productMap),
    [computedLines, productMap]
  );

  const validateForm = () =>
    validateInvoiceDraftInput({
      businessId: activeBusinessId,
      invoiceDate,
      dueDate,
      isWalkIn,
      customerName,
      lines,
      overallDiscountType,
      overallDiscountValue,
      taxEnabled,
      taxRate,
    });

  const buildPayload = (resolvedCustomerId) => ({
    theme_id: selectedTheme?.id || null,
    customer_id: isWalkIn ? null : resolvedCustomerId || null,
    is_walk_in: isWalkIn,
    customer_name: isWalkIn
      ? customerName.trim() || 'Walk-in Customer'
      : customerName.trim(),
    customer_company: customerCompany.trim() || null,
    customer_phone: customerPhone.trim() || null,
    customer_email: customerEmail.trim() || null,
    customer_address: customerAddress.trim() || null,
    customer_tax_id: customerTaxId.trim().toUpperCase() || null,
    invoice_date: invoiceDate,
    due_date: dueDate || null,
    overall_discount_type: overallDiscountType,
    overall_discount_value: Number(overallDiscountValue || 0),
    tax_rate: taxEnabled ? Number(taxRate || 0) : 0,
    notes: notes.trim() || null,
    terms_and_conditions: termsAndConditions.trim() || null,
    footer_text: footerText.trim() || null,
    items: computedLines.map((l) => ({
      product_id: l.product_id,
      quantity: l.parsedQty,
      unit_price: Number(l.unit_price),
      discount_type: l.discount_type,
      discount_value: Number(l.discount_value || 0),
    })),
  });

  const ensureCustomerDirectorySave = async () => {
    if (isWalkIn || customerId || !saveNewCustomer || !user?.id) {
      return customerId;
    }
    const created = await createCustomer(activeBusinessId, user.id, {
      name: customerName.trim(),
      company_name: customerCompany,
      phone: customerPhone,
      email: customerEmail,
      billing_address: customerAddress,
      tax_id: customerTaxId,
    });
    setCustomerId(created.id);
    setSaveNewCustomer(false);
    setSavedCustomers((prev) => [created, ...prev]);
    return created.id;
  };

  const handleSaveDraft = async () => {
    if (isSubmittingRef.current || !canManage) return;
    const validationErr = validateForm();
    if (validationErr) {
      setFormError(validationErr);
      return;
    }

    isSubmittingRef.current = true;
    setSaving(true);
    setFormError(null);
    setSuccessBanner(null);

    try {
      const resolvedCustId = await ensureCustomerDirectorySave();
      const saved = await saveInvoiceDraft(
        activeBusinessId,
        buildPayload(resolvedCustId),
        invoiceId
      );
      setInvoiceId(saved.id);
      setSuccessBanner('Draft saved (no stock was deducted).');
      if (!isEditing) {
        navigate(`/app/invoices/${saved.id}/edit`, { replace: true });
      }
    } catch (err) {
      setFormError(err.message || 'Failed to save draft invoice.');
    } finally {
      isSubmittingRef.current = false;
      setSaving(false);
    }
  };

  const handleOpenIssueConfirm = () => {
    if (!canManage) return;
    const validationErr = validateForm();
    if (validationErr) {
      setFormError(validationErr);
      return;
    }
    if (stockShortfalls.length > 0) {
      setFormError(
        `Insufficient stock for ${stockShortfalls
          .map((w) => `${w.name} (need ${w.requested} ${w.unit}, available ${w.available} ${w.unit})`)
          .join(', ')}.`
      );
      return;
    }
    setFormError(null);
    setShowIssueConfirmModal(true);
  };

  const handleConfirmIssue = async () => {
    if (isSubmittingRef.current || !canManage) return;
    isSubmittingRef.current = true;
    setIssuing(true);
    setFormError(null);

    if (!issueRequestIdRef.current) {
      issueRequestIdRef.current = createClientRequestId();
    }

    try {
      const resolvedCustId = await ensureCustomerDirectorySave();
      const savedDraft = await saveInvoiceDraft(
        activeBusinessId,
        buildPayload(resolvedCustId),
        invoiceId
      );
      setInvoiceId(savedDraft.id);
      const issued = await issueInvoice(
        activeBusinessId,
        savedDraft.id,
        issueRequestIdRef.current
      );
      issueRequestIdRef.current = null;
      navigate(`/app/invoices/${issued.id}`, { replace: true });
    } catch (err) {
      setFormError(err.message || 'Failed to issue invoice. No stock was deducted.');
      setShowIssueConfirmModal(false);
    } finally {
      isSubmittingRef.current = false;
      setIssuing(false);
    }
  };

  const previewInvoiceObj = useMemo(
    () => ({
      invoice_number: 'DRAFT PREVIEW',
      invoice_date: invoiceDate,
      due_date: dueDate || null,
      status: 'draft',
      payment_status: 'unpaid',
      is_walk_in: isWalkIn,
      customer_name: isWalkIn
        ? customerName.trim() || 'Walk-in Customer'
        : customerName.trim() || 'Customer Name',
      customer_company: customerCompany.trim() || null,
      customer_phone: customerPhone.trim() || null,
      customer_email: customerEmail.trim() || null,
      customer_address: customerAddress.trim() || null,
      customer_tax_id: customerTaxId.trim().toUpperCase() || null,
      gross_amount: totals.grossAmount,
      item_discount_total: totals.itemDiscountTotal,
      subtotal: totals.subtotal,
      overall_discount_type: overallDiscountType,
      overall_discount_value: Number(overallDiscountValue || 0),
      overall_discount_amount: totals.overallDiscountAmount,
      tax_rate: totals.taxRate,
      tax_amount: totals.taxAmount,
      total_amount: totals.totalAmount,
      amount_received: 0,
      outstanding_amount: totals.totalAmount,
      notes,
      terms_and_conditions: termsAndConditions,
      footer_text: footerText,
    }),
    [
      invoiceDate,
      dueDate,
      isWalkIn,
      customerName,
      customerCompany,
      customerPhone,
      customerEmail,
      customerAddress,
      customerTaxId,
      totals,
      overallDiscountType,
      overallDiscountValue,
      notes,
      termsAndConditions,
      footerText,
    ]
  );

  const previewItems = useMemo(
    () =>
      computedLines.map((l) => ({
        id: l.tempId,
        product_id: l.product_id,
        product_name_snapshot: l.product_name_snapshot || 'Selected Product',
        sku_snapshot: l.sku_snapshot,
        stock_unit_snapshot: l.stock_unit_snapshot,
        master_unit_price: l.master_unit_price,
        unit_price: Number(l.unit_price || 0),
        quantity: l.parsedQty || 0,
        discount_type: l.discount_type,
        discount_value: Number(l.discount_value || 0),
        discount_amount: l.discountAmount,
        line_gross: l.lineGross,
        line_total: l.lineTotal,
      })),
    [computedLines]
  );

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/app/invoices')}
            className="w-10 h-10 rounded-[12px] bg-white border border-[#E5E7EB] flex items-center justify-center text-[#002848] hover:bg-[#F8FAFC] transition-colors"
            aria-label="Back to Invoices"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-[#64748B]">
              {activeBusiness?.name || 'Workspace'} •{' '}
              {isEditing ? 'Draft Mode • No Stock Deducted' : 'New Commercial Invoice'}
            </p>
            <h1 className="text-[20px] sm:text-[24px] font-heading font-bold text-[#002848]">
              {isEditing ? 'Edit Draft Invoice' : 'Create Invoice'}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            id="editor-preview-btn"
            type="button"
            disabled={loading}
            onClick={() => setShowPreviewModal(true)}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[12px] bg-white border border-[#E5E7EB] text-[13px] font-semibold text-[#002848] hover:bg-[#F8FAFC] disabled:opacity-50"
          >
            <Eye size={15} />
            A4 Preview
          </button>
          {canManage && (
            <>
              <button
                id="editor-save-draft-btn"
                type="button"
                disabled={loading || saving || issuing}
                onClick={handleSaveDraft}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-[12px] bg-[#002848] hover:bg-[#002040] text-white text-[13px] font-semibold disabled:opacity-50 transition-colors"
              >
                {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                Save Draft
              </button>
              <button
                id="editor-issue-btn"
                type="button"
                disabled={loading || saving || issuing}
                onClick={handleOpenIssueConfirm}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-[12px] bg-[#F88800] hover:bg-[#DC7600] text-white text-[13px] font-semibold shadow-sm disabled:opacity-50 transition-colors"
              >
                <Send size={15} />
                Issue Invoice
              </button>
            </>
          )}
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-[16px] border border-[#E5E7EB] py-20 flex flex-col items-center justify-center gap-3">
          <Loader2 size={28} className="animate-spin text-[#002848]" />
          <p className="text-[13px] text-[#64748B]">Loading products, customers &amp; themes…</p>
        </div>
      ) : loadError ? (
        <div className="bg-white rounded-[16px] border border-[#FECACA] p-8 text-center">
          <AlertTriangle size={28} className="text-[#DC2626] mx-auto mb-2" />
          <p className="text-[15px] font-bold text-[#002848]">{loadError}</p>
          <button
            type="button"
            onClick={() => navigate('/app/invoices')}
            className="mt-4 px-4 py-2 rounded-[12px] bg-[#002848] text-white text-[13px] font-semibold"
          >
            Back to Invoices
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] rounded-[14px] px-4 py-3 text-[13px] font-medium"
            >
              <AlertCircle size={17} className="shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          {successBanner && (
            <div className="flex items-center justify-between gap-3 bg-[#DCFCE7] border border-[#BBF7D0] text-[#16A34A] rounded-[14px] px-4 py-3 text-[13px] font-semibold">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={17} className="shrink-0" />
                <span>{successBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setSuccessBanner(null)}
                className="p-1 rounded hover:bg-black/5"
                aria-label="Dismiss message"
              >
                <X size={15} />
              </button>
            </div>
          )}

          {/* 1. Workspace Seller & Document Settings */}
          <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-4 sm:p-5 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <h2 className="text-[14px] font-bold text-[#002848]">
                1. Seller Workspace &amp; Document Settings
              </h2>
              <span className="text-[11px] font-medium text-[#64748B]">
                Invoice number is assigned atomically on issuance
              </span>
            </div>

            <div className="p-3.5 rounded-[14px] border border-[#E5E7EB] bg-[#F8FAFC] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-[12px] bg-[#002848] text-white flex items-center justify-center shrink-0">
                  <Building2 size={18} />
                </div>
                <div className="min-w-0">
                  <p className="text-[14px] font-bold text-[#002848] truncate">
                    {activeBusiness?.legal_name || activeBusiness?.name || 'Active Workspace'}
                  </p>
                  <p className="text-[11px] text-[#64748B]">
                    Prefix: <span className="font-mono font-semibold">{activeSettings?.invoice_prefix || 'INV'}</span>{' '}
                    • Currency: <span className="font-semibold">{currencyCode}</span> •{' '}
                    {taxEnabled
                      ? `${taxLabel} Enabled (${defaultTaxRate}% default)`
                      : 'Tax Disabled (0%)'}
                  </p>
                </div>
              </div>
              {taxEnabled && activeBusiness?.tax_id && (
                <span className="text-[11px] font-mono font-semibold px-2.5 py-1 rounded-full bg-[#E6F7F7] text-[#007A7A] border border-[#99E2E2] self-start sm:self-center">
                  {taxLabel}: {activeBusiness.tax_id}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="editor-invoice-date"
                  className="block text-[12px] font-semibold text-[#111827] mb-1"
                >
                  Invoice Date *
                </label>
                <input
                  id="editor-invoice-date"
                  type="date"
                  value={invoiceDate}
                  onChange={(e) => {
                    setInvoiceDate(e.target.value);
                    resetIssueRequestId();
                  }}
                  className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3 text-[13px] text-[#111827] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
                />
              </div>
              <div>
                <label
                  htmlFor="editor-due-date"
                  className="block text-[12px] font-semibold text-[#111827] mb-1"
                >
                  Due Date (Optional)
                </label>
                <input
                  id="editor-due-date"
                  type="date"
                  value={dueDate}
                  min={invoiceDate || undefined}
                  onChange={(e) => {
                    setDueDate(e.target.value);
                    resetIssueRequestId();
                  }}
                  className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3 text-[13px] text-[#111827] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
                />
              </div>
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="editor-theme-select"
                    className="block text-[12px] font-semibold text-[#111827]"
                  >
                    Invoice Design Template
                  </label>
                  <button
                    type="button"
                    onClick={() => navigate('/app/design-studio')}
                    className="text-[11px] font-semibold text-[#009898] hover:underline"
                  >
                    Customize in Studio
                  </button>
                </div>
                <select
                  id="editor-theme-select"
                  value={selectedTheme?.id || ''}
                  onChange={(e) => {
                    setThemeId(e.target.value);
                    resetIssueRequestId();
                  }}
                  className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3 text-[13px] font-medium text-[#111827] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
                >
                  {themes.length === 0 ? (
                    <option value="">Default Template</option>
                  ) : (
                    themes.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.is_default ? `${t.name} (Default)` : t.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>
          </div>

          {/* 2. Customer Details */}
          <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-4 sm:p-5 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-[14px] font-bold text-[#002848]">2. Customer Details</h2>
                {customerId && !isWalkIn && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#E6F7F7] text-[#007A7A] border border-[#99E2E2]">
                    Saved Contact Linked
                    <button
                      type="button"
                      onClick={() => setCustomerId(null)}
                      className="ml-0.5 hover:text-[#DC2626]"
                      aria-label="Unlink saved customer"
                    >
                      <X size={12} />
                    </button>
                  </span>
                )}
              </div>

              <label className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#002848] cursor-pointer">
                <input
                  id="editor-walkin-toggle"
                  type="checkbox"
                  checked={isWalkIn}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    resetIssueRequestId();
                    setIsWalkIn(checked);
                    if (checked) {
                      setSaveNewCustomer(false);
                      setCustomerId(null);
                      if (!customerName.trim()) setCustomerName('Walk-in Customer');
                    } else if (customerName === 'Walk-in Customer') {
                      setCustomerName('');
                    }
                  }}
                  className="w-4 h-4 rounded border-[#CBD5E1] accent-[#009898]"
                />
                Walk-in Customer (No saved record required)
              </label>
            </div>

            {!isWalkIn && (
              <div className="relative">
                <div className="relative">
                  <Search
                    size={15}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8] pointer-events-none"
                  />
                  <input
                    id="editor-customer-autofill"
                    type="text"
                    value={customerSearch}
                    onFocus={() => setShowCustomerSuggestions(true)}
                    onChange={(e) => {
                      setCustomerSearch(e.target.value);
                      setShowCustomerSuggestions(true);
                    }}
                    placeholder="Autofill from saved customers (search name, company, or phone)…"
                    className="w-full h-10 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] pl-10 pr-8 text-[13px] text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
                  />
                  {showCustomerSuggestions && (
                    <button
                      type="button"
                      onClick={() => setShowCustomerSuggestions(false)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#002848]"
                      aria-label="Close suggestions"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                {showCustomerSuggestions && filteredCustomerSuggestions.length > 0 && (
                  <div className="mt-1.5 bg-white border border-[#E5E7EB] rounded-[12px] shadow-lg max-h-56 overflow-y-auto divide-y divide-[#F1F5F9]">
                    {filteredCustomerSuggestions.map((cust) => (
                      <button
                        key={cust.id}
                        type="button"
                        onClick={() => handleApplySavedCustomer(cust)}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-[#F8FAFC] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-[13px] font-semibold text-[#002848] truncate">
                            {cust.name}
                            {cust.company_name ? ` — ${cust.company_name}` : ''}
                          </p>
                          <p className="text-[11px] text-[#64748B] truncate">
                            {[cust.phone, cust.billing_address].filter(Boolean).join(' • ') ||
                              'No phone/address'}
                          </p>
                        </div>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#E6F7F7] text-[#007A7A] shrink-0">
                          Select
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="editor-customer-name"
                  className="block text-[12px] font-semibold text-[#111827] mb-1"
                >
                  Customer Name {!isWalkIn && '*'}
                </label>
                <input
                  id="editor-customer-name"
                  type="text"
                  value={customerName}
                  onChange={(e) => {
                    setCustomerName(e.target.value);
                    resetIssueRequestId();
                  }}
                  placeholder={isWalkIn ? 'Walk-in Customer' : 'Buyer / Contact Name'}
                  className="w-full h-10 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3 text-[13px] focus:outline-none focus:border-[#009898]"
                />
              </div>
              <div>
                <label
                  htmlFor="editor-customer-company"
                  className="block text-[12px] font-semibold text-[#111827] mb-1"
                >
                  Company Name (Optional)
                </label>
                <input
                  id="editor-customer-company"
                  type="text"
                  value={customerCompany}
                  onChange={(e) => {
                    setCustomerCompany(e.target.value);
                    resetIssueRequestId();
                  }}
                  placeholder="Company / Shop Name"
                  className="w-full h-10 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3 text-[13px] focus:outline-none focus:border-[#009898]"
                />
              </div>
              <div>
                <label
                  htmlFor="editor-customer-phone"
                  className="block text-[12px] font-semibold text-[#111827] mb-1"
                >
                  Phone Number
                </label>
                <input
                  id="editor-customer-phone"
                  type="text"
                  value={customerPhone}
                  onChange={(e) => {
                    setCustomerPhone(e.target.value);
                    resetIssueRequestId();
                  }}
                  placeholder="+91 98XXX XXXXX"
                  className="w-full h-10 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3 text-[13px] focus:outline-none focus:border-[#009898]"
                />
              </div>
              <div>
                <label
                  htmlFor="editor-customer-email"
                  className="block text-[12px] font-semibold text-[#111827] mb-1"
                >
                  Email (Optional)
                </label>
                <input
                  id="editor-customer-email"
                  type="email"
                  value={customerEmail}
                  onChange={(e) => {
                    setCustomerEmail(e.target.value);
                    resetIssueRequestId();
                  }}
                  placeholder="buyer@example.com"
                  className="w-full h-10 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3 text-[13px] focus:outline-none focus:border-[#009898]"
                />
              </div>
              <div>
                <label
                  htmlFor="editor-customer-address"
                  className="block text-[12px] font-semibold text-[#111827] mb-1"
                >
                  Billing Address (Optional)
                </label>
                <input
                  id="editor-customer-address"
                  type="text"
                  value={customerAddress}
                  onChange={(e) => {
                    setCustomerAddress(e.target.value);
                    resetIssueRequestId();
                  }}
                  placeholder="Street, City, Postal Code"
                  className="w-full h-10 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3 text-[13px] focus:outline-none focus:border-[#009898]"
                />
              </div>
              <div>
                <label
                  htmlFor="editor-customer-tax-id"
                  className="block text-[12px] font-semibold text-[#111827] mb-1"
                >
                  Customer Tax ID (Optional)
                </label>
                <input
                  id="editor-customer-tax-id"
                  type="text"
                  value={customerTaxId}
                  onChange={(e) => {
                    setCustomerTaxId(e.target.value.toUpperCase());
                    resetIssueRequestId();
                  }}
                  placeholder="27XXXXX0000X1Z5"
                  className="w-full h-10 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3 font-mono text-[13px] focus:outline-none focus:border-[#009898]"
                />
              </div>
            </div>

            {!isWalkIn && !customerId && (
              <label className="inline-flex items-center gap-2 text-[12px] font-medium text-[#111827] cursor-pointer">
                <input
                  id="editor-save-customer-checkbox"
                  type="checkbox"
                  checked={saveNewCustomer}
                  onChange={(e) => setSaveNewCustomer(e.target.checked)}
                  className="w-4 h-4 rounded border-[#CBD5E1] accent-[#009898]"
                />
                <UserCheck size={14} className="text-[#009898]" />
                Save this customer to directory for future autofill
              </label>
            )}
          </div>

          {/* 3. Line Items */}
          <div className="bg-white rounded-[16px] border border-[#E5E7EB] p-4 sm:p-5 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-[14px] font-bold text-[#002848]">3. Products &amp; Pricing</h2>
                <p className="text-[11px] text-[#64748B]">
                  Supports fractional quantities (up to 3 decimals). Rate overrides apply only to
                  this invoice without altering product master prices.
                </p>
              </div>
              <button
                id="editor-add-line-btn"
                type="button"
                onClick={handleAddLine}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[12px] bg-[#009898] hover:bg-[#008080] text-white text-[12px] font-semibold transition-colors self-start sm:self-center"
              >
                <Plus size={14} />
                Add Product Line
              </button>
            </div>

            {stockShortfalls.length > 0 && (
              <div
                id="editor-stock-shortfall-warning"
                className="flex items-start gap-2.5 bg-[#FFF4E5] border border-[#FED7AA] text-[#C26700] rounded-[12px] px-3.5 py-2.5 text-[12px]"
              >
                <AlertTriangle size={16} className="shrink-0 mt-0.5 text-[#F88800]" />
                <div>
                  <p className="font-bold">Insufficient stock to issue:</p>
                  <p className="mt-0.5">
                    {stockShortfalls
                      .map(
                        (w) =>
                          `${w.name}: requested ${formatQty(w.requested, w.unit)}, available ${formatQty(w.available, w.unit)}`
                      )
                      .join(' • ')}
                    . You can still save as a draft, or adjust quantities before issuing.
                  </p>
                </div>
              </div>
            )}

            <div className="space-y-3">
              {computedLines.map((line, idx) => {
                const isOverridden =
                  line.master_unit_price !== null &&
                  line.master_unit_price !== undefined &&
                  line.unit_price !== '' &&
                  Number(line.unit_price) !== Number(line.master_unit_price);

                const needsManualPrice =
                  Boolean(line.product_id) &&
                  (line.master_unit_price === null || line.master_unit_price === undefined) &&
                  line.unit_price === '';

                const lowOrOut =
                  line.available_quantity !== null && line.parsedQty > line.available_quantity;

                return (
                  <div
                    key={line.tempId}
                    className="rounded-[14px] border border-[#E5E7EB] bg-[#F8FAFC] p-3.5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                        Line #{idx + 1}
                        {line.sku_snapshot && (
                          <span className="ml-2 font-mono text-[#002848] bg-white border border-[#E5E7EB] px-1.5 py-0.5 rounded">
                            {line.sku_snapshot}
                          </span>
                        )}
                      </span>
                      <div className="flex items-center gap-3">
                        {line.available_quantity !== null && (
                          <span
                            className={`text-[11px] font-semibold tabular-nums ${
                              lowOrOut ? 'text-[#DC2626]' : 'text-[#16A34A]'
                            }`}
                          >
                            Stock: {formatQty(line.available_quantity, line.stock_unit_snapshot)}
                          </span>
                        )}
                        {lines.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveLine(line.tempId)}
                            className="p-1.5 rounded-[8px] text-[#64748B] hover:text-[#DC2626] hover:bg-[#FEF2F2]"
                            aria-label={`Remove line ${idx + 1}`}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-start">
                      {/* Product Picker */}
                      <div className="md:col-span-4">
                        <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
                          Product *
                        </label>
                        <ProductPicker
                          id={`line-product-${idx}`}
                          value={line.product_id}
                          products={products}
                          formatCurrency={fmt}
                          onChange={(val) => handleSelectProduct(line.tempId, val)}
                        />
                      </div>

                      {/* Fractional Quantity (numeric(12,3)) */}
                      <div className="md:col-span-2">
                        <label
                          htmlFor={`line-qty-${idx}`}
                          className="block text-[11px] font-semibold text-[#64748B] mb-1"
                        >
                          Qty ({line.stock_unit_snapshot}) *
                        </label>
                        <input
                          id={`line-qty-${idx}`}
                          type="number"
                          min="0.001"
                          step="0.001"
                          value={line.quantity}
                          onChange={(e) => handleLineChange(line.tempId, 'quantity', e.target.value)}
                          className="w-full h-11 bg-white border border-[#E5E7EB] rounded-[12px] px-3 text-[13px] font-semibold tabular-nums focus:outline-none focus:border-[#009898]"
                        />
                      </div>

                      {/* Unit Price Override */}
                      <div className="md:col-span-2">
                        <label
                          htmlFor={`line-price-${idx}`}
                          className="block text-[11px] font-semibold text-[#64748B] mb-1"
                        >
                          Rate ({currencyCode}) *
                        </label>
                        <input
                          id={`line-price-${idx}`}
                          type="number"
                          min="0"
                          step="0.01"
                          value={line.unit_price}
                          placeholder={needsManualPrice ? 'Enter rate' : '0.00'}
                          onChange={(e) =>
                            handleLineChange(line.tempId, 'unit_price', e.target.value)
                          }
                          className={`w-full h-11 bg-white border rounded-[12px] px-3 text-[13px] font-semibold tabular-nums focus:outline-none focus:border-[#009898] ${
                            needsManualPrice ? 'border-[#F88800]' : 'border-[#E5E7EB]'
                          }`}
                        />
                        {isOverridden && (
                          <span className="inline-block mt-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#FFF4E5] text-[#C26700] border border-[#FED7AA]">
                            Master: {fmt(line.master_unit_price)}
                          </span>
                        )}
                        {needsManualPrice && (
                          <p className="text-[10px] text-[#C26700] font-semibold mt-0.5">
                            Price not set — enter rate
                          </p>
                        )}
                      </div>

                      {/* Line Discount */}
                      <div className="md:col-span-2">
                        <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
                          Item Discount
                        </label>
                        <div className="flex gap-1">
                          <select
                            aria-label="Item discount type"
                            value={line.discount_type}
                            onChange={(e) =>
                              handleLineChange(line.tempId, 'discount_type', e.target.value)
                            }
                            className="h-11 bg-white border border-[#E5E7EB] rounded-[10px] px-2 text-[12px] font-semibold focus:outline-none focus:border-[#009898]"
                          >
                            <option value="none">None</option>
                            <option value="fixed">Fixed</option>
                            <option value="percent">%</option>
                          </select>
                          {line.discount_type !== 'none' && (
                            <input
                              type="number"
                              min="0"
                              max={line.discount_type === 'percent' ? 100 : undefined}
                              step="0.01"
                              value={line.discount_value}
                              onChange={(e) =>
                                handleLineChange(line.tempId, 'discount_value', e.target.value)
                              }
                              className="w-full h-11 bg-white border border-[#E5E7EB] rounded-[10px] px-2.5 text-[12px] tabular-nums focus:outline-none focus:border-[#009898]"
                            />
                          )}
                        </div>
                      </div>

                      {/* Line Total */}
                      <div className="md:col-span-2 flex flex-col md:items-end justify-center pt-1">
                        <span className="text-[11px] font-semibold text-[#64748B]">Line Total</span>
                        <span className="text-[15px] font-bold text-[#002848] tabular-nums mt-1">
                          {fmt(line.lineTotal)}
                        </span>
                        {line.discountAmount > 0 && (
                          <span className="text-[10px] text-[#16A34A] tabular-nums">
                            Saved {fmt(line.discountAmount)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 4. Overall Discount, Tax, Notes & Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-7 bg-white rounded-[16px] border border-[#E5E7EB] p-4 sm:p-5 shadow-sm space-y-3.5">
              <h2 className="text-[14px] font-bold text-[#002848]">
                4. Discounts, Tax, Notes &amp; Terms
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="editor-overall-discount-type"
                    className="block text-[12px] font-semibold text-[#111827] mb-1"
                  >
                    Overall Discount
                  </label>
                  <select
                    id="editor-overall-discount-type"
                    value={overallDiscountType}
                    onChange={(e) => {
                      const val = e.target.value;
                      setOverallDiscountType(val);
                      if (val === 'none') setOverallDiscountValue('0');
                      resetIssueRequestId();
                    }}
                    className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3 text-[13px] font-medium focus:outline-none focus:border-[#009898]"
                  >
                    <option value="none">No Discount</option>
                    <option value="fixed">Fixed ({currencyCode})</option>
                    <option value="percent">Percentage (%)</option>
                  </select>
                </div>

                {overallDiscountType !== 'none' && (
                  <div>
                    <label
                      htmlFor="editor-overall-discount-value"
                      className="block text-[12px] font-semibold text-[#111827] mb-1"
                    >
                      Discount Value ({overallDiscountType === 'percent' ? '%' : currencyCode})
                    </label>
                    <input
                      id="editor-overall-discount-value"
                      type="number"
                      min="0"
                      max={overallDiscountType === 'percent' ? 100 : undefined}
                      step="0.01"
                      value={overallDiscountValue}
                      onChange={(e) => {
                        setOverallDiscountValue(e.target.value);
                        resetIssueRequestId();
                      }}
                      className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3 text-[13px] font-semibold tabular-nums focus:outline-none focus:border-[#009898]"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="editor-tax-rate"
                    className="block text-[12px] font-semibold text-[#111827] mb-1"
                  >
                    {taxLabel} Rate (%)
                  </label>
                  {taxEnabled ? (
                    <input
                      id="editor-tax-rate"
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      value={taxRate}
                      onChange={(e) => {
                        setTaxRate(e.target.value);
                        resetIssueRequestId();
                      }}
                      className="w-full h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3 text-[13px] font-semibold tabular-nums focus:outline-none focus:border-[#009898]"
                    />
                  ) : (
                    <div className="h-11 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] px-3 flex items-center text-[12px] text-[#64748B]">
                      Disabled (0%)
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor="editor-notes"
                  className="block text-[12px] font-semibold text-[#111827] mb-1"
                >
                  Invoice Notes (Optional)
                </label>
                <textarea
                  id="editor-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => {
                    setNotes(e.target.value);
                    resetIssueRequestId();
                  }}
                  placeholder="Delivery instructions, vehicle number, PO reference…"
                  className="w-full bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] p-3 text-[13px] focus:outline-none focus:border-[#009898]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="editor-terms"
                    className="block text-[12px] font-semibold text-[#111827] mb-1"
                  >
                    Terms &amp; Conditions
                  </label>
                  <textarea
                    id="editor-terms"
                    rows={3}
                    value={termsAndConditions}
                    onChange={(e) => {
                      setTermsAndConditions(e.target.value);
                      resetIssueRequestId();
                    }}
                    className="w-full bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] p-3 text-[13px] focus:outline-none focus:border-[#009898]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="editor-footer"
                    className="block text-[12px] font-semibold text-[#111827] mb-1"
                  >
                    Footer Note (Optional)
                  </label>
                  <textarea
                    id="editor-footer"
                    rows={3}
                    value={footerText}
                    onChange={(e) => {
                      setFooterText(e.target.value);
                      resetIssueRequestId();
                    }}
                    placeholder="Thank you for your business."
                    className="w-full bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] p-3 text-[13px] focus:outline-none focus:border-[#009898]"
                  />
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white rounded-[16px] border border-[#E5E7EB] p-4 sm:p-5 shadow-sm space-y-3">
              <h2 className="text-[14px] font-bold text-[#002848]">Invoice Summary</h2>
              <div className="space-y-2 text-[13px]">
                <div className="flex items-center justify-between">
                  <span className="text-[#64748B]">Items Gross</span>
                  <span className="font-semibold tabular-nums">{fmt(totals.grossAmount)}</span>
                </div>
                {totals.itemDiscountTotal > 0 && (
                  <div className="flex items-center justify-between text-[#16A34A]">
                    <span>Item Discounts</span>
                    <span className="font-semibold tabular-nums">
                      -{fmt(totals.itemDiscountTotal)}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between pt-2 border-t border-[#F1F5F9]">
                  <span className="text-[#64748B]">Subtotal</span>
                  <span className="font-semibold tabular-nums">{fmt(totals.subtotal)}</span>
                </div>
                {totals.overallDiscountAmount > 0 && (
                  <div className="flex items-center justify-between text-[#16A34A]">
                    <span>Overall Discount</span>
                    <span className="font-semibold tabular-nums">
                      -{fmt(totals.overallDiscountAmount)}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between text-[12px] text-[#64748B]">
                  <span>
                    {taxEnabled ? `${taxLabel} (${totals.taxRate}%)` : `${taxLabel} / Tax`}
                  </span>
                  <span className="tabular-nums font-medium">
                    {taxEnabled ? fmt(totals.taxAmount) : `${fmt(0)} (Disabled)`}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-3 border-t-2 border-[#002848] text-[18px] font-heading font-bold text-[#002848]">
                  <span>Final Total</span>
                  <span className="tabular-nums">{fmt(totals.totalAmount)}</span>
                </div>
              </div>

              {canManage && (
                <div className="pt-3 flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    disabled={saving || issuing}
                    onClick={handleSaveDraft}
                    className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[12px] border border-[#E5E7EB] bg-white text-[#002848] text-[13px] font-semibold hover:bg-[#F8FAFC] disabled:opacity-50"
                  >
                    {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                    Save Draft
                  </button>
                  <button
                    type="button"
                    disabled={saving || issuing}
                    onClick={handleOpenIssueConfirm}
                    className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[12px] bg-[#F88800] hover:bg-[#DC7600] text-white text-[13px] font-semibold disabled:opacity-50"
                  >
                    <Send size={15} />
                    Issue Invoice
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* A4 Live Preview Modal */}
      {showPreviewModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-6 bg-black/60 no-print"
          onClick={() => setShowPreviewModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#F1F5F9] rounded-[24px] border border-[#E5E7EB] shadow-2xl w-full max-w-[900px] max-h-[92vh] flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 bg-white border-b border-[#E5E7EB]">
              <div>
                <h3 className="text-[15px] font-bold text-[#002848]">A4 Draft Preview</h3>
                <p className="text-[11px] text-[#64748B]">Canonical 210 × 297 mm layout</p>
              </div>
              <button
                type="button"
                onClick={() => setShowPreviewModal(false)}
                className="p-2 rounded-[10px] text-[#64748B] hover:bg-[#F1F5F9]"
                aria-label="Close preview"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-3 sm:p-5 overflow-y-auto">
              <InvoiceA4Preview
                invoice={previewInvoiceObj}
                items={previewItems}
                business={activeBusiness}
                settings={activeSettings}
                theme={selectedTheme}
                responsiveScale
              />
            </div>
          </div>
        </div>
      )}

      {/* Issue Confirmation Modal */}
      {showIssueConfirmModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55"
          role="dialog"
          aria-modal="true"
          onClick={() => !issuing && setShowIssueConfirmModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-[24px] sm:rounded-[24px] border border-[#E5E7EB] shadow-2xl w-full max-w-[520px] max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="px-6 pt-5 pb-4 border-b border-[#F1F5F9] flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-[12px] bg-[#FFF4E5] border border-[#FED7AA] flex items-center justify-center shrink-0">
                  <Boxes size={20} className="text-[#F88800]" />
                </div>
                <div>
                  <h3 className="text-[16px] font-bold text-[#002848]">
                    Confirm &amp; Issue Invoice
                  </h3>
                  <p className="text-[12px] text-[#64748B]">
                    Assigns official invoice number &amp; deducts inventory atomically
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={issuing}
                onClick={() => setShowIssueConfirmModal(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-[10px] text-[#64748B] hover:bg-[#F1F5F9]"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-[13px]">
              <div className="bg-[#F8FAFC] border border-[#E5E7EB] rounded-[12px] p-3.5 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Workspace Seller:</span>
                  <span className="font-bold text-[#002848]">{activeBusiness?.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Customer:</span>
                  <span className="font-semibold text-[#111827]">
                    {isWalkIn ? customerName.trim() || 'Walk-in Customer' : customerName.trim()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Grand Total:</span>
                  <span className="font-bold text-[#002848] tabular-nums">
                    {fmt(totals.totalAmount)}
                  </span>
                </div>
              </div>

              <div>
                <p className="text-[12px] font-bold text-[#002848] mb-2">
                  Stock to deduct atomically on server:
                </p>
                <div className="divide-y divide-[#F1F5F9] border border-[#E5E7EB] rounded-[12px] overflow-hidden max-h-44 overflow-y-auto">
                  {computedLines.map((l) => (
                    <div
                      key={l.tempId}
                      className="px-3.5 py-2 flex items-center justify-between gap-2 bg-white text-[12px]"
                    >
                      <span className="font-medium text-[#111827] truncate">
                        {l.product_name_snapshot}
                      </span>
                      <span className="font-mono font-bold text-[#DC2626] shrink-0 tabular-nums">
                        -{formatQty(l.parsedQty, l.stock_unit_snapshot)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <p className="text-[11px] text-[#64748B] leading-relaxed">
                Once issued, this invoice becomes immutable (cannot be edited or deleted) and retains
                a frozen snapshot of the business profile and design template.
              </p>
            </div>

            <div className="px-6 py-4 border-t border-[#F1F5F9] bg-[#F8FAFC] flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={issuing}
                onClick={() => setShowIssueConfirmModal(false)}
                className="h-10 px-4 rounded-[12px] border border-[#E5E7EB] bg-white text-[13px] font-semibold text-[#002848]"
              >
                Cancel
              </button>
              <button
                id="confirm-issue-invoice-btn"
                type="button"
                disabled={issuing}
                onClick={handleConfirmIssue}
                className="h-10 px-5 rounded-[12px] bg-[#F88800] hover:bg-[#DC7600] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {issuing ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    Issuing…
                  </>
                ) : (
                  <>
                    <Send size={15} />
                    Confirm &amp; Issue
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
