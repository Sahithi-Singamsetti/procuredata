import { useEffect, useMemo, useState } from 'react'
import { Activity, Building2, CalendarDays, ChevronDown, Download, FileText, Layers, PieChart as PieChartIcon, Receipt, RotateCcw, Search, SlidersHorizontal, Trophy, Wallet, X } from 'lucide-react'
import {
  CategoryColumns,
  CategoryDonut,
  ConcentrationGauge,
  SpendTrendChart,
  SupplierLeaderboard,
  TrendViewToggle,
} from '../components/charts/SpendCharts.jsx'

import {
  Alert,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Field,
  PageHeader,
  Pagination,
  RefreshButton,
  Segmented,
  Skeleton,
  StatTile,
} from '../components/ui.jsx'
import { useToast } from '../lib/toast.js'
import { downloadBlob } from '../lib/download.js'
import { usePageState } from '../lib/pageState.js'
import { formatSupplierName } from '../lib/supplierName.js'
import { usePopover } from '../lib/popover.js'
import { cx } from '../lib/cx.js'
import { formatCompactCurrency, formatCurrency, formatDate, formatMonth, formatNumber } from '../lib/format.js'
import { exportSpendTransactions, getSpendDashboard, getSpendFilters, getSpendTransactions } from '../services/api.js'

const PAGE_SIZE = 10

// One section at a time, so each fits on the screen without scrolling.
const SECTIONS = [
  { value: 'overview', label: 'Overview' },
  { value: 'suppliers', label: 'Suppliers' },
  { value: 'categories', label: 'Categories' },
  { value: 'transactions', label: 'Transactions' },
]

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

export default function SpendAnalytics() {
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

  const [trendView, setTrendView] = usePageState('spendAnalytics.trendView', 'monthly')
  const [section, setSection] = usePageState('spendAnalytics.section', 'overview')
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

  const filterPanel = usePopover()

  // Small removable chips that summarise the filters in use.
  const activeChips = []
  if (applied) {
    if (applied.start_date !== defaults.start_date || applied.end_date !== defaults.end_date) {
      activeChips.push({
        key: 'dates',
        icon: CalendarDays,
        label: `${formatDate(applied.start_date)} – ${formatDate(applied.end_date)}`,
        remove: () => load({ ...applied, start_date: defaults.start_date, end_date: defaults.end_date }),
      })
    }
    if (applied.supplier) {
      activeChips.push({ key: 'supplier', icon: Building2, label: formatSupplierName(applied.supplier), remove: () => load({ ...applied, supplier: '' }) })
    }
    if (applied.category) {
      activeChips.push({ key: 'category', icon: Layers, label: `Category ${applied.category}`, remove: () => load({ ...applied, category: '' }) })
    }
  }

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

  const filteredTx = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return transactions
    return transactions.filter((t) =>
      [t.supplier, t.award_id, t.category_code, t.category_description].some((v) => String(v || '').toLowerCase().includes(q)),
    )
  }, [transactions, query])
  const pageTx = filteredTx.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)

  // Downloads exactly the rows the table shows (search included) as a CSV file.
  function downloadTable() {
    const header = ['Action Date', 'Award ID', 'Supplier', 'PSC Code', 'PSC Description', 'Net Obligation (USD)']
    const cell = (value) => {
      const text = value == null ? '' : String(value)
      return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
    }
    const lines = filteredTx.map((t) =>
      [t.action_date, t.award_id, t.supplier, t.category_code, t.category_description, t.obligation].map(cell).join(','),
    )
    const csv = [header.join(','), ...lines].join('\r\n')
    downloadBlob(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }), query ? 'spend_transactions_search.csv' : 'spend_transactions.csv')
    notify(`Downloaded ${formatNumber(filteredTx.length)} transactions.`)
  }

  return (
    <>
      <PageHeader
        title="Spend Analytics"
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

      <div className="filter-strip">
        <div className="popover-anchor" ref={filterPanel.ref}>
          <Button
            icon={SlidersHorizontal}
            onClick={() => {
              // Opening the panel starts from the filters currently on screen.
              if (!filterPanel.open && applied) setFilters(applied)
              filterPanel.toggle()
            }}
            aria-expanded={filterPanel.open}
            aria-haspopup="dialog"
            className={cx('filter-trigger', filterPanel.open && 'is-open')}
          >
            Filters
            {activeChips.length > 0 && <span className="filter-count">{activeChips.length}</span>}
            <ChevronDown size={15} className="filter-chevron" />
          </Button>

          {filterPanel.open && (
            <div className="popover filter-panel" role="dialog" aria-label="Spend filters">
              <form
                onSubmit={(event) => {
                  event.preventDefault()
                  load(filters)
                  filterPanel.setOpen(false)
                }}
              >
                <div className="filter-panel-grid">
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
                            {formatSupplierName(s)}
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
                </div>
                <div className="filter-panel-actions">
                  <Button
                    variant="ghost"
                    icon={RotateCcw}
                    onClick={() => {
                      reset()
                      filterPanel.setOpen(false)
                    }}
                    disabled={refreshing || !isFiltered}
                  >
                    Reset all
                  </Button>
                  <Button type="submit" variant="accent" loading={refreshing} disabled={!dirty}>
                    Apply filters
                  </Button>
                </div>
              </form>
            </div>
          )}
        </div>

        <div className="filter-chips" aria-label="Active filters">
          {activeChips.length === 0 ? (
            <span className="filter-chips-empty">Showing all FY2025 transactions</span>
          ) : (
            activeChips.map((chip) => (
              <span className="filter-chip" key={chip.key}>
                <chip.icon size={13} />
                <span className="clip" title={chip.label}>
                  {chip.label}
                </span>
                <button type="button" onClick={chip.remove} aria-label={`Remove filter: ${chip.label}`} disabled={refreshing}>
                  <X size={13} />
                </button>
              </span>
            ))
          )}
          {activeChips.length > 1 && (
            <button type="button" className="filter-clear" onClick={reset} disabled={refreshing}>
              Clear all
            </button>
          )}
        </div>

        <div className="filter-strip-end">
          <Segmented label="Spend sections" options={SECTIONS} value={section} onChange={setSection} />
        </div>
      </div>

      <div className="stat-grid">
        <StatTile tone="lavender" icon={Wallet} label="Total spend" value={formatCompactCurrency(metrics.total_spending, 2)} tip={formatCurrency(metrics.total_spending)} loading={loading} />
        <StatTile tone="sky" icon={Building2} label="Suppliers" value={formatNumber(metrics.unique_suppliers)} tip="Distinct supplier entities" loading={loading} />
        <StatTile tone="mint" icon={FileText} label="Awards" value={formatNumber(metrics.total_awards)} tip="Distinct procurement awards" loading={loading} />
        <StatTile tone="peach" icon={Activity} label="Transactions" value={formatNumber(metrics.total_transactions)} tip="Recorded transaction lines" loading={loading} />
      </div>

      {section === 'overview' && (
        <div className="grid grid-trend">
          <Card>
            <CardHeader
              title="Spending over time"
              tip={
                trendView === 'cumulative'
                  ? 'Total spend building up across the year. Click a month to zoom into it.'
                  : trendView === 'quarterly'
                    ? 'Net spend per fiscal quarter (FY starts in October). Click a quarter to zoom in.'
                    : 'Net spend per month, with the average and the peak month. Click a month to zoom in.'
              }
              actions={<TrendViewToggle value={trendView} onChange={setTrendView} />}
            />
            {loading ? (
              <Skeleton style={{ height: 300 }} />
            ) : monthly.length ? (
              <SpendTrendChart
                monthly={monthly}
                view={trendView}
                onPickMonths={(first, last, label) => {
                  const from = monthRange(first, options.date_range)
                  const to = monthRange(last, options.date_range)
                  drill({ start_date: from.start_date, end_date: to.end_date }, `Showing ${label} only.`)
                }}
              />
            ) : (
              <EmptyState compact icon={Receipt} title="No spending in this range">
                Try widening the date range or clearing the supplier and category filters.
              </EmptyState>
            )}
          </Card>

          <Card>
            <CardHeader icon={PieChartIcon} title="Supplier concentration" tip="How much of the spend goes to the biggest suppliers." />
            {loading ? (
              <Skeleton style={{ height: 300 }} />
            ) : suppliers.length ? (
              <ConcentrationGauge suppliers={suppliers} total={Number(metrics.total_spending || 0)} supplierCount={metrics.unique_suppliers} />
            ) : (
              <EmptyState compact icon={Building2} title="No supplier data" />
            )}
          </Card>
        </div>
      )}

      {section === 'suppliers' && (
        <Card>
          <CardHeader icon={Trophy} title="Top 10 suppliers" tip="Ranked by net spend. Click a supplier to filter by it." />
          {loading ? (
            <Skeleton style={{ height: 280 }} />
          ) : suppliers.length ? (
            <SupplierLeaderboard
              columns
              suppliers={suppliers}
              total={Number(metrics.total_spending || 0)}
              active={applied?.supplier}
              onPick={(name) => drill({ supplier: name }, `Showing ${formatSupplierName(name)} only.`)}
            />
          ) : (
            <EmptyState compact icon={Building2} title="No supplier data" />
          )}
        </Card>
      )}

      {section === 'categories' && (
        <div className="grid grid-2">
          <Card>
            <CardHeader icon={Layers} title="Top 10 PSC categories" tip="Product & service codes ranked by net spend. Click a column to filter." />
            {loading ? (
              <Skeleton style={{ height: 340 }} />
            ) : categories.length ? (
              <CategoryColumns
                categories={categories}
                active={applied?.category}
                height={340}
                onPick={(name) => drill({ category: name }, `Showing category ${name} only.`)}
              />
            ) : (
              <EmptyState compact icon={FileText} title="No category data" />
            )}
          </Card>

          <Card>
            <CardHeader title="Category share" tip="How the top 10 categories split their spend. Hover to see a share, click to filter." />
            {loading ? (
              <Skeleton style={{ height: 260 }} />
            ) : categories.length ? (
              <CategoryDonut
                categories={categories}
                total={Number(metrics.total_spending || 0)}
                active={applied?.category}
                onPick={(name) => drill({ category: name }, `Showing category ${name} only.`)}
              />
            ) : (
              <EmptyState compact icon={FileText} title="No category data" />
            )}
          </Card>
        </div>
      )}

      {section === 'transactions' && (
        <Card className="card-flush">
          <CardHeader
            title="Transactions"
            tip={`Most recent ${formatNumber(transactions.length)} transactions for the current filters`}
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
            <Button variant="secondary" icon={Download} onClick={downloadTable} disabled={loading || !filteredTx.length}>
              {query ? `Download ${formatNumber(filteredTx.length)} rows` : 'Download table'}
            </Button>
          </div>
          <div className="table-wrap table-wrap-fit">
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
                          {formatSupplierName(t.supplier) || '—'}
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
      )}
    </>
  )
}
