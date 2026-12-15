// Bonus for Module 5: the keyword rules, the TF-IDF model the app uses and two
// embedding-based models, compared on the same test set for accuracy, speed and cost.
import { useEffect, useState } from 'react'
import { CircleCheck } from 'lucide-react'

import { Alert, Badge, Card, CardHeader, ProgressBar, Skeleton } from '../ui.jsx'
import { formatPercent } from '../../lib/format.js'
import { getProductClassificationComparison } from '../../services/api.js'

const pct = (value) => (value == null ? '—' : formatPercent(value * 100, 1))

// The model the Classify view uses.
const IN_USE = 'TF-IDF'

function speed(ms) {
  if (ms == null) return '—'
  if (ms < 1) return '< 1 ms'
  return `${Math.round(ms)} ms`
}

function size(mb) {
  if (!mb) return '—'
  return mb < 1 ? '< 1 MB' : `${Math.round(mb)} MB`
}

export default function ModelComparison() {
  const [state, setState] = useState({ loading: true, data: null, error: '' })
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    getProductClassificationComparison()
      .then((data) => active && setState({ loading: false, data, error: '' }))
      .catch((err) => active && setState({ loading: false, data: null, error: err.message || 'Unable to load the comparison.' }))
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

  const rows = state.data?.approaches || []
  const best = rows.reduce((top, r) => (top == null || r.test_accuracy > top.test_accuracy ? r : top), null)

  return (
    <Card className="card-flush">
      <CardHeader
        title="Compare models"
        subtitle="Same 1,705 test descriptions for every approach"
        tip="Embeddings turn a whole description into numbers that capture its meaning, so similar purchases match even with different words. TF-IDF only counts the exact words. Speed is the time to classify one description on this computer; size is what must be stored; none of them costs money to run. The app keeps TF-IDF: combining it with embeddings gains about 3.5 points but is over 100 times slower and needs a 65 MB model download."
        actions={best && <Badge tone="green" icon={CircleCheck}>Most accurate: {best.approach}</Badge>}
      />
      {state.loading ? (
        <Skeleton style={{ height: 260, margin: '0 20px 20px' }} />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Approach</th>
                <th style={{ width: 220 }}>Test accuracy</th>
                <th style={{ width: 150 }}>High confidence</th>
                <th style={{ width: 120 }}>Speed</th>
                <th style={{ width: 90 }}>Size</th>
                <th style={{ width: 90 }}>Cost</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.approach}>
                  <td>
                    <div className="cell-stack">
                      <strong>
                        {r.approach} {r.approach === IN_USE && <Badge tone="lavender">In use</Badge>}
                      </strong>
                      <small>{r.notes}</small>
                    </div>
                  </td>
                  <td>
                    <div className="bar-cell">
                      <ProgressBar value={r.test_accuracy * 100} tone={r === best ? 'green' : 'accent'} />
                      <span className="mono">{pct(r.test_accuracy)}</span>
                    </div>
                  </td>
                  <td>
                    {r.high_accuracy == null ? (
                      <span className="muted">No confidence</span>
                    ) : (
                      <div className="cell-stack">
                        <strong>{pct(r.high_accuracy)} right</strong>
                        <small>{formatPercent(r.high_share * 100, 0)} of answers</small>
                      </div>
                    )}
                  </td>
                  <td className="mono">{speed(r.predict_ms_per_item)}</td>
                  <td className="mono">{size(r.model_size_mb)}</td>
                  <td>Free</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}
