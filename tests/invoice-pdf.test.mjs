import test from 'node:test';
import assert from 'node:assert/strict';
import {
  preparePdfInvoiceData,
  buildPdfFromJpegPages,
  sanitizePdfFilename,
} from '../src/utils/invoicePdfExport.js';

test('sanitizePdfFilename sanitizes slashes, unsafe characters, and blank drafts', () => {
  assert.equal(sanitizePdfFilename('INV/26-27/0001'), 'INV-26-27-0001.pdf');
  assert.equal(sanitizePdfFilename('INV-26-27-0001'), 'INV-26-27-0001.pdf');
  assert.equal(sanitizePdfFilename('INV:26\\27*?"<>| 01'), 'INV-26-27-01.pdf');
  assert.equal(sanitizePdfFilename(''), 'DRAFT-invoice.pdf');
  assert.equal(sanitizePdfFilename(null), 'DRAFT-invoice.pdf');
});

test('preparePdfInvoiceData normalizes stored Supabase invoice, totals, discounts, and masks tax_id when tax_enabled=false', () => {
  const supabaseInvoice = {
    id: 'inv-101',
    invoice_number: 'INV/26-27/0042',
    invoice_date: '2026-04-15',
    due_date: '2026-04-30',
    status: 'issued',
    payment_status: 'partial',
    is_walk_in: false,
    customer_name: 'Aarav Traders',
    customer_company: 'Aarav Supply Co.',
    customer_phone: '+91 9876543210',
    customer_email: 'billing@aarav.example',
    customer_address: '42 Market Road, Bengaluru',
    customer_tax_id: '29ABCDE1234F1Z5',
    overall_discount_type: 'percent',
    overall_discount_value: 5,
    gross_amount: 1200,
    item_discount_total: 100,
    subtotal: 1100,
    overall_discount_amount: 55,
    tax_rate: 0,
    tax_amount: 0,
    total_amount: 1045,
    amount_received: 500,
    outstanding_amount: 545,
    notes: 'Deliver before 5 PM.',
    business_snapshot: {
      name: 'TallyShelf Hardware',
      legal_name: 'TallyShelf Hardware Pvt Ltd',
      tax_enabled: false,
      tax_label: 'GST',
      tax_id: '27ZZZZZ9999Z1Z1',
      currency_code: 'INR',
      currency_locale: 'en-IN',
      bank_name: 'HDFC Bank',
      bank_account_number: '1234567890',
    },
    theme_snapshot: {
      template_key: 'modern_minimal',
      primary_color: '#002848',
      accent_color: '#009898',
      show_sku_column: true,
    },
  };

  const supabaseItems = [
    {
      id: 'item-1',
      product_id: 'prod-1',
      product_name_snapshot: 'Brass Ball Valve 1"',
      sku_snapshot: 'BBV-01',
      stock_unit_snapshot: 'pcs',
      master_unit_price: 250,
      unit_price: 240,
      quantity: 5,
      discount_amount: 100,
      line_gross: 1200,
      line_total: 1100,
    },
  ];

  const prepared = preparePdfInvoiceData({
    invoice: supabaseInvoice,
    items: supabaseItems,
  });

  // Seller tax_id MUST be masked when tax_enabled === false
  assert.equal(prepared.seller.tax_enabled, false);
  assert.equal(prepared.seller.tax_id, '');

  // Totals & payment status match stored Supabase record
  assert.equal(prepared.metadata.status, 'issued');
  assert.equal(prepared.metadata.payment_status, 'partial');
  assert.deepEqual(prepared.totals, {
    gross_amount: 1200,
    item_discount_total: 100,
    subtotal: 1100,
    overall_discount_amount: 55,
    tax_rate: 0,
    tax_amount: 0,
    total_amount: 1045,
    amount_received: 500,
    outstanding_amount: 545,
  });

  // Customer details & line items
  assert.equal(prepared.customer.name, 'Aarav Traders');
  assert.equal(prepared.customer.company, 'Aarav Supply Co.');
  assert.equal(prepared.customer.tax_id, '29ABCDE1234F1Z5');
  assert.equal(prepared.items.length, 1);
  assert.deepEqual(prepared.items[0], {
    index: 1,
    name: 'Brass Ball Valve 1"',
    sku: 'BBV-01',
    qty: 5,
    unit: 'pcs',
    unit_price: 240,
    master_unit_price: 250,
    discount_amount: 100,
    line_gross: 1200,
    line_total: 1100,
  });

  assert.equal(prepared.theme.template_key, 'modern_minimal');
  assert.equal(prepared.filename, 'INV-26-27-0042.pdf');
});

test('preparePdfInvoiceData preserves seller tax_id when tax_enabled=true and falls back to live draft business/theme', () => {
  const prepared = preparePdfInvoiceData({
    invoice: {
      status: 'draft',
      payment_status: 'unpaid',
      is_walk_in: true,
      total_amount: 590,
      amount_received: 0,
      tax_rate: 18,
      tax_amount: 90,
      subtotal: 500,
      gross_amount: 500,
    },
    items: [],
    business: {
      name: 'Live Biz',
      tax_id: '29LIVE1234F1Z5',
    },
    settings: {
      tax_enabled: true,
      tax_label: 'GST',
      currency_code: 'INR',
      currency_locale: 'en-IN',
    },
    theme: {
      template_key: 'bold_ledger',
      primary_color: '#112233',
    },
  });

  assert.equal(prepared.seller.tax_enabled, true);
  assert.equal(prepared.seller.tax_id, '29LIVE1234F1Z5');
  assert.equal(prepared.theme.template_key, 'bold_ledger');
  assert.equal(prepared.totals.outstanding_amount, 590);
  assert.equal(prepared.filename, 'DRAFT-invoice.pdf');
});

test('buildPdfFromJpegPages generates valid multi-page A4 PDF-1.4 with accurate xref offsets', () => {
  // Minimal JPEG-like byte payloads for page XObjects
  const fakeJpegPage1 = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9]);
  const fakeJpegPage2 = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0xff, 0xd9]);

  const pdfBytes = buildPdfFromJpegPages([
    { widthPx: 1588, heightPx: 2246, jpegBytes: fakeJpegPage1 },
    { widthPx: 1588, heightPx: 2246, jpegBytes: fakeJpegPage2 },
  ]);

  assert.ok(pdfBytes instanceof Uint8Array);
  const text = Buffer.from(pdfBytes).toString('latin1');

  assert.ok(text.startsWith('%PDF-1.4\n'));
  assert.ok(text.includes('/Type /Catalog /Pages 2 0 R'));
  assert.ok(text.includes('/Count 2'));
  assert.ok(text.includes('/MediaBox [0 0 595.28 841.89]'));
  assert.ok(text.includes('/Filter /DCTDecode'));
  assert.ok(text.includes('\nxref\n'));
  assert.ok(text.includes('\nstartxref\n'));
  assert.ok(text.trimEnd().endsWith('%%EOF'));

  // Verify startxref points to "xref" and every xref entry points to its object header
  const startXrefMatch = text.match(/startxref\n(\d+)\n%%EOF/);
  assert.ok(startXrefMatch, 'startxref offset present');
  const xrefPos = Number(startXrefMatch[1]);
  assert.equal(text.slice(xrefPos, xrefPos + 4), 'xref');

  const xrefSection = text.slice(xrefPos);
  const entryMatches = [...xrefSection.matchAll(/^(\d{10}) 00000 n $/gm)];
  assert.equal(entryMatches.length, 8); // 2 root/pages + 3 * 2 pages = 8 objects

  entryMatches.forEach((m, idx) => {
    const objId = idx + 1;
    const offset = Number(m[1]);
    assert.ok(
      text.slice(offset).startsWith(`${objId} 0 obj\n`),
      `Object ${objId} offset ${offset} should start with "${objId} 0 obj"`
    );
  });
});

test('buildPdfFromJpegPages rejects empty pages or missing JPEG bytes', () => {
  assert.throws(() => buildPdfFromJpegPages([]), /At least one JPEG page/);
  assert.throws(
    () => buildPdfFromJpegPages([{ widthPx: 1588, heightPx: 2246, jpegBytes: new Uint8Array(0) }]),
    /missing JPEG bytes/
  );
});
