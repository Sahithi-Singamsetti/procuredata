// Descriptions with the right answer and what each method said, filtered by who failed.
import { SearchX } from 'lucide-react'

import { Badge, Card, CardHeader, EmptyState, Pagination, Segmented, Skeleton } from '../ui.jsx'
import { usePageState } from '../../lib/pageState.js'
import { NAMES } from '../../lib/partMethods.js'

const PAGE_SIZE = 10

// The real NASA answers can hold several right values: "C160|(blank)".
const readable = (value) => (value ? value.split('|').join(' or ') : '—')

function Answer({ row, method }) {
  return (
    <td className="cell-wrap">
      <div className="cell-stack">
        <strong>
          {row[`${method}_brand`] || '—'} · {row[`${method}_part_number`] || '—'}
        </strong>
        <span>
          <Badge tone={row[`${method}_right`] ? 'green' : 'red'}>{row[`${method}_right`] ? 'Right' : 'Not right'}</Badge>
        </span>
      </div>
    </td>
  )
}

const FILTERS = {
  all: () => true,
  rules: (r) => !r.rules_right,
  model: (r) => !r.model_right,
}

export default function RowsCard({ title, tip, rows: allRows, stateKey }) {
  const [filter, setFilter] = usePageState(`${stateKey}.filter`, 'all')
  const [page, setPage] = usePageState(`${stateKey}.page`, 0)

  const rows = allRows?.filter(FILTERS[filter]) || []
  const shown = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
  const count = (key) => allRows?.filter(FILTERS[key]).length

  return (
    <Card className="card-flush">
      <CardHeader
        title={title}
        tip={tip}
        actions={
          <Segmented
            label="Which rows"
            value={filter}
            onChange={(value) => {
              setFilter(value)
              setPage(0)
            }}
            options={[
              { value: 'all', label: 'All', count: count('all') },
              { value: 'rules', label: 'Patterns failed', count: count('rules') },
              { value: 'model', label: 'Model failed', count: count('model') },
            ]}
          />
        }
      />
      {!allRows ? (
        <Skeleton style={{ height: 320, margin: '0 20px 20px' }} />
      ) : rows.length === 0 ? (
        <EmptyState compact icon={SearchX} title="Nothing here" />
      ) : (
        <>
          <div className="table-wrap table-wrap-fit" style={{ '--fit-offset': '530px' }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Description</th>
                  <th style={{ width: '22%' }}>Right answer</th>
                  <th style={{ width: '22%' }}>{NAMES.rules}</th>
                  <th style={{ width: '22%' }}>{NAMES.model}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id}>
                    <td className="cell-wrap">
                      <span className="clamp-2" title={r.description}>
                        {r.description}
                      </span>
                    </td>
                    <td className="cell-wrap">
                      {readable(r.brand)} · {readable(r.part_number)}
                    </td>
                    <Answer row={r} method="rules" />
                    <Answer row={r} method="model" />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pageSize={PAGE_SIZE} total={rows.length} onPageChange={setPage} />
        </>
      )}
    </Card>
  )
}
