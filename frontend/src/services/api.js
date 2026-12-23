
export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'

async function apiRequest(endpoint, options = {}) {
  let response

  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, options)
  } catch {
    throw new Error(
      'Cannot reach the ProcureData API. Make sure the backend is running.'
    )
  }

  if (!response.ok) {
    let message = `API request failed (${response.status})`

    try {
      const errorData = await response.json()
      message = errorData.detail || message
    } catch {
      // Keep the default error message.
    }

    throw new Error(message)
  }

  return response
}

export async function getApiStatus() {
  try {
    const response = await fetch(`${API_BASE_URL}/`)
    return response.ok
  } catch {
    return false
  }
}

// ==========================================
// SPEND ANALYTICS
// ==========================================

export async function getSpendFilters() {
  const response = await apiRequest('/api/spend-analytics/filters')
  return response.json()
}

export async function getSpendDashboard(params) {
  const query = new URLSearchParams(params)
  const response = await apiRequest(
    `/api/spend-analytics/dashboard?${query.toString()}`
  )
  return response.json()
}

export async function getSpendTransactions(params) {
  const query = new URLSearchParams(params)
  const response = await apiRequest(
    `/api/spend-analytics/transactions?${query.toString()}`
  )
  return response.json()
}

export async function exportSpendTransactions(params) {
  const query = new URLSearchParams(params)
  const response = await apiRequest(
    `/api/spend-analytics/export?${query.toString()}`
  )
  return response.blob()
}

// ==========================================
// DATA QUALITY CHECKER
// ==========================================

export async function getDataQualityDatasets() {
  const response = await apiRequest('/api/data-quality/datasets')
  return response.json()
}

export async function validateDataQuality({ datasetId, file }) {
  const formData = new FormData()

  if (file) {
    formData.append('file', file)
  } else if (datasetId) {
    formData.append('dataset_id', datasetId)
  }

  const response = await apiRequest('/api/data-quality/validate', {
    method: 'POST',
    body: formData,
  })

  return response.json()
}

export async function downloadDataQualityReport() {
  const response = await apiRequest('/api/data-quality/report', {
    method: 'POST',
  })

  return response.blob()
}

// ==========================================
// SMART COLUMN MAPPER
// ==========================================

export async function mapColumnFile(file) {
  const formData = new FormData()
  formData.append('file', file)

  const response = await apiRequest('/api/column-mapper/map', {
    method: 'POST',
    body: formData,
  })

  return response.json()
}

// A small purchase export to try the mapper with.
export async function getMapperSampleFile() {
  const response = await apiRequest('/api/column-mapper/sample-file')
  return response.blob()
}

// How many headers each method mapped correctly, on both sets of 20 files.
export async function getMapperResults() {
  const response = await apiRequest('/api/column-mapper/results')
  return response.json()
}

export async function reviewColumnMappings(payload) {
  const response = await apiRequest('/api/column-mapper/review', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  })

  return response.json()
}

export async function exportColumnMappings(payload) {
  const response = await apiRequest('/api/column-mapper/export', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  })

  return response.blob()
}

// ==========================================
// SUPPLIER MATCHING
// ==========================================

export async function getSupplierMatchingSummary() {
  const response = await apiRequest('/api/supplier-matching/summary')
  return response.json()
}

export async function getSupplierCollisions(params = {}) {
  const query = new URLSearchParams(params)
  const response = await apiRequest(
    `/api/supplier-matching/collisions?${query.toString()}`
  )
  return response.json()
}

export async function getSupplierCandidates(params = {}) {
  const query = new URLSearchParams(params)
  const response = await apiRequest(
    `/api/supplier-matching/candidates?${query.toString()}`
  )
  return response.json()
}

export async function getSupplierMatchingCategories() {
  const response = await apiRequest('/api/supplier-matching/categories')
  return response.json()
}

// Saved review decisions, newest first. params: decision ('all' | 'same' | 'different'), search, limit, offset.
export async function getSupplierDecisions(params = {}) {
  const query = new URLSearchParams(params)
  const response = await apiRequest(`/api/supplier-matching/decisions?${query.toString()}`)
  return response.json()
}

// decision: 'same', 'different', or 'pending' to undo an earlier decision.
export async function saveSupplierReview({ pairType, uei1, uei2, decision, note = '' }) {
  const response = await apiRequest('/api/supplier-matching/review', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      pair_type: pairType,
      uei_1: uei1,
      uei_2: uei2,
      decision,
      note,
    }),
  })

  return response.json()
}

// Lets other parts of the app (the Alerts bell) refresh after a review.
export const REVIEWS_CHANGED_EVENT = 'procuredata:reviews-changed'

// Precision / recall against the 200 hand-labelled pairs, the cut-off trade-off and the mistakes.
export async function getSupplierEvaluation() {
  const response = await apiRequest('/api/supplier-matching/evaluation')
  return response.json()
}

// One master name per company. params: search, merged_only ('true' | 'false'), limit, offset.
export async function getSupplierMasterNames(params = {}) {
  const query = new URLSearchParams(params)
  const response = await apiRequest(`/api/supplier-matching/master-names?${query.toString()}`)
  return response.json()
}

// ==========================================
// PRODUCT CLASSIFICATION
// ==========================================

// Test-set scores: keyword baseline vs model, confidence levels, accuracy by category.
export async function getProductClassificationSummary() {
  const response = await apiRequest('/api/product-classification/summary')
  return response.json()
}

// The most common mix-ups between categories and the 10 example mistakes.
export async function getProductClassificationMistakes() {
  const response = await apiRequest('/api/product-classification/mistakes')
  return response.json()
}

// Bonus: keyword rules vs TF-IDF vs embeddings (accuracy, speed, cost).
export async function getProductClassificationComparison() {
  const response = await apiRequest('/api/product-classification/comparison')
  return response.json()
}

// Classify up to 200 typed descriptions.
export async function classifyDescriptions(descriptions) {
  const response = await apiRequest('/api/product-classification/classify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ descriptions }),
  })
  return response.json()
}

// Classify the descriptions in a CSV (first 2,000 rows). column is optional.
export async function classifyDescriptionFile(file, column) {
  const formData = new FormData()
  formData.append('file', file)
  if (column) formData.append('column', column)

  const response = await apiRequest('/api/product-classification/classify-file', {
    method: 'POST',
    body: formData,
  })
  return response.json()
}

// Module 7: find the brand and part number in up to 200 descriptions, with both methods.
export async function extractPartNumbers(descriptions) {
  const response = await apiRequest('/api/part-number-extraction/extract', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ descriptions }),
  })
  return response.json()
}

// Both methods scored on the same 300 descriptions, why each fails, and the recommendation.
export async function getPartNumberSummary() {
  const response = await apiRequest('/api/part-number-extraction/summary')
  return response.json()
}

// The 300 descriptions with the right answers and what each method said.
export async function getPartNumberPredictions() {
  const response = await apiRequest('/api/part-number-extraction/predictions')
  return response.json()
}

// Both methods on 200 real NASA descriptions, checked by hand.
export async function getPartNumberRealData() {
  const response = await apiRequest('/api/part-number-extraction/real-data')
  return response.json()
}

// Module 6, NASA view: money spent with little competition, by category, supplier and reason.
export async function getNasaSummary() {
  const response = await apiRequest('/api/price-benchmarking/nasa-summary')
  return response.json()
}

// NASA contracts worth reviewing. Filters: category, how_bought, search, limit, offset.
export async function getNasaContracts(params = {}) {
  const used = Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== '')
  const response = await apiRequest(`/api/price-benchmarking/nasa-contracts?${new URLSearchParams(used)}`)
  return response.json()
}

// The full review list as CSV.
export async function downloadNasaContracts() {
  const response = await apiRequest('/api/price-benchmarking/nasa-contracts/download')
  return response.blob()
}

// Module 6: headline numbers, top 20 opportunities, benchmark options and cleaning steps.
export async function getPriceSummary() {
  const response = await apiRequest('/api/price-benchmarking/summary')
  return response.json()
}

// Overpaid purchases with every calculation step. Filters: item_key, year, search, limit, offset.
export async function getPriceSavings(params = {}) {
  const used = Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== '')
  const response = await apiRequest(`/api/price-benchmarking/savings?${new URLSearchParams(used)}`)
  return response.json()
}

// Every purchase of one top 20 item, by day and price.
export async function getPricePoints(itemKey, year) {
  const response = await apiRequest(`/api/price-benchmarking/price-points?${new URLSearchParams({ item_key: itemKey, year })}`)
  return response.json()
}

// The full savings table as CSV.
export async function downloadPriceSavings() {
  const response = await apiRequest('/api/price-benchmarking/savings/download')
  return response.blob()
}

// Prices left out because they are over 10 times off the usual price.
export async function getPriceOutliers() {
  const response = await apiRequest('/api/price-benchmarking/outliers')
  return response.json()
}

// A small purchase file to try.
export async function getPriceSampleFile() {
  const response = await apiRequest('/api/price-benchmarking/sample-file')
  return response.blob()
}

// Run the savings calculation on an uploaded CSV.
export async function analysePriceFile(file) {
  const formData = new FormData()
  formData.append('file', file)

  const response = await apiRequest('/api/price-benchmarking/analyse-file', {
    method: 'POST',
    body: formData,
  })
  return response.json()
}
