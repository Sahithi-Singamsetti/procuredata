import { useCallback, useEffect, useRef, useState } from 'react'
import { Building2, GitCompareArrows, Info, Search, ShieldAlert, Users, SearchX } from 'lucide-react'

import {
  Alert,
  Badge,
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  Pagination,
  ProgressBar,
  RefreshButton,
  Segmented,
  Skeleton,
  StatTile,
} from '../components/ui.jsx'
import { formatNumber } from '../lib/format.js'
import {
  getSupplierCandidates,
  getSupplierCollisions,
  getSupplierMatchingCategories,
  getSupplierMatchingSummary,
} from '../services/api.js'

const PAGE_SIZE = 10

const CATEGORY_TONE = {
  'Near-Exact Match': 'green',
  'Strong Fuzzy Match': 'blue',
  'Moderate Fuzzy Match': 'amber',
  'Weak Match': 'neutral',
}

function useDebounced(value, delay = 300) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), delay)
    return () => window.clearTimeout(id)
  }, [value, delay])
  return debounced
}

function SupplierCell({ name, suffix }) {
  return (
    <div className="cell-stack">
      <strong>{name}</strong>
      <small>{suffix ? `Suffix: ${suffix}` : 'No legal suffix'}</small>
    </div>
  )
}

export default function SupplierMatching() {
  const [summary, setSummary] = useState(null)
  const [categories, setCategories] = useState([])
  const [records, setRecords] = useState([])
  const [total, setTotal] = useState(0)

  const [tab, setTab] = useState('candidates')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [minScore, setMinScore] = useState('0')
  const [page, setPage] = useState(0)

  const [loadingSummary, setLoadingSummary] = useState(true)
  const [loadingTable, setLoadingTable] = useState(true)
  const [error, setError] = useState('')
  const requestId = useRef(0)

  const debouncedSearch = useDebounced(search.trim())

  const loadSummary = useCallback(async () => {
    setLoadingSummary(true)
    try {
      const [s, c] = await Promise.all([getSupplierMatchingSummary(), getSupplierMatchingCategories()])
      setSummary(s)
      setCategories(c.categories || [])
    } catch (err) {
      setError(err.message || 'Unable to load supplier matching data.')
    } finally {
      setLoadingSummary(false)
    }
  }, [])

  const loadTable = useCallback(async () => {
    const id = ++requestId.current
    setLoadingTable(true)
    setError('')
    try {
      const params = { search: debouncedSearch, limit: PAGE_SIZE, offset: page * PAGE_SIZE }
      const data =
        tab === 'collisions'
          ? await getSupplierCollisions(params)
          : await getSupplierCandidates({ ...params, match_category: category || 'All Categories', min_score: minScore })
      if (id !== requestId.current) return // a newer request has started
      setRecords(data.collisions || data.candidates || data.records || [])
      setTotal(Number(data.total || 0))
    } catch (err) {
      if (id === requestId.current) setError(err.message || 'Unable to load supplier records.')
    } finally {
      if (id === requestId.current) setLoadingTable(false)
    }
  }, [tab, debouncedSearch, category, minScore, page])

  useEffect(() => {
    loadSummary()
  }, [loadSummary])

  useEffect(() => {
    loadTable()
  }, [loadTable])

  useEffect(() => {
    setPage(0)
  }, [debouncedSearch])

  function changeTab(next) {
    setTab(next)
    setPage(0)
    setSearch('')
  }

  function pickCategory(name) {
    setTab('candidates')
    setCategory((current) => (current === name ? '' : name))
    setPage(0)
  }

  const m = summary?.metrics || {}
  const pending = Number(m.pending_collision_reviews || 0) + Number(m.pending_fuzzy_reviews || 0)

  return (
    <>
      <PageHeader
        title="Supplier Matching"
        subtitle="Spot suppliers that may be the same company under different names or IDs. Nothing is merged automatically. Every pair needs a human decision."
        actions={
          <RefreshButton
            loading={loadingSummary || loadingTable}
            onClick={() => {
              loadSummary()
              loadTable()
            }}
          />
        }
      />

      {error && (
        <Alert
          onRetry={() => {
            loadSummary()
            loadTable()
          }}
          onClose={() => setError('')}
        >
          {error}
        </Alert>
      )}

      <div className="stat-grid">
        <StatTile tone="lavender" icon={GitCompareArrows} label="Fuzzy candidates" value={formatNumber(m.total_fuzzy_candidates)} hint="Similar-looking names" loading={loadingSummary} />
        <StatTile tone="sky" icon={Building2} label="Name collisions" value={formatNumber(m.total_collision_pairs)} hint="Same name, different UEI" loading={loadingSummary} />
        <StatTile tone="mint" icon={Users} label="Review items" value={formatNumber(m.total_review_items)} hint="Total pairs to check" loading={loadingSummary} />
        <StatTile tone="peach" icon={ShieldAlert} label="Pending" value={formatNumber(pending)} hint="Awaiting a decision" loading={loadingSummary} />
      </div>

      <Card style={{ marginBottom: 16 }}>
        <CardHeader title="Match strength" subtitle="Fuzzy candidates grouped by how similar the names are. Click to filter." />
        <div className="dataset-option-grid">
          {loadingSummary
            ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} style={{ height: 58, borderRadius: 14 }} />)
            : categories.map((c) => (
                <button
                  key={c.match_category}
                  className={`dataset-option${category === c.match_category && tab === 'candidates' ? ' active' : ''}`}
                  onClick={() => pickCategory(c.match_category)}
                  disabled={!c.candidate_count}
                  aria-pressed={category === c.match_category}
                >
                  <strong style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    {c.match_category}
                    <Badge tone={CATEGORY_TONE[c.match_category] || 'neutral'}>{c.candidate_count}</Badge>
                  </strong>
                  <span>{c.candidate_count ? 'View candidates' : 'None found'}</span>
                </button>
              ))}
        </div>
      </Card>

      <Card className="card-flush">
        <CardHeader
          title="Review workspace"
          subtitle={tab === 'candidates' ? 'Pairs of supplier names scored for similarity' : 'Suppliers that share a normalised name but have different UEIs'}
          actions={
            <Segmented
              label="Record type"
              value={tab}
              onChange={changeTab}
              options={[
                { value: 'candidates', label: 'Fuzzy candidates', count: summary ? formatNumber(m.total_fuzzy_candidates) : undefined },
                { value: 'collisions', label: 'Name collisions', count: summary ? formatNumber(m.total_collision_pairs) : undefined },
              ]}
            />
          }
        />

        <div className="toolbar">
          <div className="input-icon">
            <Search size={16} />
            <input
              className="input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search supplier name or UEI…"
              aria-label="Search suppliers"
            />
          </div>
          {tab === 'candidates' && (
            <>
              <select
                className="select"
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value)
                  setPage(0)
                }}
                aria-label="Match category"
              >
                <option value="">All match types</option>
                {categories.map((c) => (
                  <option key={c.match_category} value={c.match_category}>
                    {c.match_category}
                  </option>
                ))}
              </select>
              <select
                className="select"
                value={minScore}
                onChange={(e) => {
                  setMinScore(e.target.value)
                  setPage(0)
                }}
                aria-label="Minimum similarity score"
              >
                <option value="0">Any score</option>
                <option value="80">Score ≥ 80</option>
                <option value="90">Score ≥ 90</option>
                <option value="95">Score ≥ 95</option>
              </select>
            </>
          )}
        </div>

        <div className="table-wrap">
          <table className="table">
            {tab === 'candidates' ? (
              <>
                <thead>
                  <tr>
                    <th>Supplier A</th>
                    <th>Supplier B</th>
                    <th>UEIs</th>
                    <th style={{ width: 150 }}>Similarity</th>
                    <th>Match type</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {!loadingTable &&
                    records.map((r, i) => {
                      const score = Number(r.final_score)
                      return (
                        <tr key={`${r.uei_1}-${r.uei_2}-${i}`}>
                          <td>
                            <SupplierCell name={r.supplier_name_1} suffix={r.legal_suffix_1} />
                          </td>
                          <td>
                            <SupplierCell name={r.supplier_name_2} suffix={r.legal_suffix_2} />
                          </td>
                          <td className="mono">
                            {r.uei_1}
                            <br />
                            {r.uei_2}
                          </td>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <div style={{ flex: 1 }}>
                                <ProgressBar value={score} tone={score >= 95 ? 'green' : score >= 85 ? 'amber' : 'red'} />
                              </div>
                              <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{Number.isFinite(score) ? score.toFixed(0) : '—'}</strong>
                            </div>
                          </td>
                          <td>
                            <Badge tone={CATEGORY_TONE[r.match_category] || 'neutral'}>{r.match_category}</Badge>
                          </td>
                          <td>
                            <Badge tone="neutral">{r.review_status || 'Needs review'}</Badge>
                          </td>
                        </tr>
                      )
                    })}
                </tbody>
              </>
            ) : (
              <>
                <thead>
                  <tr>
                    <th>Normalised name</th>
                    <th>Supplier A</th>
                    <th>Supplier B</th>
                    <th>UEI A</th>
                    <th>UEI B</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {!loadingTable &&
                    records.map((r, i) => (
                      <tr key={`${r.uei_1}-${r.uei_2}-${i}`}>
                        <td className="strong">{r.normalized_name}</td>
                        <td>{r.supplier_name_1}</td>
                        <td>{r.supplier_name_2}</td>
                        <td className="mono">{r.uei_1}</td>
                        <td className="mono">{r.uei_2}</td>
                        <td>
                          <Badge tone="neutral">{r.review_status || 'Pending review'}</Badge>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </>
            )}
            {loadingTable && (
              <tbody>
                {Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={6}>
                      <Skeleton style={{ height: 22 }} />
                    </td>
                  </tr>
                ))}
              </tbody>
            )}
          </table>
          {!loadingTable && records.length === 0 && (
            <EmptyState compact icon={SearchX} title="No matching records">
              Try a different search term or loosen the filters.
            </EmptyState>
          )}
        </div>

        <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} disabled={loadingTable} />
      </Card>

      <div className="inline-note" style={{ marginTop: 16 }}>
        <Info size={16} />
        A high similarity score means two names look alike. It does not prove they're the same legal entity. Check the UEIs and the company details before treating a pair as a duplicate.
      </div>
    </>
  )
}
