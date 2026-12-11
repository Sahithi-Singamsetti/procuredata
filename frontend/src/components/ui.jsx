import { useRef, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  FileSpreadsheet,
  LoaderCircle,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react'

import { cx } from '../lib/cx.js'


/* ---------- Page header ---------- */

export function PageHeader({ title, actions, eyebrow }) {
  return (
    <header className="page-header">
      <div>
        {eyebrow && <p className="page-eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  )
}

/* ---------- Buttons ---------- */

export function Button({
  variant = 'secondary',
  size,
  icon: Icon,
  iconRight: IconRight,
  loading = false,
  children,
  className,
  ...props
}) {
  return (
    <button
      type="button"
      {...props}
      className={cx('btn', `btn-${variant}`, size && `btn-${size}`, className)}
      disabled={loading || props.disabled}
    >
      {loading ? <LoaderCircle size={16} className="spin" /> : Icon && <Icon size={16} />}
      {children && <span>{children}</span>}
      {IconRight && !loading && <IconRight size={16} />}
    </button>
  )
}

export function IconButton({ icon: Icon, label, className, badge, ...props }) {
  return (
    <button className={cx('icon-btn', className)} aria-label={label} title={label} {...props}>
      <Icon size={18} />
      {badge ? <span className="icon-btn-badge">{badge}</span> : null}
    </button>
  )
}

export function RefreshButton({ loading, onClick, label = 'Refresh' }) {
  return (
    <Button variant="ghost" icon={RefreshCw} onClick={onClick} disabled={loading} className={loading ? 'is-spinning' : ''}>
      {label}
    </Button>
  )
}

/* ---------- Cards ---------- */

export function Card({ className, children, ...props }) {
  return (
    <section className={cx('card', className)} {...props}>
      {children}
    </section>
  )
}

// Keep pages uncluttered: use `subtitle` only for live information (counts, an active
// filter). Explanations go in `tip`, which shows when you hover over the title.
export function CardHeader({ title, subtitle, tip, actions, icon: Icon }) {
  return (
    <div className="card-header">
      <div className="card-title-wrap">
        {Icon && (
          <span className="card-icon">
            <Icon size={17} />
          </span>
        )}
        <div>
          <h2 className="card-title" title={tip}>{title}</h2>
          {subtitle && <p className="card-subtitle">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="card-actions">{actions}</div>}
    </div>
  )
}

/* Pastel KPI tile. `tip` explains the number on hover. */
export function StatTile({ label, value, hint, tip, icon: Icon, tone = 'lavender', loading }) {
  return (
    <div className={cx('stat-tile', `tone-${tone}`)} title={tip}>
      <div className="stat-label">
        {Icon && (
          <span className="stat-icon">
            <Icon size={15} />
          </span>
        )}
        {label}
      </div>
      {loading ? <Skeleton className="stat-skeleton" /> : <div className="stat-value">{value}</div>}
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  )
}

/* ---------- Feedback ---------- */

export function Badge({ tone = 'neutral', icon: Icon, children }) {
  return (
    <span className={cx('badge', `badge-${tone}`)}>
      {Icon && <Icon size={12} />}
      {children}
    </span>
  )
}

export function Alert({ tone = 'error', title, children, onRetry, onClose }) {
  return (
    <div className={cx('alert', `alert-${tone}`)} role={tone === 'error' ? 'alert' : 'status'}>
      <CircleAlert size={18} />
      <div className="alert-body">
        {title && <strong>{title}</strong>}
        <span>{children}</span>
      </div>
      {onRetry && (
        <Button size="sm" variant="ghost" icon={RefreshCw} onClick={onRetry}>
          Try again
        </Button>
      )}
      {onClose && (
        <button className="alert-close" onClick={onClose} aria-label="Dismiss">
          <X size={15} />
        </button>
      )}
    </div>
  )
}

export function Skeleton({ className, style }) {
  return <span className={cx('skeleton', className)} style={style} aria-hidden="true" />
}

export function EmptyState({ icon: Icon, title, children, action, compact }) {
  return (
    <div className={cx('empty-state', compact && 'empty-compact')}>
      {Icon && (
        <span className="empty-icon">
          <Icon size={22} />
        </span>
      )}
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  )
}

export function Spinner({ label = 'Loading…' }) {
  return (
    <div className="spinner-row">
      <LoaderCircle size={18} className="spin" />
      {label}
    </div>
  )
}

export function ProgressBar({ value, tone = 'green' }) {
  const width = Math.max(0, Math.min(100, Number(value) || 0))
  return (
    <div className="progress" role="progressbar" aria-valuenow={width} aria-valuemin={0} aria-valuemax={100}>
      <div className={cx('progress-fill', `progress-${tone}`)} style={{ width: `${width}%` }} />
    </div>
  )
}

/* ---------- Forms ---------- */

export function Field({ label, hint, children, className }) {
  return (
    <label className={cx('field', className)}>
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  )
}

export function Segmented({ options, value, onChange, label }) {
  return (
    <div className="segmented" role="tablist" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          role="tab"
          aria-selected={value === option.value}
          className={cx('segmented-item', value === option.value && 'active')}
          onClick={() => onChange(option.value)}
        >
          {option.label}
          {option.count !== undefined && <span className="segmented-count">{option.count}</span>}
        </button>
      ))}
    </div>
  )
}

/* Drag & drop file picker for CSVs */
export function FileDrop({ file, onFile, disabled, accept = '.csv,text/csv', hint = 'CSV files only' }) {
  const inputRef = useRef(null)
  const [dragging, setDragging] = useState(false)

  function pick(files) {
    const selected = files?.[0]
    if (selected) onFile(selected)
  }

  return (
    <div
      className={cx('file-drop', dragging && 'dragging', file && 'has-file', disabled && 'disabled')}
      onClick={() => !disabled && inputRef.current?.click()}
      onKeyDown={(event) => {
        if (!disabled && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault()
          inputRef.current?.click()
        }
      }}
      onDragOver={(event) => {
        event.preventDefault()
        if (!disabled) setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault()
        setDragging(false)
        if (!disabled) pick(event.dataTransfer.files)
      }}
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-label={file ? `Selected file ${file.name}. Click to replace.` : 'Choose a CSV file'}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        hidden
        onChange={(event) => {
          pick(event.target.files)
          event.target.value = ''
        }}
      />
      <span className="file-drop-icon">{file ? <FileSpreadsheet size={22} /> : <Upload size={22} />}</span>
      {file ? (
        <div>
          <strong>{file.name}</strong>
          <span>{(file.size / 1024).toFixed(1)} KB · click or drop to replace</span>
        </div>
      ) : (
        <div>
          <strong>
            Drop a file here or <u>browse</u>
          </strong>
          <span>{hint}</span>
        </div>
      )}
    </div>
  )
}

/* ---------- Tables ---------- */

export function Pagination({ page, pageSize, total, onPageChange, disabled }) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const from = total === 0 ? 0 : page * pageSize + 1
  const to = Math.min((page + 1) * pageSize, total)

  return (
    <div className="pagination">
      <span>{total === 0 ? 'No records' : `${from}–${to} of ${total.toLocaleString('en-US')}`}</span>
      <div className="pagination-controls">
        <button onClick={() => onPageChange(page - 1)} disabled={disabled || page === 0} aria-label="Previous page">
          <ChevronLeft size={16} />
        </button>
        <span>
          Page {page + 1} of {totalPages}
        </span>
        <button onClick={() => onPageChange(page + 1)} disabled={disabled || page >= totalPages - 1} aria-label="Next page">
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  )
}

export function ChartTooltip({ active, payload, label, formatter, labelFormatter }) {
  if (!active || !payload?.length) return null
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-label">{labelFormatter ? labelFormatter(label, payload) : label}</div>
      {payload.map((item) => (
        <div className="chart-tooltip-row" key={item.dataKey ?? item.name}>
          <span className="chart-tooltip-dot" style={{ background: item.color || item.payload?.fill }} />
          <span>{item.name}</span>
          <strong>{formatter ? formatter(item.value) : item.value}</strong>
        </div>
      ))}
    </div>
  )
}
