import { useCallback, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowUp,
  Bell,
  BellOff,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Command,
  ExternalLink,
  GitCompareArrows,
  ShieldCheck,
  UserPen,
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
import { usePopover } from '../../lib/popover.js'
import { firstName, initials, useProfile } from '../../lib/profile.js'
import CommandPalette from './CommandPalette.jsx'

// Three friendly rising bars with a little sparkle: data that keeps getting better.
function Logo({ onClick }) {
  return (
    <Link to="/" className="logo" onClick={onClick} aria-label="ProcureData, go to the dashboard">
      <span className="logo-mark" aria-hidden="true">
        <svg viewBox="0 0 32 32" width="24" height="24">
          <rect className="logo-bar logo-bar-1" x="6" y="17" width="5.5" height="9" rx="2.75" />
          <rect className="logo-bar logo-bar-2" x="13.25" y="12" width="5.5" height="14" rx="2.75" />
          <rect className="logo-bar logo-bar-3" x="20.5" y="7" width="5.5" height="19" rx="2.75" />
          <circle className="logo-eye" cx="15" cy="16.2" r="0.95" />
          <circle className="logo-eye" cx="17" cy="16.2" r="0.95" />
          <path className="logo-spark" d="M9 5.2 L9.9 7.6 L12.3 8.5 L9.9 9.4 L9 11.8 L8.1 9.4 L5.7 8.5 L8.1 7.6 Z" />
        </svg>
      </span>
      <span className="logo-text">
        Procure<span>Data</span>
      </span>
    </Link>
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

const API_LABELS = { online: 'API connected', offline: 'API unreachable', checking: 'Checking API…' }

// Pages that don't use the NASA contracts.
const OTHER_DATA = {
  '/data-quality': ['Made-up purchase files', 'made for this project'],
  '/column-mapper': ['Any purchase file', 'upload or sample'],
  '/part-numbers': ['300 test descriptions', 'made for this project'],
}

// The dataset behind the page. NASA publishes no item prices, so the price check uses retail data.
function DatasetCard() {
  const { pathname, search } = useLocation()
  const retail = pathname === '/price-benchmarking' && new URLSearchParams(search).get('view') === 'prices'
  let [name, source] = OTHER_DATA[pathname] || ['NASA contracts · FY2025', 'USAspending.gov']

  if (retail) {
    name = 'Online Retail II · 2009–11'
    source = 'UCI Repository'
  }

  return (
    <div className="dataset-card">
      <span className="dataset-card-label">Active dataset</span>
      <strong>{name}</strong>
      <span>Source: {source}</span>
    </div>
  )
}

function Sidebar({ open, onClose, collapsed, onToggleCollapse }) {
  return (
    <>
      <div className={cx('sidebar-scrim', open && 'visible')} onClick={onClose} aria-hidden="true" />
      <aside className={cx('sidebar', open && 'open')} aria-label="Main navigation">
        <div className="sidebar-top">
          <Logo onClick={onClose} />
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
          <DatasetCard />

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

function Alerts({ pending, apiStatus, onNavigate }) {
  const { open, setOpen, toggle, ref } = usePopover()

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
      <IconButton icon={Bell} label="Alerts" badge={items.length || null} onClick={toggle} aria-expanded={open} aria-haspopup="dialog" />
      {open && (
        <div className="popover notifications" role="dialog" aria-label="Alerts">
          <div className="popover-head">
            Alerts
            {items.length > 0 && <span className="popover-count">{items.length}</span>}
          </div>
          {items.length === 0 ? (
            <div className="popover-empty">
              <BellOff size={18} />
              <span>You're all caught up. Nothing needs your attention.</span>
            </div>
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
                  {item.path && <ChevronRight size={16} className="notification-go" />}
                </button>
              )
            })
          )}
        </div>
      )}
    </div>
  )
}

// Appears once you have scrolled down a long page.
function BackToTop() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    function onScroll() {
      setVisible(window.scrollY > 600)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  if (!visible) return null
  return (
    <button
      type="button"
      className="back-to-top"
      onClick={() => {
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
        document.getElementById('main')?.focus({ preventScroll: true })
      }}
      aria-label="Back to top"
      title="Back to top"
    >
      <ArrowUp size={18} />
    </button>
  )
}

function Avatar({ name, status, size = 'md' }) {
  return (
    <span className={cx('avatar', `avatar-${size}`)} aria-hidden="true">
      {initials(name)}
      {status && <span className={cx('avatar-status', `api-${status}`)} />}
    </span>
  )
}

function ProfileMenu({ apiStatus, onOpenPalette }) {
  const { open, setOpen, toggle, ref } = usePopover()
  const [profile, updateProfile] = useProfile()
  const { theme, toggleTheme } = useTheme()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const statusLabel = API_LABELS[apiStatus] || API_LABELS.checking

  function startEdit() {
    setDraft(profile.name)
    setEditing(true)
  }

  function save(event) {
    event.preventDefault()
    const name = draft.trim().replace(/\s+/g, ' ').slice(0, 40)
    if (name) updateProfile({ name })
    setEditing(false)
  }

  return (
    <div className="popover-anchor" ref={ref}>
      <button
        type="button"
        className="profile-trigger"
        onClick={() => {
          toggle()
          setEditing(false)
        }}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`${profile.name}, ${profile.role}. ${statusLabel}. Open profile menu`}
        title={statusLabel}
      >
        <Avatar name={profile.name} status={apiStatus} />
        <span className="profile-trigger-text">
          <strong>{firstName(profile.name)}</strong>
          <small>{profile.role}</small>
        </span>
        <ChevronDown size={15} className="profile-chevron" />
      </button>

      {open && (
        <div className="popover profile-menu" role="dialog" aria-label="Profile">
          <div className="profile-card">
            <Avatar name={profile.name} size="lg" />
            <div className="profile-card-text">
              {editing ? (
                <form onSubmit={save} className="profile-edit">
                  <input
                    className="input"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    aria-label="Your name"
                    maxLength={40}
                    autoFocus
                  />
                  <button type="submit" className="profile-edit-save" aria-label="Save name">
                    <Check size={16} />
                  </button>
                </form>
              ) : (
                <strong>{profile.name}</strong>
              )}
              <span className="profile-role">
                <ShieldCheck size={13} /> {profile.role} · {profile.team}
              </span>
            </div>
          </div>

          <div className={cx('profile-status', `api-${apiStatus}`)} role="status">
            <span className="api-dot" />
            <span>{statusLabel}</span>
          </div>

          <div className="menu-list">
            {!editing && (
              <button type="button" className="menu-item" onClick={startEdit}>
                <UserPen size={16} /> Edit display name
              </button>
            )}
            <button type="button" className="menu-item" onClick={toggleTheme}>
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
              {theme === 'dark' ? 'Light mode' : 'Dark mode'}
            </button>
            <button
              type="button"
              className="menu-item"
              onClick={() => {
                setOpen(false)
                onOpenPalette()
              }}
            >
              <Command size={16} /> Search and shortcuts
              <kbd>{SHORTCUT_MOD}K</kbd>
            </button>
            <a className="menu-item" href="http://127.0.0.1:8000/docs" target="_blank" rel="noreferrer" onClick={() => setOpen(false)}>
              <BookOpen size={16} /> API docs
              <ExternalLink size={13} className="menu-item-end" />
            </a>
          </div>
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
            <Alerts pending={pending} apiStatus={apiStatus} onNavigate={go} />
            <ProfileMenu apiStatus={apiStatus} onOpenPalette={() => setPaletteOpen(true)} />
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

      <BackToTop />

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
