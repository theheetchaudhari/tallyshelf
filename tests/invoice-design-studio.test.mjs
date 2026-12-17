import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const mockCalls = [];
let mockSignedUrlsResult = { data: [], error: null };
let mockInsertResult = { data: null, error: null };
let mockUpdateResult = { data: null, error: null };
let mockDeleteResult = { error: null };
let mockRpcResult = { data: null, error: null };

function createTableChain(table) {
  let op = null;
  let payload = null;
  const filters = [];

  const chain = {
    select() {
      if (!op) op = 'select';
      return chain;
    },
    insert(data) {
      op = 'insert';
      payload = data;
      return chain;
    },
    update(data) {
      op = 'update';
      payload = data;
      return chain;
    },
    delete() {
      op = 'delete';
      return chain;
    },
    eq(column, value) {
      filters.push({ column, value });
      return chain;
    },
    order() {
      return chain;
    },
    single() {
      mockCalls.push({ type: 'table', table, op, payload, filters });
      if (op === 'insert') return Promise.resolve(mockInsertResult);
      if (op === 'update') return Promise.resolve(mockUpdateResult);
      return Promise.resolve({ data: null, error: null });
    },
    then(resolve, reject) {
      mockCalls.push({ type: 'table', table, op, payload, filters });
      if (op === 'delete') return Promise.resolve(mockDeleteResult).then(resolve, reject);
      return Promise.resolve({ data: [], error: null }).then(resolve, reject);
    },
  };

  return chain;
}

globalThis.__TALLYSHELF_DESIGN_MOCK_SUPABASE__ = {
  from(table) {
    return createTableChain(table);
  },
  async rpc(fnName, args) {
    mockCalls.push({ type: 'rpc', fnName, args });
    return mockRpcResult;
  },
  storage: {
    from(bucket) {
      return {
        async createSignedUrls(paths, expiresIn) {
          mockCalls.push({ type: 'createSignedUrls', bucket, paths, expiresIn });
          return mockSignedUrlsResult;
        },
        async createSignedUrl(path, expiresIn) {
          mockCalls.push({ type: 'createSignedUrl', bucket, path, expiresIn });
          return {
            data: { signedUrl: `https://example.supabase.co/storage/v1/object/sign/${bucket}/${path}?token=abc` },
            error: null,
          };
        },
      };
    },
  },
};

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('/lib/supabase') || specifier.endsWith('/lib/supabase.js')) {
      return { shortCircuit: true, url: 'tallyshelf-mock://supabase-design' };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === 'tallyshelf-mock://supabase-design') {
      return {
        shortCircuit: true,
        format: 'module',
        source: `
          export const supabase = globalThis.__TALLYSHELF_DESIGN_MOCK_SUPABASE__;
          export default supabase;
        `,
      };
    }
    return nextLoad(url, context);
  },
});

const {
  extractInvoiceAssetPath,
  buildThemeSavePayload,
  resolveThemeSignedUrls,
  saveInvoiceTheme,
  setDefaultInvoiceTheme,
  deleteInvoiceTheme,
} = await import('../src/services/invoiceThemeService.js');

const BIZ_ID = '11111111-1111-4111-8111-111111111111';
const THEME_ID = '22222222-2222-4222-8222-222222222222';

test('extractInvoiceAssetPath handles signed URLs, plain paths, null/empty, and data/blob URLs', () => {
  assert.equal(extractInvoiceAssetPath(null), null);
  assert.equal(extractInvoiceAssetPath(undefined), null);
  assert.equal(extractInvoiceAssetPath(''), null);
  assert.equal(extractInvoiceAssetPath('   '), null);
  assert.equal(extractInvoiceAssetPath(12345), null);

  assert.equal(extractInvoiceAssetPath('data:image/png;base64,iVBORw0KGgo='), null);
  assert.equal(extractInvoiceAssetPath('blob:https://app.talleyshelf.in/9b1deb4d'), null);
  assert.equal(extractInvoiceAssetPath('https://cdn.example.com/other/logo.png'), null);
  assert.equal(extractInvoiceAssetPath('/local-asset/logo.png'), null);

  assert.equal(
    extractInvoiceAssetPath(
      `https://xyz.supabase.co/storage/v1/object/sign/invoice-assets/${BIZ_ID}/logo-123.webp?token=eyJhbGciOiJIUzI1NiJ9`
    ),
    `${BIZ_ID}/logo-123.webp`
  );

  assert.equal(
    extractInvoiceAssetPath(
      `/storage/v1/object/sign/invoice-assets/${BIZ_ID}/signature-456.webp?token=abc#hash`
    ),
    `${BIZ_ID}/signature-456.webp`
  );

  assert.equal(
    extractInvoiceAssetPath(`${BIZ_ID}/watermark-789.webp?v=2`),
    `${BIZ_ID}/watermark-789.webp`
  );

  assert.equal(
    extractInvoiceAssetPath(`${BIZ_ID}/background-001.webp`),
    `${BIZ_ID}/background-001.webp`
  );
});

test('buildThemeSavePayload enforces insert invariants, clamps values, extracts asset paths, and rejects blank names', () => {
  assert.throws(
    () => buildThemeSavePayload('', { name: 'Valid Name' }),
    /No active business workspace selected/i
  );

  assert.throws(
    () => buildThemeSavePayload(BIZ_ID, { name: '   ' }),
    /Theme name is required/i
  );

  const insertPayload = buildThemeSavePayload(
    BIZ_ID,
    {
      id: THEME_ID,
      business_id: 'other-biz',
      created_at: '2026-01-01T00:00:00Z',
      is_default: true,
      name: '  Executive Navy  ',
      template_key: 'modern_minimal',
      primary_color: ' #002848 ',
      accent_color: '#009898',
      font_family: 'space_grotesk',
      logo_url: `https://xyz.supabase.co/storage/v1/object/sign/invoice-assets/${BIZ_ID}/logo-1.webp?token=t1`,
      signature_url: `${BIZ_ID}/signature-2.webp`,
      background_image_url: 'data:image/png;base64,AAA',
      background_opacity: 1.8,
      watermark_logo_url: 'blob:https://localhost/123',
      watermark_opacity: -0.5,
      watermark_size: 45,
      watermark_position: 'diagonal',
      header_text: '  TAX INVOICE  ',
      footer_text: '   ',
      terms_and_conditions: ' Net 15 days ',
      show_bank_details: false,
      show_upi_details: true,
      show_sku_column: false,
    },
    { isUpdate: false }
  );

  assert.equal(insertPayload.business_id, BIZ_ID);
  assert.equal(insertPayload.is_default, false);
  assert.equal('id' in insertPayload, false);
  assert.equal('created_at' in insertPayload, false);

  assert.equal(insertPayload.name, 'Executive Navy');
  assert.equal(insertPayload.template_key, 'modern_minimal');
  assert.equal(insertPayload.primary_color, '#002848');
  assert.equal(insertPayload.font_family, 'space_grotesk');
  assert.equal(insertPayload.logo_url, `${BIZ_ID}/logo-1.webp`);
  assert.equal(insertPayload.signature_url, `${BIZ_ID}/signature-2.webp`);
  assert.equal(insertPayload.background_image_url, null);
  assert.equal(insertPayload.watermark_logo_url, null);
  assert.equal(insertPayload.background_opacity, 1);
  assert.equal(insertPayload.watermark_opacity, 0);
  assert.equal(insertPayload.watermark_size, 60);
  assert.equal(insertPayload.watermark_position, 'diagonal');
  assert.equal(insertPayload.header_text, 'TAX INVOICE');
  assert.equal(insertPayload.footer_text, null);
  assert.equal(insertPayload.terms_and_conditions, 'Net 15 days');
  assert.equal(insertPayload.show_bank_details, false);
  assert.equal(insertPayload.show_upi_details, true);
  assert.equal(insertPayload.show_sku_column, false);
});

test('buildThemeSavePayload omits immutable identity and is_default columns on update and clamps upper bounds', () => {
  const updatePayload = buildThemeSavePayload(
    BIZ_ID,
    {
      id: THEME_ID,
      business_id: BIZ_ID,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-02T00:00:00Z',
      is_default: true,
      name: 'Bold Ledger Custom',
      template_key: 'invalid_key',
      font_family: 'invalid_font',
      logo_position: 'invalid_pos',
      signature_position: 'center',
      watermark_position: 'invalid_wm_pos',
      background_opacity: 0,
      watermark_opacity: 0.256,
      watermark_size: 999.4,
      watermark_logo_url: `https://xyz.supabase.co/storage/v1/object/sign/invoice-assets/${BIZ_ID}/wm-9.webp?token=z`,
    },
    { isUpdate: true }
  );

  assert.equal('id' in updatePayload, false);
  assert.equal('business_id' in updatePayload, false);
  assert.equal('created_at' in updatePayload, false);
  assert.equal('updated_at' in updatePayload, false);
  assert.equal('is_default' in updatePayload, false);

  assert.equal(updatePayload.template_key, 'classic_corporate');
  assert.equal(updatePayload.font_family, 'manrope');
  assert.equal(updatePayload.logo_position, 'left');
  assert.equal(updatePayload.signature_position, 'center');
  assert.equal(updatePayload.watermark_position, 'center');
  assert.equal(updatePayload.background_opacity, 0);
  assert.equal(updatePayload.watermark_opacity, 0.26);
  assert.equal(updatePayload.watermark_size, 600);
  assert.equal(updatePayload.watermark_logo_url, `${BIZ_ID}/wm-9.webp`);
});

test('resolveThemeSignedUrls batch-signs storage paths and preserves _assetPaths', async () => {
  mockCalls.length = 0;
  mockSignedUrlsResult = {
    data: [
      {
        path: `${BIZ_ID}/logo-1.webp`,
        signedUrl: `https://xyz.supabase.co/storage/v1/object/sign/invoice-assets/${BIZ_ID}/logo-1.webp?token=signed1`,
      },
      {
        path: `${BIZ_ID}/sig-1.webp`,
        signedUrl: `https://xyz.supabase.co/storage/v1/object/sign/invoice-assets/${BIZ_ID}/sig-1.webp?token=signed2`,
      },
    ],
    error: null,
  };

  const resolved = await resolveThemeSignedUrls({
    id: THEME_ID,
    name: 'Default',
    logo_url: `${BIZ_ID}/logo-1.webp`,
    signature_url: `${BIZ_ID}/sig-1.webp`,
    watermark_logo_url: `${BIZ_ID}/logo-1.webp`,
    background_image_url: null,
  });

  const signCall = mockCalls.find((c) => c.type === 'createSignedUrls');
  assert.ok(signCall);
  assert.equal(signCall.bucket, 'invoice-assets');
  assert.deepEqual(signCall.paths, [`${BIZ_ID}/logo-1.webp`, `${BIZ_ID}/sig-1.webp`]);
  assert.equal(signCall.expiresIn, 3600);

  assert.match(resolved.logo_url, /token=signed1/);
  assert.match(resolved.watermark_logo_url, /token=signed1/);
  assert.match(resolved.signature_url, /token=signed2/);
  assert.equal(resolved.background_image_url, null);
  assert.deepEqual(resolved._assetPaths, {
    logo_url: `${BIZ_ID}/logo-1.webp`,
    signature_url: `${BIZ_ID}/sig-1.webp`,
    background_image_url: null,
    watermark_logo_url: `${BIZ_ID}/logo-1.webp`,
  });
});

test('saveInvoiceTheme, setDefaultInvoiceTheme, and deleteInvoiceTheme scope queries to business_id', async () => {
  mockCalls.length = 0;
  mockInsertResult = {
    data: { id: THEME_ID, business_id: BIZ_ID, name: 'New Theme', is_default: false },
    error: null,
  };

  await saveInvoiceTheme(BIZ_ID, { name: 'New Theme', is_default: true });
  assert.equal(mockCalls[0].op, 'insert');
  assert.equal(mockCalls[0].payload.business_id, BIZ_ID);
  assert.equal(mockCalls[0].payload.is_default, false);

  mockCalls.length = 0;
  mockUpdateResult = {
    data: { id: THEME_ID, business_id: BIZ_ID, name: 'Updated Theme', is_default: false },
    error: null,
  };

  await saveInvoiceTheme(BIZ_ID, { id: THEME_ID, name: 'Updated Theme', is_default: true });
  assert.equal(mockCalls[0].op, 'update');
  assert.equal('is_default' in mockCalls[0].payload, false);
  assert.deepEqual(mockCalls[0].filters, [
    { column: 'id', value: THEME_ID },
    { column: 'business_id', value: BIZ_ID },
  ]);

  mockCalls.length = 0;
  mockRpcResult = {
    data: { id: THEME_ID, business_id: BIZ_ID, name: 'Updated Theme', is_default: true },
    error: null,
  };
  await setDefaultInvoiceTheme(BIZ_ID, THEME_ID);
  assert.deepEqual(mockCalls[0], {
    type: 'rpc',
    fnName: 'set_default_invoice_theme',
    args: { p_business_id: BIZ_ID, p_theme_id: THEME_ID },
  });

  mockCalls.length = 0;
  mockDeleteResult = { error: null };
  await deleteInvoiceTheme(BIZ_ID, THEME_ID);
  assert.equal(mockCalls[0].op, 'delete');
  assert.deepEqual(mockCalls[0].filters, [
    { column: 'id', value: THEME_ID },
    { column: 'business_id', value: BIZ_ID },
  ]);
});
