import { useCallback, useEffect, useState } from 'react'
import {
  ArrowLeftRight,
  ArrowRight,
  Building2,
  Check,
  CircleCheck,
  Clock3,
  GitCompareArrows,
  History,
  Info,
  ListChecks,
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
import MatchingResults from '../components/supplier/MatchingResults.jsx'
import { cx } from '../lib/cx.js'
import { formatSupplierName } from '../lib/supplierName.js'
import { formatDateTime, formatNumber, formatRelativeTime } from '../lib/format.js'
import { usePageState } from '../lib/pageState.js'
import { useToast } from '../lib/toast.js'
import {
  getSupplierCandidates,
  getSupplierCollisions,
  getSupplierDecisions,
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
      <strong>{formatSupplierName(name)}</strong>
      <small>{suffix ? `Suffix: ${formatSupplierName(suffix)}` : 'No legal suffix'}</small>
    </div>
  )
}

function pairId(row) {
  return [row.uei_1, row.uei_2].sort().join('|')
}

// Same / Different buttons for a pending pair, or the saved decision with an undo button.
function DecisionCell({ row, saving, onDecide }) {
  const label = `${formatSupplierName(row.supplier_name_1)} and ${formatSupplierName(row.supplier_name_2)}`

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

const DECISION_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'same', label: 'Same company' },
  { value: 'different', label: 'Different' },
]

// Everything you have decided, newest first, with a way to change or undo each decision.
function DecisionsPanel({ reloadCount, saving, onDecide, onStartReviewing }) {
  const [filter, setFilter] = usePageState('supplierMatching.decisionFilter', 'all')
  const [search, setSearch] = usePageState('supplierMatching.decisionSearch', '')
  const [page, setPage] = usePageState('supplierMatching.decisionPage', 0)
  const debouncedSearch = useDebounced(search.trim())

  const listKey = JSON.stringify({ filter, search: debouncedSearch, page, reloadCount })
  const [list, setList] = useState({ key: null, items: [], total: 0, counts: null, error: '' })
  const loading = list.key !== listKey

  useEffect(() => {
    let active = true
    const q = JSON.parse(listKey)
    getSupplierDecisions({ decision: q.filter, search: q.search, limit: PAGE_SIZE, offset: q.page * PAGE_SIZE })
      .then((data) => {
        if (!active) return
        const items = data.decisions || []
        const total = Number(data.total || 0)
        // After undoing the last decision on a page, step back to the last page that still has some.
        if (items.length === 0 && q.page > 0 && total > 0) setPage(Math.max(0, Math.ceil(total / PAGE_SIZE) - 1))
        setList({ key: listKey, items, total, counts: data.counts || null, error: '' })
      })
      .catch((err) => {
        if (active) setList((current) => ({ ...current, key: listKey, items: [], total: 0, error: err.message || 'Unable to load your decisions.' }))
      })
    return () => {
      active = false
    }
  }, [listKey, setPage])

  const counts = list.counts
  const items = loading ? [] : list.items
  const nothingYet = !loading && counts && counts.all === 0

  return (
    <>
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
            placeholder="Search your decisions by supplier or UEI…"
            aria-label="Search your decisions"
          />
        </div>
        <Segmented
          label="Show decisions"
          value={filter}
          onChange={(next) => {
            setFilter(next)
            setPage(0)
          }}
          options={DECISION_FILTERS.map((f) => ({ ...f, count: counts ? formatNumber(counts[f.value]) : undefined }))}
        />
      </div>

      {list.error && (
        <div style={{ padding: '0 22px 16px' }}>
          <Alert onClose={() => setList((current) => ({ ...current, error: '' }))}>{list.error}</Alert>
        </div>
      )}

      <div className="table-wrap table-wrap-fit" style={{ '--fit-offset': '330px' }}>
        <table className="table decisions-table">
          <thead>
            <tr>
              <th>Supplier pair</th>
              <th>UEIs</th>
              <th>Your decision</th>
              <th>Decided</th>
              <th className="num">Change it</th>
            </tr>
          </thead>
          <tbody>
            {loading
              ? Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={5}>
                      <Skeleton style={{ height: 22 }} />
                    </td>
                  </tr>
                ))
              : items.map((d) => {
                  const id = `${d.pair_type}:${pairId(d)}`
                  const busy = !!saving[id]
                  const other = d.decision === 'same' ? 'different' : 'same'
                  const score = Number(d.final_score)
                  const label = d.in_report ? `${formatSupplierName(d.supplier_name_1)} and ${formatSupplierName(d.supplier_name_2)}` : `${d.uei_1} and ${d.uei_2}`
                  return (
                    <tr key={id} className={cx(busy && 'row-busy')}>
                      <td>
                        {d.in_report ? (
                          <div className="pair-names">
                            <strong>{formatSupplierName(d.supplier_name_1)}</strong>
                            <span className="pair-link" aria-hidden="true">
                              <ArrowLeftRight size={12} />
                            </span>
                            <strong>{formatSupplierName(d.supplier_name_2)}</strong>
                          </div>
                        ) : (
                          <div className="pair-names">
                            <strong className="muted">Pair no longer in the latest report</strong>
                          </div>
                        )}
                        <div className="pair-meta">
                          <Badge tone={d.pair_type === 'candidate' ? 'blue' : 'neutral'}>
                            {d.pair_type === 'candidate' ? 'Fuzzy candidate' : 'Name collision'}
                          </Badge>
                          {d.pair_type === 'candidate' && Number.isFinite(score) && <span>Similarity {score.toFixed(0)}</span>}
                          {d.match_category && <span>{d.match_category}</span>}
                        </div>
                      </td>
                      <td className="mono">
                        {d.uei_1}
                        <br />
                        {d.uei_2}
                      </td>
                      <td>
                        {d.decision === 'same' ? (
                          <Badge tone="green" icon={Check}>
                            Same company
                          </Badge>
                        ) : (
                          <Badge tone="red" icon={X}>
                            Different
                          </Badge>
                        )}
                      </td>
                      <td className="nowrap" title={formatDateTime(d.decided_at)}>
                        <span className="decided-at">
                          <Clock3 size={13} />
                          {formatRelativeTime(d.decided_at) || '—'}
                        </span>
                      </td>
                      <td className="num">
                        <div className="decision-cell decision-cell-end">
                          {d.in_report && (
                            <Button
                              size="sm"
                              variant="secondary"
                              className={other === 'same' ? 'decision-same' : 'decision-different'}
                              icon={other === 'same' ? Check : X}
                              disabled={busy}
                              onClick={() => onDecide(d, other, d.pair_type)}
                              aria-label={`Change ${label} to ${other === 'same' ? 'same company' : 'different companies'}`}
                            >
                              {other === 'same' ? 'Same' : 'Different'}
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={RotateCcw}
                            loading={busy}
                            onClick={() => onDecide(d, 'pending', d.pair_type)}
                            aria-label={`Undo the decision for ${label} and send it back to review`}
                          >
                            Undo
                          </Button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
          </tbody>
        </table>
        {!loading && items.length === 0 && !list.error && (
          nothingYet ? (
            <EmptyState compact icon={History} title="No decisions yet">
              Pairs you mark as Same or Different show up here, newest first, so you can change or undo them later.
              <div style={{ marginTop: 12 }}>
                <Button variant="accent" icon={ArrowRight} onClick={onStartReviewing}>
                  Start reviewing
                </Button>
              </div>
            </EmptyState>
          ) : (
            <EmptyState compact icon={SearchX} title="No matching decisions">
              Try a different search or show all decisions.
            </EmptyState>
          )
        )}
      </div>

      <Pagination page={page} pageSize={PAGE_SIZE} total={list.total} onPageChange={setPage} disabled={loading} />
    </>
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
  // "review" shows pairs still waiting for a decision; "decisions" shows the ones you decided.
  const [mode, setMode] = usePageState('supplierMatching.mode', 'review')
  // "work" is the review workspace; "results" shows accuracy and master names.
  const [view, setView] = usePageState('supplierMatching.view', 'work')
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

  const tableKey = JSON.stringify({ tab, search: debouncedSearch, category, minScore, page, reloadCount })
  const [table, setTable] = useState({ key: null, records: [], total: 0, error: '' })
  const loadingTable = table.key !== tableKey

  useEffect(() => {
    let active = true
    const q = JSON.parse(tableKey)
    const params = { search: q.search, status: 'pending', limit: PAGE_SIZE, offset: q.page * PAGE_SIZE }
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

  async function decide(row, decision, pairType = tab === 'collisions' ? 'collision' : 'candidate', { quiet = false } = {}) {
    const id = `${pairType}:${pairId(row)}`
    setSaving((current) => ({ ...current, [id]: true }))
    try {
      await saveSupplierReview({ pairType, uei1: row.uei_1, uei2: row.uei_2, decision })
      if (!quiet) {
        const names = row.supplier_name_1 && row.supplier_name_2 ? `${formatSupplierName(row.supplier_name_1)} and ${formatSupplierName(row.supplier_name_2)}` : 'This pair'
        const messages = {
          same: `${names} marked as the same company. It's saved under My decisions.`,
          different: `${names} marked as different companies. It's saved under My decisions.`,
          pending: 'Decision undone. The pair is back in the review queue.',
        }
        notify(
          messages[decision],
          decision === 'pending' ? 'info' : 'success',
          decision === 'pending'
            ? {}
            : { action: { label: 'Undo', onClick: () => decide(row, 'pending', pairType, { quiet: true }).then(() => notify('Decision undone.', 'info')) } },
        )
      }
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

  function changeMode(next) {
    setMode(next)
    window.requestAnimationFrame(() => document.getElementById('review-workspace')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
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
        actions={
          <>
            <Segmented
              label="Page view"
              value={view}
              onChange={setView}
              options={[
                { value: 'work', label: 'Review' },
                { value: 'results', label: 'Results' },
              ]}
            />
            {view === 'work' && <RefreshButton loading={loadingSummary || loadingTable} onClick={refresh} />}
          </>
        }
      />

      {view === 'results' ? (
        <MatchingResults />
      ) : (
        <>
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
            <StatTile tone="lavender" icon={GitCompareArrows} label="Fuzzy candidates" value={formatNumber(m.total_fuzzy_candidates)} tip="Similar-looking names" loading={loadingSummary && !summary} />
            <StatTile tone="sky" icon={Building2} label="Name collisions" value={formatNumber(m.total_collision_pairs)} tip="Same name, different UEI" loading={loadingSummary && !summary} />
            <StatTile
              tone="mint"
              icon={CircleCheck}
              label="Reviewed"
              value={formatNumber(reviewed)}
              tip={`${formatNumber(m.confirmed_matches || 0)} same · ${formatNumber(m.rejected_matches || 0)} different`}
              loading={loadingSummary && !summary}
            />
            <StatTile tone="peach" icon={ShieldAlert} label="Waiting" value={formatNumber(pending)} tip="Pairs without a decision" loading={loadingSummary && !summary} />
          </div>

          <div className="grid grid-review-top">
            <Card>
              <CardHeader
                title="Review progress"
                subtitle={summary ? `${formatNumber(reviewed)} of ${formatNumber(totalItems)} pairs reviewed` : 'Loading…'}
                actions={
                  reviewed > 0 && (
                    <Button size="sm" variant="ghost" icon={History} onClick={() => changeMode('decisions')}>
                      See my decisions
                    </Button>
                  )
                }
              />
              <ProgressBar value={totalItems ? (reviewed / totalItems) * 100 : 0} tone="green" />
            </Card>

            <Card>
              <CardHeader title="Match strength" tip="Fuzzy candidates grouped by how similar the names are. Near-Exact and Strong (90+) are likely the same company; Moderate (80–89) needs a careful look. Click to filter." />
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
                      </button>
                    ))}
              </div>
            </Card>
          </div>

          <Card className="card-flush" id="review-workspace">
            <CardHeader
              title="Review workspace"
              tip={
                mode === 'decisions'
                  ? 'Every pair you decided, newest first. Change a decision or undo it to send the pair back for review.'
                  : tab === 'candidates'
                    ? 'Pairs of supplier names scored for similarity. Decide whether each pair is the same company.'
                    : 'Suppliers that share a normalised name but have different UEIs'
              }
              actions={
                <Segmented
                  label="Workspace view"
                  value={mode}
                  onChange={changeMode}
                  options={[
                    { value: 'review', label: 'To review', count: summary ? formatNumber(pending) : undefined },
                    { value: 'decisions', label: 'My decisions', count: summary ? formatNumber(reviewed) : undefined },
                  ]}
                />
              }
            />

            {mode === 'decisions' ? (
              <DecisionsPanel reloadCount={reloadCount} saving={saving} onDecide={decide} onStartReviewing={() => changeMode('review')} />
            ) : (
              <>
                <div className="toolbar">
                  <Segmented
                    label="Record type"
                    value={tab}
                    onChange={changeTab}
                    options={[
                      { value: 'candidates', label: 'Fuzzy candidates', count: summary ? formatNumber(m.pending_fuzzy_reviews) : undefined },
                      { value: 'collisions', label: 'Name collisions', count: summary ? formatNumber(m.pending_collision_reviews) : undefined },
                    ]}
                  />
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

                <div className="table-wrap table-wrap-fit" style={{ '--fit-offset': '330px' }}>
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
                                  <DecisionCell row={r} saving={!!saving[`${tab === 'collisions' ? 'collision' : 'candidate'}:${pairId(r)}`]} onDecide={decide} />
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
                              <td className="strong">{formatSupplierName(r.normalized_name)}</td>
                              <td>{formatSupplierName(r.supplier_name_1)}</td>
                              <td>{formatSupplierName(r.supplier_name_2)}</td>
                              <td className="mono">{r.uei_1}</td>
                              <td className="mono">{r.uei_2}</td>
                              <td>
                                <DecisionCell row={r} saving={!!saving[`${tab === 'collisions' ? 'collision' : 'candidate'}:${pairId(r)}`]} onDecide={decide} />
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
                    debouncedSearch || category || minScore !== '0' ? (
                      <EmptyState compact icon={SearchX} title="No matching pairs">
                        Nothing waiting for review matches these filters. Try a different search or loosen the filters.
                      </EmptyState>
                    ) : (
                      <EmptyState compact icon={CircleCheck} title="All caught up">
                        Every pair here has a decision. You can find and change them under My decisions.
                        <div style={{ marginTop: 12 }}>
                          <Button icon={ListChecks} onClick={() => changeMode('decisions')}>
                            Open my decisions
                          </Button>
                        </div>
                      </EmptyState>
                    )
                  )}
                </div>

                <Pagination page={page} pageSize={PAGE_SIZE} total={table.total} onPageChange={setPage} disabled={loadingTable} />
              </>
            )}
          </Card>

          <div className="inline-note" style={{ marginTop: 16 }}>
            <Info size={16} />
            A high similarity score means two names look alike. It does not prove they're the same legal entity. Check the UEIs and the company details before
            marking a pair as the same company. Decisions are saved on the server. Find, change or undo any of them under My decisions.
          </div>
        </>
      )}
    </>
  )
}
