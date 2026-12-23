// How well the mapper does: the brief's 20 files, then 20 files it had never seen.
import { useEffect, useState } from 'react'
import { FileCheck2, FilePlus2, ShieldCheck, UserRound } from 'lucide-react'

import { Alert, Badge, Card, CardHeader, ProgressBar, Skeleton, StatTile } from '../ui.jsx'
import { formatPercent, humanize } from '../../lib/format.js'
import { getMapperResults } from '../../services/api.js'

const TARGET = 90
const share = (s) => (s.right / s.headers) * 100

function Bar({ result, best }) {
  return (
    <div className="bar-cell">
      <ProgressBar value={share(result)} tone={best ? 'green' : 'amber'} />
      <span className="mono">{formatPercent(share(result))}</span>
    </div>
  )
}

function Comparison({ data }) {
  const rows = [
    ["The brief's 20 files", data.first],
    ['20 new files', data.new],
  ]

  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>Headers mapped correctly</th>
            <th style={{ width: '32%' }}>
              Word rules <Badge tone="lavender">In use</Badge>
            </th>
            <th style={{ width: '32%' }}>Spelling match</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, set]) => (
            <tr key={label}>
              <td className="strong">{label}</td>
              {['rules', 'original'].map((method) => (
                <td key={method}>
                  <div className="cell-stack">
                    <Bar result={set[method]} best={method === 'rules'} />
                    <small>
                      {set[method].wrong} wrong · {set[method].review} left for a person
                    </small>
                  </div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function MapperResults() {
  const [state, setState] = useState({ data: null, error: '' })
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    getMapperResults()
      .then((data) => active && setState({ data, error: '' }))
      .catch((err) => active && setState({ data: null, error: err.message || 'Unable to load the results.' }))
    return () => {
      active = false
    }
  }, [reload])

  const { data, error } = state

  if (error) {
    return (
      <Alert
        onRetry={() => {
          setState({ data: null, error: '' })
          setReload((n) => n + 1)
        }}
      >
        {error}
      </Alert>
    )
  }

  const loading = !data
  const first = data?.first.rules
  const fresh = data?.new.rules

  return (
    <div className="stack">
      <div className="stat-grid" style={{ marginBottom: 0 }}>
        <StatTile
          tone="mint"
          icon={FileCheck2}
          label="The brief's 20 files"
          value={first && formatPercent(share(first), 0)}
          hint={`Target ${TARGET}%`}
          tip={first && `${first.right} of ${first.headers} headers mapped correctly. The rules were improved while looking at these files.`}
          loading={loading}
        />
        <StatTile
          tone="sky"
          icon={FilePlus2}
          label="20 new files"
          value={fresh && formatPercent(share(fresh), 0)}
          hint={fresh && `${fresh.right} of ${fresh.headers} headers`}
          tip="The fair test: these files were written after the rules were finished, and scored once."
          loading={loading}
        />
        <StatTile
          tone="lavender"
          icon={ShieldCheck}
          label="Mapped wrong"
          value={fresh && String(first.wrong + fresh.wrong + data.other_columns_mapped)}
          hint="In all 40 files"
          tip={data && `It also left all ${data.other_columns} unrelated columns alone, such as Vendor ID or Tax Code.`}
          loading={loading}
        />
        <StatTile
          tone="peach"
          icon={UserRound}
          label="Left for a person"
          value={fresh && String(fresh.review)}
          hint={fresh && `Of ${fresh.headers} in the new files`}
          tip="When a header is unclear, the tool asks instead of guessing."
          loading={loading}
        />
      </div>

      <Card className="card-flush">
        <CardHeader
          title="Two methods compared"
          tip="Word rules decide from what the words mean and check the numbers. Spelling match looks for the most similar known header."
        />
        {data ? <Comparison data={data} /> : <Skeleton style={{ height: 150, margin: '0 20px 20px' }} />}
      </Card>

      <Card className="card-flush">
        <CardHeader title="Headers it asked about" tip="From the 20 new files. They are too general, or use a word the rules don't know." />
        {data ? (
          <div className="table-wrap">
            <table className="table">
              <tbody>
                {data.asked.map((row) => (
                  <tr key={row.field}>
                    <td className="strong" style={{ width: '28%' }}>
                      {humanize(row.field)}
                    </td>
                    <td className="cell-wrap">{row.headers.join(' · ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Skeleton style={{ height: 240, margin: '0 20px 20px' }} />
        )}
      </Card>
    </div>
  )
}
