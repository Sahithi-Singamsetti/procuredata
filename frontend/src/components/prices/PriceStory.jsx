// Every purchase of one item as a dot: when, at what price, and whether it was above the normal price.
import { TrendingDown, TrendingUp } from 'lucide-react'
import { CartesianGrid, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from 'recharts'

import { formatDate, formatNumber, formatPercent, formatPriceEach } from '../../lib/format.js'
import { useChartTheme } from '../../lib/theme.js'

const DAY = 24 * 3600 * 1000

const toTime = (day) => {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(year, month - 1, date).getTime()
}

/* The first of each month between two times; every second or third month when there are many. */
function monthTicks(from, to) {
  const ticks = []
  const month = new Date(new Date(from).getFullYear(), new Date(from).getMonth(), 1)
  while (month.getTime() <= to) {
    if (month.getTime() >= from) ticks.push(month.getTime())
    month.setMonth(month.getMonth() + 1)
  }
  const step = Math.ceil(ticks.length / 7)
  return ticks.filter((_, i) => i % step === 0)
}

/* Four or five round steps with some room above the highest price. */
function priceTicks(highest) {
  const rough = (highest * 1.15) / 4
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= rough)
  return [0, 1, 2, 3, 4].map((n) => n * step)
}

function DotTooltip({ active, payload, currency, unit }) {
  const point = payload?.[0]?.payload
  if (!active || !point) return null

  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-label">{formatDate(point.purchase_date)}</div>
      {[
        ['Price each', formatPriceEach(point.price_each, currency)],
        [unit === 'each' ? 'Units' : `Units (${unit})`, formatNumber(point.units)],
        ['Purchases', formatNumber(point.purchases)],
      ].map(([name, value]) => (
        <div className="chart-tooltip-row" key={name}>
          <span>{name}</span>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  )
}

export default function PriceStory({ item, points, currency }) {
  const chart = useChartTheme()
  const data = points.map((p) => ({ ...p, time: toTime(p.purchase_date) }))
  const times = data.map((p) => p.time)
  const from = Math.min(...times) - 5 * DAY
  const to = Math.max(...times) + 5 * DAY
  const ticks = priceTicks(Math.max(...data.map((p) => p.price_each)))
  const decimals = ticks[1] >= 1 && Number.isInteger(ticks[1]) ? 0 : Math.max(2, Math.ceil(-Math.log10(ticks[1])) + 1)
  const changeTime = item.price_change ? toTime(item.price_change_date) : null
  const dropped = item.price_change === 'dropped'

  return (
    <div className="story">
      <p className="story-line">
        {changeTime ? (
          <>
            {dropped ? <TrendingDown size={16} /> : <TrendingUp size={16} />}
            <span>
              <strong>
                The price {item.price_change} around {formatDate(item.price_change_date)}.
              </strong>{' '}
              {formatPercent(item.price_change_share * 100, 0)} of these savings come from {dropped ? 'before' : 'after'} that, when almost nobody got the
              lower price.
            </span>
          </>
        ) : (
          <span>
            <strong>
              {formatNumber(item.overpaid_purchases)} of {formatNumber(item.purchases_compared)} purchases
            </strong>{' '}
            cost more than the normal price, up to {formatPriceEach(item.highest_price, currency)}.
          </span>
        )}
      </p>
      <div className="chart-box story-chart" role="img" aria-label={`Price of each purchase of ${item.item} over time. The Purchases view lists the same overpaid purchases.`}>
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={chart.grid} />
            <XAxis
              dataKey="time"
              type="number"
              domain={[from, to]}
              ticks={monthTicks(from, to)}
              tickLine={false}
              axisLine={false}
              tick={{ fill: chart.axis, fontSize: 11.5 }}
              tickFormatter={(v) => new Date(v).toLocaleDateString('en-US', { month: 'short' })}
            />
            <YAxis
              dataKey="price_each"
              type="number"
              domain={[0, ticks.at(-1)]}
              ticks={ticks}
              tickLine={false}
              axisLine={false}
              width={62}
              tick={{ fill: chart.axis, fontSize: 11.5 }}
              tickFormatter={(v) => `${currency}${v.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`}
            />
            <ZAxis dataKey="units" type="number" range={[36, 640]} />
            <Tooltip cursor={false} content={<DotTooltip currency={currency} unit={item.base_unit} />} />
            {changeTime && <ReferenceLine x={changeTime} stroke={chart.axis} strokeDasharray="4 4" />}
            <ReferenceLine y={item.benchmark_each} stroke={chart.fair} strokeWidth={1.5} />
            <Scatter data={data.filter((p) => !p.overpaid)} fill={chart.fair} fillOpacity={0.4} stroke={chart.fair} strokeOpacity={0.8} isAnimationActive={false} />
            <Scatter
              data={data.filter((p) => p.overpaid)}
              shape="diamond"
              fill={chart.overpaid}
              fillOpacity={0.4}
              stroke={chart.overpaid}
              strokeOpacity={0.9}
              isAnimationActive={false}
            />
          </ScatterChart>
        </ResponsiveContainer>
      </div>
      <div className="map-legend">
        <span>
          <i className="story-dot" style={{ background: chart.fair }} />
          Normal price or less
        </span>
        <span>
          <i className="story-diamond" style={{ background: chart.overpaid }} />
          Overpaid
        </span>
        <span>
          <i className="story-rule" style={{ background: chart.fair }} />
          Normal price {formatPriceEach(item.benchmark_each, currency)}
        </span>
        <span>Bigger = more units</span>
      </div>
    </div>
  )
}
