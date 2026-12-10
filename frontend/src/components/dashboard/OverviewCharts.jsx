
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
} from 'recharts'

const GREEN = '#087F5B'
const COLORS = ['#087F5B', '#65B891', '#A7D8BD', '#D4EBDD']

const formatCurrency = (value) =>
  `$${(Number(value || 0) / 1_000_000).toFixed(1)}M`

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null

  return (
    <div className="chart-tooltip">
      <strong>{label}</strong>
      <p>{formatCurrency(payload[0].value)}</p>
    </div>
  )
}

export default function OverviewCharts({ monthlySpending = [] }) {
  const monthlyData = monthlySpending.map((item) => ({
    month: item.month,
    spend: Number(item.total_spending || 0),
  }))

  const quarterlyData = [0, 1, 2, 3].map((quarter) => {
    const months = monthlyData.slice(quarter * 3, quarter * 3 + 3)

    return {
      quarter: `Q${quarter + 1}`,
      spend: months.reduce((sum, item) => sum + item.spend, 0),
    }
  })

  const positiveQuarters = quarterlyData.filter((item) => item.spend > 0)

  const hasMonthlyData = monthlyData.length > 0
  const hasQuarterlyData = positiveQuarters.length > 0

  return (
    <div className="overview-charts">
      <section className="panel chart-panel monthly-panel">
        <div className="panel-heading">
          <div>
            <h3>Monthly Spending Trend</h3>
            <p>Spending across the financial year</p>
          </div>
          <span className="chart-tag">Monthly</span>
        </div>

        <div className="chart-container">
          {hasMonthlyData ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={monthlyData}
                margin={{ top: 12, right: 12, left: 4, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="spendGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={GREEN} stopOpacity={0.25} />
                    <stop offset="95%" stopColor={GREEN} stopOpacity={0.01} />
                  </linearGradient>
                </defs>

                <CartesianGrid stroke="#E8EEE9" vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fill: '#758397', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(value) => `$${(value / 1_000_000).toFixed(0)}M`}
                  tick={{ fill: '#758397', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={55}
                />
                <Tooltip content={<CustomTooltip />} />

                <Area
                  type="monotone"
                  dataKey="spend"
                  stroke={GREEN}
                  strokeWidth={2.5}
                  fill="url(#spendGradient)"
                  activeDot={{ r: 5, fill: GREEN }}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <p className="chart-empty">No monthly spending data available.</p>
          )}
        </div>
      </section>

      <div className="chart-grid">
        <section className="panel chart-panel">
          <div className="panel-heading">
            <div>
              <h3>Quarterly Spending</h3>
              <p>Financial year breakdown</p>
            </div>
          </div>

          <div className="chart-container small-chart">
            {hasQuarterlyData ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={positiveQuarters}
                    dataKey="spend"
                    nameKey="quarter"
                    innerRadius="57%"
                    outerRadius="82%"
                    paddingAngle={4}
                  >
                    {positiveQuarters.map((entry, index) => (
                      <Cell
                        key={entry.quarter}
                        fill={COLORS[index % COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomTooltip />} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <p className="chart-empty">No quarterly data available.</p>
            )}
          </div>

          <div className="chart-legend">
            {positiveQuarters.map((item, index) => (
              <span key={item.quarter}>
                <i style={{ background: COLORS[index % COLORS.length] }} />
                {item.quarter}
              </span>
            ))}
          </div>
        </section>

        <section className="panel chart-panel">
          <div className="panel-heading">
            <div>
              <h3>Quarterly Comparison</h3>
              <p>Spend by quarter</p>
            </div>
          </div>

          <div className="chart-container small-chart">
            {hasQuarterlyData ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={quarterlyData}>
                  <CartesianGrid stroke="#E8EEE9" vertical={false} />
                  <XAxis
                    dataKey="quarter"
                    tick={{ fill: '#758397', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis hide />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar
                    dataKey="spend"
                    fill={GREEN}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={42}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p className="chart-empty">No quarterly data available.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
