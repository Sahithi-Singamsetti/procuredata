// Charts for the Spend Analytics page. Each one takes plain data and click handlers,
// so the page stays in charge of filtering.
import { useId, useState } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { ChartTooltip, Segmented } from '../ui.jsx'
import { cx } from '../../lib/cx.js'
import { formatSupplierName } from '../../lib/supplierName.js'
import { useChartTheme } from '../../lib/theme.js'
import { formatCompactCurrency, formatCurrency, formatPercent } from '../../lib/format.js'

const money = (v) => formatCurrency(v)
const compact = (v) => formatCompactCurrency(v)
// Short label for tight spaces: $1.7B, $486M.
const short = (v) => {
  const n = Number(v || 0)
  const abs = Math.abs(n)
  if (abs >= 1e9) return `$${(n / 1e9).toFixed(1)}B`
  if (abs >= 1e6) return `$${Math.round(n / 1e6)}M`
  if (abs >= 1e3) return `$${Math.round(n / 1e3)}K`
  return `$${Math.round(n)}`
}
const share = (part, whole) => (whole > 0 ? formatPercent((part / whole) * 100, 1) : '—')

/* ---------- Spend over time: monthly, running total or fiscal quarters ---------- */

// US federal fiscal years start in October: Oct–Dec is Q1 of the next year's FY.
function fiscalQuarter(month) {
  const [year, mon] = String(month).slice(0, 7).split('-').map(Number)
  const fy = mon >= 10 ? year + 1 : year
  const quarter = Math.floor(((mon + 2) % 12) / 3) + 1
  return { key: `${fy}-Q${quarter}`, label: `Q${quarter} FY${String(fy).slice(2)}` }
}

function toQuarters(monthly) {
  const quarters = []
  monthly.forEach((m) => {
    const q = fiscalQuarter(m.month)
    let entry = quarters.find((x) => x.key === q.key)
    if (!entry) {
      entry = { key: q.key, label: q.label, value: 0, months: [] }
      quarters.push(entry)
    }
    entry.value += m.value
    entry.months.push(m.month)
  })
  return quarters
}

const TREND_VIEWS = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'cumulative', label: 'Running total' },
  { value: 'quarterly', label: 'Quarters' },
]

export function TrendViewToggle({ value, onChange }) {
  return <Segmented label="Trend view" value={value} onChange={onChange} options={TREND_VIEWS} />
}

/**
 * monthly: [{ month: 'YYYY-MM-DD', label, value }]
 * onPickMonths(firstMonth, lastMonth, label) is called when a month or quarter is clicked.
 */
export function SpendTrendChart({ monthly, view, onPickMonths, height = 300 }) {
  const chart = useChartTheme()
  const gradientId = useId().replace(/:/g, '')

  if (view === 'quarterly') {
    const quarters = toQuarters(monthly)
    const peak = Math.max(...quarters.map((q) => q.value), 0)
    return (
      <div className="chart-box" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={quarters} margin={{ top: 26, right: 8, left: 0, bottom: 0 }} barCategoryGap="30%">
            <defs>
              <linearGradient id={`${gradientId}-q`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={chart.primary} stopOpacity={1} />
                <stop offset="100%" stopColor={chart.primary} stopOpacity={0.45} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke={chart.grid} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: chart.axis, fontSize: 12 }} />
            <YAxis tickLine={false} axisLine={false} width={60} tick={{ fill: chart.axis, fontSize: 11.5 }} tickFormatter={compact} />
            <Tooltip cursor={{ fill: chart.grid }} content={<ChartTooltip formatter={money} />} />
            <Bar
              dataKey="value"
              name="Net spend"
              radius={[10, 10, 4, 4]}
              className="chart-clickable"
              onClick={(entry) => {
                const q = entry?.payload ?? entry
                if (q?.months?.length) onPickMonths(q.months[0], q.months[q.months.length - 1], q.label)
              }}
            >
              {quarters.map((q) => (
                <Cell key={q.key} fill={q.value === peak ? chart.highlight : `url(#${gradientId}-q)`} />
              ))}
              <LabelList dataKey="value" position="top" formatter={compact} style={{ fill: chart.tooltipText, fontSize: 12, fontWeight: 700 }} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    )
  }

  const cumulative = view === 'cumulative'
  const totals = monthly.reduce((acc, m) => [...acc, (acc[acc.length - 1] || 0) + m.value], [])
  const data = monthly.map((m, i) => ({ ...m, plotted: cumulative ? totals[i] : m.value }))
  const values = data.map((d) => d.plotted)
  const average = values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0
  const peakIndex = data.reduce((best, d, i) => (best < 0 || d.plotted > data[best].plotted ? i : best), -1)
  const peak = peakIndex >= 0 ? data[peakIndex] : null
  // Keep the peak label inside the chart when the peak is the first or last month.
  const peakLabelPosition = peakIndex === data.length - 1 ? 'left' : peakIndex === 0 ? 'right' : 'top'

  return (
    <div className="chart-box" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={{ top: 24, right: 12, left: 0, bottom: 0 }}
          className="chart-clickable"
          onClick={(state) => {
            const point = data[Number(state?.activeIndex)]
            if (point) onPickMonths(point.month, point.month, point.label)
          }}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={chart.primary} stopOpacity={0.55} />
              <stop offset="100%" stopColor={chart.primary} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={chart.grid} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: chart.axis, fontSize: 11.5 }} />
          <YAxis tickLine={false} axisLine={false} width={60} tick={{ fill: chart.axis, fontSize: 11.5 }} tickFormatter={compact} />
          <Tooltip content={<ChartTooltip formatter={money} />} />
          {!cumulative && average > 0 && (
            <ReferenceLine
              y={average}
              stroke={chart.axis}
              strokeDasharray="5 5"
              label={{ value: `Avg ${compact(average)}`, position: 'insideTopLeft', fill: chart.axis, fontSize: 11, fontWeight: 600 }}
            />
          )}
          <Area
            type="monotone"
            dataKey="plotted"
            name={cumulative ? 'Spend to date' : 'Net spend'}
            stroke={chart.primary}
            strokeWidth={2.5}
            fill={`url(#${gradientId})`}
            dot={{ r: 3, strokeWidth: 0, fill: chart.primary }}
            activeDot={{ r: 6, strokeWidth: 3, stroke: chart.tooltipBg }}
          />
          {!cumulative && peak && (
            <ReferenceDot
              x={peak.label}
              y={peak.plotted}
              r={6}
              fill={chart.highlight}
              stroke={chart.tooltipBg}
              strokeWidth={3}
              label={{ value: `Peak ${compact(peak.plotted)}`, position: peakLabelPosition, offset: 12, fill: chart.tooltipText, fontSize: 11.5, fontWeight: 700 }}
            />
          )}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

/* ---------- Supplier concentration: how much of the spend sits with the biggest suppliers ---------- */

// Half-circle gauge made of stacked arcs (drawn by hand so it themes cleanly).
function arcPath(cx, cy, r, startFraction, endFraction) {
  const angle = (f) => Math.PI * (1 - f) // 0 → left end, 1 → right end
  const x1 = cx + r * Math.cos(angle(startFraction))
  const y1 = cy - r * Math.sin(angle(startFraction))
  const x2 = cx + r * Math.cos(angle(endFraction))
  const y2 = cy - r * Math.sin(angle(endFraction))
  // A half circle never needs the large-arc flag.
  return `M ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2}`
}

export function ConcentrationGauge({ suppliers, total, supplierCount }) {
  const chart = useChartTheme()
  const topOne = suppliers[0]?.value || 0
  const topTen = suppliers.reduce((sum, s) => sum + s.value, 0)
  const valid = total > 0
  const fOne = valid ? Math.min(1, Math.max(0, topOne / total)) : 0
  const fTen = valid ? Math.min(1, Math.max(fOne, topTen / total)) : 0
  const others = Math.max(0, Number(supplierCount || 0) - suppliers.length)

  return (
    <div className="gauge">
      <svg viewBox="0 0 220 128" className="gauge-svg" role="img" aria-label={`Top ${suppliers.length} suppliers hold ${share(topTen, total)} of spend`}>
        <path d={arcPath(110, 112, 88, 0, 1)} stroke="var(--surface-3)" strokeWidth="20" fill="none" strokeLinecap="round" />
        {fTen > 0 && <path d={arcPath(110, 112, 88, 0, fTen)} stroke={chart.primary} strokeWidth="20" fill="none" strokeLinecap="round" />}
        {fOne > 0 && <path d={arcPath(110, 112, 88, 0, fOne)} stroke={chart.highlight} strokeWidth="20" fill="none" strokeLinecap="round" />}
      </svg>
      <div className="gauge-center">
        <strong>{share(topTen, total)}</strong>
        <span>of spend with the top {suppliers.length || 10}</span>
      </div>
      <ul className="gauge-legend">
        <li>
          <i style={{ background: chart.highlight }} />
          <span className="clip" title={suppliers[0]?.name}>
            Largest: {formatSupplierName(suppliers[0]?.name) || '—'}
          </span>
          <b>{share(topOne, total)}</b>
        </li>
        {suppliers.length > 1 && (
          <li>
            <i style={{ background: chart.primary }} />
            <span>Next {suppliers.length - 1} suppliers</span>
            <b>{share(topTen - topOne, total)}</b>
          </li>
        )}
        <li>
          <i className="gauge-rest" />
          <span>All other suppliers{others ? ` (${others.toLocaleString()})` : ''}</span>
          <b>{share(Math.max(0, total - topTen), total)}</b>
        </li>
      </ul>
    </div>
  )
}

/* ---------- Top suppliers as a ranked leaderboard ---------- */

export function SupplierLeaderboard({ suppliers, total, active, onPick, columns = false }) {
  const max = Math.max(...suppliers.map((s) => s.value), 0)
  return (
    <ol className={columns ? 'leaderboard leaderboard-columns' : 'leaderboard'}>
      {suppliers.map((s, i) => (
        <li key={s.name}>
          <button
            type="button"
            className={cx('leader-row', active === s.name && 'active')}
            onClick={() => onPick(s.name)}
            aria-pressed={active === s.name}
            title={`${formatSupplierName(s.name)}: ${money(s.value)}. Click to filter.`}
          >
            <span className={cx('leader-rank', i < 3 && `leader-rank-${i + 1}`)}>{i + 1}</span>
            <span className="leader-main">
              <span className="leader-name">{formatSupplierName(s.name)}</span>
              <span className="leader-track">
                <span className="leader-fill" style={{ width: `${max > 0 ? Math.max(2, (Math.max(0, s.value) / max) * 100) : 0}%` }} />
              </span>
            </span>
            <span className="leader-value">
              <strong>{compact(s.value)}</strong>
              <small>{share(s.value, total)}</small>
            </span>
          </button>
        </li>
      ))}
    </ol>
  )
}

/* ---------- Top PSC categories as colour-matched columns ---------- */

export function CategoryColumns({ categories, active, onPick, height = 320 }) {
  const chart = useChartTheme()
  return (
    <div className="chart-box" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={categories} margin={{ top: 24, right: 4, left: 0, bottom: 0 }} barCategoryGap="22%">
          <CartesianGrid vertical={false} stroke={chart.grid} />
          <XAxis dataKey="name" tickLine={false} axisLine={false} interval={0} tick={{ fill: chart.axis, fontSize: 11, fontWeight: 600 }} />
          <YAxis tickLine={false} axisLine={false} width={56} tick={{ fill: chart.axis, fontSize: 11 }} tickFormatter={compact} />
          <Tooltip
            cursor={{ fill: chart.grid }}
            content={<ChartTooltip formatter={money} labelFormatter={(label, payload) => `${label} · ${payload?.[0]?.payload?.description || ''}`} />}
          />
          <Bar
            dataKey="value"
            name="Net spend"
            radius={[8, 8, 3, 3]}
            maxBarSize={56}
            className="chart-clickable"
            onClick={(entry) => {
              const name = entry?.payload?.name ?? entry?.name
              if (name) onPick(name)
            }}
          >
            {categories.map((c, i) => (
              <Cell
                key={c.name}
                fill={chart.series[i % chart.series.length]}
                fillOpacity={active && active !== c.name ? 0.35 : 1}
              />
            ))}
            <LabelList dataKey="value" position="top" formatter={short} style={{ fill: chart.axis, fontSize: 10, fontWeight: 700 }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

/* ---------- Category share donut with the total in the middle ---------- */

export function CategoryDonut({ categories, total, active, onPick }) {
  const chart = useChartTheme()
  const [hovered, setHovered] = useState(null)
  const topTotal = categories.reduce((sum, c) => sum + c.value, 0)
  const focus = hovered ?? categories.find((c) => c.name === active) ?? null

  return (
    <div className="donut-layout">
      <div className="donut-wrap">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={categories}
              dataKey="value"
              nameKey="name"
              innerRadius="64%"
              outerRadius="92%"
              paddingAngle={2}
              cornerRadius={6}
              stroke="none"
              className="chart-clickable"
              onMouseEnter={(entry) => setHovered(entry?.payload ?? entry)}
              onMouseLeave={() => setHovered(null)}
              onClick={(entry) => {
                const name = entry?.payload?.name ?? entry?.name
                if (name) onPick(name)
              }}
            >
              {categories.map((c, i) => (
                <Cell key={c.name} fill={chart.series[i % chart.series.length]} fillOpacity={active && active !== c.name ? 0.35 : 1} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="donut-center" aria-live="polite">
          {focus ? (
            <>
              <strong>{share(focus.value, topTotal)}</strong>
              <span>{focus.name}</span>
            </>
          ) : (
            <>
              <strong>{compact(topTotal)}</strong>
              <span>{share(topTotal, total)} of all spend</span>
            </>
          )}
        </div>
      </div>
      <div className="legend-list legend-columns">
        {categories.map((c, i) => (
          <button
            type="button"
            className={cx('legend-row', 'legend-row-button', active === c.name && 'active')}
            key={c.name}
            title={`${c.name} — ${c.description}`}
            aria-pressed={active === c.name}
            onMouseEnter={() => setHovered(c)}
            onMouseLeave={() => setHovered(null)}
            onClick={() => onPick(c.name)}
          >
            <span className="legend-swatch" style={{ background: chart.series[i % chart.series.length] }} />
            <span className="legend-name">
              <b>{c.name}</b> {c.description}
            </span>
            <span className="legend-value">{share(c.value, topTotal)}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
