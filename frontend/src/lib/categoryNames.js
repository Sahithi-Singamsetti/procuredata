// Short, plain names for the product & service codes (PSC) shown on the dashboard.
// The official names are long and in capitals, so they are shown on hover instead.
const SHORT_NAMES = {
  AR11: 'Space research (basic)',
  AR12: 'Space research (applied)',
  AR22: 'Space science R&D (applied)',
  V126: 'Space launch & transport',
  R425: 'Engineering support',
}

// Falls back to the official name for any code without a short one.
export function shortCategoryName(code, officialName = '') {
  return SHORT_NAMES[code] || officialName
}
