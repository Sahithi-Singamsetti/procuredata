
import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  ChartNoAxesCombined,
  ShieldCheck,
  Columns3,
  GitCompareArrows,
  Settings,
  Bell,
  Search,
  ChevronDown,
  ArrowUpRight,
  Database,
  Activity,
  Menu,
  X,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'

import SpendAnalytics from './pages/SpendAnalytics'
import DataQuality from './pages/DataQuality'
import ColumnMapper from './pages/ColumnMapper'
import SupplierMatching from './pages/SupplierMatching'
import { getSpendDashboard } from './services/api'
import './App.css'

const navigation = [
  {
    title: 'WORKSPACE',
    items: [
      { name: 'Overview', icon: LayoutDashboard, path: '/' },
      { name: 'Spend Analytics', icon: ChartNoAxesCombined, path: '/spend-analytics' },
      { name: 'Data Quality', icon: ShieldCheck, path: '/data-quality' },
      { name: 'Smart Column Mapper', icon: Columns3, path: '/column-mapper' },
      { name: 'Supplier Matching', icon: GitCompareArrows, path: '/supplier-matching' },
    ],
  },
]

const stats = [
  {
    label: 'Total Spend Analyzed',
    change: 'FY 2025 dataset',
    icon: Database,
    color: 'blue',
  },
  {
    label: 'Transactions',
    change: 'Records processed',
    icon: Activity,
    color: 'purple',
  },
  {
    label: 'Data Quality',
    value: 'Monitored',
    change: 'Validation available',
    icon: ShieldCheck,
    color: 'green',
  },
  {
    label: 'Active Modules',
    value: '04 / 04',
    change: 'Core modules developed',
    icon: Columns3,
    color: 'orange',
  },
]

const moduleCards = [
  {
    name: 'Spend Analytics',
    description: 'Spend insights and analysis',
    path: '/spend-analytics',
    icon: ChartNoAxesCombined,
    color: 'blue',
  },
  {
    name: 'Data Quality',
    description: 'Validation and error detection',
    path: '/data-quality',
    icon: ShieldCheck,
    color: 'green',
  },
  {
    name: 'Smart Column Mapper',
    description: 'Automated field mapping',
    path: '/column-mapper',
    icon: Columns3,
    color: 'purple',
  },
  {
    name: 'Supplier Matching',
    description: 'Duplicate detection and supplier intelligence',
    path: '/supplier-matching',
    icon: GitCompareArrows,
    color: 'orange',
  },
]

function getGreeting() {
  const hour = new Date().getHours()

  if (hour < 12) return 'Good Morning.'
  if (hour < 17) return 'Good Afternoon.'
  return 'Good Evening.'
}

function formatSpend(value) {
  const amount = Number(value || 0)

  return `$${(amount / 1_000_000_000).toFixed(2)}B`
}

function formatMonth(month) {
  return new Date(`${month}T00:00:00`).toLocaleDateString('en-US', {
    month: 'short',
  })
}

function App() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [dashboardData, setDashboardData] = useState(null)
  const [dashboardLoading, setDashboardLoading] = useState(true)
  const [dashboardError, setDashboardError] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)

  const navigate = useNavigate()
  const location = useLocation()

  const activePage =
    navigation
      .flatMap((group) => group.items)
      .find((item) => item.path === location.pathname)?.name || 'Overview'

  const isOverview = location.pathname === '/'
  const isSpendAnalytics = location.pathname === '/spend-analytics'
  const isDataQuality = location.pathname === '/data-quality'
  const isColumnMapper = location.pathname === '/column-mapper'
  const isSupplierMatching = location.pathname === '/supplier-matching'

  useEffect(() => {
    let cancelled = false

    async function loadOverviewData() {
      try {
        setDashboardLoading(true)
        setDashboardError('')

        const data = await getSpendDashboard({
          start_date: '2024-10-01',
          end_date: '2025-09-30',
        })

        if (!cancelled) {
          setDashboardData(data)
        }
      } catch (error) {
        if (!cancelled) {
          setDashboardError(error.message || 'Unable to load overview data.')
        }
      } finally {
        if (!cancelled) {
          setDashboardLoading(false)
        }
      }
    }

    loadOverviewData()

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    function handleShortcut(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen(true)
        document.getElementById('global-search')?.focus()
      }

      if (event.key === 'Escape') {
        setSearchOpen(false)
        setNotificationsOpen(false)
      }
    }

    window.addEventListener('keydown', handleShortcut)

    return () => window.removeEventListener('keydown', handleShortcut)
  }, [])

  const searchResults = useMemo(() => {
    const query = searchTerm.trim().toLowerCase()

    if (!query) return navigation[0].items

    return navigation[0].items.filter((item) =>
      item.name.toLowerCase().includes(query),
    )
  }, [searchTerm])

  function openPage(path) {
    navigate(path)
    setSearchTerm('')
    setSearchOpen(false)
    setNotificationsOpen(false)
    setSidebarOpen(false)
  }

  function handleSearchKeyDown(event) {
    if (event.key === 'Enter' && searchResults.length > 0) {
      openPage(searchResults[0].path)
    }
  }

  const monthlySpending = dashboardData?.monthly_spending || []
  const maximumMonthlySpend = Math.max(
    ...monthlySpending.map((item) => Math.max(0, Number(item.total_spending || 0))),
    1,
  )

  const overviewStats = [
    { ...stats[0], value: dashboardData ? formatSpend(dashboardData.metrics.total_spending) : '—' },
    { ...stats[1], value: dashboardData ? Number(dashboardData.metrics.total_transactions).toLocaleString('en-US') : '—' },
    ...stats.slice(2),
  ]

  return (
    <div className="app-shell">
      {sidebarOpen && (
        <div
          className="sidebar-overlay"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
        <div className="brand">
          <div className="brand-icon">P</div>

          <div>
            <h2>
              PROCURE<span>DATA</span>
            </h2>
            <p>INTELLIGENCE PLATFORM</p>
          </div>

          <button
            className="mobile-close"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X size={19} />
          </button>
        </div>

        <div className="workspace-switcher">
          <div className="workspace-avatar">S</div>

          <div className="workspace-info">
            <strong>My Workspace</strong>
            <span>Procurement Analytics</span>
          </div>

          <ChevronDown size={16} />
        </div>

        <nav className="navigation">
          {navigation.map((group) => (
            <div className="nav-group" key={group.title}>
              <p className="nav-heading">{group.title}</p>

              {group.items.map((item) => {
                const Icon = item.icon
                const isActive = location.pathname === item.path

                return (
                  <button
                    key={item.name}
                    className={`nav-item ${isActive ? 'active' : ''}`}
                    onClick={() => openPage(item.path)}
                  >
                    <Icon size={18} strokeWidth={1.8} />
                    <span>{item.name}</span>
                    {isActive && <span className="active-dot" />}
                  </button>
                )
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="system-status">
            <span className="status-indicator" />

            <div>
              <strong>System Operational</strong>
              <span>Platform status</span>
            </div>
          </div>

          <div className="user-profile">
            <div className="user-avatar">S</div>

            <div className="user-info">
              <strong>Workspace Admin</strong>
              <span>Administrator</span>
            </div>

            <Settings size={17} />
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="mobile-menu"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open sidebar"
            >
              <Menu size={21} />
            </button>

            <div className="breadcrumb">
              Workspace <span>/</span> <strong>{activePage}</strong>
            </div>
          </div>

          <div className="topbar-actions">
            <div className="search-container">
              <div className="search-box">
                <Search size={17} />
                <input
                  id="global-search"
                  value={searchTerm}
                  placeholder="Search modules..."
                  onChange={(event) => {
                    setSearchTerm(event.target.value)
                    setSearchOpen(true)
                  }}
                  onFocus={() => setSearchOpen(true)}
                  onKeyDown={handleSearchKeyDown}
                />
                <kbd>Ctrl K</kbd>
              </div>

              {searchOpen && (
                <div className="search-results">
                  {searchResults.length > 0 ? (
                    searchResults.map((item) => {
                      const Icon = item.icon

                      return (
                        <button
                          key={item.path}
                          onClick={() => openPage(item.path)}
                        >
                          <Icon size={16} />
                          <span>{item.name}</span>
                        </button>
                      )
                    })
                  ) : (
                    <p>No matching modules found.</p>
                  )}
                </div>
              )}
            </div>

            <div className="notification-container">
              <button
                className="icon-button notification-button"
                onClick={() => {
                  setNotificationsOpen((open) => !open)
                  setSearchOpen(false)
                }}
                aria-label="Notifications"
                aria-expanded={notificationsOpen}
              >
                <Bell size={19} />
                <span />
              </button>

              {notificationsOpen && (
                <div className="notification-panel">
                  <div className="notification-heading">
                    <strong>Notifications</strong>
                    <span>Platform status</span>
                  </div>

                  <div className="notification-item">
                    <CheckCircle2 size={17} />
                    <div>
                      <strong>All core modules ready</strong>
                      <p>Spend Analytics, Data Quality, Smart Column Mapper and Supplier Matching are available.</p>
                    </div>
                  </div>

                  <div className="notification-item">
                    {dashboardError ? <AlertCircle size={17} /> : <CheckCircle2 size={17} />}
                    <div>
                      <strong>{dashboardError ? 'Spend data unavailable' : 'Spend data connection'}</strong>
                      <p>
                        {dashboardError
                          ? 'The overview could not retrieve its latest spend data.'
                          : dashboardLoading
                            ? 'Retrieving FY 2025 spend data.'
                            : 'FY 2025 overview data loaded successfully.'}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="topbar-avatar">S</div>
          </div>
        </header>

        <div className="page-content">
          {isOverview ? (
            <>
              <section className="welcome-section">
                <div>
                  <p className="eyebrow">YOUR PROCUREMENT OVERVIEW</p>
                  <h1>{getGreeting()}</h1>
                  <p className="welcome-description">
                    Here's what's happening across your procurement operations.
                  </p>
                </div>

                <div className="date-button" title="Currently displaying the FY 2025 dataset">
                  FY 2025 <ChevronDown size={16} />
                </div>
              </section>

              <section className="stats-grid">
                {overviewStats.map((stat) => {
                  const Icon = stat.icon

                  return (
                    <div className="stat-card" key={stat.label}>
                      <div className="stat-top">
                        <span>{stat.label}</span>
                        <div className={`stat-icon ${stat.color}`}>
                          <Icon size={19} />
                        </div>
                      </div>

                      <h2>{dashboardLoading && !stat.value ? 'Loading...' : stat.value}</h2>
                      <p>{stat.change}</p>
                    </div>
                  )
                })}
              </section>

              <section className="dashboard-grid">
                <div className="panel spend-panel">
                  <div className="panel-heading">
                    <div>
                      <h3>Spend Overview</h3>
                      <p>Actual procurement spend across FY 2025</p>
                    </div>

                    <button
                      className="more-button"
                      onClick={() => openPage('/spend-analytics')}
                      aria-label="Open Spend Analytics"
                    >
                      <ArrowUpRight size={18} />
                    </button>
                  </div>

                  <div className="spend-summary">
                    <div>
                      <span>Total spend</span>
                      <h2>
                        {dashboardLoading
                          ? 'Loading...'
                          : dashboardData
                            ? formatSpend(dashboardData.metrics.total_spending)
                            : 'Unavailable'}
                      </h2>
                    </div>

                    <span className="dataset-tag">USAspending.gov</span>
                  </div>

                  {dashboardLoading ? (
                    <div className="chart-message">Loading monthly spend data...</div>
                  ) : dashboardError ? (
                    <div className="chart-message error">
                      Unable to load chart data: {dashboardError}
                    </div>
                  ) : monthlySpending.length === 0 ? (
                    <div className="chart-message">No monthly spend data is available for this period.</div>
                  ) : (
                    <div className="chart-placeholder">
                      <div className="chart-grid-lines">
                        {[1, 0.75, 0.5, 0.25, 0].map((fraction) => (
                          <span key={fraction}>
                            {formatSpend(maximumMonthlySpend * fraction)}
                          </span>
                        ))}
                      </div>

                      <div className="chart-bars">
                        {monthlySpending.map((item) => {
                          const amount = Number(item.total_spending || 0)
                          const height = Math.max(
                            amount > 0 ? 4 : 0,
                            (Math.max(0, amount) / maximumMonthlySpend) * 100,
                          )

                          return (
                            <div className="bar-column" key={item.month}>
                              <div
                                className="chart-bar"
                                style={{ height: `${height}%` }}
                                title={`${formatMonth(item.month)}: ${formatSpend(amount)}`}
                              />
                              <span>{formatMonth(item.month)}</span>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  <p className="chart-note">
                    Monthly spending calculated from the FY 2025 transaction database.
                    {dashboardError ? ' Check the backend connection and refresh.' : ''}
                  </p>
                </div>

                <div className="panel modules-panel">
                  <div className="panel-heading">
                    <div>
                      <h3>Platform Modules</h3>
                      <p>Your procurement intelligence toolkit</p>
                    </div>
                  </div>

                  <div className="module-list">
                    {moduleCards.map((module) => {
                      const Icon = module.icon

                      return (
                        <button
                          className="module-row module-row-button"
                          key={module.path}
                          onClick={() => openPage(module.path)}
                        >
                          <div className={`module-symbol ${module.color}`}>
                            <Icon size={19} />
                          </div>

                          <div className="module-details">
                            <strong>{module.name}</strong>
                            <span>{module.description}</span>
                          </div>

                          <span className="module-status ready">Ready</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              </section>

              <footer className="page-footer">
                <span>PROCUREDATA © 2026</span>
                <span>Procurement Intelligence Platform</span>
              </footer>
            </>
          ) : isSpendAnalytics ? (
            <SpendAnalytics />
          ) : isDataQuality ? (
            <DataQuality />
          ) : isColumnMapper ? (
            <ColumnMapper />
          ) : isSupplierMatching ? (
            <SupplierMatching />
          ) : (
            <section className="welcome-section">
              <div>
                <p className="eyebrow">PROCUREMENT INTELLIGENCE</p>
                <h1>{activePage}</h1>
                <p className="welcome-description">
                  This module will be connected to its React interface next.
                </p>
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  )
}

export default App
