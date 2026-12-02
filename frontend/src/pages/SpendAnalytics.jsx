
import { useCallback, useEffect, useState } from 'react'

import {
  Activity,
  Building2,
  CalendarDays,
  Download,
  FileText,
  RefreshCw,
  Wallet,
} from 'lucide-react'

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import {
  getSpendFilters,
  getSpendDashboard,
  getSpendTransactions,
  exportSpendTransactions,
} from '../services/api'

import './SpendAnalytics.css'

const CHART_COLORS = [
  '#648CFF',
  '#34B8A5',
  '#F5A65B',
  '#A78BFA',
  '#E879A5',
  '#52A5D9',
  '#D4B65D',
  '#7BC47F',
  '#E4775D',
  '#8C9EFF',
]

function formatCurrency(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(Number(value || 0))
}

function formatCompactCurrency(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    notation: 'compact',
    maximumFractionDigits: 2,
  }).format(Number(value || 0))
}

function formatNumber(value) {
  return new Intl.NumberFormat('en-US').format(Number(value || 0))
}

function formatDate(value) {
  if (!value) return '—'

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) return value

  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

function formatMonth(value) {
  if (!value) return ''

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) return value

  return date.toLocaleDateString('en-US', {
    month: 'short',
    year: '2-digit',
  })
}

// IMPORTANT: Empty supplier/category filters must be omitted.
// The backend defaults to All Suppliers and All Categories
// when these parameters are not supplied.
function buildSpendParams(currentFilters) {
  const params = {
    start_date: currentFilters.start_date,
    end_date: currentFilters.end_date,
  }

  if (currentFilters.supplier) {
    params.supplier = currentFilters.supplier
  }

  if (currentFilters.category) {
    params.category = currentFilters.category
  }

  return params
}

function SpendAnalytics() {
  const [filters, setFilters] = useState({
    start_date: '',
    end_date: '',
    supplier: '',
    category: '',
  })

  const [filterOptions, setFilterOptions] = useState({
    date_range: {
      start_date: '',
      end_date: '',
    },
    suppliers: [],
    categories: [],
  })

  const [dashboard, setDashboard] = useState(null)
  const [transactions, setTransactions] = useState([])
  const [visibleTransactions, setVisibleTransactions] = useState(10)

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')

  // Load dashboard and transaction data.
  const loadAnalytics = useCallback(async (currentFilters) => {
    try {
      setError('')
      setRefreshing(true)

      const params = buildSpendParams(currentFilters)

      const [dashboardData, transactionData] = await Promise.all([
        getSpendDashboard(params),
        getSpendTransactions(params),
      ])

      setDashboard(dashboardData)
      setTransactions(transactionData.transactions || [])
      setVisibleTransactions(10)
    } catch (err) {
      setError(err.message || 'Unable to load spend analytics.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  // Initial page load.
  useEffect(() => {
    let isMounted = true

    async function initialize() {
      try {
        setLoading(true)
        setError('')

        const data = await getSpendFilters()

        if (!isMounted) return

        setFilterOptions(data)

        const initialFilters = {
          start_date: data.date_range?.start_date || '',
          end_date: data.date_range?.end_date || '',
          supplier: '',
          category: '',
        }

        setFilters(initialFilters)

        // Empty supplier/category parameters are deliberately omitted.
        const params = buildSpendParams(initialFilters)

        const [dashboardData, transactionData] = await Promise.all([
          getSpendDashboard(params),
          getSpendTransactions(params),
        ])

        if (!isMounted) return

        setDashboard(dashboardData)
        setTransactions(transactionData.transactions || [])
        setVisibleTransactions(10)
      } catch (err) {
        if (isMounted) {
          setError(err.message || 'Unable to load spend analytics.')
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    initialize()

    return () => {
      isMounted = false
    }
  }, [])

  // Handle filter changes.
  const handleFilterChange = (event) => {
    const { name, value } = event.target

    setFilters((current) => ({
      ...current,
      [name]: value,
    }))
  }

  // Apply filters.
  const handleApplyFilters = () => {
    loadAnalytics(filters)
  }

  // Reset filters.
  const handleResetFilters = () => {
    const resetFilters = {
      start_date: filterOptions.date_range?.start_date || '',
      end_date: filterOptions.date_range?.end_date || '',
      supplier: '',
      category: '',
    }

    setFilters(resetFilters)
    loadAnalytics(resetFilters)
  }

  // Refresh dashboard.
  const handleRefresh = () => {
    loadAnalytics(filters)
  }

  // Export filtered transactions.
  const handleExport = async () => {
    try {
      setError('')

      const params = buildSpendParams(filters)

      const blob = await exportSpendTransactions(params)

      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')

      link.href = url
      link.download = 'spend_transactions.csv'

      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)

      window.URL.revokeObjectURL(url)
    } catch (err) {
      setError(err.message || 'Unable to export transactions.')
    }
  }

  // Show the next 10 transactions.
  const handleShowMore = () => {
    setVisibleTransactions((current) =>
      Math.min(current + 10, transactions.length)
    )
  }

  // Prepare chart data.
  const monthlyData = (dashboard?.monthly_spending || []).map((item) => ({
    ...item,
    month_label: formatMonth(item.month),
  }))

  const supplierData = dashboard?.top_suppliers || []

  const categoryData = (dashboard?.top_categories || []).map((item) => ({
    name: item.category_code || 'Unknown',
    description:
      item.category_description || 'No description available',
    value: Number(item.total_spending || 0),
  }))

  const metrics = dashboard?.metrics || {}

  const displayedTransactions = transactions.slice(
    0,
    visibleTransactions
  )

  if (loading) {
    return (
      <div className="spend-page">
        <div className="spend-loading">
          <RefreshCw className="spin" size={26} />
          <p>Loading spend analytics...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="spend-page">

      {/* PAGE HEADER */}
      <div className="spend-heading">
        <div>
          <p className="spend-eyebrow">PROCUREMENT INTELLIGENCE</p>
          <h1>Spend Analytics</h1>
          <p className="spend-subtitle">
            Analyze procurement spending, supplier performance, and
            transaction activity.
          </p>
        </div>

        <button
          className="spend-refresh"
          onClick={handleRefresh}
          disabled={refreshing}
        >
          <RefreshCw
            size={15}
            className={refreshing ? 'spin' : ''}
          />
          {refreshing ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      {/* ERROR MESSAGE */}
      {error && (
        <div className="spend-error">
          {error}
        </div>
      )}

      {/* FILTERS */}
      <section className="spend-filters">

        <div className="filter-heading">
          <CalendarDays size={15} />
          FILTERS
        </div>

        <div className="filter-controls">

          <label>
            Start Date
            <input
              type="date"
              name="start_date"
              value={filters.start_date}
              onChange={handleFilterChange}
            />
          </label>

          <label>
            End Date
            <input
              type="date"
              name="end_date"
              value={filters.end_date}
              onChange={handleFilterChange}
            />
          </label>

          <label>
            Supplier
            <select
              name="supplier"
              value={filters.supplier}
              onChange={handleFilterChange}
            >
              <option value="">All Suppliers</option>

              {(filterOptions.suppliers || [])
                .filter((item) => item !== 'All Suppliers')
                .map((supplier) => (
                  <option key={supplier} value={supplier}>
                    {supplier}
                  </option>
                ))}
            </select>
          </label>

          <label>
            Category
            <select
              name="category"
              value={filters.category}
              onChange={handleFilterChange}
            >
              <option value="">All Categories</option>

              {(filterOptions.categories || [])
                .filter((item) => item !== 'All Categories')
                .map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
            </select>
          </label>

          <button
            className="filter-reset"
            onClick={handleResetFilters}
            disabled={refreshing}
          >
            Reset Filters
          </button>

        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 13 }}>
          <button
            className="spend-refresh"
            onClick={handleApplyFilters}
            disabled={refreshing}
          >
            Apply Filters
          </button>
        </div>

      </section>

      {/* KPI CARDS */}
      <section className="spend-kpis">

        <div className="spend-kpi-card">
          <div className="kpi-icon blue">
            <Wallet size={20} />
          </div>
          <p>Total Spending</p>
          <h2>{formatCurrency(metrics.total_spending)}</h2>
          <span>Net procurement spending</span>
        </div>

        <div className="spend-kpi-card">
          <div className="kpi-icon green">
            <Building2 size={20} />
          </div>
          <p>Unique Suppliers</p>
          <h2>{formatNumber(metrics.unique_suppliers)}</h2>
          <span>Distinct supplier entities</span>
        </div>

        <div className="spend-kpi-card">
          <div className="kpi-icon purple">
            <FileText size={20} />
          </div>
          <p>Total Awards</p>
          <h2>{formatNumber(metrics.total_awards)}</h2>
          <span>Distinct procurement awards</span>
        </div>

        <div className="spend-kpi-card">
          <div className="kpi-icon orange">
            <Activity size={20} />
          </div>
          <p>Total Transactions</p>
          <h2>{formatNumber(metrics.total_transactions)}</h2>
          <span>Recorded transactions</span>
        </div>

      </section>

      {/* MONTHLY SPENDING LINE CHART */}
      <section className="spend-panel">

        <div className="spend-panel-heading">
          <div>
            <h3>Monthly Spending Trend</h3>
            <p>Monthly net procurement spending over time</p>
          </div>
        </div>

        <div className="spend-chart">
          {monthlyData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={monthlyData}
                margin={{ top: 15, right: 20, left: 15, bottom: 5 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#293449"
                />

                <XAxis
                  dataKey="month_label"
                  stroke="#8290A4"
                  tick={{ fill: '#A9B7CB', fontSize: 11 }}
                />

                <YAxis
                  stroke="#8290A4"
                  tick={{ fill: '#A9B7CB', fontSize: 11 }}
                  tickFormatter={formatCompactCurrency}
                />

                <Tooltip
                  formatter={(value) => [
                    formatCurrency(value),
                    'Net Spending',
                  ]}
                  contentStyle={{
                    background: '#1B2433',
                    border: '1px solid #354158',
                    borderRadius: 8,
                    color: '#F1F5F9',
                  }}
                />

                <Line
                  type="linear"
                  dataKey="total_spending"
                  name="Net Spending"
                  stroke="#648CFF"
                  strokeWidth={3}
                  dot={{
                    r: 4,
                    fill: '#648CFF',
                    stroke: '#101827',
                    strokeWidth: 2,
                  }}
                  activeDot={{ r: 7 }}
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="spend-loading">
              No monthly spending data available.
            </div>
          )}
        </div>

      </section>

      {/* SUPPLIER AND CATEGORY BAR CHARTS */}
      <section className="spend-chart-grid">

        {/* TOP SUPPLIERS */}
        <div className="spend-panel">

          <div className="spend-panel-heading">
            <div>
              <h3>Top 10 Suppliers</h3>
              <p>Suppliers ranked by net spending</p>
            </div>
          </div>

          <div className="supplier-chart">
            {supplierData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={supplierData}
                  layout="vertical"
                  margin={{ top: 5, right: 20, left: 15, bottom: 5 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#293449"
                    horizontal={false}
                  />

                  <XAxis
                    type="number"
                    stroke="#8290A4"
                    tick={{ fill: '#A9B7CB', fontSize: 10 }}
                    tickFormatter={formatCompactCurrency}
                  />

                  <YAxis
                    type="category"
                    dataKey="supplier"
                    width={150}
                    stroke="#8290A4"
                    tick={{ fill: '#A9B7CB', fontSize: 10 }}
                    tickFormatter={(value) =>
                        value.length > 22
                            ? `${value.substring(0, 22)}...`
                            : value
                    }
                />

                  <Tooltip
                    formatter={(value) => [
                      formatCurrency(value),
                      'Net Spending',
                    ]}
                    contentStyle={{
                      background: '#1B2433',
                      border: '1px solid #354158',
                      borderRadius: 8,
                      color: '#F1F5F9',
                    }}
                  />

                  <Bar
                    dataKey="total_spending"
                    name="Net Spending"
                    fill="#648CFF"
                    radius={[0, 5, 5, 0]}
                    barSize={20}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="spend-loading">
                No supplier data available.
              </div>
            )}
          </div>

        </div>

        {/* TOP PROCUREMENT CATEGORIES */}
        <div className="spend-panel">

          <div className="spend-panel-heading">
            <div>
              <h3>Top 10 Procurement Categories</h3>
              <p>Categories ranked by net spending</p>
            </div>
          </div>

          <div className="category-chart">
            {categoryData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={categoryData}
                  layout="vertical"
                  margin={{ top: 5, right: 20, left: 15, bottom: 5 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#293449"
                    horizontal={false}
                  />

                  <XAxis
                    type="number"
                    stroke="#8290A4"
                    tick={{ fill: '#A9B7CB', fontSize: 10 }}
                    tickFormatter={formatCompactCurrency}
                  />

                  <YAxis
                    type="category"
                    dataKey="name"
                    width={65}
                    stroke="#8290A4"
                    tick={{ fill: '#A9B7CB', fontSize: 10 }}
                  />

                  <Tooltip
                    formatter={(value) => [
                      formatCurrency(value),
                      'Net Spending',
                    ]}
                    labelFormatter={(label) => {
                      const category = categoryData.find(
                        (item) => item.name === label
                      )

                      return category
                        ? `${label} — ${category.description}`
                        : label
                    }}
                    contentStyle={{
                      background: '#1B2433',
                      border: '1px solid #354158',
                      borderRadius: 8,
                      color: '#F1F5F9',
                    }}
                  />

                  <Bar
                    dataKey="value"
                    name="Net Spending"
                    fill="#34B8A5"
                    radius={[0, 5, 5, 0]}
                    barSize={20}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="spend-loading">
                No category data available.
              </div>
            )}
          </div>

        </div>

      </section>

      {/* CATEGORY DOUGHNUT CHART */}
      <section className="spend-panel">

        <div className="spend-panel-heading">
          <div>
            <h3>Top 10 Categories — Share of Net Spend</h3>
            <p>Distribution of spending across procurement categories</p>
          </div>
        </div>

        <div className="spend-chart">
          {categoryData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={categoryData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="45%"
                  innerRadius={65}
                  outerRadius={105}
                  paddingAngle={2}
                  label={({ percent }) =>
                    `${(percent * 100).toFixed(1)}%`
                  }
                  labelLine={false}
                >
                  {categoryData.map((item, index) => (
                    <Cell
                      key={`${item.name}-${index}`}
                      fill={CHART_COLORS[index % CHART_COLORS.length]}
                    />
                  ))}
                </Pie>

                <Tooltip
                  formatter={(value) => [
                    formatCurrency(value),
                    'Net Spending',
                  ]}
                  contentStyle={{
                    background: '#1B2433',
                    border: '1px solid #354158',
                    borderRadius: 8,
                    color: '#F1F5F9',
                  }}
                />

                <Legend
                  verticalAlign="bottom"
                  formatter={(value) => (
                    <span style={{ color: '#A9B7CB', fontSize: 11 }}>
                      {value}
                    </span>
                  )}
                />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="spend-loading">
              No category distribution data available.
            </div>
          )}
        </div>

      </section>

      {/* TRANSACTION DETAILS */}
      <section className="spend-panel transactions-panel">

        <div className="spend-panel-heading transaction-heading">
          <div>
            <h3>Transaction Details</h3>
            <p>
              Showing {displayedTransactions.length} of up to{' '}
              {transactions.length} most recent filtered transactions.
            </p>
          </div>

          <button
            className="spend-export"
            onClick={handleExport}
            disabled={transactions.length === 0}
          >
            <Download size={15} />
            Export CSV
          </button>
        </div>

        <div className="transaction-table-wrapper">
          <table className="transaction-table">

            <thead>
              <tr>
                <th>Action Date</th>
                <th>Award ID</th>
                <th>Supplier</th>
                <th>PSC Code</th>
                <th>PSC Description</th>
                <th>Net Obligation (USD)</th>
              </tr>
            </thead>

            <tbody>
              {displayedTransactions.length > 0 ? (
                displayedTransactions.map((item, index) => (
                  <tr
                    key={`${item.award_id}-${item.action_date}-${index}`}
                  >
                    <td>{formatDate(item.action_date)}</td>
                    <td>{item.award_id || '—'}</td>
                    <td>{item.supplier || '—'}</td>
                    <td>{item.category_code || '—'}</td>
                    <td>{item.category_description || '—'}</td>
                    <td className="amount-cell">
                      {formatCurrency(item.obligation)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="6" className="empty-table">
                    No transactions found for the selected filters.
                  </td>
                </tr>
              )}
            </tbody>

          </table>
        </div>

        {transactions.length > visibleTransactions && (
          <div className="show-more-container">
            <button
              className="show-more-button"
              onClick={handleShowMore}
            >
              Show 10 more transactions
            </button>
          </div>
        )}

        {transactions.length > 0 &&
          visibleTransactions >= transactions.length && (
            <p className="spend-footer">
              All {transactions.length} available transactions are displayed.
            </p>
          )}

      </section>

      <p className="spend-footer">
        ProcureData · Procurement Spend Intelligence
      </p>

    </div>
  )
}

export default SpendAnalytics
