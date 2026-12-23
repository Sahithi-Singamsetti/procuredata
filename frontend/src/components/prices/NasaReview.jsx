// NASA contracts worth reviewing: money spent where suppliers did not really compete.
// Uses Module 5's categories and Module 4's clean supplier names.
import { useEffect, useState } from 'react'
import { Download, ExternalLink, Landmark, SearchX, UserRound, UserX, ZoomIn } from 'lucide-react'

import { Alert, Badge, Button, Card, CardHeader, EmptyState, Pagination, Segmented, Skeleton, StatTile } from '../ui.jsx'
import { downloadBlob } from '../../lib/download.js'
import { formatCompactCurrency, formatCurrency, formatDate, formatNumber, formatPercent } from '../../lib/format.js'
import { usePageState } from '../../lib/pageState.js'
import { formatSupplierName } from '../../lib/supplierName.js'
import { useChartTheme } from '../../lib/theme.js'
import { useToast } from '../../lib/toast.js'
import { downloadNasaContracts, getNasaContracts, getNasaSummary } from '../../services/api.js'

const PAGE_SIZE = 10
const NO_FILTERS = { category: '', how_bought: '', search: '' }
const BADGE_TONES = { 'Not competed': 'lavender', 'One offer': 'amber', 'Special reason': 'blue', Competed: 'green' }

/* Horizontal bars; each one opens its contracts. */
function WhereToLook({ summary, onOpen }) {
  const { compare } = useChartTheme()
  const [by, setBy] = usePageState('nasaReview.by', 'category')
  const rows = summary[by === 'category' ? 'categories' : 'suppliers'].slice(0, 8)
  const max = Math.max(...rows.map((r) => r.to_review), 1)

  return (
    <Card>
      <CardHeader
        title="Where to look first"
        tip="Money spent on contracts that were not competed or got only one offer. Click a bar to see its contracts."
        actions={
          <Segmented
            label="Group by"
            value={by}
            onChange={setBy}
            options={[
              { value: 'category', label: 'By category' },
              { value: 'supplier', label: 'By supplier' },
            ]}
          />
        }
      />
      <div className="look-list">
        {rows.map((r) => (
          <button
            type="button"
            className="look-row"
            key={r[by]}
            onClick={() => onOpen(by === 'category' ? { category: r.category } : { search: formatSupplierName(r.supplier) })}
            title={`Not competed ${formatCurrency(r['Not competed'])} · One offer ${formatCurrency(r['One offer'])}`}
          >
            <span className="look-name">{by === 'supplier' ? formatSupplierName(r.supplier) : r.category}</span>
            <span className="look-track">
              <i style={{ width: `${(r['Not competed'] / max) * 100}%`, background: compare[0] }} />
              <i style={{ width: `${(r['One offer'] / max) * 100}%`, background: compare[1] }} />
            </span>
            <strong>{formatCompactCurrency(r.to_review, 1)}</strong>
            <small>{formatPercent((r.to_review / r.total) * 100, 0)} of its spend</small>
          </button>
        ))}
      </div>
      <div className="map-legend">
        <span>
          <i style={{ background: compare[0] }} />
          Not competed
        </span>
        <span>
          <i style={{ background: compare[1] }} />
          Only one offer
        </span>
      </div>
    </Card>
  )
}

function Contracts({ categories, filters, onFilters }) {
  const notify = useToast()
  const [text, setText] = useState(filters.search)
  const [page, setPage] = useState(0)
  const [state, setState] = useState({ query: null, data: null, error: '' })
  const [attempt, setAttempt] = useState(0)
  const [saving, setSaving] = useState(false)
  const query = JSON.stringify({ ...filters, limit: PAGE_SIZE, offset: page * PAGE_SIZE })

  // Wait for a pause in typing before asking the API.
  useEffect(() => {
    if (text.trim() === filters.search) return undefined
    const timer = setTimeout(() => {
      onFilters({ ...filters, search: text.trim() })
      setPage(0)
    }, 300)
    return () => clearTimeout(timer)
  }, [text, filters, onFilters])

  useEffect(() => {
    let active = true
    getNasaContracts(JSON.parse(query))
      .then((data) => active && setState({ query, data, error: '' }))
      .catch((err) => active && setState({ query, data: null, error: err.message || 'Unable to load the contracts.' }))
    return () => {
      active = false
    }
  }, [query, attempt])

  function change(next) {
    onFilters({ ...filters, ...next })
    setPage(0)
  }

  async function download() {
    setSaving(true)
    try {
      downloadBlob(await downloadNasaContracts(), 'nasa_contracts_to_review.csv')
      notify('Full review list downloaded', 'success')
    } catch (err) {
      notify(err.message || 'Download failed.', 'error')
    } finally {
      setSaving(false)
    }
  }

  const { data, error } = state

  return (
    <Card className="card-flush">
      <CardHeader
        title="Contracts to review"
        subtitle={data && `${formatNumber(data.total)} contracts · ${formatCompactCurrency(data.spend, 2)}`}
        tip="Most money first. The reason is the one NASA recorded. Being on this list doesn't mean NASA paid too much."
        actions={
          <>
            <input
              className="input"
              type="search"
              style={{ width: 200 }}
              placeholder="Supplier, contract or text"
              aria-label="Search contracts"
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
            <select className="select" style={{ width: 190 }} aria-label="Category" value={filters.category} onChange={(event) => change({ category: event.target.value })}>
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <select className="select" style={{ width: 150 }} aria-label="Why it is listed" value={filters.how_bought} onChange={(event) => change({ how_bought: event.target.value })}>
              <option value="">Any reason</option>
              <option>Not competed</option>
              <option>One offer</option>
            </select>
            <Button variant="secondary" icon={Download} onClick={download} loading={saving}>
              Download all
            </Button>
          </>
        }
      />
      {error ? (
        <div style={{ padding: '0 20px 20px' }}>
          <Alert onRetry={() => setAttempt((n) => n + 1)}>{error}</Alert>
        </div>
      ) : !data ? (
        <Skeleton style={{ height: 320, margin: '0 20px 20px' }} />
      ) : data.total === 0 ? (
        <EmptyState
          compact
          icon={SearchX}
          title="No contracts match"
          action={
            <Button
              onClick={() => {
                setText('')
                change(NO_FILTERS)
              }}
            >
              Clear filters
            </Button>
          }
        />
      ) : (
        <>
          <div className="table-wrap table-wrap-fit" style={{ '--fit-offset': '570px' }}>
            <table className="table">
              <thead>
                <tr>
                  <th style={{ width: 44 }}>#</th>
                  <th style={{ minWidth: 280 }}>Contract</th>
                  <th style={{ minWidth: 180 }}>Why it’s here</th>
                  <th title="Current end date: the next chance to ask for better offers">Ends</th>
                  <th className="num" title="Net amount committed in FY2025">
                    Spent
                  </th>
                  <th style={{ width: 44 }} aria-label="Source" />
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r) => (
                  <tr key={r.source_url}>
                    <td className="mono muted">{r.rank}</td>
                    <td>
                      <div className="cell-stack">
                        <strong>{formatSupplierName(r.supplier)}</strong>
                        <small className="clip-1" title={r.description || undefined}>
                          {r.category} · {r.description || r.contract}
                        </small>
                      </div>
                    </td>
                    <td>
                      <div className="cell-stack">
                        <span>
                          <Badge tone={BADGE_TONES[r.how_bought]}>{r.how_bought}</Badge>
                        </span>
                        {r.how_bought === 'Not competed' && <small>{r.reason}</small>}
                      </div>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>{formatDate(r.end_date)}</td>
                    <td className="num strong" title={formatCurrency(r.spend)}>
                      {formatCompactCurrency(r.spend, 1)}
                    </td>
                    <td>
                      <a className="source-link" href={r.source_url} target="_blank" rel="noreferrer" aria-label={`Check contract ${r.contract} on USAspending.gov`} title="Check it on USAspending.gov">
                        <ExternalLink size={15} />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPageChange={setPage} disabled={state.query !== query} />
        </>
      )}
    </Card>
  )
}

function HowBought({ summary }) {
  return (
    <Card className="card-flush">
      <CardHeader
        title="How NASA bought everything"
        tip="Every contract gets one label. Special reasons, such as a law, a utility or a NASA-sponsored research centre, are kept off the review list because a buyer can't simply change them."
      />
      <div className="table-wrap table-wrap-fit" style={{ '--fit-offset': '480px' }}>
        <table className="table">
          <thead>
            <tr>
              <th style={{ width: 170 }}>Label</th>
              <th>Reason</th>
              <th>To review</th>
              <th className="num">Contracts</th>
              <th className="num">Spent</th>
              <th className="num">Share</th>
            </tr>
          </thead>
          <tbody>
            {summary.reasons.map((r) => (
              <tr key={`${r.how_bought}-${r.reason}`}>
                <td>
                  <Badge tone={BADGE_TONES[r.how_bought]}>{r.how_bought}</Badge>
                </td>
                <td>{r.reason}</td>
                <td>{r.to_review ? <strong>Yes</strong> : <span className="muted">No</span>}</td>
                <td className="num">{formatNumber(r.contracts)}</td>
                <td className="num strong">{formatCompactCurrency(r.spend, 1)}</td>
                <td className="num">{formatPercent((r.spend / summary.totals.spend) * 100, 1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

export default function NasaReview() {
  const [state, setState] = useState({ summary: null, error: '' })
  const [reload, setReload] = useState(0)
  const [section, setSection] = usePageState('nasaReview.section', 'where')
  const [filters, setFilters] = usePageState('nasaReview.filters', NO_FILTERS)

  useEffect(() => {
    let active = true
    getNasaSummary()
      .then((summary) => active && setState({ summary, error: '' }))
      .catch((err) => active && setState({ summary: null, error: err.message || 'Unable to load the NASA contracts.' }))
    return () => {
      active = false
    }
  }, [reload])

  if (state.error) return <Alert onRetry={() => setReload((n) => n + 1)}>{state.error}</Alert>

  const { summary } = state
  const loading = !summary
  const totals = summary?.totals
  const group = (name) => summary?.groups[name] || { spend: 0, contracts: 0 }
  const contractsHint = (name) => summary && `${formatNumber(group(name).contracts)} contracts`

  return (
    <>
      <div className="stat-grid">
        <StatTile
          tone="mint"
          icon={ZoomIn}
          label="Worth reviewing"
          value={formatCompactCurrency(totals?.to_review, 2)}
          hint={totals && `${formatPercent((totals.to_review / totals.spend) * 100, 0)} of ${formatCompactCurrency(totals.spend, 1)} spent`}
          tip="Not competed + only one offer. These are places to ask for a better deal, not proven savings. Contracts whose FY2025 total is zero or negative are left out, so the spend is a little higher than on the Dashboard."
          loading={loading}
        />
        <StatTile tone="lavender" icon={UserX} label="Not competed" value={formatCompactCurrency(group('Not competed').spend, 2)} hint={contractsHint('Not competed')} tip="NASA chose one supplier without asking others" loading={loading} />
        <StatTile tone="peach" icon={UserRound} label="Only one offer" value={formatCompactCurrency(group('One offer').spend, 2)} hint={contractsHint('One offer')} tip="Open to competition, but only one supplier made an offer" loading={loading} />
        <StatTile tone="sky" icon={Landmark} label="Set apart" value={formatCompactCurrency(group('Special reason').spend, 2)} hint={contractsHint('Special reason')} tip="Not competed for a reason a buyer can't simply change, such as a law, a utility or a NASA-sponsored research centre" loading={loading} />
      </div>

      <div className="section-tabs">
        <Segmented
          label="NASA sections"
          value={section}
          onChange={setSection}
          options={[
            { value: 'where', label: 'Where to look' },
            { value: 'contracts', label: 'Contracts' },
            { value: 'how', label: 'How it was bought' },
          ]}
        />
      </div>

      {loading ? (
        <Card>
          <Skeleton style={{ height: 320 }} />
        </Card>
      ) : section === 'contracts' ? (
        <Contracts categories={summary.categories.map((c) => c.category)} filters={filters} onFilters={setFilters} />
      ) : section === 'how' ? (
        <HowBought summary={summary} />
      ) : (
        <WhereToLook
          summary={summary}
          onOpen={(chosen) => {
            setFilters({ ...NO_FILTERS, ...chosen })
            setSection('contracts')
          }}
        />
      )}
    </>
  )
}
