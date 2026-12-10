import { useEffect, useMemo, useRef, useState } from 'react'
import { CornerDownLeft, Moon, Search, Sun } from 'lucide-react'

import { NAV_ITEMS } from '../../lib/navigation.js'
import { useTheme } from '../../lib/theme.jsx'
import { cx } from '../ui.jsx'

export default function CommandPalette({ onClose, onNavigate }) {
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const inputRef = useRef(null)
  const { theme, toggleTheme } = useTheme()

  const commands = useMemo(
    () => [
      ...NAV_ITEMS.map((item) => ({
        id: item.path,
        group: 'Pages',
        label: item.name,
        description: item.description,
        icon: item.icon,
        keywords: item.keywords || '',
        run: () => onNavigate(item.path),
      })),
      {
        id: 'theme',
        group: 'Preferences',
        label: theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode',
        description: 'Change the colour theme',
        icon: theme === 'dark' ? Sun : Moon,
        keywords: 'dark light theme appearance',
        run: toggleTheme,
      },
    ],
    [onNavigate, theme, toggleTheme],
  )

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return commands
    return commands.filter((c) => `${c.label} ${c.description} ${c.keywords}`.toLowerCase().includes(q))
  }, [commands, query])

  useEffect(() => {
    inputRef.current?.focus()
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [])

  useEffect(() => setIndex(0), [query])

  function run(command) {
    command.run()
    onClose()
  }

  function onKeyDown(event) {
    if (event.key === 'Escape') onClose()
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setIndex((i) => Math.min(results.length - 1, i + 1))
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setIndex((i) => Math.max(0, i - 1))
    }
    if (event.key === 'Enter' && results[index]) run(results[index])
  }

  return (
    <div className="palette-backdrop" onMouseDown={onClose}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Search" onMouseDown={(e) => e.stopPropagation()}>
        <div className="palette-input">
          <Search size={18} />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Search pages and actions…"
            aria-label="Search pages and actions"
          />
          <kbd>Esc</kbd>
        </div>
        <div className="palette-results" role="listbox">
          {results.length === 0 && <p className="palette-empty">No results for “{query}”.</p>}
          {results.map((command, i) => {
            const Icon = command.icon
            return (
              <button
                key={command.id}
                role="option"
                aria-selected={i === index}
                className={cx('palette-item', i === index && 'active')}
                onMouseEnter={() => setIndex(i)}
                onClick={() => run(command)}
              >
                <span className="palette-item-icon">{Icon ? <Icon size={16} /> : <span>◐</span>}</span>
                <span className="palette-item-text">
                  <strong>{command.label}</strong>
                  <small>{command.description}</small>
                </span>
                {i === index && <CornerDownLeft size={14} className="palette-enter" />}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
