import { useEffect, useRef, useState } from 'react';
import {
  FONT_FAMILY_OPTIONS,
  INVOICE_STATUS_META,
  PAYMENT_STATUS_META,
  formatMoney,
  formatQty,
  formatDateIN,
  formatBusinessAddress,
} from '../../utils/invoiceCalculations';

const A4_PIXEL_WIDTH = 794; // 210mm at 96dpi

function SafeImage({ src, alt = '', className = '', style, fallback = null, ariaHidden = false }) {
  const [failedSrc, setFailedSrc] = useState(null);
  if (!src || failedSrc === src) return fallback;
  return (
    <img
      src={src}
      alt={alt}
      aria-hidden={ariaHidden || undefined}
      onError={() => setFailedSrc(src)}
      className={className}
      style={style}
    />
  );
}

function getWatermarkPlacementStyle(position, size) {
  const px = Number(size || 260);
  const base = {
    width: `${px}px`,
    maxWidth: '75%',
    maxHeight: '75%',
    objectFit: 'contain',
    pointerEvents: 'none',
    userSelect: 'none',
  };

  switch (position) {
    case 'diagonal':
      return {
        ...base,
        position: 'absolute',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%) rotate(-30deg)',
      };
    case 'top_left':
      return { ...base, position: 'absolute', top: '44px', left: '44px' };
    case 'top_right':
      return { ...base, position: 'absolute', top: '44px', right: '44px' };
    case 'bottom_left':
      return { ...base, position: 'absolute', bottom: '56px', left: '44px' };
    case 'bottom_right':
      return { ...base, position: 'absolute', bottom: '56px', right: '44px' };
    case 'center':
    default:
      return {
        ...base,
        position: 'absolute',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
      };
  }
}

function BusinessLogo({ logoUrl, name, primaryColor, inverted = false }) {
  const initials = (name || 'TS')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const fallbackEl = (
    <div
      className="w-12 h-12 rounded-[10px] flex items-center justify-center font-heading font-bold text-[18px] tracking-tight shrink-0"
      style={{
        backgroundColor: inverted ? '#FFFFFF' : primaryColor,
        color: inverted ? primaryColor : '#FFFFFF',
      }}
    >
      {initials || 'TS'}
    </div>
  );

  return (
    <SafeImage
      src={logoUrl}
      alt={name || 'Business Logo'}
      className={`h-14 w-auto max-w-[160px] object-contain shrink-0 ${
        inverted ? 'bg-white/95 p-1.5 rounded-[8px]' : ''
      }`}
      fallback={fallbackEl}
    />
  );
}

/**
 * Canonical A4 invoice layout (210mm x 297mm) used for live draft preview, detail view, and print/PDF.
 * Uses frozen business_snapshot/theme_snapshot when present (issued/cancelled),
 * or live activeBusiness + activeSettings + selected/default theme for drafts.
 */
export default function InvoiceA4Preview({
  invoice,
  items = [],
  business,
  settings,
  theme,
  responsiveScale = true,
  className = '',
}) {
  const containerRef = useRef(null);
  const sheetRef = useRef(null);
  const [scale, setScale] = useState(1);
  const [sheetHeight, setSheetHeight] = useState(1123);

  useEffect(() => {
    if (!responsiveScale) return undefined;
    const container = containerRef.current;
    const sheet = sheetRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return undefined;

    const updateSize = () => {
      const available = container.clientWidth;
      if (available > 0) {
        const nextScale = Math.min(1, available / A4_PIXEL_WIDTH);
        setScale(nextScale);
      }
      if (sheet) {
        setSheetHeight(sheet.offsetHeight || 1123);
      }
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(container);
    if (sheet) ro.observe(sheet);
    return () => ro.disconnect();
  }, [responsiveScale, items.length, theme, invoice]);

  const biz = invoice?.business_snapshot || {
    ...(business || {}),
    ...(settings || {}),
  };
  const th = invoice?.theme_snapshot || theme || {};

  const currencyCode = biz.currency_code || settings?.currency_code || 'INR';
  const currencyLocale = biz.currency_locale || settings?.currency_locale || 'en-IN';
  const fmt = (val) => formatMoney(val, currencyCode, currencyLocale, formatMoney(0, currencyCode, currencyLocale));

  const templateKey = th.template_key || 'classic_corporate';
  const primaryColor = th.primary_color || '#002848';
  const accentColor = th.accent_color || '#009898';
  const textColor = th.text_color || '#111827';
  const mutedColor = th.muted_color || '#64748B';
  const surfaceColor = th.surface_color || '#F8FAFC';
  const fontOption =
    FONT_FAMILY_OPTIONS.find((f) => f.value === (th.font_family || 'manrope')) ||
    FONT_FAMILY_OPTIONS[0];
  const logoPosition = th.logo_position || 'left';
  const signaturePosition = th.signature_position || 'right';

  const headerText = th.header_text || 'COMMERCIAL SALE INVOICE';
  const footerText =
    invoice?.footer_text ||
    th.footer_text ||
    biz.default_footer ||
    'Thank you for your business.';
  const termsText =
    invoice?.terms_and_conditions ||
    th.terms_and_conditions ||
    biz.default_terms ||
    '';

  const showBank = th.show_bank_details !== false;
  const showUpi = th.show_upi_details !== false;
  const showSku = th.show_sku_column !== false;

  const isDraft = invoice?.status === 'draft';
  const isCancelled = invoice?.status === 'cancelled';
  const statusPillMeta = isCancelled
    ? INVOICE_STATUS_META.cancelled
    : isDraft
    ? INVOICE_STATUS_META.draft
    : PAYMENT_STATUS_META[invoice?.payment_status] || PAYMENT_STATUS_META.unpaid;

  const taxLabel = biz.tax_label || 'GST';
  const sellerTaxId = biz.tax_id || biz.gstin || '';
  const taxEnabled = biz.tax_enabled === true;
  const showTaxIdInHeader = Boolean(taxEnabled && sellerTaxId);

  const addressText = formatBusinessAddress(biz);
  const bankRouting = biz.bank_routing_code || biz.bank_ifsc || '';
  const hasBankInfo =
    showBank &&
    (biz.bank_name || biz.bank_account_number || bankRouting || biz.bank_account_name);
  const hasUpiInfo = showUpi && biz.upi_id;

  const grossAmount = Number(invoice?.gross_amount ?? 0);
  const itemDiscountTotal = Number(invoice?.item_discount_total ?? 0);
  const subtotal = Number(invoice?.subtotal ?? 0);
  const overallDiscountAmount = Number(invoice?.overall_discount_amount ?? 0);
  const taxRate = Number(invoice?.tax_rate ?? 0);
  const taxAmount = Number(invoice?.tax_amount ?? 0);
  const totalAmount = Number(invoice?.total_amount ?? 0);
  const amountReceived = Number(invoice?.amount_received ?? 0);
  const outstandingAmount = Number(
    invoice?.outstanding_amount ?? Math.max(0, totalAmount - amountReceived)
  );

  const customerTaxId = invoice?.customer_tax_id || invoice?.customer_gstin || '';

  const isModern = templateKey === 'modern_minimal';
  const isBold = templateKey === 'bold_ledger';

  const scaledHeight = responsiveScale ? Math.ceil(sheetHeight * scale) : undefined;

  return (
    <div
      ref={containerRef}
      className={`invoice-preview-viewport w-full overflow-hidden ${className}`}
      style={responsiveScale && scale < 1 ? { height: `${scaledHeight}px` } : undefined}
    >
      <div
        className="invoice-preview-scaler mx-auto"
        style={{
          width: `${A4_PIXEL_WIDTH}px`,
          transform: responsiveScale && scale < 1 ? `scale(${scale})` : undefined,
          transformOrigin: 'top left',
        }}
      >
        <div
          ref={sheetRef}
          className="invoice-a4-sheet relative bg-white shadow-lg border border-[#E5E7EB] overflow-hidden flex flex-col justify-between"
          style={{
            width: '210mm',
            minHeight: '297mm',
            color: textColor,
            fontFamily: fontOption.css,
          }}
        >
          {/* Optional Background Image Layer */}
          {th.background_image_url && (
            <SafeImage
              src={th.background_image_url}
              alt=""
              ariaHidden
              className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
              style={{ opacity: Number(th.background_opacity ?? 0.08), zIndex: 0 }}
            />
          )}

          {/* Optional Faded Watermark Logo Layer */}
          {th.watermark_logo_url && (
            <SafeImage
              src={th.watermark_logo_url}
              alt=""
              ariaHidden
              style={{
                ...getWatermarkPlacementStyle(
                  th.watermark_position || 'center',
                  th.watermark_size || 260
                ),
                opacity: Number(th.watermark_opacity ?? 0.06),
                zIndex: 1,
              }}
            />
          )}

          {/* Bold Ledger Left Accent Bar */}
          {isBold && (
            <div
              className="absolute left-0 top-0 bottom-0 w-2 pointer-events-none"
              style={{ backgroundColor: accentColor, zIndex: 2 }}
            />
          )}

          {/* Cancelled Overlay Stamp */}
          {isCancelled && (
            <div
              className="absolute inset-0 flex items-center justify-center pointer-events-none select-none"
              style={{ zIndex: 30 }}
            >
              <div className="border-4 border-[#DC2626]/45 text-[#DC2626]/45 px-10 py-4 rounded-[16px] -rotate-12 text-[44px] font-heading font-extrabold tracking-[0.2em] uppercase">
                CANCELLED
              </div>
            </div>
          )}

          {/* Main Sheet Content */}
          <div className={`relative flex-1 flex flex-col ${isBold ? 'pl-3' : ''}`} style={{ zIndex: 5 }}>
            {/* ─── HEADER ─────────────────────────────────────────────── */}
            {isModern ? (
              <div className="px-10 pt-9 pb-6 border-b border-[#E5E7EB]">
                <div
                  className={`h-1.5 w-20 rounded-full mb-5 ${
                    logoPosition === 'center' ? 'mx-auto' : ''
                  }`}
                  style={{ backgroundColor: accentColor }}
                />
                <div
                  className={`flex gap-6 ${
                    logoPosition === 'center'
                      ? 'flex-col items-center text-center'
                      : logoPosition === 'right'
                      ? 'flex-row-reverse items-start justify-between'
                      : 'items-start justify-between'
                  }`}
                >
                  <div
                    className={`flex gap-4 ${
                      logoPosition === 'center'
                        ? 'flex-col items-center'
                        : logoPosition === 'right'
                        ? 'flex-row-reverse items-start text-right'
                        : 'items-start'
                    }`}
                  >
                    <BusinessLogo
                      logoUrl={th.logo_url}
                      name={biz.name}
                      primaryColor={primaryColor}
                    />
                    <div className="min-w-0">
                      <h2
                        className="text-[22px] font-heading font-bold leading-tight break-words"
                        style={{ color: primaryColor }}
                      >
                        {biz.legal_name || biz.name || 'Business Workspace'}
                      </h2>
                      {biz.tagline && (
                        <p className="text-[11px] font-medium mt-0.5 break-words" style={{ color: mutedColor }}>
                          {biz.tagline}
                        </p>
                      )}
                      {addressText && (
                        <p className="text-[11px] mt-1.5 max-w-[340px] break-words" style={{ color: mutedColor }}>
                          {addressText}
                        </p>
                      )}
                      <p className="text-[11px] mt-0.5 break-words" style={{ color: mutedColor }}>
                        {[biz.phone, biz.email, biz.website].filter(Boolean).join(' • ')}
                      </p>
                    </div>
                  </div>
                  <div
                    className={`shrink-0 ${
                      logoPosition === 'center'
                        ? 'text-center'
                        : logoPosition === 'right'
                        ? 'text-left'
                        : 'text-right'
                    }`}
                  >
                    <p
                      className="text-[11px] font-bold uppercase tracking-[0.18em]"
                      style={{ color: accentColor }}
                    >
                      {headerText}
                    </p>
                    <p className="text-[20px] font-heading font-bold mt-1" style={{ color: primaryColor }}>
                      {invoice?.invoice_number || 'DRAFT'}
                    </p>
                    <p className="text-[11px] mt-1" style={{ color: mutedColor }}>
                      {showTaxIdInHeader
                        ? `${taxLabel} ID: ${sellerTaxId}`
                        : 'Non-Tax Commercial Document'}
                    </p>
                  </div>
                </div>
              </div>
            ) : isBold ? (
              <div className="px-10 pt-8 pb-6 border-b-2" style={{ borderColor: primaryColor }}>
                <div
                  className="px-4 py-2 rounded-[6px] flex items-center justify-between text-white mb-5"
                  style={{ backgroundColor: primaryColor }}
                >
                  <span className="text-[12px] font-bold uppercase tracking-[0.18em]">
                    {headerText}
                  </span>
                  <span className="text-[12px] font-mono font-bold">
                    {invoice?.invoice_number || 'DRAFT PREVIEW'}
                  </span>
                </div>
                <div
                  className={`flex gap-6 ${
                    logoPosition === 'center'
                      ? 'flex-col items-center text-center'
                      : logoPosition === 'right'
                      ? 'flex-row-reverse items-start justify-between'
                      : 'items-start justify-between'
                  }`}
                >
                  <div
                    className={`flex gap-4 ${
                      logoPosition === 'center'
                        ? 'flex-col items-center'
                        : logoPosition === 'right'
                        ? 'flex-row-reverse items-center text-right'
                        : 'items-center'
                    }`}
                  >
                    <BusinessLogo
                      logoUrl={th.logo_url}
                      name={biz.name}
                      primaryColor={primaryColor}
                    />
                    <div className="min-w-0">
                      <h2 className="text-[22px] font-heading font-extrabold uppercase tracking-tight break-words">
                        {biz.legal_name || biz.name || 'Business Workspace'}
                      </h2>
                      {biz.tagline && (
                        <p className="text-[11px] font-semibold break-words" style={{ color: mutedColor }}>
                          {biz.tagline}
                        </p>
                      )}
                      {addressText && (
                        <p className="text-[11px] mt-1 break-words" style={{ color: mutedColor }}>
                          {addressText}
                        </p>
                      )}
                      <p className="text-[11px] break-words" style={{ color: mutedColor }}>
                        {[biz.phone, biz.email].filter(Boolean).join(' • ')}
                      </p>
                    </div>
                  </div>
                  <div
                    className={`text-[11px] space-y-1 shrink-0 ${
                      logoPosition === 'center'
                        ? 'text-center'
                        : logoPosition === 'right'
                        ? 'text-left'
                        : 'text-right'
                    }`}
                  >
                    <span
                      className="inline-block px-2.5 py-1 rounded-[6px] font-bold uppercase tracking-wider text-white"
                      style={{ backgroundColor: accentColor }}
                    >
                      {isCancelled ? 'Cancelled' : isDraft ? 'Draft' : invoice?.payment_status || 'Unpaid'}
                    </span>
                    <p style={{ color: mutedColor }}>
                      {showTaxIdInHeader ? `${taxLabel} ID: ${sellerTaxId}` : 'Non-Tax Supply Memo'}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              /* Classic Corporate */
              <div
                className="px-10 py-7 text-white"
                style={{ backgroundColor: primaryColor }}
              >
                <div
                  className={`flex gap-6 ${
                    logoPosition === 'center'
                      ? 'flex-col items-center text-center'
                      : logoPosition === 'right'
                      ? 'flex-row-reverse items-start justify-between'
                      : 'items-start justify-between'
                  }`}
                >
                  <div
                    className={`flex gap-4 ${
                      logoPosition === 'center'
                        ? 'flex-col items-center'
                        : logoPosition === 'right'
                        ? 'flex-row-reverse items-start text-right'
                        : 'items-start'
                    }`}
                  >
                    <BusinessLogo
                      logoUrl={th.logo_url}
                      name={biz.name}
                      primaryColor={primaryColor}
                      inverted
                    />
                    <div className="min-w-0">
                      <h2 className="text-[22px] font-heading font-bold leading-tight text-white break-words">
                        {biz.legal_name || biz.name || 'Business Workspace'}
                      </h2>
                      {biz.tagline && (
                        <p className="text-[11px] text-white/75 mt-0.5 break-words">{biz.tagline}</p>
                      )}
                      {addressText && (
                        <p className="text-[11px] text-white/80 mt-1.5 max-w-[360px] break-words">
                          {addressText}
                        </p>
                      )}
                      <p className="text-[11px] text-white/80 mt-0.5 break-words">
                        {[biz.phone, biz.email, biz.website].filter(Boolean).join(' • ')}
                      </p>
                    </div>
                  </div>

                  <div
                    className={`shrink-0 ${
                      logoPosition === 'center'
                        ? 'text-center'
                        : logoPosition === 'right'
                        ? 'text-left'
                        : 'text-right'
                    }`}
                  >
                    <span
                      className="inline-block px-3 py-1 rounded-[6px] text-[10px] font-bold uppercase tracking-[0.16em] text-white"
                      style={{ backgroundColor: accentColor }}
                    >
                      {headerText}
                    </span>
                    <p className="text-[20px] font-heading font-bold text-white mt-2">
                      {invoice?.invoice_number || 'DRAFT'}
                    </p>
                    <p className="text-[10px] text-white/75 mt-1">
                      {showTaxIdInHeader
                        ? `${taxLabel} ID: ${sellerTaxId}`
                        : 'Commercial Receipt'}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* ─── BILL TO & INVOICE META ─────────────────────────────── */}
            <div className="px-10 pt-6 pb-5 grid grid-cols-12 gap-5">
              <div
                className="col-span-7 rounded-[10px] p-4 border border-[#E5E7EB]"
                style={{ backgroundColor: surfaceColor }}
              >
                <p
                  className="text-[10px] font-bold uppercase tracking-[0.14em] mb-1.5"
                  style={{ color: accentColor }}
                >
                  Billed To
                </p>
                <p className="text-[14px] font-bold break-words [overflow-wrap:anywhere]" style={{ color: primaryColor }}>
                  {invoice?.customer_name || 'Walk-in Customer'}
                </p>
                {invoice?.customer_company && (
                  <p className="text-[12px] font-medium mt-0.5 break-words" style={{ color: textColor }}>
                    {invoice.customer_company}
                  </p>
                )}
                {invoice?.is_walk_in && (
                  <span className="inline-block text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded bg-black/5 mt-1">
                    Walk-in Sale
                  </span>
                )}
                {invoice?.customer_phone && (
                  <p className="text-[12px] mt-1 break-words" style={{ color: mutedColor }}>
                    Phone: <span className="font-medium text-[#111827]">{invoice.customer_phone}</span>
                  </p>
                )}
                {invoice?.customer_email && (
                  <p className="text-[12px] break-words [overflow-wrap:anywhere]" style={{ color: mutedColor }}>
                    Email: {invoice.customer_email}
                  </p>
                )}
                {invoice?.customer_address && (
                  <p className="text-[11px] mt-1 leading-relaxed whitespace-pre-line break-words [overflow-wrap:anywhere]" style={{ color: mutedColor }}>
                    {invoice.customer_address}
                  </p>
                )}
                {customerTaxId && (
                  <p className="text-[11px] mt-1 font-mono" style={{ color: mutedColor }}>
                    Customer Tax ID: {customerTaxId}
                  </p>
                )}
              </div>

              <div
                className="col-span-5 rounded-[10px] p-4 border border-[#E5E7EB] flex flex-col justify-between"
                style={{ backgroundColor: surfaceColor }}
              >
                <div className="space-y-2 text-[12px]">
                  <div className="flex items-center justify-between gap-2">
                    <span style={{ color: mutedColor }}>Invoice No:</span>
                    <span className="font-mono font-bold" style={{ color: primaryColor }}>
                      {invoice?.invoice_number || 'Pending Issue'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span style={{ color: mutedColor }}>Invoice Date:</span>
                    <span className="font-semibold">
                      {formatDateIN(invoice?.invoice_date, currencyLocale)}
                    </span>
                  </div>
                  {invoice?.due_date && (
                    <div className="flex items-center justify-between gap-2">
                      <span style={{ color: mutedColor }}>Due Date:</span>
                      <span className="font-semibold">
                        {formatDateIN(invoice.due_date, currencyLocale)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span style={{ color: mutedColor }}>Status:</span>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${statusPillMeta.badgeClass}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${statusPillMeta.dotClass}`} />
                      {statusPillMeta.label}
                    </span>
                  </div>
                </div>
                {biz.pan && (
                  <p className="text-[10px] pt-2 mt-2 border-t border-[#E5E7EB]" style={{ color: mutedColor }}>
                    Seller PAN: <span className="font-mono">{biz.pan}</span>
                  </p>
                )}
              </div>
            </div>

            {/* ─── LINE ITEMS TABLE ───────────────────────────────────── */}
            <div className="px-10 pb-5 flex-1">
              <table className="w-full border-collapse text-[12px]">
                <thead>
                  <tr
                    style={{
                      backgroundColor: isModern ? surfaceColor : primaryColor,
                      color: isModern ? primaryColor : '#FFFFFF',
                      borderBottom: isModern ? `2px solid ${primaryColor}` : undefined,
                    }}
                  >
                    <th className="py-2.5 px-3 text-left font-bold w-10">#</th>
                    <th className="py-2.5 px-3 text-left font-bold">Item Description</th>
                    {showSku && <th className="py-2.5 px-3 text-left font-bold w-24">SKU</th>}
                    <th className="py-2.5 px-3 text-right font-bold w-24">Qty</th>
                    <th className="py-2.5 px-3 text-right font-bold w-24">Rate</th>
                    <th className="py-2.5 px-3 text-right font-bold w-24">Disc.</th>
                    <th className="py-2.5 px-3 text-right font-bold w-28">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {items.length === 0 ? (
                    <tr>
                      <td
                        colSpan={showSku ? 7 : 6}
                        className="py-8 text-center text-[12px] border-b border-[#E5E7EB]"
                        style={{ color: mutedColor }}
                      >
                        No line items added yet.
                      </td>
                    </tr>
                  ) : (
                    items.map((item, idx) => {
                      const discAmt = Number(item.discount_amount ?? 0);
                      return (
                        <tr
                          key={item.id || `${item.product_id}-${idx}`}
                          className="border-b border-[#E5E7EB]"
                          style={
                            isBold && idx % 2 === 1
                              ? { backgroundColor: surfaceColor }
                              : undefined
                          }
                        >
                          <td className="py-2.5 px-3 tabular-nums" style={{ color: mutedColor }}>
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-3 max-w-[260px]">
                            <p className="font-semibold text-[12px] break-words [overflow-wrap:anywhere]">
                              {item.product_name_snapshot}
                            </p>
                            {item.master_unit_price !== null &&
                              item.master_unit_price !== undefined &&
                              Number(item.unit_price) !== Number(item.master_unit_price) && (
                                <p className="text-[10px]" style={{ color: mutedColor }}>
                                  Custom rate applied
                                </p>
                              )}
                          </td>
                          {showSku && (
                            <td className="py-2.5 px-3 font-mono text-[11px]" style={{ color: mutedColor }}>
                              {item.sku_snapshot || '—'}
                            </td>
                          )}
                          <td className="py-2.5 px-3 text-right tabular-nums font-medium whitespace-nowrap">
                            {formatQty(item.quantity)}{' '}
                            <span className="text-[10px]" style={{ color: mutedColor }}>
                              {item.stock_unit_snapshot || 'pcs'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                            {fmt(item.unit_price)}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap" style={{ color: mutedColor }}>
                            {discAmt > 0 ? `-${fmt(discAmt)}` : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums font-bold whitespace-nowrap">
                            {fmt(item.line_total)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* ─── TOTALS, PAYMENT SUMMARY, BANK, SIGNATURE & FOOTER ──── */}
            <div className="invoice-avoid-break">
              <div className="px-10 pb-4 grid grid-cols-12 gap-6 items-start">
                {/* Left: Bank, UPI, Notes, Terms */}
                <div className="col-span-7 space-y-3 text-[11px]">
                  {(hasBankInfo || hasUpiInfo) && (
                    <div
                      className="rounded-[10px] p-3.5 border border-[#E5E7EB]"
                      style={{ backgroundColor: surfaceColor }}
                    >
                      <p
                        className="text-[10px] font-bold uppercase tracking-[0.12em] mb-1.5"
                        style={{ color: primaryColor }}
                      >
                        Payment Instructions
                      </p>
                      {hasBankInfo && (
                        <div className="space-y-0.5" style={{ color: mutedColor }}>
                          {biz.bank_account_name && (
                            <p>
                              A/c Name:{' '}
                              <span className="font-semibold text-[#111827]">
                                {biz.bank_account_name}
                              </span>
                            </p>
                          )}
                          {biz.bank_name && (
                            <p>
                              Bank:{' '}
                              <span className="font-semibold text-[#111827]">{biz.bank_name}</span>
                            </p>
                          )}
                          {biz.bank_account_number && (
                            <p>
                              A/c No:{' '}
                              <span className="font-mono font-semibold text-[#111827]">
                                {biz.bank_account_number}
                              </span>
                              {bankRouting && (
                                <>
                                  {' • '}Routing/IFSC:{' '}
                                  <span className="font-mono font-semibold text-[#111827]">
                                    {bankRouting}
                                  </span>
                                </>
                              )}
                            </p>
                          )}
                        </div>
                      )}
                      {hasUpiInfo && (
                        <p className="mt-1" style={{ color: mutedColor }}>
                          UPI ID:{' '}
                          <span className="font-mono font-semibold text-[#111827]">{biz.upi_id}</span>
                        </p>
                      )}
                    </div>
                  )}

                  {invoice?.notes && (
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.12em]" style={{ color: primaryColor }}>
                        Notes
                      </p>
                      <p className="mt-0.5 whitespace-pre-line break-words [overflow-wrap:anywhere] leading-relaxed" style={{ color: mutedColor }}>
                        {invoice.notes}
                      </p>
                    </div>
                  )}

                  {termsText && (
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.12em]" style={{ color: primaryColor }}>
                        Terms &amp; Conditions
                      </p>
                      <p className="mt-0.5 whitespace-pre-line break-words [overflow-wrap:anywhere] leading-relaxed" style={{ color: mutedColor }}>
                        {termsText}
                      </p>
                    </div>
                  )}

                  {isCancelled && invoice?.cancellation_reason && (
                    <div className="rounded-[8px] bg-[#FEF2F2] border border-[#FECACA] p-2.5 text-[#991B1B]">
                      <p className="text-[10px] font-bold uppercase tracking-wider">Cancellation Reason</p>
                      <p className="text-[11px] mt-0.5">{invoice.cancellation_reason}</p>
                    </div>
                  )}
                </div>

                {/* Right: Totals Box + Signatory */}
                <div className="col-span-5 space-y-4">
                  <div
                    className="rounded-[10px] p-4 border border-[#E5E7EB] space-y-2 text-[12px]"
                    style={{ backgroundColor: surfaceColor }}
                  >
                    <div className="flex items-center justify-between">
                      <span style={{ color: mutedColor }}>Items Gross</span>
                      <span className="tabular-nums font-medium">{fmt(grossAmount)}</span>
                    </div>
                    {itemDiscountTotal > 0 && (
                      <div className="flex items-center justify-between text-[#16A34A]">
                        <span>Item Discounts</span>
                        <span className="tabular-nums font-medium">-{fmt(itemDiscountTotal)}</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between pt-1.5 border-t border-[#E5E7EB]">
                      <span style={{ color: mutedColor }}>Subtotal</span>
                      <span className="tabular-nums font-semibold">{fmt(subtotal)}</span>
                    </div>
                    {overallDiscountAmount > 0 && (
                      <div className="flex items-center justify-between text-[#16A34A]">
                        <span>
                          Overall Discount
                          {invoice?.overall_discount_type === 'percent'
                            ? ` (${Number(invoice.overall_discount_value)}%)`
                            : ''}
                        </span>
                        <span className="tabular-nums font-medium">
                          -{fmt(overallDiscountAmount)}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between">
                      <span style={{ color: mutedColor }}>
                        {taxEnabled || taxAmount > 0 || taxRate > 0
                          ? `${taxLabel} (${taxRate}%)`
                          : 'Tax'}
                      </span>
                      {taxEnabled || taxAmount > 0 || taxRate > 0 ? (
                        <span className="tabular-nums font-medium">{fmt(taxAmount)}</span>
                      ) : (
                        <span className="tabular-nums text-[11px]" style={{ color: mutedColor }}>
                          Not Applicable
                        </span>
                      )}
                    </div>
                    <div
                      className="flex items-center justify-between pt-2 border-t-2 text-[15px] font-heading font-bold"
                      style={{ borderColor: primaryColor, color: primaryColor }}
                    >
                      <span>Total Amount</span>
                      <span className="tabular-nums">{fmt(totalAmount)}</span>
                    </div>
                    <div className="flex items-center justify-between pt-1 text-[11px]">
                      <span style={{ color: mutedColor }}>Amount Received</span>
                      <span className="tabular-nums font-semibold text-[#16A34A]">
                        {fmt(amountReceived)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[12px] font-bold">
                      <span style={{ color: accentColor }}>Balance Due</span>
                      <span className="tabular-nums" style={{ color: accentColor }}>
                        {fmt(outstandingAmount)}
                      </span>
                    </div>
                  </div>

                  {/* Authorised Signatory */}
                  <div
                    className={`pt-1 ${
                      signaturePosition === 'left'
                        ? 'text-left'
                        : signaturePosition === 'center'
                        ? 'text-center'
                        : 'text-right'
                    }`}
                  >
                    <p className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: mutedColor }}>
                      For {biz.legal_name || biz.name || 'Authorized Seller'}
                    </p>
                    <div
                      className={`h-14 flex items-end my-1.5 ${
                        signaturePosition === 'left'
                          ? 'justify-start'
                          : signaturePosition === 'center'
                          ? 'justify-center'
                          : 'justify-end'
                      }`}
                    >
                      <SafeImage
                        src={th.signature_url}
                        alt="Authorised Signature"
                        className="max-h-14 w-auto object-contain"
                        fallback={<div className="w-36 border-b border-dashed border-[#CBD5E1]" />}
                      />
                    </div>
                    <p className="text-[11px] font-bold" style={{ color: primaryColor }}>
                      {th.signature_label || 'Authorised Signatory'}
                    </p>
                  </div>
                </div>
              </div>

              {/* ─── FOOTER BAR ───────────────────────────────────────── */}
              <div
                className="invoice-footer-bar relative px-10 py-3 border-t border-[#E5E7EB] flex items-center justify-between gap-4 text-[11px]"
                style={{ backgroundColor: surfaceColor, color: mutedColor, zIndex: 5 }}
              >
                <p className="font-medium">{footerText}</p>
                <p className="text-[10px] shrink-0">
                  {showTaxIdInHeader
                    ? `${taxLabel} ID: ${sellerTaxId}`
                    : 'Commercial Invoice'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
