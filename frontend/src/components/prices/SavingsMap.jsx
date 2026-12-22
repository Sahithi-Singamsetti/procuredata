// The biggest savings as blocks: size = possible savings, colour = how far above the normal price.
import { TrendingDown, TrendingUp } from 'lucide-react'
import { ResponsiveContainer, Tooltip, Treemap } from 'recharts'

import { formatDate, formatMoney, formatNumber, formatPercent, formatPriceEach } from '../../lib/format.js'
import { useChartTheme } from '../../lib/theme.js'

const STEPS = [
  { below: 0.25, label: 'Under 25% too much' },
  { below: 0.75, label: '25–75%' },
  { below: Infinity, label: 'Over 75%' },
]

// How much more than the normal price was paid: 0.5 = half as much again.
const overpaidShare = (row) => (row.cost_at_benchmark ? row.savings / row.cost_at_benchmark : 0)
const stepOf = (row) => STEPS.findIndex((step) => overpaidShare(row) < step.below)

function Block({ x, y, width, height, depth, row, scale, currency, onSelect }) {
  if (depth !== 1 || !row || width < 4 || height < 4) return null
  const { fill, text } = scale[stepOf(row)]
  const showValue = width > 54 && height > 34
  const nameLines = width > 84 ? Math.floor((height - 42) / 15) : 0
  const ChangeIcon = row.price_change === 'dropped' ? TrendingDown : TrendingUp

  return (
    <foreignObject x={x + 1.5} y={y + 1.5} width={Math.max(width - 3, 0)} height={Math.max(height - 3, 0)}>
      <button
        type="button"
        className="map-block"
        style={{ background: fill, color: text }}
        aria-label={`${row.item}: ${formatMoney(row.savings, currency)} possible savings. Open the price story.`}
        onClick={() => onSelect(row)}
      >
        {showValue && (
          <strong>
            {formatMoney(row.savings, currency, 0)}
            {row.price_change && width > 96 && <ChangeIcon size={14} />}
          </strong>
        )}
        {nameLines > 0 && <span style={{ WebkitLineClamp: nameLines }}>{row.item}</span>}
      </button>
    </foreignObject>
  )
}

function MapTooltip({ active, payload, currency }) {
  const row = payload?.[0]?.payload?.row
  if (!active || !row) return null

  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-label">{row.item}</div>
      {[
        ['Possible savings', formatMoney(row.savings, currency)],
        ['Normal price', formatPriceEach(row.benchmark_each, currency)],
        ['Paid too much by', formatPercent(overpaidShare(row) * 100, 0)],
        ['Overpaid purchases', formatNumber(row.overpaid_purchases)],
        ...(row.price_change ? [[`Price ${row.price_change}`, formatDate(row.price_change_date)]] : []),
      ].map(([name, value]) => (
        <div className="chart-tooltip-row" key={name}>
          <span>{name}</span>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  )
}

export default function SavingsMap({ rows, currency, onSelect }) {
  const { scale } = useChartTheme()
  const data = rows.map((row) => ({ name: `${row.item} ${row.year ?? ''}`, value: row.savings, row }))

  return (
    <div className="map-wrap">
      <div className="map-box">
        <ResponsiveContainer width="100%" height="100%">
          <Treemap
            data={data}
            dataKey="value"
            aspectRatio={1.4}
            isAnimationActive={false}
            content={<Block scale={scale} currency={currency} onSelect={onSelect} />}
          >
            <Tooltip content={<MapTooltip currency={currency} />} />
          </Treemap>
        </ResponsiveContainer>
      </div>
      <div className="map-legend">
        <span>Bigger block = bigger savings</span>
        {rows.some((row) => row.price_change) && (
          <span>
            <TrendingDown size={14} /> <TrendingUp size={14} /> Price changed during the year
          </span>
        )}
        {STEPS.map((step, i) => (
          <span key={step.label}>
            <i style={{ background: scale[i].fill }} />
            {step.label}
          </span>
        ))}
      </div>
    </div>
  )
}
