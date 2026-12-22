// Drag from the normal price to the best quarter's price and see the possible savings change.
import { Area, AreaChart, CartesianGrid, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

import { Button, Card, CardHeader, ChartTooltip } from '../ui.jsx'
import { formatMoney, formatNumber, formatPercent } from '../../lib/format.js'
import { usePageState } from '../../lib/pageState.js'
import { useChartTheme } from '../../lib/theme.js'

const START = 50

export default function WhatIf({ targets, currency }) {
  const chart = useChartTheme()
  const [percentile, setPercentile] = usePageState('priceBenchmarking.target', START)

  const points = targets.map((t) => ({ ...t, effort: START - t.percentile }))
  const max = points.at(-1).effort
  const start = points[0]
  const now = points.find((p) => p.percentile === percentile) || start
  const extra = now.savings - start.savings

  return (
    <Card>
      <CardHeader
        title="What if we aimed for a better price?"
        tip="The normal price is the median: half of the purchases cost that much or less. Moving right aims for a price fewer purchases got, so the savings grow but are harder to reach."
        actions={
          now !== start && (
            <Button variant="ghost" size="sm" onClick={() => setPercentile(START)}>
              Reset
            </Button>
          )
        }
      />
      <div className="whatif">
        <div className="whatif-result" aria-live="polite">
          <span>Possible savings</span>
          <strong>{formatMoney(now.savings, currency, 0)}</strong>
          <small>{extra > 0 ? `${formatMoney(extra, currency, 0)} more than at the normal price` : 'At the normal price'}</small>
          <dl>
            <div>
              <dt>Target price</dt>
              <dd>{now.percentile} in 100 purchases got it</dd>
            </div>
            <div>
              <dt>Of spend</dt>
              <dd>{formatPercent(now.share_of_spend * 100, 2)}</dd>
            </div>
            <div>
              <dt>Purchases to improve</dt>
              <dd>{formatNumber(now.overpaid_purchases)}</dd>
            </div>
          </dl>
        </div>
        <div>
          <div className="chart-box whatif-chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={points} margin={{ top: 14, right: 10, left: 10, bottom: 0 }}>
                <defs>
                  <linearGradient id="whatif-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={chart.compare[0]} stopOpacity={0.35} />
                    <stop offset="100%" stopColor={chart.compare[0]} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke={chart.grid} />
                <XAxis dataKey="effort" type="number" domain={[0, max]} hide />
                <YAxis hide domain={[0, 'dataMax']} />
                <Tooltip
                  cursor={{ stroke: chart.axis, strokeDasharray: '3 3' }}
                  content={<ChartTooltip formatter={(v) => formatMoney(v, currency, 0)} labelFormatter={(v) => `${START - v} in 100 purchases got this price`} />}
                />
                <Area type="monotone" dataKey="savings" name="Possible savings" stroke={chart.compare[0]} strokeWidth={2} fill="url(#whatif-fill)" isAnimationActive={false} />
                <ReferenceDot x={now.effort} y={now.savings} r={7} fill={chart.compare[0]} stroke={chart.tooltipBg} strokeWidth={3} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <input
            type="range"
            className="range"
            min={0}
            max={max}
            step={1}
            value={now.effort}
            onChange={(event) => setPercentile(START - Number(event.target.value))}
            aria-label="Target price"
            aria-valuetext={`A price ${now.percentile} in 100 purchases got`}
          />
          <div className="range-ends">
            <span>Normal price</span>
            <span>Best quarter’s price</span>
          </div>
        </div>
      </div>
    </Card>
  )
}
