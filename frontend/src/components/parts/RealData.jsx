// The reality check: both methods, and a longer brand list, on 200 random NASA purchases, answers written by reading.
import { useEffect, useState } from 'react'

import { Alert, Badge, Card, CardHeader, Skeleton } from '../ui.jsx'
import { formatPercent } from '../../lib/format.js'
import { NAMES } from '../../lib/partMethods.js'
import { getPartNumberRealData } from '../../services/api.js'
import RowsCard from './RowsCard.jsx'

const share = (part, whole) => (whole ? formatPercent((part / whole) * 100, 0) : '—')

function Scores({ scores }) {
  const rows = [
    ['Both right', (s) => <strong>{formatPercent(s.accuracy * 100, 1)}</strong>],
    ['Brands found', (s) => `${s.brand_found} of ${s.with_brand}`],
    ['Part numbers found', (s) => `${s.part_found} of ${s.with_part}`],
    ['When it names a brand, it is right', (s) => share(s.brand_given_right, s.brand_given)],
    ['Gave an answer where there is none', (s) => `${s.made_up} times`],
  ]

  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th aria-label="Measure" />
            <th style={{ width: '24%' }}>
              Longer brand list <Badge tone="lavender">In use</Badge>
            </th>
            <th style={{ width: '22%' }}>First brand list</th>
            <th style={{ width: '20%' }}>{NAMES.model}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, show]) => (
            <tr key={label}>
              <td className="muted cell-wrap">{label}</td>
              <td>{show(scores.longer)}</td>
              <td>{show(scores.rules)}</td>
              <td>{show(scores.model)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// The rows table shows the list the app uses.
const withLongerList = (row) => ({
  ...row,
  rules_brand: row.longer_brand,
  rules_part_number: row.longer_part_number,
  rules_right: row.longer_right,
})

export default function RealData() {
  const [state, setState] = useState({ data: null, error: '' })
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    getPartNumberRealData()
      .then((data) => active && setState({ data, error: '' }))
      .catch((err) => active && setState({ data: null, error: err.message || 'Unable to load the real data check.' }))
    return () => {
      active = false
    }
  }, [reload])

  if (state.error) {
    return (
      <Alert
        onRetry={() => {
          setState({ data: null, error: '' })
          setReload((n) => n + 1)
        }}
      >
        {state.error}
      </Alert>
    )
  }

  const { data } = state

  return (
    <div className="stack">
      <Card className="card-flush">
        <CardHeader
          title="Real NASA purchases"
          subtitle={data && `200 random descriptions · leaving everything blank would score ${formatPercent(data.scores.nothing.accuracy * 100, 1)}`}
          tip="Many real descriptions name no brand or part number, so blank is often the right answer. The right answers were written by reading each description before any method ran. The longer list adds names from Supplier Matching and was finished before this sample was read."
        />
        {data ? <Scores scores={data.scores} /> : <Skeleton style={{ height: 240, margin: '0 20px 20px' }} />}
      </Card>
      <RowsCard
        title="All 200 descriptions"
        tip="Where a description is unclear or names two products, more than one answer counts as right."
        rows={data?.rows.map(withLongerList)}
        stateKey="partNumbers.realRows"
      />
    </div>
  )
}
