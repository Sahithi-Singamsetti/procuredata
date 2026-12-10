import { useCallback, useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Bell,
  BookOpen,
  CircleAlert,
  GitCompareArrows,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sun,
  X,
} from 'lucide-react'

import { NAV_ITEMS } from '../../lib/navigation.js'
import { useTheme } from '../../lib/theme.js'
import { formatNumber, formatToday } from '../../lib/format.js'
import { getApiStatus, getSupplierMatchingSummary, REVIEWS_CHANGED_EVENT } from '../../services/api.js'
import { IconButton } from '../ui.jsx'
import { cx } from '../../lib/cx.js'
import CommandPalette from './CommandPalette.jsx'

function Logo() {
  return (
    <div className="logo">
      <span className="logo-mark" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="18" height="18">
          <path d="M4 18 L10 6 L13 12" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M11 18 L17 6 L20 12" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="logo-text">ProcureData</span>
    </div>
  )
}

function useApiStatus() {
  const [status, setStatus] = useState('checking')

  useEffect(() => {
    let cancelled = false
    async function check() {
      const ok = await getApiStatus()
      if (!cancelled) setStatus(ok ? 'online' : 'offline')
    }
    check()
    const interval = window.setInterval(check, 30000)
    return () => {
      cancelled = true
      window.clearInterval(interval)
    }
  }, [])

  return status
}

const COLLAPSE_KEY = 'pd-sidebar-collapsed'

function useSidebarCollapsed() {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === '1'
    } catch {
      return false
    }
  })

  const toggle = useCallback(() => {
    setCollapsed((value) => {
      const next = !value
      try {
        localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0')
      } catch {
        // Storage can be unavailable (private mode); the toggle still works for this visit.
      }
      return next
    })
  }, [])

  return [collapsed, toggle]
}

// Read once: calling new Date() during render makes rendering impure.
const CURRENT_YEAR = new Date().getFullYear()

const SHORTCUT_MOD = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+'

function Sidebar({ open, onClose, apiStatus, collapsed, onToggleCollapse }) {
  const apiLabel = apiStatus === 'online' ? 'API connected' : apiStatus === 'offline' ? 'API unreachable' : 'Checking API…'

  return (
    <>
      <div className={cx('sidebar-scrim', open && 'visible')} onClick={onClose} aria-hidden="true" />
      <aside className={cx('sidebar', open && 'open')} aria-label="Main navigation">
        <div className="sidebar-top">
          <Logo />
          <button className="sidebar-close" onClick={onClose} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          <p className="sidebar-section">Menu</p>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === '/'}
                className={({ isActive }) => cx('nav-link', isActive && 'active')}
                onClick={onClose}
                aria-label={collapsed ? item.name : undefined}
                data-tooltip={item.name}
              >
                <Icon size={18} />
                <span className="nav-label">{item.name}</span>
              </NavLink>
            )
          })}
        </nav>

        <div className="sidebar-bottom">
          <div className="dataset-card">
            <span className="dataset-card-label">Active dataset</span>
            <strong>NASA contracts · FY2025</strong>
            <span>Source: USAspending.gov</span>
          </div>

          <div
            className={cx('api-status', `api-${apiStatus}`)}
            data-tooltip={apiLabel}
            role="status"
            aria-label={apiLabel}
          >
            <span className="api-dot" />
            <span className="nav-label">{apiLabel}</span>
          </div>

          <a
            className="nav-link nav-link-muted"
            href="http://127.0.0.1:8000/docs"
            target="_blank"
            rel="noreferrer"
            aria-label={collapsed ? 'API docs' : undefined}
            data-tooltip="API docs"
          >
            <BookOpen size={18} />
            <span className="nav-label">API docs</span>
          </a>

          <button
            type="button"
            className="nav-link nav-link-muted sidebar-collapse-btn"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-pressed={collapsed}
            data-tooltip={`Expand sidebar (${SHORTCUT_MOD}B)`}
            title={collapsed ? undefined : `Collapse sidebar (${SHORTCUT_MOD}B)`}
          >
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
            <span className="nav-label">Collapse sidebar</span>
          </button>
        </div>
      </aside>
    </>
  )
}

function Notifications({ pending, apiStatus, onNavigate }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return
    function handle(event) {
      if (event.key === 'Escape' || (event.type === 'mousedown' && !ref.current?.contains(event.target))) setOpen(false)
    }
    document.addEventListener('mousedown', handle)
    document.addEventListener('keydown', handle)
    return () => {
      document.removeEventListener('mousedown', handle)
      document.removeEventListener('keydown', handle)
    }
  }, [open])

  const items = []
  if (apiStatus === 'offline') {
    items.push({
      icon: CircleAlert,
      tone: 'red',
      title: 'Backend is unreachable',
      text: 'Start the API with uvicorn to load live data.',
    })
  }
  if (pending > 0) {
    items.push({
      icon: GitCompareArrows,
      tone: 'lavender',
      title: `${formatNumber(pending)} supplier pairs need review`,
      text: 'Possible duplicate suppliers are waiting for a decision.',
      path: '/supplier-matching',
    })
  }

  return (
    <div className="popover-anchor" ref={ref}>
      <IconButton icon={Bell} label="Notifications" badge={items.length || null} onClick={() => setOpen((v) => !v)} aria-expanded={open} />
      {open && (
        <div className="popover notifications" role="dialog" aria-label="Notifications">
          <div className="popover-head">Notifications</div>
          {items.length === 0 ? (
            <p className="popover-empty">You're all caught up.</p>
          ) : (
            items.map((item) => {
              const Icon = item.icon
              return (
                <button
                  key={item.title}
                  className="notification-item"
                  onClick={() => {
                    if (item.path) onNavigate(item.path)
                    setOpen(false)
                  }}
                >
                  <span className={cx('notification-icon', `tone-${item.tone}`)}>
                    <Icon size={16} />
                  </span>
                  <span>
                    <strong>{item.title}</strong>
                    <small>{item.text}</small>
                  </span>
                </button>
              )
            })
          )}
        </div>
      )}
    </div>
  )
}

export default function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [collapsed, toggleCollapsed] = useSidebarCollapsed()
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [pending, setPending] = useState(0)
  const [reviewsVersion, setReviewsVersion] = useState(0)
  const { theme, toggleTheme } = useTheme()
  const apiStatus = useApiStatus()
  const location = useLocation()
  const navigate = useNavigate()

  const current = NAV_ITEMS.find((item) => item.path === location.pathname)

  useEffect(() => {
    document.title = current ? `${current.name} · ProcureData` : 'ProcureData'
    window.scrollTo(0, 0)
  }, [current, location.pathname])

  // Refresh the bell's count whenever a supplier pair is reviewed.
  useEffect(() => {
    const onChange = () => setReviewsVersion((v) => v + 1)
    window.addEventListener(REVIEWS_CHANGED_EVENT, onChange)
    return () => window.removeEventListener(REVIEWS_CHANGED_EVENT, onChange)
  }, [])

  useEffect(() => {
    if (apiStatus !== 'online') return
    getSupplierMatchingSummary()
      .then((data) => {
        const m = data?.metrics || {}
        setPending(Number(m.pending_collision_reviews || 0) + Number(m.pending_fuzzy_reviews || 0))
      })
      .catch(() => {})
  }, [apiStatus, reviewsVersion])

  useEffect(() => {
    function onKey(event) {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return
      const key = event.key.toLowerCase()
      if (key === 'k') {
        event.preventDefault()
        setPaletteOpen((v) => !v)
      }
      if (key === 'b') {
        // Leave Ctrl+B alone while typing, where it can mean "bold".
        const target = event.target
        if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return
        event.preventDefault()
        toggleCollapsed()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggleCollapsed])

  const go = useCallback((path) => navigate(path), [navigate])

  return (
    <div className={cx('app', collapsed && 'sidebar-collapsed')}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        apiStatus={apiStatus}
        collapsed={collapsed}
        onToggleCollapse={toggleCollapsed}
      />

      <div className="main">
        <header className="topbar">
          <div className="topbar-left">
            <IconButton icon={Menu} label="Open menu" className="menu-btn" onClick={() => setSidebarOpen(true)} />
            <div>
              <div className="topbar-crumb">
                <span>Workspace</span>
                <span aria-hidden="true">/</span>
                <strong>{current?.name || 'Page not found'}</strong>
              </div>
              <div className="topbar-date">{formatToday()}</div>
            </div>
          </div>

          <div className="topbar-right">
            <button className="search-trigger" onClick={() => setPaletteOpen(true)}>
              <Search size={16} />
              <span>Search or jump to…</span>
              <kbd>{/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K'}</kbd>
            </button>
            <IconButton icon={Search} label="Search" className="search-icon-only" onClick={() => setPaletteOpen(true)} />
            <IconButton
              icon={theme === 'dark' ? Sun : Moon}
              label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              onClick={toggleTheme}
            />
            <Notifications pending={pending} apiStatus={apiStatus} onNavigate={go} />
          </div>
        </header>

        <main id="main" className="content" tabIndex={-1}>
          <div key={location.pathname} className="page-enter">
            <Outlet />
          </div>
        </main>

        <footer className="app-footer">
          <span>© {CURRENT_YEAR} ProcureData</span>
          <span>Procurement data, made reliable.</span>
        </footer>
      </div>

      {paletteOpen && (
        <CommandPalette
          onClose={() => setPaletteOpen(false)}
          onNavigate={go}
          sidebarCollapsed={collapsed}
          onToggleSidebar={toggleCollapsed}
        />
      )}
    </div>
  )
}
