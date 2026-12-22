// Results of Module 7: brand list + patterns vs a trained model, on the same 300 descriptions.
import { useEffect, useState } from 'react'
import { CircleCheck, Gauge, ListChecks, Sparkles, Target } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

import { Alert, Badge, Card, CardHeader, ChartTooltip, ProgressBar, Segmented, Skeleton, StatTile } from '../ui.jsx'
import { formatNumber, formatPercent } from '../../lib/format.js'
import { usePageState } from '../../lib/pageState.js'
import { useChartTheme } from '../../lib/theme.js'
import { NAMES } from '../../lib/partMethods.js'
import { getPartNumberPredictions, getPartNumberSummary } from '../../services/api.js'
import RealData from './RealData.jsx'
import RowsCard from './RowsCard.jsx'

const pct = (value, digits = 1) => (value == null ? '—' : formatPercent(value * 100, digits))

function CompareTable({ methods }) {
  const [a, b] = methods
  const rows = [
    ['Both right', (m) => <Accuracy value={m.accuracy} best={m.accuracy === Math.max(a.accuracy, b.accuracy)} />],
    ['Brand right', (m) => pct(m.brand_accuracy)],
    ['Part number right', (m) => pct(m.part_accuracy)],
    ['Time per description', (m) => `${m.ms_per_item.toFixed(2)} ms`],
    ['Cost to run', (m) => (Number(m.running_cost_usd) === 0 ? 'Free' : `$${m.running_cost_usd}`)],
    ['Examples needed', (m) => (m.examples_needed ? formatNumber(m.examples_needed) : 'None')],
    ['Upkeep', (m) => m.upkeep],
  ]

  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th style={{ width: 170 }} aria-label="Measure" />
            {methods.map((m) => (
              <th key={m.key}>
                {NAMES[m.key]} {m.key === 'rules' && <Badge tone="lavender">Recommended</Badge>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, show]) => (
            <tr key={label}>
              <td className="muted">{label}</td>
              {methods.map((m) => (
                <td key={m.key} className="cell-wrap">
                  {show(m)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Accuracy({ value, best }) {
  return (
    <div className="bar-cell">
      <ProgressBar value={value * 100} tone={best ? 'green' : 'amber'} />
      <span className="mono">{pct(value)}</span>
    </div>
  )
}

// Short names, so the chart also fits a phone.
const SHORT = {
  simple: 'Simple',
  labelled: 'Labelled (P/N)',
  specs: 'Sizes and specs',
  other_codes: 'Other codes',
  digits_only: 'Only digits',
  new_brand: 'New brand',
  two_meanings: 'Everyday word',
  two_brands: 'Two brands',
  messy: 'Messy typing',
  missing: 'Missing value',
}

function SituationChart({ situations }) {
  const chart = useChartTheme()
  const data = situations.map((s) => ({
    name: SHORT[s.situation] || s.label,
    label: s.label,
    rules: s.rules_right / s.rows,
    model: s.model_right / s.rows,
  }))

  return (
    <div style={{ height: 430 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }} barGap={2} barCategoryGap="26%">
          <CartesianGrid horizontal={false} stroke={chart.grid} />
          <XAxis
            type="number"
            domain={[0, 1]}
            ticks={[0, 0.25, 0.5, 0.75, 1]}
            tickLine={false}
            axisLine={false}
            tick={{ fill: chart.axis, fontSize: 11.5 }}
            tickFormatter={(v) => `${Math.round(v * 100)}%`}
          />
          <YAxis type="category" dataKey="name" width={118} tickLine={false} axisLine={false} tick={{ fill: chart.axis, fontSize: 12 }} />
          <Tooltip
            cursor={{ fill: chart.grid, opacity: 0.45 }}
            content={<ChartTooltip formatter={(v) => `${pct(v, 0)} right`} labelFormatter={(name) => data.find((d) => d.name === name)?.label || name} />}
          />
          <Legend verticalAlign="top" align="left" height={32} iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12.5 }} />
          <Bar dataKey="rules" name={NAMES.rules} fill={chart.compare[0]} radius={[0, 4, 4, 0]} maxBarSize={11} isAnimationActive={false} />
          <Bar dataKey="model" name={NAMES.model} fill={chart.compare[1]} radius={[0, 4, 4, 0]} maxBarSize={11} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

function Reasons({ reasons }) {
  return (
    <div className="table-wrap table-wrap-fit" style={{ '--fit-offset': '470px' }}>
      <table className="table">
        <thead>
          <tr>
            <th>Why it failed</th>
            <th style={{ width: 80 }}>Times</th>
            <th>Example</th>
            <th style={{ width: 230 }}>Right answer → it said</th>
          </tr>
        </thead>
        <tbody>
          {reasons.map((r) => (
            <tr key={`${r.field}-${r.reason}`}>
              <td className="cell-wrap">
                <strong>{r.reason}</strong>
              </td>
              <td className="mono">{r.times}</td>
              <td className="cell-wrap">{r.example}</td>
              <td className="cell-wrap">
                <div className="cell-stack">
                  <strong>{r.answer || '(blank)'}</strong>
                  <small>→ {r.found || '(nothing)'}</small>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function AllRows() {
  const [state, setState] = useState({ rows: null, error: '' })
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    getPartNumberPredictions()
      .then((data) => active && setState({ rows: data.rows, error: '' }))
      .catch((err) => active && setState({ rows: null, error: err.message || 'Unable to load the descriptions.' }))
    return () => {
      active = false
    }
  }, [reload])

  if (state.error) {
    return (
      <Alert
        onRetry={() => {
          setState({ rows: null, error: '' })
          setReload((n) => n + 1)
        }}
      >
        {state.error}
      </Alert>
    )
  }

  return (
    <RowsCard
      title="All descriptions"
      tip="Every made-up description, its right answer, and what each method said. Capitals, spaces and dashes are ignored when scoring."
      rows={state.rows}
      stateKey="partNumbers.rows"
    />
  )
}

export default function ExtractionResults() {
  const [state, setState] = useState({ loading: true, data: null, error: '' })
  const [section, setSection] = usePageState('partNumbers.section', 'compare')
  const [method, setMethod] = usePageState('partNumbers.failMethod', 'rules')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    getPartNumberSummary()
      .then((data) => active && setState({ loading: false, data, error: '' }))
      .catch((err) => active && setState({ loading: false, data: null, error: err.message || 'Unable to load the results.' }))
    return () => {
      active = false
    }
  }, [reload])

  if (state.error) {
    return (
      <Alert
        onRetry={() => {
          setState({ loading: true, data: null, error: '' })
          setReload((n) => n + 1)
        }}
      >
        {state.error}
      </Alert>
    )
  }

  const { loading, data } = state
  const rules = data?.methods.find((m) => m.key === 'rules')
  const model = data?.methods.find((m) => m.key === 'model')
  const newBrand = data?.situations.find((s) => s.situation === 'new_brand')

  return (
    <>
      <div className="stat-grid">
        <StatTile
          tone="mint"
          icon={Target}
          label="Brand list + patterns"
          value={pct(rules?.accuracy)}
          hint={rules && `${rules.both_right} of ${data.descriptions} right`}
          tip="Looks brands up in a list and finds part numbers by their shape. Right means both the brand and the part number are right."
          loading={loading}
        />
        <StatTile
          tone="peach"
          icon={Sparkles}
          label="Trained model"
          value={pct(model?.accuracy)}
          hint={model && `${model.both_right} of ${data.descriptions} right`}
          tip="A spaCy model that learned from practice sentences. It never saw these 300."
          loading={loading}
        />
        <StatTile
          tone="sky"
          icon={Gauge}
          label="Patterns are faster"
          value={rules ? `${Math.round(model.ms_per_item / rules.ms_per_item)}×` : ''}
          hint="Both take under 1 ms each"
          tip={rules && `${rules.ms_per_item.toFixed(2)} ms against ${model.ms_per_item.toFixed(2)} ms per description, on the same computer`}
          loading={loading}
        />
        <StatTile
          tone="lavender"
          icon={ListChecks}
          label="Brands never seen before"
          value={newBrand ? `${newBrand.rules_right} vs ${newBrand.model_right}` : ''}
          hint={newBrand && `right of ${newBrand.rows}, patterns vs model`}
          tip="The one situation the model handles better: a list can't know a brand that isn't on it."
          loading={loading}
        />
      </div>

      <div className="section-tabs">
        <Segmented
          label="Results sections"
          value={section}
          onChange={setSection}
          options={[
            { value: 'compare', label: 'Compare' },
            { value: 'situations', label: 'By situation' },
            { value: 'failures', label: 'When they fail' },
            { value: 'rows', label: 'All descriptions' },
            { value: 'real', label: 'Real NASA data' },
          ]}
        />
      </div>

      {section === 'compare' && (
        <div className="stack">
          <Card className="card-flush">
            <CardHeader
              title="Compare the methods"
              tip="Both methods were finished first. Then the 300 descriptions were written, and each method was scored on them once."
              actions={data && data.chance_of_luck < 0.01 && <Badge tone="green" icon={CircleCheck}>Clear winner, not luck</Badge>}
            />
            {loading ? <Skeleton style={{ height: 300, margin: '0 20px 20px' }} /> : <CompareTable methods={data.methods} />}
          </Card>
          <Card>
            <CardHeader title="Recommendation" />
            {loading ? <Skeleton style={{ height: 90 }} /> : <p className="recommendation">{data.recommendation}</p>}
          </Card>
        </div>
      )}

      {section === 'situations' && (
        <Card>
          <CardHeader
            title="Accuracy by situation"
            subtitle="30 descriptions each"
            tip="The test covers 10 situations equally, including rare hard ones. Real purchases have more simple cases, so read these bars one by one."
          />
          {loading ? <Skeleton style={{ height: 430 }} /> : <SituationChart situations={data.situations} />}
        </Card>
      )}

      {section === 'failures' && (
        <Card className="card-flush">
          <CardHeader
            title="When each method fails"
            tip="Every wrong brand or part number, grouped by cause. One description can count twice: once for its brand, once for its part number."
            actions={
              <Segmented
                label="Method"
                value={method}
                onChange={setMethod}
                options={[
                  { value: 'rules', label: 'Patterns' },
                  { value: 'model', label: 'Model' },
                ]}
              />
            }
          />
          {loading ? <Skeleton style={{ height: 320, margin: '0 20px 20px' }} /> : <Reasons reasons={data.reasons.filter((r) => r.method === method)} />}
        </Card>
      )}

      {section === 'rows' && <AllRows />}

      {section === 'real' && <RealData />}
    </>
  )
}
