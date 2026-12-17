import {
  formatMoney,
  formatQty,
  formatDateIN,
  formatBusinessAddress,
  roundMoney,
} from './invoiceCalculations.js';

export const A4_WIDTH_PT = 595.28;
export const A4_HEIGHT_PT = 841.89;
export const PDF_CANVAS_WIDTH = 1588; // 2x 794px (210mm @ 96dpi)
export const PDF_CANVAS_HEIGHT = 2246; // 2x 1123px (297mm @ 96dpi)

/**
 * Sanitizes an invoice number into a safe PDF filename.
 */
export function sanitizePdfFilename(invoiceNumber) {
  const raw = String(invoiceNumber || '').trim();
  if (!raw) return 'DRAFT-invoice.pdf';
  const cleaned = raw
    .replace(/[\\/:*?"<>|\s]+/g, '-')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!cleaned) return 'DRAFT-invoice.pdf';
  return cleaned.toLowerCase().endsWith('.pdf') ? cleaned : `${cleaned}.pdf`;
}

/**
 * Pure, Node-testable normalizer converting stored Supabase invoice data
 * (or live draft state) into a canonical PDF data model.
 */
export function preparePdfInvoiceData({
  invoice,
  items = [],
  business = null,
  settings = null,
  theme = null,
} = {}) {
  const inv = invoice || {};
  const rawSeller = inv.business_snapshot || {
    ...(business || {}),
    ...(settings || {}),
  };
  const rawTheme = inv.theme_snapshot || theme || {};

  const taxEnabled = rawSeller.tax_enabled === true;
  const rawSellerTaxId = rawSeller.tax_id || rawSeller.gstin || '';
  const maskedSellerTaxId = taxEnabled ? String(rawSellerTaxId || '').trim() : '';

  const seller = {
    name: rawSeller.name || 'Business Workspace',
    legal_name: rawSeller.legal_name || rawSeller.name || 'Business Workspace',
    tagline: rawSeller.tagline || '',
    address_line1: rawSeller.address_line1 || '',
    address_line2: rawSeller.address_line2 || '',
    city: rawSeller.city || '',
    state: rawSeller.state || '',
    postal_code: rawSeller.postal_code || rawSeller.pincode || '',
    country: rawSeller.country || '',
    address_text: formatBusinessAddress(rawSeller),
    phone: rawSeller.phone || '',
    email: rawSeller.email || '',
    website: rawSeller.website || '',
    pan: rawSeller.pan || '',
    tax_enabled: taxEnabled,
    tax_label: rawSeller.tax_label || 'GST',
    tax_id: maskedSellerTaxId,
    currency_code: rawSeller.currency_code || settings?.currency_code || 'INR',
    currency_locale: rawSeller.currency_locale || settings?.currency_locale || 'en-IN',
    bank_account_name: rawSeller.bank_account_name || '',
    bank_name: rawSeller.bank_name || '',
    bank_account_number: rawSeller.bank_account_number || '',
    bank_routing_code: rawSeller.bank_routing_code || rawSeller.bank_ifsc || '',
    upi_id: rawSeller.upi_id || '',
    default_footer: rawSeller.default_footer || '',
    default_terms: rawSeller.default_terms || '',
  };

  const normalizedTheme = {
    template_key: rawTheme.template_key || 'classic_corporate',
    primary_color: rawTheme.primary_color || '#002848',
    accent_color: rawTheme.accent_color || '#009898',
    text_color: rawTheme.text_color || '#111827',
    muted_color: rawTheme.muted_color || '#64748B',
    surface_color: rawTheme.surface_color || '#F8FAFC',
    font_family: rawTheme.font_family || 'manrope',
    logo_url: rawTheme.logo_url || '',
    logo_position: rawTheme.logo_position || 'left',
    signature_url: rawTheme.signature_url || '',
    signature_label: rawTheme.signature_label || 'Authorised Signatory',
    signature_position: rawTheme.signature_position || 'right',
    background_image_url: rawTheme.background_image_url || '',
    background_opacity: Number(rawTheme.background_opacity ?? 0.08),
    watermark_logo_url: rawTheme.watermark_logo_url || '',
    watermark_position: rawTheme.watermark_position || 'center',
    watermark_size: Number(rawTheme.watermark_size ?? 260),
    watermark_opacity: Number(rawTheme.watermark_opacity ?? 0.06),
    header_text: rawTheme.header_text || 'COMMERCIAL SALE INVOICE',
    footer_text:
      inv.footer_text ||
      rawTheme.footer_text ||
      seller.default_footer ||
      'Thank you for your business.',
    terms_and_conditions:
      inv.terms_and_conditions ||
      rawTheme.terms_and_conditions ||
      seller.default_terms ||
      '',
    show_bank_details: rawTheme.show_bank_details !== false,
    show_upi_details: rawTheme.show_upi_details !== false,
    show_sku_column: rawTheme.show_sku_column !== false,
  };

  const customer = {
    name: inv.customer_name || 'Walk-in Customer',
    company: inv.customer_company || '',
    phone: inv.customer_phone || '',
    email: inv.customer_email || '',
    address: inv.customer_address || '',
    tax_id: inv.customer_tax_id || inv.customer_gstin || '',
    is_walk_in: Boolean(inv.is_walk_in),
  };

  const metadata = {
    id: inv.id || null,
    invoice_number: inv.invoice_number || '',
    invoice_date: inv.invoice_date || '',
    due_date: inv.due_date || '',
    status: inv.status || 'draft',
    payment_status: inv.payment_status || 'unpaid',
    notes: inv.notes || '',
    terms_and_conditions: normalizedTheme.terms_and_conditions,
    footer_text: normalizedTheme.footer_text,
    cancellation_reason: inv.cancellation_reason || '',
    overall_discount_type: inv.overall_discount_type || 'none',
    overall_discount_value: Number(inv.overall_discount_value ?? 0),
  };

  const normalizedItems = (Array.isArray(items) ? items : []).map((item, idx) => {
    const qty = Number(item.quantity ?? 0);
    const unitPrice = roundMoney(item.unit_price ?? 0);
    const lineGross =
      item.line_gross !== undefined && item.line_gross !== null
        ? roundMoney(item.line_gross)
        : roundMoney(unitPrice * qty);
    const discountAmount = roundMoney(item.discount_amount ?? 0);
    const lineTotal =
      item.line_total !== undefined && item.line_total !== null
        ? roundMoney(item.line_total)
        : Math.max(0, roundMoney(lineGross - discountAmount));
    const masterPrice =
      item.master_unit_price !== null && item.master_unit_price !== undefined
        ? roundMoney(item.master_unit_price)
        : null;

    return {
      index: idx + 1,
      name: item.product_name_snapshot || item.name || 'Item',
      sku: item.sku_snapshot || item.sku || '',
      qty,
      unit: item.stock_unit_snapshot || item.stock_unit || 'pcs',
      unit_price: unitPrice,
      master_unit_price: masterPrice,
      discount_amount: discountAmount,
      line_gross: lineGross,
      line_total: lineTotal,
    };
  });

  const grossAmount = roundMoney(inv.gross_amount ?? 0);
  const itemDiscountTotal = roundMoney(inv.item_discount_total ?? 0);
  const subtotal = roundMoney(inv.subtotal ?? 0);
  const overallDiscountAmount = roundMoney(inv.overall_discount_amount ?? 0);
  const taxRate = Number(inv.tax_rate ?? 0);
  const taxAmount = roundMoney(inv.tax_amount ?? 0);
  const totalAmount = roundMoney(inv.total_amount ?? 0);
  const amountReceived = roundMoney(inv.amount_received ?? 0);
  const outstandingAmount =
    inv.outstanding_amount !== undefined && inv.outstanding_amount !== null
      ? roundMoney(inv.outstanding_amount)
      : Math.max(0, roundMoney(totalAmount - amountReceived));

  const totals = {
    gross_amount: grossAmount,
    item_discount_total: itemDiscountTotal,
    subtotal,
    overall_discount_amount: overallDiscountAmount,
    tax_rate: taxRate,
    tax_amount: taxAmount,
    total_amount: totalAmount,
    amount_received: amountReceived,
    outstanding_amount: outstandingAmount,
  };

  return {
    seller,
    theme: normalizedTheme,
    customer,
    metadata,
    items: normalizedItems,
    totals,
    filename: sanitizePdfFilename(inv.invoice_number),
  };
}

/**
 * Pure JS PDF 1.4 generator taking an array of JPEG-encoded A4 pages
 * and producing a valid multi-page A4 Uint8Array PDF binary.
 */
export function buildPdfFromJpegPages(pages) {
  if (!Array.isArray(pages) || pages.length === 0) {
    throw new Error('At least one JPEG page is required to build a PDF.');
  }

  const encoder = new TextEncoder();
  const chunks = [];
  let byteLength = 0;

  const pushBytes = (bytes) => {
    chunks.push(bytes);
    byteLength += bytes.length;
  };

  const pushAscii = (str) => {
    pushBytes(encoder.encode(str));
  };

  const toUint8 = (bytes) => {
    if (bytes instanceof Uint8Array) return bytes;
    if (ArrayBuffer.isView(bytes)) {
      return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    }
    if (bytes instanceof ArrayBuffer) return new Uint8Array(bytes);
    return new Uint8Array(bytes);
  };

  // PDF 1.4 header + binary comment line
  pushAscii('%PDF-1.4\n');
  pushBytes(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  // Object layout:
  // 1: Catalog
  // 2: Pages
  // For each page i:
  //   pageObj = 3 + i * 3
  //   contentObj = 3 + i * 3 + 1
  //   imageObj = 3 + i * 3 + 2
  const totalObjects = 2 + pages.length * 3;
  const offsets = new Array(totalObjects + 1).fill(0);

  const pageRefs = pages.map((_, idx) => `${3 + idx * 3} 0 R`).join(' ');

  // 1: Catalog
  offsets[1] = byteLength;
  pushAscii('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // 2: Pages
  offsets[2] = byteLength;
  pushAscii(`2 0 obj\n<< /Type /Pages /Kids [${pageRefs}] /Count ${pages.length} >>\nendobj\n`);

  // Pages, content streams, and JPEG XObjects
  pages.forEach((page, idx) => {
    const jpegBytes = toUint8(page?.jpegBytes);
    if (!jpegBytes || jpegBytes.length === 0) {
      throw new Error(`Page ${idx + 1} is missing JPEG bytes.`);
    }

    const widthPx = Math.max(1, Math.round(Number(page?.widthPx || PDF_CANVAS_WIDTH)));
    const heightPx = Math.max(1, Math.round(Number(page?.heightPx || PDF_CANVAS_HEIGHT)));

    const pageObjId = 3 + idx * 3;
    const contentObjId = pageObjId + 1;
    const imageObjId = pageObjId + 2;

    const contentStream = `q\n${A4_WIDTH_PT} 0 0 ${A4_HEIGHT_PT} 0 0 cm\n/Im0 Do\nQ\n`;
    const contentBytes = encoder.encode(contentStream);

    // Page object
    offsets[pageObjId] = byteLength;
    pushAscii(
      `${pageObjId} 0 obj\n` +
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_WIDTH_PT} ${A4_HEIGHT_PT}] ` +
        `/Resources << /XObject << /Im0 ${imageObjId} 0 R >> /ProcSet [/PDF /ImageC] >> ` +
        `/Contents ${contentObjId} 0 R >>\nendobj\n`
    );

    // Content stream object
    offsets[contentObjId] = byteLength;
    pushAscii(`${contentObjId} 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
    pushBytes(contentBytes);
    pushAscii('endstream\nendobj\n');

    // Image XObject
    offsets[imageObjId] = byteLength;
    pushAscii(
      `${imageObjId} 0 obj\n` +
        `<< /Type /XObject /Subtype /Image /Width ${widthPx} /Height ${heightPx} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\n` +
        'stream\n'
    );
    pushBytes(jpegBytes);
    pushAscii('\nendstream\nendobj\n');
  });

  // Cross-reference table
  const xrefOffset = byteLength;
  pushAscii(`xref\n0 ${totalObjects + 1}\n`);
  pushAscii('0000000000 65535 f \n');
  for (let i = 1; i <= totalObjects; i += 1) {
    pushAscii(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }

  pushAscii(`trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  const output = new Uint8Array(byteLength);
  let cursor = 0;
  for (const chunk of chunks) {
    output.set(chunk, cursor);
    cursor += chunk.length;
  }
  return output;
}

// ─── Browser Canvas 2D Renderer ───────────────────────────────────────────────

function resolveCanvasFont(fontKey) {
  switch (fontKey) {
    case 'space_grotesk':
      return '"Space Grotesk", Manrope, system-ui, sans-serif';
    case 'classic_serif':
      return 'Georgia, "Times New Roman", serif';
    case 'system_sans':
      return 'system-ui, -apple-system, "Segoe UI", sans-serif';
    case 'manrope':
    default:
      return 'Manrope, system-ui, -apple-system, sans-serif';
  }
}

async function loadSafeCanvasImage(url) {
  if (!url || typeof fetch !== 'function') return null;
  let objectUrl = null;
  try {
    const isLocalUrl = /^(data:|blob:)/i.test(url);
    const res = await fetch(url, isLocalUrl ? undefined : { mode: 'cors' });
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob || blob.size === 0) return null;

    if (typeof createImageBitmap === 'function') {
      return await createImageBitmap(blob);
    }

    if (typeof Image === 'undefined' || typeof URL === 'undefined') return null;
    objectUrl = URL.createObjectURL(blob);
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = objectUrl;
    });
    return img;
  } catch {
    return null;
  } finally {
    if (objectUrl && typeof URL !== 'undefined') {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

function getImageDimensions(img) {
  if (!img) return { width: 0, height: 0 };
  return {
    width: img.naturalWidth || img.width || 0,
    height: img.naturalHeight || img.height || 0,
  };
}

function drawContainedImage(ctx, img, x, y, maxW, maxH, alignX = 'left', alignY = 'center') {
  const { width, height } = getImageDimensions(img);
  if (!width || !height) return { width: 0, height: 0 };
  const ratio = Math.min(maxW / width, maxH / height);
  const drawW = width * ratio;
  const drawH = height * ratio;
  const drawX =
    alignX === 'center'
      ? x + (maxW - drawW) / 2
      : alignX === 'right'
      ? x + (maxW - drawW)
      : x;
  const drawY =
    alignY === 'center'
      ? y + (maxH - drawH) / 2
      : alignY === 'bottom'
      ? y + (maxH - drawH)
      : y;
  ctx.drawImage(img, drawX, drawY, drawW, drawH);
  return { width: drawW, height: drawH };
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapTextLines(ctx, text, maxWidth) {
  const str = String(text ?? '');
  if (!str) return [];
  const paragraphs = str.split(/\r?\n/);
  const lines = [];

  for (const para of paragraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/).filter(Boolean);
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) {
          lines.push(current);
          current = '';
        }
        // Break overly long single tokens (e.g., long emails / URLs)
        if (ctx.measureText(word).width > maxWidth) {
          let chunk = '';
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk) lines.push(chunk);
              chunk = ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function drawTextLines(ctx, lines, x, y, lineHeight, align = 'left') {
  ctx.textAlign = align;
  let cy = y;
  for (const line of lines) {
    ctx.fillText(line, x, cy);
    cy += lineHeight;
  }
  return cy;
}

function getStatusPillColors(metadata) {
  if (metadata.status === 'cancelled') {
    return { label: 'CANCELLED', bg: '#FEF2F2', border: '#FECACA', text: '#DC2626', dot: '#DC2626' };
  }
  if (metadata.status === 'draft') {
    return { label: 'DRAFT', bg: '#F1F5F9', border: '#CBD5E1', text: '#475569', dot: '#64748B' };
  }
  if (metadata.payment_status === 'paid') {
    return { label: 'PAID', bg: '#DCFCE7', border: '#BBF7D0', text: '#16A34A', dot: '#16A34A' };
  }
  if (metadata.payment_status === 'partial') {
    return {
      label: 'PARTIALLY PAID',
      bg: '#FFF4E5',
      border: '#FED7AA',
      text: '#C26700',
      dot: '#F88800',
    };
  }
  return { label: 'UNPAID', bg: '#FEF2F2', border: '#FECACA', text: '#DC2626', dot: '#DC2626' };
}

function drawStatusPill(ctx, xRight, yTop, pill, fontFamily) {
  ctx.save();
  ctx.font = `700 20px ${fontFamily}`;
  const textW = ctx.measureText(pill.label).width;
  const padX = 20;
  const dotSpace = 20;
  const pillW = textW + padX * 2 + dotSpace;
  const pillH = 38;
  const xLeft = xRight - pillW;

  drawRoundedRect(ctx, xLeft, yTop, pillW, pillH, 19);
  ctx.fillStyle = pill.bg;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = pill.border;
  ctx.stroke();

  // Status dot
  ctx.beginPath();
  ctx.arc(xLeft + 22, yTop + pillH / 2, 5, 0, Math.PI * 2);
  ctx.fillStyle = pill.dot;
  ctx.fill();

  ctx.fillStyle = pill.text;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(pill.label, xLeft + 36, yTop + pillH / 2 + 1);
  ctx.restore();
  return pillH;
}

function drawLogoOrInitials(ctx, logoImg, sellerName, primaryColor, x, y, boxSize, inverted = false) {
  ctx.save();
  if (logoImg) {
    if (inverted) {
      drawRoundedRect(ctx, x - 8, y - 6, boxSize + 64, boxSize + 12, 16);
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.fill();
    }
    drawContainedImage(ctx, logoImg, x, y, boxSize + 48, boxSize, 'left', 'center');
    ctx.restore();
    return boxSize + 56;
  }

  const initials = (sellerName || 'TS')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  drawRoundedRect(ctx, x, y, boxSize, boxSize, 20);
  ctx.fillStyle = inverted ? '#FFFFFF' : primaryColor;
  ctx.fill();

  ctx.fillStyle = inverted ? primaryColor : '#FFFFFF';
  ctx.font = '700 36px "Space Grotesk", Manrope, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initials || 'TS', x + boxSize / 2, y + boxSize / 2 + 2);
  ctx.restore();
  return boxSize;
}

function paintPageChrome(ctx, data, assets) {
  const { theme } = data;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, PDF_CANVAS_WIDTH, PDF_CANVAS_HEIGHT);

  if (assets.bgImg) {
    ctx.save();
    ctx.globalAlpha = Number.isFinite(theme.background_opacity) ? theme.background_opacity : 0.08;
    const { width, height } = getImageDimensions(assets.bgImg);
    if (width && height) {
      const scale = Math.max(PDF_CANVAS_WIDTH / width, PDF_CANVAS_HEIGHT / height);
      const dw = width * scale;
      const dh = height * scale;
      ctx.drawImage(
        assets.bgImg,
        (PDF_CANVAS_WIDTH - dw) / 2,
        (PDF_CANVAS_HEIGHT - dh) / 2,
        dw,
        dh
      );
    }
    ctx.restore();
  }

  if (assets.watermarkImg) {
    ctx.save();
    ctx.globalAlpha = Number.isFinite(theme.watermark_opacity) ? theme.watermark_opacity : 0.06;
    const sizePx = Math.min(Number(theme.watermark_size || 260) * 2, PDF_CANVAS_WIDTH * 0.72);
    const { width, height } = getImageDimensions(assets.watermarkImg);
    if (width && height) {
      const ratio = Math.min(sizePx / width, sizePx / height);
      const dw = width * ratio;
      const dh = height * ratio;
      const pos = theme.watermark_position || 'center';

      if (pos === 'diagonal') {
        ctx.translate(PDF_CANVAS_WIDTH / 2, PDF_CANVAS_HEIGHT / 2);
        ctx.rotate((-30 * Math.PI) / 180);
        ctx.drawImage(assets.watermarkImg, -dw / 2, -dh / 2, dw, dh);
      } else {
        let wx = (PDF_CANVAS_WIDTH - dw) / 2;
        let wy = (PDF_CANVAS_HEIGHT - dh) / 2;
        if (pos === 'top_left') {
          wx = 88;
          wy = 88;
        } else if (pos === 'top_right') {
          wx = PDF_CANVAS_WIDTH - dw - 88;
          wy = 88;
        } else if (pos === 'bottom_left') {
          wx = 88;
          wy = PDF_CANVAS_HEIGHT - dh - 112;
        } else if (pos === 'bottom_right') {
          wx = PDF_CANVAS_WIDTH - dw - 88;
          wy = PDF_CANVAS_HEIGHT - dh - 112;
        }
        ctx.drawImage(assets.watermarkImg, wx, wy, dw, dh);
      }
    }
    ctx.restore();
  }

  if (theme.template_key === 'bold_ledger') {
    ctx.fillStyle = theme.accent_color;
    ctx.fillRect(0, 0, 16, PDF_CANVAS_HEIGHT);
  }
}

function drawInvoiceHeader(ctx, data, assets, fontFamily) {
  const { seller, theme, metadata } = data;
  const isModern = theme.template_key === 'modern_minimal';
  const isBold = theme.template_key === 'bold_ledger';
  const padX = isBold ? 96 : 80;
  const contentW = PDF_CANVAS_WIDTH - padX - 80;
  const logoPos = theme.logo_position || 'left';
  const taxNote = seller.tax_id
    ? `${seller.tax_label} ID: ${seller.tax_id}`
    : isModern
    ? 'Non-Tax Commercial Document'
    : isBold
    ? 'Non-Tax Supply Memo'
    : 'Commercial Receipt';

  const contactLine = [seller.phone, seller.email, seller.website].filter(Boolean).join(' • ');

  if (isModern) {
    let y = 72;
    ctx.fillStyle = theme.accent_color;
    drawRoundedRect(ctx, logoPos === 'center' ? (PDF_CANVAS_WIDTH - 160) / 2 : padX, y, 160, 12, 6);
    ctx.fill();
    y += 42;

    if (logoPos === 'center') {
      const logoW = assets.logoImg ? 200 : 96;
      drawLogoOrInitials(
        ctx,
        assets.logoImg,
        seller.name,
        theme.primary_color,
        (PDF_CANVAS_WIDTH - logoW) / 2,
        y,
        96,
        false
      );
      y += 116;

      ctx.textBaseline = 'top';
      ctx.font = `700 44px ${fontFamily}`;
      ctx.fillStyle = theme.primary_color;
      const nameLines = wrapTextLines(ctx, seller.legal_name, contentW);
      y = drawTextLines(ctx, nameLines, PDF_CANVAS_WIDTH / 2, y, 52, 'center');

      if (seller.tagline) {
        ctx.font = `500 22px ${fontFamily}`;
        ctx.fillStyle = theme.muted_color;
        y = drawTextLines(ctx, wrapTextLines(ctx, seller.tagline, contentW), PDF_CANVAS_WIDTH / 2, y + 4, 28, 'center');
      }
      if (seller.address_text) {
        ctx.font = `400 22px ${fontFamily}`;
        ctx.fillStyle = theme.muted_color;
        y = drawTextLines(ctx, wrapTextLines(ctx, seller.address_text, 760), PDF_CANVAS_WIDTH / 2, y + 8, 28, 'center');
      }
      if (contactLine) {
        ctx.font = `400 22px ${fontFamily}`;
        ctx.fillStyle = theme.muted_color;
        y = drawTextLines(ctx, wrapTextLines(ctx, contactLine, contentW), PDF_CANVAS_WIDTH / 2, y + 6, 28, 'center');
      }

      y += 18;
      ctx.font = `700 22px ${fontFamily}`;
      ctx.fillStyle = theme.accent_color;
      ctx.textAlign = 'center';
      ctx.fillText(theme.header_text.toUpperCase(), PDF_CANVAS_WIDTH / 2, y);
      y += 30;
      ctx.font = `700 40px ${fontFamily}`;
      ctx.fillStyle = theme.primary_color;
      ctx.fillText(metadata.invoice_number || 'DRAFT', PDF_CANVAS_WIDTH / 2, y);
      y += 48;
      ctx.font = `400 22px ${fontFamily}`;
      ctx.fillStyle = theme.muted_color;
      ctx.fillText(taxNote, PDF_CANVAS_WIDTH / 2, y);
      y += 46;
    } else {
      const logoOnRight = logoPos === 'right';
      const rightColW = 430;
      const leftColW = contentW - rightColW - 36;
      const sellerBlockX = logoOnRight ? padX + rightColW + 36 : padX;
      const metaBlockX = logoOnRight ? padX : padX + contentW;

      ctx.textBaseline = 'top';
      const logoSize = 96;
      let textX = sellerBlockX;
      let textMaxW = leftColW;

      if (logoOnRight) {
        drawLogoOrInitials(
          ctx,
          assets.logoImg,
          seller.name,
          theme.primary_color,
          padX + contentW - logoSize - (assets.logoImg ? 56 : 0),
          y,
          logoSize,
          false
        );
        textMaxW = leftColW - logoSize - 70;
      } else {
        const usedW = drawLogoOrInitials(
          ctx,
          assets.logoImg,
          seller.name,
          theme.primary_color,
          sellerBlockX,
          y,
          logoSize,
          false
        );
        textX = sellerBlockX + usedW + 28;
        textMaxW = leftColW - usedW - 28;
      }

      let leftY = y;
      ctx.font = `700 44px ${fontFamily}`;
      ctx.fillStyle = theme.primary_color;
      const nameLines = wrapTextLines(ctx, seller.legal_name, textMaxW);
      leftY = drawTextLines(ctx, nameLines, logoOnRight ? padX + contentW - logoSize - 80 : textX, leftY, 52, logoOnRight ? 'right' : 'left');

      if (seller.tagline) {
        ctx.font = `500 22px ${fontFamily}`;
        ctx.fillStyle = theme.muted_color;
        leftY = drawTextLines(ctx, wrapTextLines(ctx, seller.tagline, textMaxW), logoOnRight ? padX + contentW - logoSize - 80 : textX, leftY + 4, 28, logoOnRight ? 'right' : 'left');
      }
      if (seller.address_text) {
        ctx.font = `400 22px ${fontFamily}`;
        ctx.fillStyle = theme.muted_color;
        leftY = drawTextLines(ctx, wrapTextLines(ctx, seller.address_text, textMaxW), logoOnRight ? padX + contentW - logoSize - 80 : textX, leftY + 8, 28, logoOnRight ? 'right' : 'left');
      }
      if (contactLine) {
        ctx.font = `400 22px ${fontFamily}`;
        ctx.fillStyle = theme.muted_color;
        leftY = drawTextLines(ctx, wrapTextLines(ctx, contactLine, textMaxW), logoOnRight ? padX + contentW - logoSize - 80 : textX, leftY + 6, 28, logoOnRight ? 'right' : 'left');
      }

      let rightY = y;
      const metaAlign = logoOnRight ? 'left' : 'right';
      ctx.font = `700 22px ${fontFamily}`;
      ctx.fillStyle = theme.accent_color;
      ctx.textAlign = metaAlign;
      ctx.fillText(theme.header_text.toUpperCase(), metaBlockX, rightY);
      rightY += 34;

      ctx.font = `700 40px ${fontFamily}`;
      ctx.fillStyle = theme.primary_color;
      ctx.fillText(metadata.invoice_number || 'DRAFT', metaBlockX, rightY);
      rightY += 50;

      ctx.font = `400 22px ${fontFamily}`;
      ctx.fillStyle = theme.muted_color;
      ctx.fillText(taxNote, metaBlockX, rightY);
      rightY += 34;

      y = Math.max(leftY, rightY, y + 110) + 28;
    }

    ctx.strokeStyle = '#E5E7EB';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padX, y);
    ctx.lineTo(padX + contentW, y);
    ctx.stroke();
    return y + 12;
  }

  if (isBold) {
    let y = 64;
    // Top dark bar
    drawRoundedRect(ctx, padX, y, contentW, 68, 12);
    ctx.fillStyle = theme.primary_color;
    ctx.fill();

    ctx.textBaseline = 'middle';
    ctx.font = `700 24px ${fontFamily}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.fillText(theme.header_text.toUpperCase(), padX + 32, y + 34);
    ctx.textAlign = 'right';
    ctx.fillText(metadata.invoice_number || 'DRAFT PREVIEW', padX + contentW - 32, y + 34);
    y += 102;

    ctx.textBaseline = 'top';
    const leftW = contentW - 380;
    const usedW = drawLogoOrInitials(
      ctx,
      assets.logoImg,
      seller.name,
      theme.primary_color,
      padX,
      y,
      96,
      false
    );
    const textX = padX + usedW + 28;
    const textMaxW = leftW - usedW - 28;

    let leftY = y;
    ctx.font = `800 44px ${fontFamily}`;
    ctx.fillStyle = theme.text_color;
    leftY = drawTextLines(ctx, wrapTextLines(ctx, seller.legal_name.toUpperCase(), textMaxW), textX, leftY, 52, 'left');
    if (seller.tagline) {
      ctx.font = `600 22px ${fontFamily}`;
      ctx.fillStyle = theme.muted_color;
      leftY = drawTextLines(ctx, wrapTextLines(ctx, seller.tagline, textMaxW), textX, leftY + 4, 28, 'left');
    }
    if (seller.address_text) {
      ctx.font = `400 22px ${fontFamily}`;
      ctx.fillStyle = theme.muted_color;
      leftY = drawTextLines(ctx, wrapTextLines(ctx, seller.address_text, textMaxW), textX, leftY + 6, 28, 'left');
    }
    if (contactLine) {
      ctx.font = `400 22px ${fontFamily}`;
      ctx.fillStyle = theme.muted_color;
      leftY = drawTextLines(ctx, wrapTextLines(ctx, contactLine, textMaxW), textX, leftY + 4, 28, 'left');
    }

    // Right status pill + tax note
    const pill = getStatusPillColors(metadata);
    drawStatusPill(ctx, padX + contentW, y, pill, fontFamily);
    ctx.font = `400 22px ${fontFamily}`;
    ctx.fillStyle = theme.muted_color;
    ctx.textAlign = 'right';
    ctx.fillText(taxNote, padX + contentW, y + 52);

    y = Math.max(leftY, y + 116) + 32;
    ctx.strokeStyle = theme.primary_color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(padX, y);
    ctx.lineTo(padX + contentW, y);
    ctx.stroke();
    return y + 12;
  }

  // Classic Corporate
  const topPad = 56;
  const logoSize = 96;
  const rightColW = 440;
  const leftColW = contentW - rightColW - 36;
  const textMaxW = leftColW - (assets.logoImg ? logoSize + 84 : logoSize + 28);

  ctx.font = `700 44px ${fontFamily}`;
  const nameLines = wrapTextLines(ctx, seller.legal_name, textMaxW);
  ctx.font = `400 22px ${fontFamily}`;
  const tagLines = seller.tagline ? wrapTextLines(ctx, seller.tagline, textMaxW) : [];
  const addrLines = seller.address_text ? wrapTextLines(ctx, seller.address_text, textMaxW) : [];
  const contactLines = contactLine ? wrapTextLines(ctx, contactLine, textMaxW) : [];

  const leftTextH =
    nameLines.length * 52 +
    (tagLines.length ? tagLines.length * 28 + 6 : 0) +
    (addrLines.length ? addrLines.length * 28 + 10 : 0) +
    (contactLines.length ? contactLines.length * 28 + 6 : 0);
  const headerH = Math.max(240, topPad * 2 + Math.max(leftTextH, 140));

  ctx.fillStyle = theme.primary_color;
  ctx.fillRect(0, 0, PDF_CANVAS_WIDTH, headerH);

  let ly = topPad;
  const usedW = drawLogoOrInitials(
    ctx,
    assets.logoImg,
    seller.name,
    theme.primary_color,
    padX,
    ly,
    logoSize,
    true
  );
  const textX = padX + usedW + 28;
  ctx.textBaseline = 'top';

  ctx.font = `700 44px ${fontFamily}`;
  ctx.fillStyle = '#FFFFFF';
  ly = drawTextLines(ctx, nameLines, textX, ly, 52, 'left');

  if (tagLines.length) {
    ctx.font = `400 22px ${fontFamily}`;
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ly = drawTextLines(ctx, tagLines, textX, ly + 6, 28, 'left');
  }
  if (addrLines.length) {
    ctx.font = `400 22px ${fontFamily}`;
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ly = drawTextLines(ctx, addrLines, textX, ly + 10, 28, 'left');
  }
  if (contactLines.length) {
    ctx.font = `400 22px ${fontFamily}`;
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    drawTextLines(ctx, contactLines, textX, ly + 6, 28, 'left');
  }

  // Right header badge + invoice number
  ctx.font = `700 20px ${fontFamily}`;
  const badgeText = theme.header_text.toUpperCase();
  const badgeW = Math.min(rightColW, ctx.measureText(badgeText).width + 48);
  const badgeH = 44;
  const rightX = padX + contentW;
  drawRoundedRect(ctx, rightX - badgeW, topPad, badgeW, badgeH, 12);
  ctx.fillStyle = theme.accent_color;
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, rightX - badgeW / 2, topPad + badgeH / 2 + 1);

  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.font = `700 40px ${fontFamily}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(metadata.invoice_number || 'DRAFT', rightX, topPad + badgeH + 22);

  ctx.font = `400 20px ${fontFamily}`;
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.fillText(taxNote, rightX, topPad + badgeH + 78);

  return headerH + 12;
}

function drawBillToAndMeta(ctx, startY, data, fontFamily) {
  const { seller, theme, customer, metadata } = data;
  const isBold = theme.template_key === 'bold_ledger';
  const padX = isBold ? 96 : 80;
  const contentW = PDF_CANVAS_WIDTH - padX - 80;
  const gap = 36;
  const leftW = Math.round(contentW * 0.57);
  const rightW = contentW - leftW - gap;
  const leftX = padX;
  const rightX = padX + leftW + gap;
  const y = startY + 32;

  ctx.textBaseline = 'top';

  // Measure Left Box
  ctx.font = `700 28px ${fontFamily}`;
  const custNameLines = wrapTextLines(ctx, customer.name, leftW - 64);
  ctx.font = `500 24px ${fontFamily}`;
  const compLines = customer.company ? wrapTextLines(ctx, customer.company, leftW - 64) : [];
  ctx.font = `400 22px ${fontFamily}`;
  const addrLines = customer.address ? wrapTextLines(ctx, customer.address, leftW - 64) : [];

  let leftContentH = 32 + 28 + custNameLines.length * 36;
  if (compLines.length) leftContentH += compLines.length * 30 + 6;
  if (customer.is_walk_in) leftContentH += 36;
  if (customer.phone) leftContentH += 32;
  if (customer.email) leftContentH += 30;
  if (addrLines.length) leftContentH += addrLines.length * 28 + 10;
  if (customer.tax_id) leftContentH += 32;
  leftContentH += 28;

  const rightContentH = 32 + (metadata.due_date ? 220 : 180) + (seller.pan ? 52 : 24);
  const boxH = Math.max(leftContentH, rightContentH, 236);

  // Draw Left Box
  drawRoundedRect(ctx, leftX, y, leftW, boxH, 20);
  ctx.fillStyle = theme.surface_color;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#E5E7EB';
  ctx.stroke();

  let cy = y + 28;
  ctx.font = `700 20px ${fontFamily}`;
  ctx.fillStyle = theme.accent_color;
  ctx.textAlign = 'left';
  ctx.fillText('BILLED TO', leftX + 32, cy);
  cy += 30;

  ctx.font = `700 28px ${fontFamily}`;
  ctx.fillStyle = theme.primary_color;
  cy = drawTextLines(ctx, custNameLines, leftX + 32, cy, 36, 'left');

  if (compLines.length) {
    ctx.font = `500 24px ${fontFamily}`;
    ctx.fillStyle = theme.text_color;
    cy = drawTextLines(ctx, compLines, leftX + 32, cy + 4, 30, 'left');
  }
  if (customer.is_walk_in) {
    cy += 6;
    drawRoundedRect(ctx, leftX + 32, cy, 160, 32, 8);
    ctx.fillStyle = 'rgba(0,0,0,0.06)';
    ctx.fill();
    ctx.font = `700 18px ${fontFamily}`;
    ctx.fillStyle = theme.text_color;
    ctx.fillText('WALK-IN SALE', leftX + 46, cy + 7);
    cy += 38;
  }
  if (customer.phone) {
    ctx.font = `400 22px ${fontFamily}`;
    ctx.fillStyle = theme.muted_color;
    ctx.fillText(`Phone: ${customer.phone}`, leftX + 32, cy + 6);
    cy += 32;
  }
  if (customer.email) {
    ctx.font = `400 22px ${fontFamily}`;
    ctx.fillStyle = theme.muted_color;
    const emailLines = wrapTextLines(ctx, `Email: ${customer.email}`, leftW - 64);
    cy = drawTextLines(ctx, emailLines, leftX + 32, cy + 4, 28, 'left');
  }
  if (addrLines.length) {
    ctx.font = `400 22px ${fontFamily}`;
    ctx.fillStyle = theme.muted_color;
    cy = drawTextLines(ctx, addrLines, leftX + 32, cy + 8, 28, 'left');
  }
  if (customer.tax_id) {
    ctx.font = `600 21px monospace`;
    ctx.fillStyle = theme.muted_color;
    ctx.fillText(`Customer Tax ID: ${customer.tax_id}`, leftX + 32, cy + 8);
  }

  // Draw Right Meta Box
  drawRoundedRect(ctx, rightX, y, rightW, boxH, 20);
  ctx.fillStyle = theme.surface_color;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#E5E7EB';
  ctx.stroke();

  let my = y + 30;
  const drawMetaRow = (label, value, valueColor = theme.text_color, bold = true) => {
    ctx.font = `400 22px ${fontFamily}`;
    ctx.fillStyle = theme.muted_color;
    ctx.textAlign = 'left';
    ctx.fillText(label, rightX + 32, my);

    ctx.font = `${bold ? '700' : '600'} 22px ${fontFamily}`;
    ctx.fillStyle = valueColor;
    ctx.textAlign = 'right';
    ctx.fillText(value, rightX + rightW - 32, my);
    my += 40;
  };

  drawMetaRow(
    'Invoice No:',
    metadata.invoice_number || 'Pending Issue',
    theme.primary_color,
    true
  );
  drawMetaRow(
    'Invoice Date:',
    formatDateIN(metadata.invoice_date, seller.currency_locale),
    theme.text_color,
    false
  );
  if (metadata.due_date) {
    drawMetaRow(
      'Due Date:',
      formatDateIN(metadata.due_date, seller.currency_locale),
      theme.text_color,
      false
    );
  }

  // Status Pill Row
  ctx.font = `400 22px ${fontFamily}`;
  ctx.fillStyle = theme.muted_color;
  ctx.textAlign = 'left';
  ctx.fillText('Status:', rightX + 32, my + 6);
  const pill = getStatusPillColors(metadata);
  drawStatusPill(ctx, rightX + rightW - 32, my - 2, pill, fontFamily);

  if (seller.pan) {
    const panY = y + boxH - 48;
    ctx.strokeStyle = '#E5E7EB';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(rightX + 32, panY - 12);
    ctx.lineTo(rightX + rightW - 32, panY - 12);
    ctx.stroke();

    ctx.font = `400 20px ${fontFamily}`;
    ctx.fillStyle = theme.muted_color;
    ctx.textAlign = 'left';
    ctx.fillText(`Seller PAN: ${seller.pan}`, rightX + 32, panY);
  }

  return y + boxH + 36;
}

function getTableColumnLayout(padX, contentW, showSku) {
  // Columns: #, Item Description, [SKU], Qty, Rate, Disc., Amount
  const cols = [
    { key: 'idx', label: '#', width: 72, align: 'left' },
    { key: 'name', label: 'Item Description', width: showSku ? 448 : 608, align: 'left' },
  ];
  if (showSku) {
    cols.push({ key: 'sku', label: 'SKU', width: 160, align: 'left' });
  }
  cols.push(
    { key: 'qty', label: 'Qty', width: 168, align: 'right' },
    { key: 'rate', label: 'Rate', width: 184, align: 'right' },
    { key: 'disc', label: 'Disc.', width: 172, align: 'right' },
    { key: 'amount', label: 'Amount', width: 224, align: 'right' }
  );

  const usedW = cols.reduce((acc, c) => acc + c.width, 0);
  // Adjust Item Description column slightly to match exact contentW
  cols[1].width += contentW - usedW;

  let cursorX = padX;
  return cols.map((c) => {
    const entry = { ...c, x: cursorX };
    cursorX += c.width;
    return entry;
  });
}

function drawTableHeader(ctx, y, padX, contentW, cols, theme, fontFamily) {
  const isModern = theme.template_key === 'modern_minimal';
  const rowH = 62;

  ctx.fillStyle = isModern ? theme.surface_color : theme.primary_color;
  ctx.fillRect(padX, y, contentW, rowH);

  if (isModern) {
    ctx.strokeStyle = theme.primary_color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(padX, y + rowH);
    ctx.lineTo(padX + contentW, y + rowH);
    ctx.stroke();
  }

  ctx.font = `700 22px ${fontFamily}`;
  ctx.fillStyle = isModern ? theme.primary_color : '#FFFFFF';
  ctx.textBaseline = 'middle';

  for (const col of cols) {
    ctx.textAlign = col.align;
    const textX = col.align === 'right' ? col.x + col.width - 18 : col.x + 18;
    ctx.fillText(col.label, textX, y + rowH / 2);
  }

  return y + rowH;
}

function measureBottomSectionHeight(ctx, data, fontFamily) {
  const { seller, theme, metadata } = data;
  const isBold = theme.template_key === 'bold_ledger';
  const padX = isBold ? 96 : 80;
  const contentW = PDF_CANVAS_WIDTH - padX - 80;
  const leftW = Math.round(contentW * 0.56);

  // Left side height
  let leftH = 0;
  const bankRouting = seller.bank_routing_code;
  const hasBankInfo =
    theme.show_bank_details &&
    (seller.bank_name || seller.bank_account_number || bankRouting || seller.bank_account_name);
  const hasUpiInfo = theme.show_upi_details && seller.upi_id;

  if (hasBankInfo || hasUpiInfo) {
    let bankLines = 1;
    if (hasBankInfo) {
      if (seller.bank_account_name) bankLines += 1;
      if (seller.bank_name) bankLines += 1;
      if (seller.bank_account_number || bankRouting) bankLines += 1;
    }
    if (hasUpiInfo) bankLines += 1;
    leftH += 44 + bankLines * 30 + 24;
  }

  ctx.font = `400 21px ${fontFamily}`;
  if (metadata.notes) {
    const noteLines = wrapTextLines(ctx, metadata.notes, leftW);
    leftH += 34 + noteLines.length * 28 + 18;
  }
  if (metadata.terms_and_conditions) {
    const termLines = wrapTextLines(ctx, metadata.terms_and_conditions, leftW);
    leftH += 34 + termLines.length * 28 + 18;
  }
  if (metadata.status === 'cancelled' && metadata.cancellation_reason) {
    const cancelLines = wrapTextLines(ctx, metadata.cancellation_reason, leftW - 40);
    leftH += 48 + cancelLines.length * 28 + 20;
  }

  // Right side height (Totals + Signatory)
  let totalsRows = 5; // Gross, Subtotal, Tax, Total, Received, Due -> ~6 rows
  if (data.totals.item_discount_total > 0) totalsRows += 1;
  if (data.totals.overall_discount_amount > 0) totalsRows += 1;
  const totalsH = 64 + totalsRows * 42 + 40;
  const signatoryH = 190;
  const rightH = totalsH + signatoryH;

  return Math.max(leftH, rightH) + 32;
}

function drawBottomSection(ctx, startY, data, assets, fontFamily) {
  const { seller, theme, metadata, totals } = data;
  const isBold = theme.template_key === 'bold_ledger';
  const padX = isBold ? 96 : 80;
  const contentW = PDF_CANVAS_WIDTH - padX - 80;
  const gap = 44;
  const leftW = Math.round(contentW * 0.56);
  const rightW = contentW - leftW - gap;
  const leftX = padX;
  const rightX = padX + leftW + gap;

  const fmt = (v) =>
    formatMoney(v, seller.currency_code, seller.currency_locale, formatMoney(0, seller.currency_code, seller.currency_locale));

  ctx.textBaseline = 'top';
  let ly = startY;

  const bankRouting = seller.bank_routing_code;
  const hasBankInfo =
    theme.show_bank_details &&
    (seller.bank_name || seller.bank_account_number || bankRouting || seller.bank_account_name);
  const hasUpiInfo = theme.show_upi_details && seller.upi_id;

  if (hasBankInfo || hasUpiInfo) {
    const bankLines = [];
    if (hasBankInfo) {
      if (seller.bank_account_name) bankLines.push(`A/c Name: ${seller.bank_account_name}`);
      if (seller.bank_name) bankLines.push(`Bank: ${seller.bank_name}`);
      if (seller.bank_account_number || bankRouting) {
        const acctPart = seller.bank_account_number ? `A/c No: ${seller.bank_account_number}` : '';
        const routePart = bankRouting ? `Routing/IFSC: ${bankRouting}` : '';
        bankLines.push([acctPart, routePart].filter(Boolean).join(' • '));
      }
    }
    if (hasUpiInfo) {
      bankLines.push(`UPI ID: ${seller.upi_id}`);
    }
    const bankBoxH = 58 + bankLines.length * 30 + 18;

    drawRoundedRect(ctx, leftX, ly, leftW, bankBoxH, 18);
    ctx.fillStyle = theme.surface_color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#E5E7EB';
    ctx.stroke();

    ctx.font = `700 20px ${fontFamily}`;
    ctx.fillStyle = theme.primary_color;
    ctx.textAlign = 'left';
    ctx.fillText('PAYMENT INSTRUCTIONS', leftX + 26, ly + 22);

    ctx.font = `500 21px ${fontFamily}`;
    ctx.fillStyle = theme.text_color;
    drawTextLines(ctx, bankLines, leftX + 26, ly + 56, 30, 'left');
    ly += bankBoxH + 24;
  }

  if (metadata.notes) {
    ctx.font = `700 20px ${fontFamily}`;
    ctx.fillStyle = theme.primary_color;
    ctx.textAlign = 'left';
    ctx.fillText('NOTES', leftX, ly);
    ly += 28;
    ctx.font = `400 21px ${fontFamily}`;
    ctx.fillStyle = theme.muted_color;
    ly = drawTextLines(ctx, wrapTextLines(ctx, metadata.notes, leftW), leftX, ly, 28, 'left');
    ly += 18;
  }

  if (metadata.terms_and_conditions) {
    ctx.font = `700 20px ${fontFamily}`;
    ctx.fillStyle = theme.primary_color;
    ctx.textAlign = 'left';
    ctx.fillText('TERMS & CONDITIONS', leftX, ly);
    ly += 28;
    ctx.font = `400 21px ${fontFamily}`;
    ctx.fillStyle = theme.muted_color;
    ly = drawTextLines(
      ctx,
      wrapTextLines(ctx, metadata.terms_and_conditions, leftW),
      leftX,
      ly,
      28,
      'left'
    );
    ly += 18;
  }

  if (metadata.status === 'cancelled' && metadata.cancellation_reason) {
    ctx.font = `400 21px ${fontFamily}`;
    const cLines = wrapTextLines(ctx, metadata.cancellation_reason, leftW - 44);
    const cBoxH = 54 + cLines.length * 28 + 14;
    drawRoundedRect(ctx, leftX, ly, leftW, cBoxH, 14);
    ctx.fillStyle = '#FEF2F2';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#FECACA';
    ctx.stroke();

    ctx.font = `700 19px ${fontFamily}`;
    ctx.fillStyle = '#991B1B';
    ctx.textAlign = 'left';
    ctx.fillText('CANCELLATION REASON', leftX + 22, ly + 18);
    ctx.font = `400 21px ${fontFamily}`;
    drawTextLines(ctx, cLines, leftX + 22, ly + 46, 28, 'left');
    ly += cBoxH + 16;
  }

  // Right: Totals Card
  const taxApplicable = seller.tax_enabled || totals.tax_amount > 0 || totals.tax_rate > 0;
  const rows = [
    { label: 'Items Gross', value: fmt(totals.gross_amount), color: theme.muted_color, valColor: theme.text_color },
  ];
  if (totals.item_discount_total > 0) {
    rows.push({
      label: 'Item Discounts',
      value: `-${fmt(totals.item_discount_total)}`,
      color: '#16A34A',
      valColor: '#16A34A',
    });
  }
  rows.push({
    label: 'Subtotal',
    value: fmt(totals.subtotal),
    color: theme.muted_color,
    valColor: theme.text_color,
    topBorder: true,
    boldVal: true,
  });
  if (totals.overall_discount_amount > 0) {
    const pctLabel =
      metadata.overall_discount_type === 'percent'
        ? ` (${Number(metadata.overall_discount_value)}%)`
        : '';
    rows.push({
      label: `Overall Discount${pctLabel}`,
      value: `-${fmt(totals.overall_discount_amount)}`,
      color: '#16A34A',
      valColor: '#16A34A',
    });
  }
  rows.push({
    label: taxApplicable ? `${seller.tax_label} (${totals.tax_rate}%)` : 'Tax',
    value: taxApplicable ? fmt(totals.tax_amount) : 'Not Applicable',
    color: theme.muted_color,
    valColor: taxApplicable ? theme.text_color : theme.muted_color,
  });

  const totalsBoxH = 36 + rows.length * 42 + 128;
  drawRoundedRect(ctx, rightX, startY, rightW, totalsBoxH, 20);
  ctx.fillStyle = theme.surface_color;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#E5E7EB';
  ctx.stroke();

  let ry = startY + 28;
  for (const row of rows) {
    if (row.topBorder) {
      ctx.strokeStyle = '#E5E7EB';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rightX + 28, ry - 6);
      ctx.lineTo(rightX + rightW - 28, ry - 6);
      ctx.stroke();
      ry += 6;
    }
    ctx.font = `500 22px ${fontFamily}`;
    ctx.fillStyle = row.color;
    ctx.textAlign = 'left';
    ctx.fillText(row.label, rightX + 28, ry);

    ctx.font = `${row.boldVal ? '700' : '500'} 22px ${fontFamily}`;
    ctx.fillStyle = row.valColor;
    ctx.textAlign = 'right';
    ctx.fillText(row.value, rightX + rightW - 28, ry);
    ry += 40;
  }

  // Total Amount divider
  ry += 4;
  ctx.strokeStyle = theme.primary_color;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(rightX + 28, ry);
  ctx.lineTo(rightX + rightW - 28, ry);
  ctx.stroke();
  ry += 14;

  ctx.font = `700 28px ${fontFamily}`;
  ctx.fillStyle = theme.primary_color;
  ctx.textAlign = 'left';
  ctx.fillText('Total Amount', rightX + 28, ry);
  ctx.textAlign = 'right';
  ctx.fillText(fmt(totals.total_amount), rightX + rightW - 28, ry);
  ry += 44;

  ctx.font = `500 21px ${fontFamily}`;
  ctx.fillStyle = theme.muted_color;
  ctx.textAlign = 'left';
  ctx.fillText('Amount Received', rightX + 28, ry);
  ctx.font = `600 21px ${fontFamily}`;
  ctx.fillStyle = '#16A34A';
  ctx.textAlign = 'right';
  ctx.fillText(fmt(totals.amount_received), rightX + rightW - 28, ry);
  ry += 34;

  ctx.font = `700 23px ${fontFamily}`;
  ctx.fillStyle = theme.accent_color;
  ctx.textAlign = 'left';
  ctx.fillText('Balance Due', rightX + 28, ry);
  ctx.textAlign = 'right';
  ctx.fillText(fmt(totals.outstanding_amount), rightX + rightW - 28, ry);

  // Authorised Signatory
  let sigY = startY + totalsBoxH + 28;
  const sigPos = theme.signature_position || 'right';
  const sigAlign = sigPos === 'left' ? 'left' : sigPos === 'center' ? 'center' : 'right';
  const sigAnchorX =
    sigAlign === 'left'
      ? rightX
      : sigAlign === 'center'
      ? rightX + rightW / 2
      : rightX + rightW;

  ctx.font = `600 19px ${fontFamily}`;
  ctx.fillStyle = theme.muted_color;
  ctx.textAlign = sigAlign;
  ctx.fillText(`FOR ${seller.legal_name.toUpperCase()}`, sigAnchorX, sigY);
  sigY += 28;

  if (assets.signatureImg) {
    drawContainedImage(ctx, assets.signatureImg, rightX, sigY, rightW, 96, sigAlign, 'bottom');
  } else {
    const lineW = 240;
    const lineX =
      sigAlign === 'left'
        ? rightX
        : sigAlign === 'center'
        ? rightX + (rightW - lineW) / 2
        : rightX + rightW - lineW;
    ctx.save();
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lineX, sigY + 86);
    ctx.lineTo(lineX + lineW, sigY + 86);
    ctx.stroke();
    ctx.restore();
  }
  sigY += 106;

  ctx.font = `700 21px ${fontFamily}`;
  ctx.fillStyle = theme.primary_color;
  ctx.textAlign = sigAlign;
  ctx.fillText(theme.signature_label || 'Authorised Signatory', sigAnchorX, sigY);
}

function drawFooterAndOverlays(ctx, data, pageNum, totalPages, fontFamily) {
  const { seller, theme, metadata } = data;
  const footerH = 76;
  const footerY = PDF_CANVAS_HEIGHT - footerH;
  const padX = theme.template_key === 'bold_ledger' ? 96 : 80;

  ctx.fillStyle = theme.surface_color;
  ctx.fillRect(0, footerY, PDF_CANVAS_WIDTH, footerH);
  if (theme.template_key === 'bold_ledger') {
    ctx.fillStyle = theme.accent_color;
    ctx.fillRect(0, footerY, 16, footerH);
  }

  ctx.strokeStyle = '#E5E7EB';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, footerY);
  ctx.lineTo(PDF_CANVAS_WIDTH, footerY);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.font = `500 21px ${fontFamily}`;
  ctx.fillStyle = theme.muted_color;
  ctx.textAlign = 'left';
  ctx.fillText(metadata.footer_text || 'Thank you for your business.', padX, footerY + footerH / 2);

  const rightLabel = [
    seller.tax_id ? `${seller.tax_label} ID: ${seller.tax_id}` : 'Commercial Invoice',
    totalPages > 1 ? `Page ${pageNum} of ${totalPages}` : '',
  ]
    .filter(Boolean)
    .join('  •  ');
  ctx.font = `500 19px ${fontFamily}`;
  ctx.textAlign = 'right';
  ctx.fillText(rightLabel, PDF_CANVAS_WIDTH - 80, footerY + footerH / 2);

  if (metadata.status === 'cancelled') {
    ctx.save();
    ctx.translate(PDF_CANVAS_WIDTH / 2, PDF_CANVAS_HEIGHT / 2);
    ctx.rotate((-14 * Math.PI) / 180);
    const stampW = 620;
    const stampH = 148;
    drawRoundedRect(ctx, -stampW / 2, -stampH / 2, stampW, stampH, 24);
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(220, 38, 38, 0.42)';
    ctx.stroke();
    ctx.font = `800 84px "Space Grotesk", ${fontFamily}`;
    ctx.fillStyle = 'rgba(220, 38, 38, 0.42)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CANCELLED', 0, 4);
    ctx.restore();
  }
}

async function canvasToJpegBytes(canvas, quality = 0.92) {
  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Failed to encode invoice canvas to JPEG.'));
      },
      'image/jpeg',
      quality
    );
  });
  const buf = await blob.arrayBuffer();
  return new Uint8Array(buf);
}

/**
 * Renders high-resolution A4 invoice pages on HTML5 Canvas 2D and returns a multi-page PDF Blob.
 */
export async function generateInvoicePdfBlob({
  invoice,
  items = [],
  business = null,
  settings = null,
  theme = null,
} = {}) {
  if (typeof document === 'undefined') {
    throw new Error('PDF canvas generation requires a browser environment.');
  }

  const data = preparePdfInvoiceData({ invoice, items, business, settings, theme });
  const fontFamily = resolveCanvasFont(data.theme.font_family);

  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with fallback fonts if font loading fails
    }
  }

  const [logoImg, signatureImg, bgImg, watermarkImg] = await Promise.all([
    loadSafeCanvasImage(data.theme.logo_url),
    loadSafeCanvasImage(data.theme.signature_url),
    loadSafeCanvasImage(data.theme.background_image_url),
    loadSafeCanvasImage(data.theme.watermark_logo_url),
  ]);

  const assets = { logoImg, signatureImg, bgImg, watermarkImg };
  const isBold = data.theme.template_key === 'bold_ledger';
  const padX = isBold ? 96 : 80;
  const contentW = PDF_CANVAS_WIDTH - padX - 80;
  const cols = getTableColumnLayout(padX, contentW, data.theme.show_sku_column);
  const nameCol = cols[1];

  const footerSpace = 96;
  const maxBodyY = PDF_CANVAS_HEIGHT - footerSpace;

  const canvases = [];
  const createPageCanvas = (continuation = false, pageIndex = 1) => {
    const canvas = document.createElement('canvas');
    canvas.width = PDF_CANVAS_WIDTH;
    canvas.height = PDF_CANVAS_HEIGHT;
    const ctx = canvas.getContext('2d');
    paintPageChrome(ctx, data, assets);

    let y = 0;
    if (!continuation) {
      y = drawInvoiceHeader(ctx, data, assets, fontFamily);
      y = drawBillToAndMeta(ctx, y, data, fontFamily);
    } else {
      y = 68;
      ctx.textBaseline = 'top';
      ctx.font = `700 24px ${fontFamily}`;
      ctx.fillStyle = data.theme.primary_color;
      ctx.textAlign = 'left';
      ctx.fillText(
        `${data.seller.legal_name} — ${data.metadata.invoice_number || 'DRAFT'}`,
        padX,
        y
      );
      ctx.font = `500 20px ${fontFamily}`;
      ctx.fillStyle = data.theme.muted_color;
      ctx.textAlign = 'right';
      ctx.fillText(`Continued (Page ${pageIndex})`, PDF_CANVAS_WIDTH - 80, y + 4);
      y += 46;
      ctx.strokeStyle = '#E5E7EB';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(padX, y);
      ctx.lineTo(padX + contentW, y);
      ctx.stroke();
      y += 28;
    }

    canvases.push({ canvas, ctx });
    return { ctx, y };
  };

  let { ctx, y } = createPageCanvas(false, 1);
  y = drawTableHeader(ctx, y, padX, contentW, cols, data.theme, fontFamily);

  const fmt = (v) =>
    formatMoney(
      v,
      data.seller.currency_code,
      data.seller.currency_locale,
      formatMoney(0, data.seller.currency_code, data.seller.currency_locale)
    );

  if (data.items.length === 0) {
    ctx.font = `400 22px ${fontFamily}`;
    ctx.fillStyle = data.theme.muted_color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('No line items added yet.', padX + contentW / 2, y + 56);
    y += 112;
    ctx.strokeStyle = '#E5E7EB';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padX, y);
    ctx.lineTo(padX + contentW, y);
    ctx.stroke();
  } else {
    for (let i = 0; i < data.items.length; i += 1) {
      const item = data.items[i];
      ctx.font = `600 22px ${fontFamily}`;
      const nameLines = wrapTextLines(ctx, item.name, nameCol.width - 36);
      const hasCustomRate =
        item.master_unit_price !== null &&
        item.master_unit_price !== undefined &&
        Number(item.unit_price) !== Number(item.master_unit_price);
      const rowH = Math.max(
        68,
        34 + nameLines.length * 28 + (hasCustomRate ? 24 : 0)
      );

      if (y + rowH > maxBodyY) {
        ({ ctx, y } = createPageCanvas(true, canvases.length + 1));
        y = drawTableHeader(ctx, y, padX, contentW, cols, data.theme, fontFamily);
      }

      if (isBold && i % 2 === 1) {
        ctx.fillStyle = data.theme.surface_color;
        ctx.fillRect(padX, y, contentW, rowH);
      }

      ctx.textBaseline = 'top';
      const cellTop = y + 18;

      for (const col of cols) {
        if (col.key === 'idx') {
          ctx.font = `500 22px ${fontFamily}`;
          ctx.fillStyle = data.theme.muted_color;
          ctx.textAlign = 'left';
          ctx.fillText(String(item.index), col.x + 18, cellTop);
        } else if (col.key === 'name') {
          ctx.font = `600 22px ${fontFamily}`;
          ctx.fillStyle = data.theme.text_color;
          const nextY = drawTextLines(ctx, nameLines, col.x + 18, cellTop, 28, 'left');
          if (hasCustomRate) {
            ctx.font = `400 18px ${fontFamily}`;
            ctx.fillStyle = data.theme.muted_color;
            ctx.fillText('Custom rate applied', col.x + 18, nextY + 2);
          }
        } else if (col.key === 'sku') {
          ctx.font = `400 20px monospace`;
          ctx.fillStyle = data.theme.muted_color;
          ctx.textAlign = 'left';
          ctx.fillText(item.sku || '—', col.x + 18, cellTop + 2);
        } else if (col.key === 'qty') {
          ctx.font = `600 22px ${fontFamily}`;
          ctx.fillStyle = data.theme.text_color;
          ctx.textAlign = 'right';
          ctx.fillText(
            `${formatQty(item.qty)} ${item.unit}`,
            col.x + col.width - 18,
            cellTop
          );
        } else if (col.key === 'rate') {
          ctx.font = `400 22px ${fontFamily}`;
          ctx.fillStyle = data.theme.text_color;
          ctx.textAlign = 'right';
          ctx.fillText(fmt(item.unit_price), col.x + col.width - 18, cellTop);
        } else if (col.key === 'disc') {
          ctx.font = `400 22px ${fontFamily}`;
          ctx.fillStyle = data.theme.muted_color;
          ctx.textAlign = 'right';
          ctx.fillText(
            item.discount_amount > 0 ? `-${fmt(item.discount_amount)}` : '—',
            col.x + col.width - 18,
            cellTop
          );
        } else if (col.key === 'amount') {
          ctx.font = `700 22px ${fontFamily}`;
          ctx.fillStyle = data.theme.text_color;
          ctx.textAlign = 'right';
          ctx.fillText(fmt(item.line_total), col.x + col.width - 18, cellTop);
        }
      }

      y += rowH;
      ctx.strokeStyle = '#E5E7EB';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(padX, y);
      ctx.lineTo(padX + contentW, y);
      ctx.stroke();
    }
  }

  // Bottom Totals, Payment Instructions, Notes/Terms, Signatory
  const bottomH = measureBottomSectionHeight(ctx, data, fontFamily);
  let bottomY = y + 36;
  if (bottomY + bottomH > maxBodyY) {
    ({ ctx, y: bottomY } = createPageCanvas(true, canvases.length + 1));
  }
  drawBottomSection(ctx, bottomY, data, assets, fontFamily);

  // Stamp footer + optional CANCELLED watermark on all pages
  const totalPages = canvases.length;
  const jpegPages = [];
  for (let i = 0; i < totalPages; i += 1) {
    const { canvas, ctx: pageCtx } = canvases[i];
    drawFooterAndOverlays(pageCtx, data, i + 1, totalPages, fontFamily);
    const jpegBytes = await canvasToJpegBytes(canvas, 0.92);
    jpegPages.push({
      widthPx: PDF_CANVAS_WIDTH,
      heightPx: PDF_CANVAS_HEIGHT,
      jpegBytes,
    });
  }

  const pdfBytes = buildPdfFromJpegPages(jpegPages);
  const blob = new Blob([pdfBytes], { type: 'application/pdf' });

  return {
    blob,
    filename: data.filename,
    pageCount: totalPages,
  };
}

/**
 * Generates an A4 PDF and triggers a browser file download.
 */
export async function downloadInvoicePdf(params) {
  const { blob, filename, pageCount } = await generateInvoicePdfBlob(params);
  const url = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return { filename, pageCount };
}
