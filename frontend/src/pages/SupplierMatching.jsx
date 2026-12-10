import { useCallback, useEffect, useState } from 'react'
import {
  Building2,
  Check,
  CircleCheck,
  GitCompareArrows,
  Info,
  RotateCcw,
  Search,
  SearchX,
  ShieldAlert,
  X,
} from 'lucide-react'

import {
  Alert,
  Badge,
  Button,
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
import { cx } from '../lib/cx.js'
import { formatNumber } from '../lib/format.js'
import { usePageState } from '../lib/pageState.js'
import { useToast } from '../lib/toast.js'
import {
  getSupplierCandidates,
  getSupplierCollisions,
  getSupplierMatchingCategories,
  getSupplierMatchingSummary,
  REVIEWS_CHANGED_EVENT,
  saveSupplierReview,
} from '../services/api.js'

const PAGE_SIZE = 10

const CATEGORY_TONE = {
  'Near-Exact Match': 'green',
  'Strong Fuzzy Match': 'blue',
  'Moderate Fuzzy Match': 'amber',
  'Weak Match': 'neutral',
}

const STATUS_OPTIONS = [
  { value: 'pending', label: 'Waiting for review' },
  { value: 'reviewed', label: 'Reviewed' },
  { value: 'same', label: 'Confirmed: same company' },
  { value: 'different', label: 'Rejected: different companies' },
  { value: 'all', label: 'All pairs' },
]

const EMPTY_TEXT = {
  pending: 'Nothing left to review here. Try another tab or loosen the filters.',
  reviewed: "You haven't reviewed any pairs that match these filters yet.",
  same: 'No pairs confirmed as the same company yet.',
  different: 'No pairs marked as different companies yet.',
  all: 'Try a different search term or loosen the filters.',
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

function pairId(row) {
  return [row.uei_1, row.uei_2].sort().join('|')
}

// Same / Different buttons for a pending pair, or the saved decision with an undo button.
function DecisionCell({ row, saving, onDecide }) {
  const label = `${row.supplier_name_1} and ${row.supplier_name_2}`

  if (row.decision === 'same' || row.decision === 'different') {
    return (
      <div className="decision-cell">
        {row.decision === 'same' ? (
          <Badge tone="green" icon={Check}>
            Same company
          </Badge>
        ) : (
          <Badge tone="red" icon={X}>
            Different
          </Badge>
        )}
        <Button
          size="sm"
          variant="ghost"
          icon={RotateCcw}
          loading={saving}
          onClick={() => onDecide(row, 'pending')}
          aria-label={`Undo the decision for ${label}`}
          title="Undo"
        />
      </div>
    )
  }

  return (
    <div className="decision-cell">
      <Button
        size="sm"
        variant="secondary"
        className="decision-same"
        icon={Check}
        disabled={saving}
        onClick={() => onDecide(row, 'same')}
        aria-label={`${label} are the same company`}
      >
        Same
      </Button>
      <Button
        size="sm"
        variant="secondary"
        className="decision-different"
        icon={X}
        disabled={saving}
        onClick={() => onDecide(row, 'different')}
        aria-label={`${label} are different companies`}
      >
        Different
      </Button>
    </div>
  )
}

export default function SupplierMatching() {
  const notify = useToast()

  const [summary, setSummary] = useState(null)
  const [categories, setCategories] = useState([])
  const [loadingSummary, setLoadingSummary] = useState(true)
  const [error, setError] = useState('')

  // Filters are kept while you visit other pages.
  const [tab, setTab] = usePageState('supplierMatching.tab', 'candidates')
  const [search, setSearch] = usePageState('supplierMatching.search', '')
  const [category, setCategory] = usePageState('supplierMatching.category', '')
  const [minScore, setMinScore] = usePageState('supplierMatching.minScore', '0')
  const [status, setStatus] = usePageState('supplierMatching.status', 'pending')
  const [page, setPage] = usePageState('supplierMatching.page', 0)

  const [reloadCount, setReloadCount] = useState(0)
  const [saving, setSaving] = useState({})

  const debouncedSearch = useDebounced(search.trim())

  // ----- Summary and categories -----

  const fetchSummary = useCallback(
    () =>
      Promise.all([getSupplierMatchingSummary(), getSupplierMatchingCategories()])
        .then(([s, c]) => {
          setSummary(s)
          setCategories(c.categories || [])
        })
        .catch((err) => setError(err.message || 'Unable to load supplier matching data.'))
        .finally(() => setLoadingSummary(false)),
    [],
  )

  useEffect(() => {
    fetchSummary()
  }, [fetchSummary])

  // ----- Table -----
  // The table is "loading" whenever its last result was fetched for different filters.

  const tableKey = JSON.stringify({ tab, search: debouncedSearch, category, minScore, status, page, reloadCount })
  const [table, setTable] = useState({ key: null, records: [], total: 0, error: '' })
  const loadingTable = table.key !== tableKey

  useEffect(() => {
    let active = true
    const q = JSON.parse(tableKey)
    const params = { search: q.search, status: q.status, limit: PAGE_SIZE, offset: q.page * PAGE_SIZE }
    const request =
      q.tab === 'collisions'
        ? getSupplierCollisions(params)
        : getSupplierCandidates({ ...params, match_category: q.category || 'All Categories', min_score: q.minScore })

    request
      .then((data) => {
        if (!active) return
        const records = data.collisions || data.candidates || []
        const total = Number(data.total || 0)
        // After the last pair on a page is reviewed, step back to the last page that still has pairs.
        if (records.length === 0 && q.page > 0 && total > 0) {
          setPage(Math.max(0, Math.ceil(total / PAGE_SIZE) - 1))
        }
        setTable({ key: tableKey, records, total, error: '' })
      })
      .catch((err) => {
        if (active) setTable({ key: tableKey, records: [], total: 0, error: err.message || 'Unable to load supplier records.' })
      })

    return () => {
      active = false
    }
  }, [tableKey, setPage])

  function refresh() {
    setLoadingSummary(true)
    setError('')
    fetchSummary()
    setReloadCount((n) => n + 1)
  }

  // ----- Filters -----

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

  // ----- Review decisions -----

  async function decide(row, decision) {
    const id = pairId(row)
    setSaving((current) => ({ ...current, [id]: true }))
    try {
      await saveSupplierReview({
        pairType: tab === 'collisions' ? 'collision' : 'candidate',
        uei1: row.uei_1,
        uei2: row.uei_2,
        decision,
      })
      const messages = {
        same: `Marked ${row.supplier_name_1} and ${row.supplier_name_2} as the same company.`,
        different: `Marked ${row.supplier_name_1} and ${row.supplier_name_2} as different companies.`,
        pending: 'Decision undone. The pair is back in the review queue.',
      }
      notify(messages[decision], decision === 'pending' ? 'info' : 'success')
      fetchSummary()
      setReloadCount((n) => n + 1)
      window.dispatchEvent(new Event(REVIEWS_CHANGED_EVENT))
    } catch (err) {
      notify(err.message || 'Unable to save the decision.', 'error')
    } finally {
      setSaving((current) => {
        const next = { ...current }
        delete next[id]
        return next
      })
    }
  }

  const m = summary?.metrics || {}
  const pending = Number(m.pending_collision_reviews || 0) + Number(m.pending_fuzzy_reviews || 0)
  const totalItems = Number(m.total_review_items || 0)
  const reviewed = Number(m.confirmed_matches || 0) + Number(m.rejected_matches || 0)
  const records = loadingTable ? [] : table.records
  const shownError = error || table.error

  return (
    <>
      <PageHeader
        title="Supplier Matching"
        subtitle="Spot suppliers that may be the same company under different names or IDs. Nothing is merged automatically. You decide on every pair."
        actions={<RefreshButton loading={loadingSummary || loadingTable} onClick={refresh} />}
      />

      {shownError && (
        <Alert
          onRetry={refresh}
          onClose={() => {
            setError('')
            setTable((t) => ({ ...t, error: '' }))
          }}
        >
          {shownError}
        </Alert>
      )}

      <div className="stat-grid">
        <StatTile tone="lavender" icon={GitCompareArrows} label="Fuzzy candidates" value={formatNumber(m.total_fuzzy_candidates)} hint="Similar-looking names" loading={loadingSummary && !summary} />
        <StatTile tone="sky" icon={Building2} label="Name collisions" value={formatNumber(m.total_collision_pairs)} hint="Same name, different UEI" loading={loadingSummary && !summary} />
        <StatTile
          tone="mint"
          icon={CircleCheck}
          label="Reviewed"
          value={formatNumber(reviewed)}
          hint={`${formatNumber(m.confirmed_matches || 0)} same · ${formatNumber(m.rejected_matches || 0)} different`}
          loading={loadingSummary && !summary}
        />
        <StatTile tone="peach" icon={ShieldAlert} label="Waiting" value={formatNumber(pending)} hint="Pairs without a decision" loading={loadingSummary && !summary} />
      </div>

      <Card style={{ marginBottom: 16 }}>
        <CardHeader
          title="Review progress"
          subtitle={summary ? `${formatNumber(reviewed)} of ${formatNumber(totalItems)} pairs reviewed` : 'Loading…'}
        />
        <ProgressBar value={totalItems ? (reviewed / totalItems) * 100 : 0} tone="green" />
      </Card>

      <Card style={{ marginBottom: 16 }}>
        <CardHeader title="Match strength" subtitle="Fuzzy candidates grouped by how similar the names are. Click to filter." />
        <div className="dataset-option-grid">
          {loadingSummary && !summary
            ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} style={{ height: 58, borderRadius: 14 }} />)
            : categories.map((c) => (
                <button
                  key={c.match_category}
                  className={cx('dataset-option', category === c.match_category && tab === 'candidates' && 'active')}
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
          subtitle={
            tab === 'candidates'
              ? 'Pairs of supplier names scored for similarity. Decide whether each pair is the same company.'
              : 'Suppliers that share a normalised name but have different UEIs'
          }
          actions={
            <Segmented
              label="Record type"
              value={tab}
              onChange={changeTab}
              options={[
                { value: 'candidates', label: 'Fuzzy candidates', count: summary ? formatNumber(m.pending_fuzzy_reviews) : undefined },
                { value: 'collisions', label: 'Name collisions', count: summary ? formatNumber(m.pending_collision_reviews) : undefined },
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
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(0)
              }}
              placeholder="Search supplier name or UEI…"
              aria-label="Search suppliers"
            />
          </div>
          <select
            className="select"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value)
              setPage(0)
            }}
            aria-label="Review status"
          >
            {STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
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
                    <th>Decision</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((r) => {
                    const score = Number(r.final_score)
                    return (
                      <tr key={pairId(r)}>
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
                          <DecisionCell row={r} saving={!!saving[pairId(r)]} onDecide={decide} />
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
                    <th>Decision</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((r) => (
                    <tr key={pairId(r)}>
                      <td className="strong">{r.normalized_name}</td>
                      <td>{r.supplier_name_1}</td>
                      <td>{r.supplier_name_2}</td>
                      <td className="mono">{r.uei_1}</td>
                      <td className="mono">{r.uei_2}</td>
                      <td>
                        <DecisionCell row={r} saving={!!saving[pairId(r)]} onDecide={decide} />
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
          {!loadingTable && records.length === 0 && !table.error && (
            <EmptyState compact icon={status === 'pending' && !debouncedSearch ? CircleCheck : SearchX} title={status === 'pending' && !debouncedSearch ? 'All caught up' : 'No matching pairs'}>
              {EMPTY_TEXT[status] || EMPTY_TEXT.all}
            </EmptyState>
          )}
        </div>

        <Pagination page={page} pageSize={PAGE_SIZE} total={table.total} onPageChange={setPage} disabled={loadingTable} />
      </Card>

      <div className="inline-note" style={{ marginTop: 16 }}>
        <Info size={16} />
        A high similarity score means two names look alike. It does not prove they're the same legal entity. Check the UEIs and the company details before
        marking a pair as the same company. Decisions are saved on the server and can be undone at any time.
      </div>
    </>
  )
}
