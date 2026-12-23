// Results of Module 4: how accurate the matcher is on the 200 hand-labelled pairs,
// how the cut-off trades precision against recall, the mistakes it makes,
// and the final table of original names -> one master name.
import { useEffect, useState } from 'react'
import { Building2, CircleAlert, CircleCheck, Crosshair, Search, Tags } from 'lucide-react'
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

import { Alert, Badge, Card, CardHeader, ChartTooltip, EmptyState, Pagination, Segmented, Skeleton, StatTile } from '../ui.jsx'
import { formatNumber, formatPercent } from '../../lib/format.js'
import { formatSupplierName } from '../../lib/supplierName.js'
import { usePageState } from '../../lib/pageState.js'
import { useChartTheme } from '../../lib/theme.js'
import { getSupplierEvaluation, getSupplierMasterNames } from '../../services/api.js'

const MASTER_PAGE_SIZE = 10
const pct = (value) => (value == null ? '—' : formatPercent(value * 100, value === 1 ? 0 : 1))

const MISTAKE_TONE = { 'False match': 'red', 'Missed match': 'amber' }
// How a spelling joined its company, strongest evidence first.
const LINKS = [
  { source: 'Exact name', label: 'Same cleaned name', tone: 'neutral' },
  { source: 'Score', label: 'Score 90+', tone: 'blue' },
  { source: 'Answer key', label: 'Labelled same', tone: 'lavender' },
]

// One line per spelling: "THE BOEING COMPANY · 9 UEIs", plus how it was linked.
function groupSpellings(records) {
  const byName = new Map()
  for (const r of records) {
    const entry = byName.get(r.original_name) || { name: r.original_name, ueis: 0, transactions: 0, sources: new Set() }
    entry.ueis += 1
    entry.transactions += Number(r.transaction_count || 0)
    r.linked_by.split(' + ').forEach((source) => entry.sources.add(source))
    byName.set(r.original_name, entry)
  }
  return [...byName.values()].map((entry) => ({
    ...entry,
    link: LINKS.find((l) => [...entry.sources].some((source) => source.startsWith(l.source))),
  }))
}

function CutoffChart({ data, chosen, original }) {
  const chart = useChartTheme()
  const [precisionColor, recallColor] = chart.compare
  // The curve is flat below the original cut-off, so start a little before it.
  const shown = data.filter((d) => d.cutoff >= original - 10)

  return (
    <div className="chart-box">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={shown} margin={{ top: 18, right: 16, left: -8, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={chart.grid} />
          <XAxis dataKey="cutoff" type="number" domain={['dataMin', 'dataMax']} tickCount={7} tickLine={false} axisLine={false} tick={{ fill: chart.axis, fontSize: 11.5 }} />
          <YAxis
            domain={[0.8, 1]}
            ticks={[0.8, 0.85, 0.9, 0.95, 1]}
            tickLine={false}
            axisLine={false}
            width={48}
            tick={{ fill: chart.axis, fontSize: 11.5 }}
            tickFormatter={(v) => `${Math.round(v * 100)}%`}
          />
          <Tooltip
            cursor={{ stroke: chart.axis, strokeDasharray: '3 3' }}
            content={<ChartTooltip formatter={pct} labelFormatter={(v) => `Cut-off ${v}`} />}
          />
          <Legend verticalAlign="top" align="right" height={28} iconType="plainline" wrapperStyle={{ fontSize: 12.5 }} />
          <ReferenceLine x={original} stroke={chart.axis} strokeDasharray="4 4" label={{ value: `Before (${original})`, position: 'insideBottomRight', fill: chart.axis, fontSize: 11.5 }} />
          <ReferenceLine x={chosen} stroke={chart.highlight} strokeWidth={1.5} label={{ value: `Chosen (${chosen})`, position: 'insideBottomLeft', fill: chart.highlight, fontSize: 11.5 }} />
          <Line type="stepAfter" dataKey="precision" name="Precision" stroke={precisionColor} strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
          <Line type="stepAfter" dataKey="recall" name="Recall" stroke={recallColor} strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

function CompareRow({ label, stats }) {
  return (
    <div className="compare-item">
      <span>{label}</span>
      <strong>
        {pct(stats.precision)} precision · {pct(stats.recall)} recall
      </strong>
      <small>
        {stats.false_positives} wrong merges · {stats.false_negatives} missed
      </small>
    </div>
  )
}

function MistakesTable({ mistakes }) {
  if (!mistakes.length) {
    return <EmptyState compact icon={CircleCheck} title="No mistakes at this cut-off" />
  }

  return (
    <div className="table-wrap table-wrap-fit" style={{ '--fit-offset': '520px' }}>
      <table className="table">
        <thead>
          <tr>
            <th>Supplier pair</th>
            <th style={{ width: 80 }}>Score</th>
            <th style={{ width: 130 }}>Mistake</th>
            <th>Why it happened</th>
          </tr>
        </thead>
        <tbody>
          {mistakes.map((m) => (
            <tr key={`${m.cutoff}-${m.pair_id}`}>
              <td>
                <div className="cell-stack" title={m.reviewer_notes}>
                  <strong>{formatSupplierName(m.supplier_name_1)}</strong>
                  <small>vs</small>
                  <strong>{formatSupplierName(m.supplier_name_2)}</strong>
                </div>
              </td>
              <td className="mono">{m.final_score == null ? 'Skipped' : Number(m.final_score).toFixed(1)}</td>
              <td>
                <Badge tone={MISTAKE_TONE[m.mistake] || 'neutral'}>{m.mistake}</Badge>
              </td>
              <td className="cell-wrap">{m.why}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function MasterNames() {
  const [search, setSearch] = usePageState('supplierMatching.masterSearch', '')
  const [page, setPage] = usePageState('supplierMatching.masterPage', 0)
  const [debounced, setDebounced] = useState(search)
  const key = JSON.stringify({ search: debounced.trim(), page })
  const [state, setState] = useState({ key: null, data: null, error: '' })
  const loading = state.key !== key

  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(search), 300)
    return () => window.clearTimeout(id)
  }, [search])

  useEffect(() => {
    let active = true
    const q = JSON.parse(key)
    getSupplierMasterNames({ search: q.search, merged_only: 'true', limit: MASTER_PAGE_SIZE, offset: q.page * MASTER_PAGE_SIZE })
      .then((data) => active && setState({ key, data, error: '' }))
      .catch((err) => active && setState({ key, data: null, error: err.message || 'Unable to load master names.' }))
    return () => {
      active = false
    }
  }, [key])

  const data = state.data
  const totals = data?.totals

  return (
    <Card className="card-flush">
      <CardHeader
        title="Master names"
        subtitle={totals ? `${formatNumber(totals.merged_records)} records merged into ${formatNumber(totals.merged_companies)} companies` : undefined}
        tip="Each company's records get one master name: its core name, preferring the spelling with the most transactions. Records are linked by the same cleaned name, a score of 90+, or a labelled SAME pair."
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
            placeholder="Search a company, original name or UEI…"
            aria-label="Search master names"
          />
        </div>
      </div>

      {state.error && !loading ? (
        <div style={{ padding: '0 20px 20px' }}>
          <Alert onRetry={() => setState({ key: null, data: null, error: '' })}>{state.error}</Alert>
        </div>
      ) : loading && !data ? (
        <div style={{ padding: '0 20px 20px', display: 'grid', gap: 10 }}>
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} style={{ height: 52 }} />
          ))}
        </div>
      ) : data.companies.length === 0 ? (
        <EmptyState compact icon={Building2} title="No merged companies match your search" />
      ) : (
        <div className="table-wrap table-wrap-fit" style={{ opacity: loading ? 0.6 : 1, '--fit-offset': '655px' }}>
          <table className="table">
            <thead>
              <tr>
                <th>Master name</th>
                <th>Original names</th>
                <th style={{ width: 110 }}>Transactions</th>
              </tr>
            </thead>
            <tbody>
              {data.companies.map((c) => (
                <tr key={c.master_id}>
                  <td>
                    <div className="cell-stack">
                      <strong>{formatSupplierName(c.master_name)}</strong>
                      <small>
                        {c.master_id} · {c.group_size} records
                      </small>
                    </div>
                  </td>
                  <td>
                    <ul className="name-list">
                      {groupSpellings(c.records).map((n) => (
                        <li key={n.name} title={`${formatNumber(n.transactions)} transactions`}>
                          <span>
                            {formatSupplierName(n.name)}
                            {n.ueis > 1 && <small> · {n.ueis} UEIs</small>}
                          </span>
                          {n.name !== c.master_name && n.link && <Badge tone={n.link.tone}>{n.link.label}</Badge>}
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td className="mono">{formatNumber(c.group_transactions)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && data.total > 0 && (
        <Pagination page={page} pageSize={MASTER_PAGE_SIZE} total={data.total} onPageChange={setPage} disabled={loading} />
      )}
    </Card>
  )
}

export default function MatchingResults() {
  const [state, setState] = useState({ loading: true, data: null, error: '' })
  const [mistakeView, setMistakeView] = usePageState('supplierMatching.mistakeView', 'chosen')
  const [section, setSection] = usePageState('supplierMatching.resultsSection', 'cutoff')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    getSupplierEvaluation()
      .then((data) => active && setState({ loading: false, data, error: '' }))
      .catch((err) => active && setState({ loading: false, data: null, error: err.message || 'Unable to load the evaluation.' }))
    return () => {
      active = false
    }
  }, [reload])

  if (state.error) {
    return (
      <Alert
        onRetry={() => {
          setState({ loading: true, data: null, error: '' })
          setReload((n) => n + 1)
        }}
      >
        {state.error}
      </Alert>
    )
  }

  const d = state.data
  const loading = state.loading
  const chosen = d?.chosen
  const original = d?.original
  const mistakes = d ? d.mistakes.filter((m) => m.cutoff === (mistakeView === 'chosen' ? chosen.cutoff : original.cutoff)) : []

  return (
    <>
      <div className="stat-grid">
        <StatTile
          tone="mint"
          icon={Crosshair}
          label="Precision"
          value={pct(chosen?.precision)}
          hint={d && `Target ${Math.round(d.targets.precision * 100)}%+`}
          tip="When the matcher says two names are the same company, how often it is right"
          loading={loading}
        />
        <StatTile
          tone="sky"
          icon={Search}
          label="Recall"
          value={pct(chosen?.recall)}
          hint={d && `Target ${Math.round(d.targets.recall * 100)}%+`}
          tip="Of all pairs that really are the same company, how many the matcher found"
          loading={loading}
        />
        <StatTile
          tone="lavender"
          icon={Tags}
          label="Labelled pairs"
          value={d ? formatNumber(chosen.pairs) : ''}
          hint={d && `${d.labelled.same} same · ${d.labelled.different} different`}
          tip="The answer key: pairs labelled by hand as the same or different company"
          loading={loading}
        />
        <StatTile
          tone="peach"
          icon={CircleAlert}
          label="Mistakes"
          value={d ? formatNumber(chosen.false_positives + chosen.false_negatives) : ''}
          hint={d && `${chosen.false_positives} wrong merges · ${chosen.false_negatives} missed`}
          tip={`Wrong answers at the chosen cut-off of ${chosen?.cutoff ?? ''}`}
          loading={loading}
        />
      </div>

      <div className="section-tabs">
        <Segmented
          label="Results sections"
          value={section}
          onChange={setSection}
          options={[
            { value: 'cutoff', label: 'Cut-off' },
            { value: 'mistakes', label: 'Mistakes' },
            { value: 'master', label: 'Master names' },
          ]}
        />
      </div>

      {section === 'cutoff' && (
        <Card>
          <CardHeader
            title="Choosing the cut-off"
            tip="Pairs scoring at or above the cut-off are called the same company. A higher cut-off makes fewer wrong merges (precision up) but misses more real matches (recall down). Wrongly merging two companies is worse than missing a match, so the cut-off is 90."
            actions={d && <Badge tone={d.meets_targets ? 'green' : 'red'}>{d.meets_targets ? 'Targets met' : 'Below target'}</Badge>}
          />
          {loading ? (
            <Skeleton style={{ height: 280 }} />
          ) : (
            <>
              <CutoffChart data={d.tradeoff} chosen={chosen.cutoff} original={original.cutoff} />
              <div className="compare-row">
                <CompareRow label={`Before · cut-off ${original.cutoff}`} stats={original} />
                <CompareRow label={`Now · cut-off ${chosen.cutoff}`} stats={chosen} />
              </div>
            </>
          )}
        </Card>
      )}

      {section === 'mistakes' && (
        <Card className="card-flush">
          <CardHeader
            title="Mistakes and why"
            tip="Every labelled pair the matcher got wrong. Hover a pair to see the reviewer's note."
            actions={
              d && (
                <Segmented
                  label="Cut-off"
                  value={mistakeView}
                  onChange={setMistakeView}
                  options={[
                    { value: 'chosen', label: `At ${chosen.cutoff}`, count: d.mistakes.filter((m) => m.cutoff === chosen.cutoff).length },
                    { value: 'original', label: `At ${original.cutoff}`, count: d.mistakes.filter((m) => m.cutoff === original.cutoff).length },
                  ]}
                />
              )
            }
          />
          {loading ? (
            <div style={{ padding: '0 20px 20px' }}>
              <Skeleton style={{ height: 160 }} />
            </div>
          ) : (
            <MistakesTable mistakes={mistakes} />
          )}
        </Card>
      )}

      {section === 'master' && <MasterNames />}
    </>
  )
}
