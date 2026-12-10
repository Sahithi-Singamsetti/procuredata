import { useEffect, useMemo, useState } from 'react'
import { Activity, Building2, Download, FileText, RotateCcw, Search, SlidersHorizontal, Wallet, Receipt } from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import {
  Alert,
  Button,
  Card,
  CardHeader,
  ChartTooltip,
  EmptyState,
  Field,
  PageHeader,
  Pagination,
  RefreshButton,
  Skeleton,
  StatTile,
} from '../components/ui.jsx'
import { useToast } from '../lib/toast.js'
import { useChartTheme } from '../lib/theme.js'
import { downloadBlob } from '../lib/download.js'
import { usePageState } from '../lib/pageState.js'
import { formatCompactCurrency, formatCurrency, formatDate, formatMonth, formatNumber } from '../lib/format.js'
import { exportSpendTransactions, getSpendDashboard, getSpendFilters, getSpendTransactions } from '../services/api.js'

const PAGE_SIZE = 10

// Empty supplier/category filters are omitted: the backend then defaults to "All".
function buildParams(filters) {
  const params = { start_date: filters.start_date, end_date: filters.end_date }
  if (filters.supplier) params.supplier = filters.supplier
  if (filters.category) params.category = filters.category
  return params
}

async function fetchSpend(filters) {
  const params = buildParams(filters)
  const [dashboard, tx] = await Promise.all([getSpendDashboard(params), getSpendTransactions(params)])
  return { dashboard, transactions: tx.transactions || [] }
}

const pad = (n) => String(n).padStart(2, '0')

// First and last day of the month that `month` (YYYY-MM-DD) falls in, kept inside the data's date range.
function monthRange(month, range = {}) {
  const [year, mon] = String(month).slice(0, 7).split('-').map(Number)
  const lastDay = new Date(year, mon, 0).getDate()
  let start = `${year}-${pad(mon)}-01`
  let end = `${year}-${pad(mon)}-${pad(lastDay)}`
  if (range.start_date && start < range.start_date) start = range.start_date
  if (range.end_date && end > range.end_date) end = range.end_date
  return { start_date: start, end_date: end }
}

function truncate(value, length) {
  return value && value.length > length ? `${value.slice(0, length)}…` : value
}

export default function SpendAnalytics() {
  const chart = useChartTheme()
  const notify = useToast()

  const [options, setOptions] = useState({ date_range: {}, suppliers: [], categories: [] })
  const [filters, setFilters] = useState({ start_date: '', end_date: '', supplier: '', category: '' })
  // The last applied filters are kept while you visit other pages.
  const [applied, setApplied] = usePageState('spendAnalytics.applied', null)

  const [dashboard, setDashboard] = useState(null)
  const [transactions, setTransactions] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState('')

  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)

  function receive(current, result) {
    setDashboard(result.dashboard)
    setTransactions(result.transactions)
    setApplied(current)
    setPage(0)
  }

  async function load(current) {
    if (current.start_date && current.end_date && current.start_date > current.end_date) {
      setError('Start date cannot be later than end date.')
      return
    }
    setFilters(current)
    setRefreshing(true)
    setError('')
    try {
      receive(current, await fetchSpend(current))
    } catch (err) {
      setError(err.message || 'Unable to load spend analytics.')
    } finally {
      setRefreshing(false)
      setLoading(false)
    }
  }

  // First load: fetch the filter options, then the data for the last applied filters (or the full range).
  const [initAttempt, setInitAttempt] = useState(0)
  useEffect(() => {
    let active = true
    getSpendFilters()
      .then(async (data) => {
        if (!active) return
        setOptions(data)
        const current = applied || {
          start_date: data.date_range?.start_date || '',
          end_date: data.date_range?.end_date || '',
          supplier: '',
          category: '',
        }
        setFilters(current)
        const result = await fetchSpend(current)
        if (active) receive(current, result)
      })
      .catch((err) => {
        if (active) setError(err.message || 'Unable to load spend analytics.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
    // `applied` is read once here on purpose; later changes go through load().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initAttempt])

  function init() {
    setLoading(true)
    setError('')
    setInitAttempt((n) => n + 1)
  }

  const defaults = {
    start_date: options.date_range?.start_date || '',
    end_date: options.date_range?.end_date || '',
    supplier: '',
    category: '',
  }
  const dirty = applied && JSON.stringify(filters) !== JSON.stringify(applied)
  const isFiltered = applied && JSON.stringify(applied) !== JSON.stringify(defaults)

  function update(event) {
    const { name, value } = event.target
    setFilters((current) => ({ ...current, [name]: value }))
  }

  function reset() {
    load(defaults)
  }

  // Clicking a chart narrows the whole page to that supplier, category or month.
  // Clicking the same supplier or category again removes that filter.
  function drill(change, message) {
    if (refreshing) return
    const base = applied || filters
    const key = Object.keys(change).find((k) => k === 'supplier' || k === 'category')
    const toggledOff = key && base[key] === change[key]
    const next = { ...base, ...(toggledOff ? { [key]: '' } : change) }
    load(next)
    notify(toggledOff ? 'Filter removed.' : message, 'info')
  }

  async function handleExport() {
    setExporting(true)
    try {
      const blob = await exportSpendTransactions(buildParams(applied || filters))
      downloadBlob(blob, 'spend_transactions.csv')
      notify('Filtered transactions exported as CSV.')
    } catch (err) {
      notify(err.message || 'Unable to export transactions.', 'error')
    } finally {
      setExporting(false)
    }
  }

  const metrics = dashboard?.metrics || {}
  const monthly = (dashboard?.monthly_spending || []).map((m) => ({
    month: m.month,
    label: formatMonth(m.month),
    value: Number(m.total_spending || 0),
  }))
  const suppliers = (dashboard?.top_suppliers || []).map((s) => ({
    name: s.supplier,
    value: Number(s.total_spending || 0),
  }))
  const categories = (dashboard?.top_categories || []).map((c) => ({
    name: c.category_code || 'Unknown',
    description: c.category_description || 'No description',
    value: Number(c.total_spending || 0),
  }))
  const categoryTotal = categories.reduce((sum, c) => sum + c.value, 0)

  const filteredTx = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return transactions
    return transactions.filter((t) =>
      [t.supplier, t.award_id, t.category_code, t.category_description].some((v) => String(v || '').toLowerCase().includes(q)),
    )
  }, [transactions, query])
  const pageTx = filteredTx.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)

  const tooltipMoney = <ChartTooltip formatter={(v) => formatCurrency(v)} />

  return (
    <>
      <PageHeader
        title="Spend Analytics"
        subtitle="Where procurement money goes: trends over time, the biggest suppliers and the categories that drive spend."
        actions={
          <>
            <RefreshButton loading={refreshing} onClick={() => load(applied || filters)} />
            <Button variant="primary" icon={Download} onClick={handleExport} loading={exporting} disabled={loading || !transactions.length}>
              Export CSV
            </Button>
          </>
        }
      />

      {error && (
        <Alert onRetry={dashboard ? () => load(filters) : init} onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      <Card style={{ marginBottom: 16 }}>
        <CardHeader
          icon={SlidersHorizontal}
          title="Filters"
          subtitle={isFiltered ? 'Showing a filtered view of the data' : 'Showing all FY2025 transactions'}
        />
        <div className="filter-bar">
          <Field label="From">
            <input
              className="input"
              type="date"
              name="start_date"
              value={filters.start_date}
              min={options.date_range?.start_date}
              max={options.date_range?.end_date}
              onChange={update}
            />
          </Field>
          <Field label="To">
            <input
              className="input"
              type="date"
              name="end_date"
              value={filters.end_date}
              min={options.date_range?.start_date}
              max={options.date_range?.end_date}
              onChange={update}
            />
          </Field>
          <Field label="Supplier">
            <select className="select" name="supplier" value={filters.supplier} onChange={update}>
              <option value="">All suppliers</option>
              {(options.suppliers || [])
                .filter((s) => s !== 'All Suppliers')
                .map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
            </select>
          </Field>
          <Field label="Category">
            <select className="select" name="category" value={filters.category} onChange={update}>
              <option value="">All categories</option>
              {(options.categories || [])
                .filter((c) => c !== 'All Categories')
                .map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
            </select>
          </Field>
          <div className="filter-actions">
            <Button variant="ghost" icon={RotateCcw} onClick={reset} disabled={refreshing || !isFiltered}>
              Reset
            </Button>
            <Button variant="accent" onClick={() => load(filters)} loading={refreshing} disabled={!dirty}>
              Apply
            </Button>
          </div>
        </div>
      </Card>

      <div className="stat-grid">
        <StatTile tone="lavender" icon={Wallet} label="Total spend" value={formatCompactCurrency(metrics.total_spending, 2)} hint={formatCurrency(metrics.total_spending)} loading={loading} />
        <StatTile tone="sky" icon={Building2} label="Suppliers" value={formatNumber(metrics.unique_suppliers)} hint="Distinct supplier entities" loading={loading} />
        <StatTile tone="mint" icon={FileText} label="Awards" value={formatNumber(metrics.total_awards)} hint="Distinct procurement awards" loading={loading} />
        <StatTile tone="peach" icon={Activity} label="Transactions" value={formatNumber(metrics.total_transactions)} hint="Recorded transaction lines" loading={loading} />
      </div>

      <div className="stack">
        <Card>
          <CardHeader title="Monthly spending trend" subtitle="Net procurement obligations per month. Click a month to zoom into it." />
          {loading ? (
            <Skeleton style={{ height: 300 }} />
          ) : monthly.length ? (
            <div className="chart-box" style={{ height: 300 }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={monthly}
                  margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                  className="chart-clickable"
                  onClick={(state) => {
                    const point = monthly[Number(state?.activeIndex)]
                    if (point) drill(monthRange(point.month, options.date_range), `Showing ${point.label} only.`)
                  }}
                >
                  <defs>
                    <linearGradient id="spendFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={chart.primary} stopOpacity={0.55} />
                      <stop offset="100%" stopColor={chart.primary} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke={chart.grid} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: chart.axis, fontSize: 11.5 }} />
                  <YAxis tickLine={false} axisLine={false} width={60} tick={{ fill: chart.axis, fontSize: 11.5 }} tickFormatter={(v) => formatCompactCurrency(v)} />
                  <Tooltip content={tooltipMoney} />
                  <Area
                    type="monotone"
                    dataKey="value"
                    name="Net spend"
                    stroke={chart.primary}
                    strokeWidth={2.5}
                    fill="url(#spendFill)"
                    activeDot={{ r: 5, strokeWidth: 0 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState compact icon={Receipt} title="No spending in this range">
              Try widening the date range or clearing the supplier and category filters.
            </EmptyState>
          )}
        </Card>

        <div className="grid grid-2">
          <Card>
            <CardHeader title="Top 10 suppliers" subtitle="Ranked by net spend. Click a bar to filter by supplier." />
            {loading ? (
              <Skeleton style={{ height: 340 }} />
            ) : suppliers.length ? (
              <div className="chart-box" style={{ height: 340 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={suppliers} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid horizontal={false} stroke={chart.grid} />
                    <XAxis type="number" tickLine={false} axisLine={false} tick={{ fill: chart.axis, fontSize: 11 }} tickFormatter={(v) => formatCompactCurrency(v)} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={150}
                      tickLine={false}
                      axisLine={false}
                      tick={({ x, y, payload }) => (
                        <text x={x} y={y} dy={4} textAnchor="end" fill={chart.axis} fontSize={11}>
                          <title>{payload.value}</title>
                          {truncate(payload.value, 22)}
                        </text>
                      )}
                    />
                    <Tooltip cursor={{ fill: chart.grid }} content={tooltipMoney} />
                    <Bar
                      dataKey="value"
                      name="Net spend"
                      fill={chart.primary}
                      radius={[0, 6, 6, 0]}
                      barSize={16}
                      className="chart-clickable"
                      onClick={(entry) => {
                        const name = entry?.payload?.name ?? entry?.name
                        if (name) drill({ supplier: name }, `Showing ${name} only.`)
                      }}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState compact icon={Building2} title="No supplier data" />
            )}
          </Card>

          <Card>
            <CardHeader title="Spend by category" subtitle="Share of the top 10 product & service codes. Click one to filter." />
            {loading ? (
              <Skeleton style={{ height: 340 }} />
            ) : categories.length ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 8 }}>
                <div style={{ height: 180 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={categories}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={56}
                        outerRadius={84}
                        paddingAngle={2}
                        stroke="none"
                        className="chart-clickable"
                        onClick={(entry) => {
                          const name = entry?.payload?.name ?? entry?.name
                          if (name) drill({ category: name }, `Showing category ${name} only.`)
                        }}
                      >
                        {categories.map((c, i) => (
                          <Cell key={c.name} fill={chart.series[i % chart.series.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        content={
                          <ChartTooltip
                            formatter={(v) => formatCurrency(v)}
                            labelFormatter={(_, payload) => payload?.[0]?.payload?.description}
                          />
                        }
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="legend-list">
                  {categories.map((c, i) => (
                    <button
                      type="button"
                      className={`legend-row legend-row-button${applied?.category === c.name ? ' active' : ''}`}
                      key={c.name}
                      title={`${c.name} — ${c.description}`}
                      aria-pressed={applied?.category === c.name}
                      onClick={() => drill({ category: c.name }, `Showing category ${c.name} only.`)}
                    >
                      <span className="legend-swatch" style={{ background: chart.series[i % chart.series.length] }} />
                      <span className="legend-name">
                        <b>{c.name}</b> {c.description}
                      </span>
                      <span className="legend-value">{categoryTotal ? `${((c.value / categoryTotal) * 100).toFixed(1)}%` : '—'}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <EmptyState compact icon={FileText} title="No category data" />
            )}
          </Card>
        </div>

        <Card className="card-flush">
          <CardHeader
            title="Transactions"
            subtitle={`Most recent ${formatNumber(transactions.length)} transactions for the current filters`}
          />
          <div className="toolbar">
            <div className="input-icon">
              <Search size={16} />
              <input
                className="input"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setPage(0)
                }}
                placeholder="Search supplier, award ID or category…"
                aria-label="Search transactions"
              />
            </div>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Award ID</th>
                  <th>Supplier</th>
                  <th>Category</th>
                  <th className="num">Net obligation</th>
                </tr>
              </thead>
              <tbody>
                {loading
                  ? Array.from({ length: 6 }).map((_, i) => (
                      <tr key={i}>
                        <td colSpan={5}>
                          <Skeleton style={{ height: 18 }} />
                        </td>
                      </tr>
                    ))
                  : pageTx.map((t, i) => (
                      <tr key={`${t.award_id}-${t.action_date}-${i}`}>
                        <td className="nowrap">{formatDate(t.action_date)}</td>
                        <td className="mono">{t.award_id || '—'}</td>
                        <td className="strong clip" title={t.supplier}>
                          {t.supplier || '—'}
                        </td>
                        <td>
                          <div className="cell-stack">
                            <strong>{t.category_code || '—'}</strong>
                            <small className="clip" style={{ maxWidth: 280 }} title={t.category_description}>
                              {t.category_description}
                            </small>
                          </div>
                        </td>
                        <td className={`num strong`} style={{ color: Number(t.obligation) < 0 ? 'var(--red)' : undefined }}>
                          {formatCurrency(t.obligation)}
                        </td>
                      </tr>
                    ))}
              </tbody>
            </table>
            {!loading && pageTx.length === 0 && (
              <EmptyState compact icon={Search} title="No matching transactions">
                {query ? 'Try a different search term.' : 'No transactions match the selected filters.'}
              </EmptyState>
            )}
          </div>
          <Pagination page={page} pageSize={PAGE_SIZE} total={filteredTx.length} onPageChange={setPage} disabled={loading} />
        </Card>
      </div>
    </>
  )
}
