// Module 7: Part Number Extraction. Type descriptions and see the brand and part number
// marked in the text; the Results view compares the two methods on 300 descriptions.
import { useState } from 'react'
import { Highlighter } from 'lucide-react'

import ExtractionResults from '../components/parts/ExtractionResults.jsx'
import HighlightedText from '../components/parts/HighlightedText.jsx'
import { Alert, Badge, Button, Card, CardHeader, PageHeader, Segmented } from '../components/ui.jsx'
import { formatNumber } from '../lib/format.js'
import { usePageState } from '../lib/pageState.js'
import { extractPartNumbers } from '../services/api.js'

const MAX_TYPED = 200

// The brief's own example with a real brand, then real NASA purchase descriptions.
const EXAMPLES = [
  'Bosch 20V drill BX771C2 with case',
  'FLUKE 5730A CALIBRATOR AND AMPLIFIERS',
  'SAMSUNG QB75C-N 75IN DISPLAYS QTY 13',
  'P/N: AA202-77-850A ALUMINUM HONEYCOMB PANEL QTY 10',
  'LINDE MODEL LR1620 HELIUM REFRIGERATOR',
]

function lines(text) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
}

function Extract() {
  const [text, setText] = usePageState('partNumbers.text', '')
  const [result, setResult] = usePageState('partNumbers.result', null)
  const [method, setMethod] = usePageState('partNumbers.method', 'rules')
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')

  const typed = lines(text)
  const tooMany = typed.length > MAX_TYPED

  async function run(descriptions) {
    setRunning(true)
    setError('')
    try {
      const data = await extractPartNumbers(descriptions)
      setResult(data)
      if (!data.model_ready) setMethod('rules')
    } catch (err) {
      setError(err.message || 'Unable to read the descriptions.')
    } finally {
      setRunning(false)
    }
  }

  function addExample(example) {
    setText((current) => (current.trim() ? `${current.trimEnd()}\n${example}` : example))
  }

  const found = (field) => result.results.filter((r) => r[method]?.[field]).length

  return (
    <div className="stack">
      <Card>
        <CardHeader
          title="Find the brand and part number"
          tip="Type one purchase description per line. The brand and the part number are marked in the text, like a highlighter pen."
        />
        <textarea
          className="input textarea"
          rows={4}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="One description per line, for example: Bosch 20V drill BX771C2 with case"
          aria-label="Purchase descriptions, one per line"
        />
        <div className="example-row">
          <span>Try</span>
          {EXAMPLES.map((example) => (
            <button key={example} type="button" className="example-chip" onClick={() => addExample(example)}>
              {example}
            </button>
          ))}
        </div>
        {error && (
          <div style={{ marginTop: 14 }}>
            <Alert onClose={() => setError('')}>{error}</Alert>
          </div>
        )}
        <div className="form-actions">
          <span className="muted">
            {tooMany ? `Up to ${MAX_TYPED} lines at a time` : typed.length > 0 && `${formatNumber(typed.length)} description${typed.length === 1 ? '' : 's'}`}
          </span>
          <Button variant="primary" icon={Highlighter} onClick={() => run(typed)} loading={running} disabled={typed.length === 0 || tooMany}>
            {running ? 'Finding…' : 'Highlight'}
          </Button>
        </div>
      </Card>

      {result && (
        <Card className="card-flush">
          <CardHeader
            title="Results"
            subtitle={`${found('brand')} brand${found('brand') === 1 ? '' : 's'} · ${found('part_number')} part number${found('part_number') === 1 ? '' : 's'} found`}
            tip="Patterns looks brands up in a list and finds part numbers by their shape. Model learned from practice sentences. Where they give different answers, check the description yourself."
            actions={
              result.model_ready && (
                <Segmented
                  label="Method"
                  value={method}
                  onChange={setMethod}
                  options={[
                    { value: 'rules', label: 'Patterns' },
                    { value: 'model', label: 'Model' },
                  ]}
                />
              )
            }
          />
          <div className="table-wrap table-wrap-fit" style={{ '--fit-offset': '300px' }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Description</th>
                  <th style={{ width: 170 }}>
                    <span className="marker marker-brand">Brand</span>
                  </th>
                  <th style={{ width: 190 }}>
                    <span className="marker marker-part">Part number</span>
                  </th>
                  {result.model_ready && <th style={{ width: 150 }}>Both methods</th>}
                </tr>
              </thead>
              <tbody>
                {result.results.map((r, index) => (
                  <tr key={index}>
                    <td className="cell-wrap">
                      <HighlightedText text={r.description} answer={r[method]} />
                    </td>
                    <td>{r[method].brand ? <strong>{r[method].brand}</strong> : <span className="muted">Not found</span>}</td>
                    <td>
                      {r[method].part_number ? (
                        <div className="cell-stack">
                          <strong className="mono">{r[method].part_number}</strong>
                          {r[method].part_reason && <small>{r[method].part_reason}</small>}
                        </div>
                      ) : (
                        <span className="muted">Not found</span>
                      )}
                    </td>
                    {result.model_ready && (
                      <td>
                        <Badge tone={r.agree ? 'green' : 'amber'}>{r.agree ? 'Agree' : 'Differ'}</Badge>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  )
}

export default function PartNumbers() {
  const [view, setView] = usePageState('partNumbers.view', 'extract')

  return (
    <>
      <PageHeader
        title="Part Numbers"
        actions={
          <Segmented
            label="Page view"
            value={view}
            onChange={setView}
            options={[
              { value: 'extract', label: 'Try it' },
              { value: 'results', label: 'Results' },
            ]}
          />
        }
      />
      {view === 'results' ? <ExtractionResults /> : <Extract />}
    </>
  )
}
