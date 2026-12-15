// Module 5: Product Classification. Type or upload purchase descriptions and get a
// category with a confidence level; the Results view shows how good the model is.
import { useState } from 'react'
import { Download, FileSpreadsheet, PencilLine, SearchX, Sparkles, Tags } from 'lucide-react'

import ClassificationResults from '../components/products/ClassificationResults.jsx'
import { Alert, Badge, Button, Card, CardHeader, EmptyState, FileDrop, PageHeader, Pagination, Segmented } from '../components/ui.jsx'
import { LEVEL_TONE } from '../lib/confidenceLevels.js'
import { downloadBlob } from '../lib/download.js'
import { formatNumber, formatPercent } from '../lib/format.js'
import { usePageState } from '../lib/pageState.js'
import { useToast } from '../lib/toast.js'
import { classifyDescriptionFile, classifyDescriptions } from '../services/api.js'

const PAGE_SIZE = 10
const MAX_TYPED = 200

// Real NASA purchase descriptions to try.
const EXAMPLES = [
  'Dell PowerEdge R760xs server purchase',
  'Liquid helium delivery for Stennis Space Center',
  'Building 24 chiller replacement',
  'Custodial, housekeeping and waste removal services',
  'SBIR Phase II thermal protection system research',
]

const pct = (value) => formatPercent(value * 100, 0)

function lines(text) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
}

function toCsv(rows) {
  const escape = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`
  const header = ['description', 'category', 'confidence', 'level', 'words']
  const body = rows.map((r) => [r.description, r.category || '', r.confidence, r.level, r.words.join(' ')].map(escape).join(','))
  return [header.join(','), ...body].join('\r\n')
}

function ResultsTable({ rows }) {
  return (
    <div className="table-wrap table-wrap-fit" style={{ '--fit-offset': '420px' }}>
      <table className="table">
        <thead>
          <tr>
            <th>Description</th>
            <th style={{ width: 260 }}>Category</th>
            <th style={{ width: 120 }}>Confidence</th>
            <th style={{ width: 200 }}>Why</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.index}>
              <td className="cell-wrap">
                <span className="clamp-2" title={r.description}>
                  {r.description || <span className="muted">(empty)</span>}
                </span>
              </td>
              <td>
                {r.category ? (
                  <div className="cell-stack">
                    <strong>{r.category}</strong>
                    {r.alternatives[0]?.confidence >= 0.05 && (
                      <small title={r.alternatives.map((a) => `${a.category} ${pct(a.confidence)}`).join(' · ')}>
                        or {r.alternatives[0].category} {pct(r.alternatives[0].confidence)}
                      </small>
                    )}
                  </div>
                ) : (
                  <span className="muted">Too short to classify</span>
                )}
              </td>
              <td>
                <Badge tone={LEVEL_TONE[r.level]}>
                  {r.level}
                  {r.category && ` · ${pct(r.confidence)}`}
                </Badge>
              </td>
              <td className="muted">{r.words.join(' · ') || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Classify() {
  const notify = useToast()
  const [mode, setMode] = usePageState('productClassification.mode', 'type')
  const [text, setText] = usePageState('productClassification.text', '')
  const [file, setFile] = usePageState('productClassification.file', null)
  const [result, setResult] = usePageState('productClassification.result', null)
  const [level, setLevel] = usePageState('productClassification.level', 'all')
  const [page, setPage] = usePageState('productClassification.page', 0)
  const [editing, setEditing] = useState(false)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')

  const typed = lines(text)
  const tooMany = typed.length > MAX_TYPED
  const canRun = mode === 'type' ? typed.length > 0 && !tooMany : Boolean(file)
  const showInput = !result || editing

  async function run(column) {
    setRunning(true)
    setError('')
    try {
      const data =
        mode === 'type'
          ? { ...(await classifyDescriptions(typed)), source: 'type' }
          : { ...(await classifyDescriptionFile(file, column)), source: 'file' }
      data.results = data.results.map((r, index) => ({ ...r, index }))
      setResult(data)
      setLevel('all')
      setPage(0)
      setEditing(false)
    } catch (err) {
      setError(err.message || 'Unable to classify the descriptions.')
    } finally {
      setRunning(false)
    }
  }

  function addExample(example) {
    setText((current) => (current.trim() ? `${current.trimEnd()}\n${example}` : example))
  }

  function download() {
    const name = result.source === 'file' ? result.filename.replace(/\.csv$/i, '') : 'descriptions'
    downloadBlob(new Blob([toCsv(result.results)], { type: 'text/csv' }), `${name}_classified.csv`)
    notify('Results downloaded', 'success')
  }

  const rows = result ? result.results.filter((r) => level === 'all' || r.level === level) : []
  const shown = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)

  return (
    <>
      {showInput ? (
        <Card>
          <CardHeader
            title="What was bought?"
            tip="Type one purchase description per line, or upload a CSV with a description column. The model picks one of 17 categories and says how sure it is."
            actions={
              <Segmented
                label="Input"
                value={mode}
                onChange={setMode}
                options={[
                  { value: 'type', label: 'Type' },
                  { value: 'file', label: 'Upload CSV' },
                ]}
              />
            }
          />
          {mode === 'type' ? (
            <>
              <textarea
                className="input textarea"
                rows={5}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="One description per line, for example: Dell PowerEdge server purchase"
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
            </>
          ) : (
            <FileDrop file={file} onFile={setFile} disabled={running} hint="CSV with a description column · first 2,000 rows" />
          )}
          {error && (
            <div style={{ marginTop: 14 }}>
              <Alert onClose={() => setError('')}>{error}</Alert>
            </div>
          )}
          <div className="form-actions">
            <span className="muted">
              {mode === 'type' &&
                (tooMany ? `Up to ${MAX_TYPED} lines at a time` : typed.length > 0 && `${formatNumber(typed.length)} description${typed.length === 1 ? '' : 's'}`)}
            </span>
            {result && (
              <Button variant="ghost" onClick={() => setEditing(false)} disabled={running}>
                Cancel
              </Button>
            )}
            <Button variant="primary" icon={Sparkles} onClick={() => run()} loading={running} disabled={!canRun}>
              {running ? 'Classifying…' : 'Classify'}
            </Button>
          </div>
        </Card>
      ) : (
        <div className="source-bar">
          <span className="source-bar-icon">{result.source === 'file' ? <FileSpreadsheet size={17} /> : <Tags size={17} />}</span>
          <div className="source-bar-text">
            <strong>{result.source === 'file' ? result.filename : `${formatNumber(result.results.length)} typed description${result.results.length === 1 ? '' : 's'}`}</strong>
            <span>
              {result.source === 'file'
                ? `Column “${result.column}”${result.truncated ? ` · first ${formatNumber(result.classified_rows)} of ${formatNumber(result.total_rows)} rows` : ''}`
                : 'Typed text'}
            </span>
          </div>
          {result.source === 'file' && result.columns.length > 1 && (
            <select
              className="select source-bar-select"
              value={result.column}
              onChange={(e) => run(e.target.value)}
              disabled={running || !file}
              aria-label="Column with the descriptions"
            >
              {result.columns.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}
          <Button variant="secondary" icon={PencilLine} onClick={() => setEditing(true)}>
            {result.source === 'file' ? 'Change input' : 'Edit'}
          </Button>
        </div>
      )}

      {result && !editing && (
        <Card className="card-flush">
          <CardHeader
            title="Results"
            tip="Category: the model's best guess, with the runner-up below. Confidence: High (trust it), Medium (spot-check) or Low (send to a person). Why: the words that pushed the model to its answer."
            actions={
              <>
                <Segmented
                  label="Confidence filter"
                  value={level}
                  onChange={(value) => {
                    setLevel(value)
                    setPage(0)
                  }}
                  options={[
                    { value: 'all', label: 'All', count: result.results.length },
                    { value: 'High', label: 'High', count: result.levels.High },
                    { value: 'Medium', label: 'Medium', count: result.levels.Medium },
                    { value: 'Low', label: 'Low', count: result.levels.Low },
                  ]}
                />
                <Button variant="secondary" icon={Download} onClick={download}>
                  Download
                </Button>
              </>
            }
          />
          {rows.length === 0 ? (
            <EmptyState compact icon={SearchX} title={`No ${level.toLowerCase()}-confidence answers`} />
          ) : (
            <>
              <ResultsTable rows={shown} />
              {rows.length > PAGE_SIZE && <Pagination page={page} pageSize={PAGE_SIZE} total={rows.length} onPageChange={setPage} />}
            </>
          )}
        </Card>
      )}
    </>
  )
}

export default function ProductClassification() {
  const [view, setView] = usePageState('productClassification.view', 'classify')

  return (
    <>
      <PageHeader
        title="Product Classification"
        actions={
          <Segmented
            label="Page view"
            value={view}
            onChange={setView}
            options={[
              { value: 'classify', label: 'Classify' },
              { value: 'results', label: 'Results' },
            ]}
          />
        }
      />
      {view === 'results' ? <ClassificationResults /> : <Classify />}
    </>
  )
}
