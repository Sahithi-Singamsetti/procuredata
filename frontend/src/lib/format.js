export function formatCurrency(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(Number(value || 0))
}

export function formatCompactCurrency(value, digits = 1) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    notation: 'compact',
    maximumFractionDigits: digits,
  }).format(Number(value || 0))
}

// Money in any currency symbol: formatMoney(1234.5, '£') -> "£1,234.50".
export function formatMoney(value, symbol = '$', digits = 2) {
  const number = Number(value || 0)
  const text = Math.abs(number).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
  return `${number < 0 ? '−' : ''}${symbol}${text}`
}

// A price for one item. Small prices keep up to 6 decimals, because the savings
// are calculated from exactly this number.
export function formatPriceEach(value, symbol = '$') {
  return `${symbol}${Number(value || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 })}`
}

export function formatNumber(value) {
  return new Intl.NumberFormat('en-US').format(Number(value || 0))
}

export function formatCompactNumber(value) {
  return new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(Number(value || 0))
}

export function formatPercent(value, digits = 1) {
  const number = Number(value)
  if (!Number.isFinite(number)) return '—'
  return `${number.toFixed(digits)}%`
}

function parseDate(value) {
  if (!value) return null
  // Treat plain YYYY-MM-DD as a local date so it doesn't shift a day by timezone.
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  const date = match ? new Date(+match[1], +match[2] - 1, +match[3]) : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

export function formatDate(value) {
  const date = parseDate(value)
  if (!date) return value || '—'
  return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
}

export function formatMonth(value, withYear = true) {
  const date = parseDate(value)
  if (!date) return value || ''
  return date.toLocaleDateString('en-US', withYear ? { month: 'short', year: '2-digit' } : { month: 'short' })
}

export function humanize(value) {
  if (!value) return ''
  return String(value)
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase())
}

export function formatToday() {
  return new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

const RELATIVE_UNITS = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
]

// "5 minutes ago", "yesterday", "just now". Empty string for a missing or invalid date.
export function formatRelativeTime(value, now = Date.now()) {
  const time = new Date(value).getTime()
  if (!value || Number.isNaN(time)) return ''
  const seconds = Math.round((time - now) / 1000)
  if (Math.abs(seconds) < 45) return 'just now'
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
  for (const [unit, size] of RELATIVE_UNITS) {
    if (Math.abs(seconds) >= size || unit === 'minute') return rtf.format(Math.round(seconds / size), unit)
  }
  return ''
}

// Full local date and time, e.g. "Dec 10, 2026, 4:07 PM".
export function formatDateTime(value) {
  const date = new Date(value)
  if (!value || Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
}
