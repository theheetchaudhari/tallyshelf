/**
 * Shared formatting and error-mapping utilities for Talley Shelf.
 */

export function formatCurrency(amount, currencyCode = 'INR', locale = 'en-IN') {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) {
    return '—'
  }
  try {
    return new Intl.NumberFormat(locale || 'en-IN', {
      style: 'currency',
      currency: currencyCode || 'INR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(amount))
  } catch {
    return `${currencyCode || 'INR'} ${Number(amount).toFixed(2)}`
  }
}

export function formatQuantity(quantity, unit = '') {
  if (quantity === null || quantity === undefined || Number.isNaN(Number(quantity))) {
    return '—'
  }
  const num = Number(quantity)
  const formatted = Number.isInteger(num)
    ? String(num)
    : num.toFixed(3).replace(/\.?0+$/, '')
  return unit ? `${formatted} ${unit}` : formatted
}

export function formatDate(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export function formatDateTime(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function getUserErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (!error) return fallback
  const msg = error.message || error.error_description || error.details || ''
  if (!msg) return fallback
  if (error.code === '42501' || /permission denied|not authorized|row-level security/i.test(msg)) {
    return 'You do not have permission to perform this action in the active workspace.'
  }
  if (error.code === '23505') {
    return msg.includes('sku')
      ? 'A product with this SKU already exists in the active workspace.'
      : msg.includes('client_request_id') || msg.includes('issue_request_id')
        ? 'Duplicate request detected. Please refresh before retrying.'
        : msg
  }
  return msg
}
