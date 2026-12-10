import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  ChevronRight,
  Columns3,
  Download,
  FileText,
  GitCompareArrows,
  ShieldCheck,
  Wallet,
} from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

import { Alert, Badge, Button, Card, CardHeader, ChartTooltip, Skeleton, StatTile } from '../components/ui.jsx'
import { useToast } from '../lib/toast.js'
import { useChartTheme } from '../lib/theme.js'
import { downloadBlob } from '../lib/download.js'
import {
  formatCompactCurrency,
  formatCurrency,
  formatMonth,
  formatNumber,
} from '../lib/format.js'
import { getGreeting } from '../lib/greeting.js'
import { firstName, useProfile } from '../lib/profile.js'
import {
  exportSpendTransactions,
  getDataQualityDatasets,
  getSpendDashboard,
  getSpendFilters,
  getSupplierMatchingSummary,
} from '../services/api.js'

const QUICK_ACTIONS = [
  {
    to: '/data-quality',
    icon: ShieldCheck,
    tone: 'tone-mint',
    title: 'Run a quality check',
    text: 'Score a purchase file and list every issue',
  },
  {
    to: '/column-mapper',
    icon: Columns3,
    tone: 'tone-sky',
    title: 'Map a new CSV',
    text: 'Standardise messy column headers',
  },
  {
    to: '/supplier-matching',
    icon: GitCompareArrows,
    tone: 'tone-lavender',
    title: 'Review supplier matches',
    text: 'Confirm possible duplicate suppliers',
  },
]

// Loads everything the dashboard shows. One failing source doesn't hide the others.
async function fetchDashboard() {
  const [spendResult, supplierResult, datasetResult] = await Promise.allSettled([
    getSpendFilters().then(async (filters) => {
      const range = filters.date_range || {}
      const spend = await getSpendDashboard({ start_date: range.start_date, end_date: range.end_date })
      return { spend, range }
    }),
    getSupplierMatchingSummary(),
    getDataQualityDatasets(),
  ])

  const failed = [spendResult, supplierResult, datasetResult].find((r) => r.status === 'rejected')

  return {
    loading: false,
    error: failed ? failed.reason?.message || 'Some data could not be loaded.' : '',
    spend: spendResult.status === 'fulfilled' ? spendResult.value.spend : null,
    range: spendResult.status === 'fulfilled' ? spendResult.value.range : null,
    suppliers: supplierResult.status === 'fulfilled' ? supplierResult.value : null,
    datasets: datasetResult.status === 'fulfilled' ? datasetResult.value.datasets || [] : null,
  }
}

function useDashboardData() {
  const [state, setState] = useState({ loading: true, error: '', spend: null, range: null, suppliers: null, datasets: null })

  useEffect(() => {
    let active = true
    fetchDashboard().then((next) => {
      if (active) setState(next)
    })
    return () => {
      active = false
    }
  }, [])

  const reload = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: '' }))
    fetchDashboard().then(setState)
  }, [])

  return { ...state, reload }
}

function MonthlySpendChart({ data, loading }) {
  const chart = useChartTheme()
  const max = Math.max(...data.map((d) => d.value), 0)

  if (loading) return <Skeleton style={{ height: 260 }} />

  return (
    <div className="chart-box" style={{ height: 260 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, left: -8, bottom: 0 }} barCategoryGap="28%">
          <CartesianGrid vertical={false} stroke={chart.grid} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: chart.axis, fontSize: 11.5 }} />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={56}
            tick={{ fill: chart.axis, fontSize: 11.5 }}
            tickFormatter={(v) => formatCompactCurrency(v, 1)}
          />
          <Tooltip
            cursor={{ fill: chart.grid, radius: 8 }}
            content={<ChartTooltip formatter={(v) => formatCurrency(v)} />}
          />
          <Bar dataKey="value" name="Net spend" radius={[8, 8, 8, 8]}>
            {data.map((entry) => (
              <Cell key={entry.label} fill={entry.value === max ? chart.secondary : chart.primary} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

function CategoryDonut({ categories, loading }) {
  const chart = useChartTheme()

  if (loading) return <Skeleton style={{ height: 220 }} />
  if (!categories.length) return <p className="muted">No category data.</p>

  const top = categories.slice(0, 5)
  const total = categories.reduce((sum, c) => sum + c.value, 0)
  const rest = categories.slice(5).reduce((sum, c) => sum + c.value, 0)
  const data = rest > 0 ? [...top, { name: 'Other', description: 'Remaining top-10 categories', value: rest }] : top

  return (
    <>
      <div style={{ height: 170 }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius={52} outerRadius={78} paddingAngle={2} stroke="none">
              {data.map((entry, i) => (
                <Cell key={entry.name} fill={chart.series[i % chart.series.length]} />
              ))}
            </Pie>
            <Tooltip content={<ChartTooltip formatter={(v) => formatCompactCurrency(v, 2)} />} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div className="legend-list" style={{ marginTop: 10 }}>
        {data.map((entry, i) => (
          <div className="legend-row" key={entry.name} title={entry.description}>
            <span className="legend-swatch" style={{ background: chart.series[i % chart.series.length] }} />
            <span className="legend-name">
              <b>{entry.name}</b> {entry.description}
            </span>
            <span className="legend-value">{total ? `${((entry.value / total) * 100).toFixed(0)}%` : '—'}</span>
          </div>
        ))}
      </div>
    </>
  )
}

export default function Dashboard() {
  const { loading, error, spend, range, suppliers, datasets, reload } = useDashboardData()
  const [exporting, setExporting] = useState(false)
  const navigate = useNavigate()
  const notify = useToast()
  const [profile] = useProfile()

  const metrics = spend?.metrics || {}
  const monthly = (spend?.monthly_spending || []).map((m) => ({
    label: formatMonth(m.month, false),
    value: Number(m.total_spending || 0),
  }))
  const topSuppliers = (spend?.top_suppliers || []).slice(0, 6)
  const supplierMax = Math.max(...topSuppliers.map((s) => Number(s.total_spending || 0)), 1)
  const categories = (spend?.top_categories || []).map((c) => ({
    name: c.category_code || 'Unknown',
    description: c.category_description || '',
    value: Number(c.total_spending || 0),
  }))

  const sm = suppliers?.metrics || {}
  const pending = Number(sm.pending_collision_reviews || 0) + Number(sm.pending_fuzzy_reviews || 0)
  const hello = getGreeting(firstName(profile.name), suppliers ? pending : null)
  const HelloIcon = hello.icon

  async function handleExport() {
    if (!range) return
    setExporting(true)
    try {
      const blob = await exportSpendTransactions({ start_date: range.start_date, end_date: range.end_date })
      downloadBlob(blob, 'spend_transactions.csv')
      notify('Transactions exported as CSV.')
    } catch (err) {
      notify(err.message || 'Export failed.', 'error')
    } finally {
      setExporting(false)
    }
  }

  return (
    <>
      <div className="hello">
        <span className={`hello-icon tone-${hello.tone}`} aria-hidden="true">
          <HelloIcon size={22} />
        </span>
        <div>
          <h1>{hello.title}</h1>
          <p>
            {hello.note}
            {hello.task && (
              <>
                {' '}
                {pending > 0 ? <Link to="/supplier-matching">{hello.task}</Link> : hello.task}
              </>
            )}
          </p>
        </div>
      </div>

      {error && (
        <Alert title="Some data didn't load" onRetry={reload}>
          {error}
        </Alert>
      )}

      <div className="dash">
        <div className="dash-main">
          <div className="stat-grid stat-grid-3" style={{ marginBottom: 0 }}>
            <StatTile
              tone="lavender"
              icon={Wallet}
              label="Total spend"
              value={formatCompactCurrency(metrics.total_spending, 2)}
              hint="Net obligations, FY2025"
              loading={loading}
            />
            <StatTile
              tone="sky"
              icon={Building2}
              label="Active suppliers"
              value={formatNumber(metrics.unique_suppliers)}
              hint="Distinct supplier entities"
              loading={loading}
            />
            <StatTile
              tone="mint"
              icon={FileText}
              label="Awards"
              value={formatNumber(metrics.total_awards)}
              hint={loading ? ' ' : `${formatNumber(metrics.total_transactions)} transactions`}
              loading={loading}
            />
          </div>

          <div className="dash-split">
            <Card>
              <CardHeader
                title="Monthly spend"
                subtitle="Net procurement obligations by month"
                actions={
                  <Button size="sm" variant="accent" icon={Download} onClick={handleExport} loading={exporting} disabled={!range}>
                    Export
                  </Button>
                }
              />
              <MonthlySpendChart data={monthly} loading={loading} />
            </Card>

            <Card>
              <CardHeader title="Quick actions" subtitle="Jump straight into a task" />
              <div className="quick-list">
                {QUICK_ACTIONS.map((action) => {
                  const Icon = action.icon
                  return (
                    <Link key={action.to} to={action.to} className="quick-item">
                      <span className={`quick-item-icon ${action.tone}`}>
                        <Icon size={17} />
                      </span>
                      <span className="quick-item-text">
                        <strong>{action.title}</strong>
                        <small>{action.text}</small>
                      </span>
                      <ChevronRight size={17} />
                    </Link>
                  )
                })}
              </div>
              <div className="mini-stats" style={{ marginTop: 14 }}>
                <div className="mini-stat">
                  <span>Sample datasets</span>
                  <strong>{datasets ? datasets.length : '—'}</strong>
                </div>
                <div className="mini-stat">
                  <span>Match candidates</span>
                  <strong>{suppliers ? formatNumber(sm.total_fuzzy_candidates) : '—'}</strong>
                </div>
              </div>
            </Card>
          </div>

          <Card className="card-flush">
            <CardHeader
              title="Top suppliers"
              subtitle="Ranked by net spend across the full year"
              actions={
                <Button size="sm" variant="secondary" iconRight={ArrowUpRight} onClick={() => navigate('/spend-analytics')}>
                  Full analysis
                </Button>
              }
            />
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th style={{ width: 40 }}>#</th>
                    <th>Supplier</th>
                    <th style={{ width: '32%' }}>Share of top suppliers</th>
                    <th className="num">Net spend</th>
                  </tr>
                </thead>
                <tbody>
                  {loading
                    ? Array.from({ length: 5 }).map((_, i) => (
                        <tr key={i}>
                          <td colSpan={4}>
                            <Skeleton style={{ height: 18 }} />
                          </td>
                        </tr>
                      ))
                    : topSuppliers.map((s, i) => {
                        const value = Number(s.total_spending || 0)
                        return (
                          <tr key={s.supplier}>
                            <td className="muted">{i + 1}</td>
                            <td className="strong clip" title={s.supplier}>
                              {s.supplier}
                            </td>
                            <td>
                              <div className="progress" style={{ height: 6 }}>
                                <div className="progress-fill progress-accent" style={{ width: `${(value / supplierMax) * 100}%`, background: 'var(--lavender-ink)', opacity: 0.55 }} />
                              </div>
                            </td>
                            <td className="num strong">{formatCompactCurrency(value, 2)}</td>
                          </tr>
                        )
                      })}
                  {!loading && topSuppliers.length === 0 && (
                    <tr>
                      <td colSpan={4} className="muted" style={{ textAlign: 'center', padding: 28 }}>
                        No supplier data available.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        <aside className="dash-rail">
          <div className="highlight-card">
            <h3>Supplier review queue</h3>
            <p>Possible duplicate suppliers waiting for a human decision.</p>
            <div className="highlight-value">{suppliers ? formatNumber(pending) : '—'}</div>
            <p>
              {suppliers
                ? `${formatNumber(sm.total_collision_pairs)} name collisions · ${formatNumber(sm.total_fuzzy_candidates)} fuzzy matches`
                : 'Loading review items…'}
            </p>
            <Button variant="accent" size="sm" iconRight={ArrowRight} onClick={() => navigate('/supplier-matching')} style={{ marginTop: 14 }}>
              Start reviewing
            </Button>
          </div>

          <Card>
            <CardHeader title="Spend by category" subtitle="Top product & service codes" />
            <CategoryDonut categories={categories} loading={loading} />
          </Card>

          <Card>
            <CardHeader title="Data health" subtitle="Tools that keep your data reliable" />
            <div className="quick-list">
              <Link to="/data-quality" className="quick-item">
                <span className="quick-item-icon tone-mint">
                  <ShieldCheck size={17} />
                </span>
                <span className="quick-item-text">
                  <strong>Quality checker</strong>
                  <small>19 of 19 planted issues caught</small>
                </span>
                <Badge tone="green">Live</Badge>
              </Link>
              <Link to="/column-mapper" className="quick-item">
                <span className="quick-item-icon tone-sky">
                  <Columns3 size={17} />
                </span>
                <span className="quick-item-text">
                  <strong>Column mapper</strong>
                  <small>100% accuracy · 88.8% coverage</small>
                </span>
                <Badge tone="green">Live</Badge>
              </Link>
              <Link to="/supplier-matching" className="quick-item">
                <span className="quick-item-icon tone-lavender">
                  <GitCompareArrows size={17} />
                </span>
                <span className="quick-item-text">
                  <strong>Supplier matching</strong>
                  <small>Human review required</small>
                </span>
                <Badge tone="amber">Beta</Badge>
              </Link>
            </div>
          </Card>
        </aside>
      </div>
    </>
  )
}
