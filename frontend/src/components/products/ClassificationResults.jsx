// Results of Module 5: how accurate the classifier is on 1,705 test descriptions it never
// saw, how the confidence levels were chosen, and which categories get mixed up.
import { useEffect, useState } from 'react'
import { CircleAlert, CircleCheck, FlaskConical, ShieldCheck, Target } from 'lucide-react'
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

import { Alert, Badge, Card, CardHeader, ChartTooltip, EmptyState, ProgressBar, Segmented, Skeleton, StatTile } from '../ui.jsx'
import { formatNumber, formatPercent } from '../../lib/format.js'
import { usePageState } from '../../lib/pageState.js'
import { useChartTheme } from '../../lib/theme.js'
import { getProductClassificationMistakes, getProductClassificationSummary } from '../../services/api.js'
import { LEVEL_TONE } from '../../lib/confidenceLevels.js'
import ModelComparison from './ModelComparison.jsx'

const pct = (value, digits = 1) => (value == null ? '—' : formatPercent(value * 100, digits))

const LEVEL_MEANING = { High: 'Trust it', Medium: 'Spot-check', Low: 'Send to a person' }

function CutoffChart({ data, high, medium }) {
  const chart = useChartTheme()
  const shown = data.filter((d) => d.accuracy_at_or_above != null && d.threshold >= 0.15)

  return (
    <div className="chart-box">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={shown} margin={{ top: 18, right: 16, left: -8, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={chart.grid} />
          <XAxis
            dataKey="threshold"
            type="number"
            domain={[0.15, 0.95]}
            ticks={[0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]}
            tickLine={false}
            axisLine={false}
            tick={{ fill: chart.axis, fontSize: 11.5 }}
            tickFormatter={(v) => `${Math.round(v * 100)}%`}
          />
          <YAxis
            domain={[0.6, 1]}
            ticks={[0.6, 0.7, 0.8, 0.9, 1]}
            tickLine={false}
            axisLine={false}
            width={48}
            tick={{ fill: chart.axis, fontSize: 11.5 }}
            tickFormatter={(v) => `${Math.round(v * 100)}%`}
          />
          <Tooltip
            cursor={{ stroke: chart.axis, strokeDasharray: '3 3' }}
            content={
              <ChartTooltip
                formatter={(v) => `${pct(v)} right`}
                labelFormatter={(v) => `Model ${Math.round(v * 100)}% sure or more`}
              />
            }
          />
          <ReferenceLine x={medium} stroke={chart.axis} strokeDasharray="4 4" label={{ value: `Medium ${Math.round(medium * 100)}%`, position: 'insideBottomLeft', fill: chart.axis, fontSize: 11.5 }} />
          <ReferenceLine x={high} stroke={chart.highlight} strokeWidth={1.5} label={{ value: `High ${Math.round(high * 100)}%`, position: 'insideBottomLeft', fill: chart.highlight, fontSize: 11.5 }} />
          <Line type="monotone" dataKey="accuracy_at_or_above" name="Answers right" stroke={chart.compare[0]} strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

function CategoryTable({ categories }) {
  const rows = [...categories].sort((a, b) => b.items - a.items)

  return (
    <div className="table-wrap table-wrap-fit" style={{ '--fit-offset': '510px' }}>
      <table className="table">
        <thead>
          <tr>
            <th>Category</th>
            <th style={{ width: 100 }}>Test items</th>
            <th style={{ width: 130 }}>Keyword rules</th>
            <th style={{ width: 230 }}>Model</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.category}>
              <td>
                <strong>{c.category}</strong>
              </td>
              <td className="mono">{formatNumber(c.items)}</td>
              <td className="mono muted">{pct(c.baseline_accuracy)}</td>
              <td>
                <div className="bar-cell">
                  <ProgressBar value={(c.model_accuracy || 0) * 100} tone={c.model_accuracy >= 0.6 ? 'green' : c.model_accuracy >= 0.4 ? 'amber' : 'red'} />
                  <span className="mono">{pct(c.model_accuracy)}</span>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function MixUps({ pairs }) {
  return (
    <div className="table-wrap table-wrap-fit" style={{ '--fit-offset': '510px' }}>
      <table className="table">
        <thead>
          <tr>
            <th>Right answer</th>
            <th>Model said</th>
            <th style={{ width: 100 }}>Mistakes</th>
            <th style={{ width: 150 }}>Of that category</th>
          </tr>
        </thead>
        <tbody>
          {pairs.map((p) => (
            <tr key={`${p.actual}-${p.predicted}`}>
              <td>
                <strong>{p.actual}</strong>
              </td>
              <td>{p.predicted}</td>
              <td className="mono">{formatNumber(p.mistakes)}</td>
              <td className="mono muted">{pct(p.share_of_actual)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function ExampleMistakes({ examples }) {
  return (
    <div className="table-wrap table-wrap-fit" style={{ '--fit-offset': '510px' }}>
      <table className="table">
        <thead>
          <tr>
            <th>Description</th>
            <th style={{ width: 230 }}>Right answer → model said</th>
            <th style={{ width: 110 }}>Confidence</th>
            <th>Why</th>
          </tr>
        </thead>
        <tbody>
          {examples.map((m) => (
            <tr key={m.award_id_piid}>
              <td className="cell-wrap">
                <span className="clamp-2" title={m.description}>
                  {m.description}
                </span>
              </td>
              <td>
                <div className="cell-stack">
                  <strong>{m.actual}</strong>
                  <small>→ {m.predicted}</small>
                </div>
              </td>
              <td>
                <Badge tone={LEVEL_TONE[m.level]}>{pct(m.confidence, 0)}</Badge>
              </td>
              <td className="cell-wrap">{m.reason}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function ClassificationResults() {
  const [state, setState] = useState({ loading: true, summary: null, mistakes: null, error: '' })
  const [section, setSection] = usePageState('productClassification.resultsSection', 'categories')
  const [mistakeView, setMistakeView] = usePageState('productClassification.mistakeView', 'pairs')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    Promise.all([getProductClassificationSummary(), getProductClassificationMistakes()])
      .then(([summary, mistakes]) => active && setState({ loading: false, summary, mistakes, error: '' }))
      .catch((err) => active && setState({ loading: false, summary: null, mistakes: null, error: err.message || 'Unable to load the results.' }))
    return () => {
      active = false
    }
  }, [reload])

  if (state.error) {
    return (
      <Alert
        onRetry={() => {
          setState({ loading: true, summary: null, mistakes: null, error: '' })
          setReload((n) => n + 1)
        }}
      >
        {state.error}
      </Alert>
    )
  }

  const { loading, summary: s, mistakes } = state
  const m = s?.metrics
  const levels = Object.fromEntries((s?.levels || []).map((l) => [l.level, l]))
  const beatsEverywhere = s ? s.categories.filter((c) => c.items > 0).every((c) => c.model_accuracy > c.baseline_accuracy) : false
  const topPair = mistakes?.pairs?.[0]

  return (
    <>
      <div className="stat-grid">
        <StatTile
          tone="mint"
          icon={Target}
          label="Model accuracy"
          value={pct(m?.model_accuracy)}
          hint={m && `Keyword rules: ${pct(m.baseline_accuracy)}`}
          tip="Share of test descriptions put in the right category. The keyword rules are the simple baseline the model must beat."
          loading={loading}
        />
        <StatTile
          tone="sky"
          icon={ShieldCheck}
          label="High confidence"
          value={levels.High ? `${pct(levels.High.accuracy)} right` : ''}
          hint={levels.High && `${pct(levels.High.share_of_answers, 0)} of answers`}
          tip={s && `Answers where the model is at least ${Math.round(s.cutoffs.high * 100)}% sure`}
          loading={loading}
        />
        <StatTile
          tone="lavender"
          icon={FlaskConical}
          label="Test descriptions"
          value={m ? formatNumber(m.test_items) : ''}
          hint={m && `${formatNumber(m.training_items)} used for training`}
          tip="80% of the descriptions train the model; the other 20% are only used once, for these scores"
          loading={loading}
        />
        <StatTile
          tone="peach"
          icon={CircleAlert}
          label="Mistakes"
          value={mistakes ? formatNumber(mistakes.total) : ''}
          hint={topPair && `Most often: ${topPair.actual.split(' ')[0]} ↔ ${topPair.predicted.split(' ')[0]}`}
          tip="Test descriptions the model put in the wrong category"
          loading={loading}
        />
      </div>

      <div className="section-tabs">
        <Segmented
          label="Results sections"
          value={section}
          onChange={setSection}
          options={[
            { value: 'categories', label: 'By category' },
            { value: 'confidence', label: 'Confidence' },
            { value: 'mistakes', label: 'Mistakes' },
            { value: 'compare', label: 'Compare models' },
          ]}
        />
      </div>

      {section === 'categories' && (
        <Card className="card-flush">
          <CardHeader
            title="Accuracy by category"
            subtitle={s && `${s.categories.length} categories · ${formatNumber(m.test_items)} test descriptions`}
            tip="For each category: of the test descriptions that truly belong to it, the share each method got right. Categories come from NASA's official product codes."
            actions={s && <Badge tone={beatsEverywhere ? 'green' : 'amber'} icon={beatsEverywhere ? CircleCheck : undefined}>{beatsEverywhere ? 'Model wins in every category' : 'Model wins overall'}</Badge>}
          />
          {loading ? <Skeleton style={{ height: 320, margin: '0 20px 20px' }} /> : <CategoryTable categories={s.categories} />}
        </Card>
      )}

      {section === 'confidence' && (
        <Card>
          <CardHeader
            title="Choosing the confidence levels"
            tip="The line shows, on the training data, how often answers are right when the model is at least that sure. High starts where answers are right 90%+ of the time; Medium where the band below High is right 70%+. The test results below confirm the choice."
          />
          {loading ? (
            <Skeleton style={{ height: 280 }} />
          ) : (
            <>
              <CutoffChart data={s.cutoff_sweep} high={s.cutoffs.high} medium={s.cutoffs.medium} />
              <div className="compare-row compare-row-3">
                {s.levels.map((l) => (
                  <div className="compare-item" key={l.level}>
                    <span>
                      <Badge tone={LEVEL_TONE[l.level]}>{l.level}</Badge> {l.probability} sure
                    </span>
                    <strong>{pct(l.accuracy)} right</strong>
                    <small>
                      {pct(l.share_of_answers, 0)} of answers · {LEVEL_MEANING[l.level]}
                    </small>
                  </div>
                ))}
              </div>
            </>
          )}
        </Card>
      )}

      {section === 'compare' && <ModelComparison />}

      {section === 'mistakes' && (
        <Card className="card-flush">
          <CardHeader
            title="Mistakes and why"
            tip="Mix-ups: which categories the model confuses most. Examples: one mistake from each of the 10 most common mix-ups, the most confident one each time."
            actions={
              <Segmented
                label="Mistake view"
                value={mistakeView}
                onChange={setMistakeView}
                options={[
                  { value: 'pairs', label: 'Mix-ups' },
                  { value: 'examples', label: 'Examples', count: mistakes?.examples.length },
                ]}
              />
            }
          />
          {loading ? (
            <Skeleton style={{ height: 320, margin: '0 20px 20px' }} />
          ) : mistakes.pairs.length === 0 ? (
            <EmptyState compact icon={CircleCheck} title="No mistakes on the test set" />
          ) : mistakeView === 'pairs' ? (
            <MixUps pairs={mistakes.pairs} />
          ) : (
            <ExampleMistakes examples={mistakes.examples} />
          )}
        </Card>
      )}
    </>
  )
}
