import { supabase } from '../lib/supabase.js';
import { getUserErrorMessage } from '../utils/formatters.js';
import { validateImageFile, compressImageToWebP } from '../utils/imageCompression.js';
import { createClientRequestId } from '../utils/invoiceCalculations.js';

export const INVOICE_ASSETS_BUCKET = 'invoice-assets';

const ASSET_FIELDS = [
  'logo_url',
  'signature_url',
  'background_image_url',
  'watermark_logo_url',
];

const ALLOWED_TEMPLATE_KEYS = new Set([
  'classic_corporate',
  'modern_minimal',
  'bold_ledger',
  'custom',
]);

const ALLOWED_FONT_FAMILIES = new Set([
  'manrope',
  'space_grotesk',
  'classic_serif',
  'system_sans',
]);

const ALLOWED_POSITIONS = new Set(['left', 'center', 'right']);

const ALLOWED_WATERMARK_POSITIONS = new Set([
  'center',
  'diagonal',
  'top_right',
  'bottom_right',
  'top_left',
  'bottom_left',
]);

function isRelativeStoragePath(value) {
  if (!value || typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  return !/^(https?:\/\/|data:|blob:|\/)/i.test(trimmed);
}

function sanitizeColor(value, fallback) {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return trimmed || fallback;
}

function sanitizeNullableText(value) {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();
  return trimmed || null;
}

function clampOpacity(value, fallback) {
  if (value === null || value === undefined || value === '') return fallback;
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.round(Math.min(1, Math.max(0, num)) * 100) / 100;
}

function clampWatermarkSize(value, fallback = 260) {
  if (value === null || value === undefined || value === '') return fallback;
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.round(Math.min(600, Math.max(60, num)));
}

/**
 * Extract the bucket-relative storage path (e.g. `<businessId>/logo-123.webp`)
 * from a signed Supabase storage URL or relative storage path.
 * Returns null for null/empty, data:/blob: URLs, or non-bucket external/root URLs.
 */
export function extractInvoiceAssetPath(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^(data:|blob:)/i.test(trimmed)) return null;

  const marker = `${INVOICE_ASSETS_BUCKET}/`;
  const markerIdx = trimmed.indexOf(marker);
  if (markerIdx !== -1) {
    const rawPath = trimmed
      .slice(markerIdx + marker.length)
      .split('?')[0]
      .split('#')[0]
      .replace(/^\/+/, '');
    return rawPath || null;
  }

  if (/^(https?:\/\/|\/)/i.test(trimmed)) {
    return null;
  }

  const cleanPath = trimmed
    .split('?')[0]
    .split('#')[0]
    .replace(/^\/+/, '');
  return cleanPath || null;
}

/**
 * Build a sanitized payload for inserting or updating `invoice_themes`.
 * Enforces `protect_invoice_theme_invariants()` trigger rules:
 * - On insert (`isUpdate = false`): sets `business_id` and `is_default: false`.
 * - On update (`isUpdate = true`): omits `id`, `business_id`, `created_at`, and `is_default`.
 */
export function buildThemeSavePayload(businessId, themeInput, { isUpdate = false } = {}) {
  if (!businessId) {
    throw new Error('No active business workspace selected.');
  }
  if (!themeInput || typeof themeInput !== 'object') {
    throw new Error('Theme design payload is required.');
  }

  const name = String(themeInput.name ?? '').trim();
  if (!name) {
    throw new Error('Theme name is required.');
  }

  const templateKey = ALLOWED_TEMPLATE_KEYS.has(themeInput.template_key)
    ? themeInput.template_key
    : 'classic_corporate';

  const fontFamily = ALLOWED_FONT_FAMILIES.has(themeInput.font_family)
    ? themeInput.font_family
    : 'manrope';

  const logoPosition = ALLOWED_POSITIONS.has(themeInput.logo_position)
    ? themeInput.logo_position
    : 'left';

  const signaturePosition = ALLOWED_POSITIONS.has(themeInput.signature_position)
    ? themeInput.signature_position
    : 'right';

  const watermarkPosition = ALLOWED_WATERMARK_POSITIONS.has(themeInput.watermark_position)
    ? themeInput.watermark_position
    : 'center';

  const signatureLabel =
    sanitizeNullableText(themeInput.signature_label) || 'Authorised Signatory';

  const payload = {
    name,
    template_key: templateKey,
    primary_color: sanitizeColor(themeInput.primary_color, '#002848'),
    accent_color: sanitizeColor(themeInput.accent_color, '#009898'),
    text_color: sanitizeColor(themeInput.text_color, '#111827'),
    muted_color: sanitizeColor(themeInput.muted_color, '#64748B'),
    surface_color: sanitizeColor(themeInput.surface_color, '#F8FAFC'),
    font_family: fontFamily,
    logo_url: extractInvoiceAssetPath(themeInput.logo_url),
    logo_position: logoPosition,
    signature_url: extractInvoiceAssetPath(themeInput.signature_url),
    signature_position: signaturePosition,
    signature_label: signatureLabel,
    background_image_url: extractInvoiceAssetPath(themeInput.background_image_url),
    background_opacity: clampOpacity(themeInput.background_opacity, 0.08),
    watermark_logo_url: extractInvoiceAssetPath(themeInput.watermark_logo_url),
    watermark_opacity: clampOpacity(themeInput.watermark_opacity, 0.06),
    watermark_size: clampWatermarkSize(themeInput.watermark_size, 260),
    watermark_position: watermarkPosition,
    header_text: sanitizeNullableText(themeInput.header_text),
    footer_text: sanitizeNullableText(themeInput.footer_text),
    terms_and_conditions: sanitizeNullableText(themeInput.terms_and_conditions),
    show_bank_details: themeInput.show_bank_details !== false,
    show_upi_details: themeInput.show_upi_details !== false,
    show_sku_column: themeInput.show_sku_column !== false,
  };

  if (!isUpdate) {
    payload.business_id = businessId;
    payload.is_default = false;
  }

  return payload;
}

/**
 * Batch-sign storage paths in `invoice-assets` for rendering in `InvoiceA4Preview`
 * while recording original storage paths in `_assetPaths`.
 */
export async function resolveThemeSignedUrls(theme) {
  if (!theme || typeof theme !== 'object') return theme;

  const rawPaths = {};
  const pathsToSign = [];

  for (const field of ASSET_FIELDS) {
    const extracted = extractInvoiceAssetPath(theme[field]);
    rawPaths[field] = extracted;
    if (isRelativeStoragePath(theme[field]) && extracted) {
      pathsToSign.push(extracted);
    }
  }

  const uniquePaths = [...new Set(pathsToSign)];
  if (uniquePaths.length === 0) {
    return {
      ...theme,
      _assetPaths: rawPaths,
    };
  }

  try {
    const { data, error } = await supabase.storage
      .from(INVOICE_ASSETS_BUCKET)
      .createSignedUrls(uniquePaths, 3600);

    if (error || !Array.isArray(data)) {
      return {
        ...theme,
        _assetPaths: rawPaths,
      };
    }

    const urlByPath = new Map();
    for (const item of data) {
      if (item?.path && item?.signedUrl) {
        urlByPath.set(item.path, item.signedUrl);
      }
    }

    const next = {
      ...theme,
      _assetPaths: rawPaths,
    };

    for (const field of ASSET_FIELDS) {
      if (isRelativeStoragePath(next[field]) && urlByPath.has(next[field])) {
        next[field] = urlByPath.get(next[field]);
      }
    }

    return next;
  } catch {
    return {
      ...theme,
      _assetPaths: rawPaths,
    };
  }
}

export async function fetchInvoiceThemesWithUrls(businessId) {
  if (!businessId) throw new Error('No active business workspace selected.');

  const { data, error } = await supabase
    .from('invoice_themes')
    .select('*')
    .eq('business_id', businessId)
    .order('is_default', { ascending: false })
    .order('created_at', { ascending: true });

  if (error) {
    throw new Error(getUserErrorMessage(error, 'Failed to load invoice designs.'));
  }

  const rows = data ?? [];
  return Promise.all(rows.map((row) => resolveThemeSignedUrls(row)));
}

export async function uploadInvoiceAsset(businessId, file, folder = 'logo') {
  if (!businessId) throw new Error('No active business workspace selected.');

  const validation = validateImageFile(file);
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid image file.');
  }

  const webpBlob = await compressImageToWebP(file);
  const safeFolder =
    String(folder || 'logo')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '') || 'logo';

  const storagePath = `${businessId}/${safeFolder}-${createClientRequestId()}.webp`;

  const { error: uploadError } = await supabase.storage
    .from(INVOICE_ASSETS_BUCKET)
    .upload(storagePath, webpBlob, {
      contentType: 'image/webp',
      upsert: false,
    });

  if (uploadError) {
    throw new Error(getUserErrorMessage(uploadError, 'Failed to upload invoice asset.'));
  }

  const { data: signedData, error: signError } = await supabase.storage
    .from(INVOICE_ASSETS_BUCKET)
    .createSignedUrl(storagePath, 3600);

  if (signError || !signedData?.signedUrl) {
    throw new Error(
      getUserErrorMessage(signError, 'Asset uploaded, but preview URL generation failed.')
    );
  }

  return {
    path: storagePath,
    signedUrl: signedData.signedUrl,
  };
}

export async function saveInvoiceTheme(businessId, themeInput) {
  if (!businessId) throw new Error('No active business workspace selected.');

  const isUpdate = Boolean(themeInput?.id);
  const payload = buildThemeSavePayload(businessId, themeInput, { isUpdate });

  const query = isUpdate
    ? supabase
        .from('invoice_themes')
        .update(payload)
        .eq('id', themeInput.id)
        .eq('business_id', businessId)
        .select('*')
        .single()
    : supabase.from('invoice_themes').insert(payload).select('*').single();

  const { data, error } = await query;

  if (error) {
    throw new Error(getUserErrorMessage(error, 'Failed to save invoice design.'));
  }

  return resolveThemeSignedUrls(data);
}

export async function setDefaultInvoiceTheme(businessId, themeId) {
  if (!businessId) throw new Error('No active business workspace selected.');
  if (!themeId) throw new Error('Theme ID is required.');

  const { data, error } = await supabase.rpc('set_default_invoice_theme', {
    p_business_id: businessId,
    p_theme_id: themeId,
  });

  if (error) {
    throw new Error(getUserErrorMessage(error, 'Failed to set default invoice design.'));
  }

  return resolveThemeSignedUrls(data);
}

export async function deleteInvoiceTheme(businessId, themeId) {
  if (!businessId) throw new Error('No active business workspace selected.');
  if (!themeId) throw new Error('Theme ID is required.');

  const { error } = await supabase
    .from('invoice_themes')
    .delete()
    .eq('id', themeId)
    .eq('business_id', businessId);

  if (error) {
    throw new Error(getUserErrorMessage(error, 'Failed to delete invoice design.'));
  }

  return { deletedId: themeId };
}
