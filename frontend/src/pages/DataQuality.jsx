import { useCallback, useEffect, useMemo, useState } from 'react'
import { CircleCheck, Database, FileSpreadsheet, Play, RefreshCw, ShieldCheck, TriangleAlert, Upload, Rows3, Percent } from 'lucide-react'

import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  Pagination,
  ProgressBar,
  RefreshButton,
  Segmented,
  Skeleton,
  StatTile,
  FileDrop,
} from '../components/ui.jsx'
import { cx } from '../lib/cx.js'
import { useToast } from '../lib/toast.js'
import { downloadBlob } from '../lib/download.js'
import { usePageState } from '../lib/pageState.js'
import { formatNumber, humanize } from '../lib/format.js'
import { downloadDataQualityReport, getDataQualityDatasets, validateDataQuality } from '../services/api.js'

const UPLOAD = '__upload__'
const PAGE_SIZE = 10

function scoreTone(score) {
  if (score >= 90) return { tone: 'green', label: 'Excellent', color: 'var(--green)' }
  if (score >= 70) return { tone: 'amber', label: 'Needs attention', color: 'var(--amber)' }
  return { tone: 'red', label: 'Poor', color: 'var(--red)' }
}

function ScoreRing({ score }) {
  const { color } = scoreTone(score)
  const radius = 56
  const circumference = 2 * Math.PI * radius
  const offset = circumference * (1 - Math.max(0, Math.min(100, score)) / 100)
  return (
    <div className="score-ring">
      <svg width="132" height="132" viewBox="0 0 132 132">
        <circle cx="66" cy="66" r={radius} fill="none" stroke="var(--surface-3)" strokeWidth="12" />
        <circle
          cx="66"
          cy="66"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.8s ease' }}
        />
      </svg>
      <div className="score-ring-label">
        <strong>{Number(score).toFixed(1).replace(/\.0$/, '')}</strong>
        <span>out of 100</span>
      </div>
    </div>
  )
}

function renderCell(value) {
  if (value === null || value === undefined || value === '') return <span className="muted">(blank)</span>
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

export default function DataQuality() {
  const notify = useToast()
  const [datasets, setDatasets] = useState([])
  // Kept while you visit other pages, so your last check is still here when you come back.
  const [selected, setSelected] = usePageState('dataQuality.selected', '')
  const [file, setFile] = usePageState('dataQuality.file', null)

  const [results, setResults] = usePageState('dataQuality.results', null)
  const [loadingDatasets, setLoadingDatasets] = useState(true)
  const [validating, setValidating] = useState(false)
  const [reporting, setReporting] = useState(false)
  const [error, setError] = useState('')

  const [issueFilter, setIssueFilter] = usePageState('dataQuality.issueFilter', '')
  const [page, setPage] = usePageState('dataQuality.page', 0)
  const [section, setSection] = usePageState('dataQuality.section', 'summary')
  // After a check, the dataset picker shrinks to one line until you open it again.
  const [pickerOpen, setPickerOpen] = useState(false)

  // Sets state only when the request settles, so it can run from the mount effect.
  const fetchDatasets = useCallback(
    () =>
      getDataQualityDatasets()
        .then((data) => {
          const list = data.datasets || []
          setDatasets(list)
          setSelected((current) => current || list[0]?.id || UPLOAD)
        })
        .catch((err) => setError(err.message || 'Unable to load datasets.'))
        .finally(() => setLoadingDatasets(false)),
    [setSelected],
  )

  useEffect(() => {
    fetchDatasets()
  }, [fetchDatasets])

  function loadDatasets() {
    setLoadingDatasets(true)
    setError('')
    fetchDatasets()
  }

  function choose(id) {
    setSelected(id)
    setResults(null)
    setError('')
    if (id !== UPLOAD) setFile(null)
  }

  function chooseFile(next) {
    if (!next.name.toLowerCase().endsWith('.csv')) {
      notify('Please choose a .csv file.', 'error')
      return
    }
    setFile(next)
    setResults(null)
  }

  async function runCheck() {
    setValidating(true)
    setError('')
    setResults(null)
    try {
      const data = await validateDataQuality({
        datasetId: selected === UPLOAD ? null : selected,
        file: selected === UPLOAD ? file : null,
      })
      setResults(data.results)
      setIssueFilter('')
      setPage(0)
      setSection('summary')
      setPickerOpen(false)
      notify(data.message || 'Quality check complete.')
    } catch (err) {
      setError(err.message || 'The quality check failed.')
    } finally {
      setValidating(false)
    }
  }

  async function downloadReport() {
    setReporting(true)
    try {
      const blob = await downloadDataQualityReport()
      downloadBlob(blob, 'data_quality_report.xlsx')
      notify('Excel report downloaded.')
    } catch (err) {
      notify(err.message || 'Unable to generate the report.', 'error')
    } finally {
      setReporting(false)
    }
  }

  const issues = useMemo(() => (Array.isArray(results?.issues) ? results.issues : []), [results])
  const columns = useMemo(() => [...new Set(issues.flatMap((issue) => Object.keys(issue)))].filter((c) => c !== 'file_name'), [issues])

  const byType = useMemo(() => {
    const counts = {}
    issues.forEach((issue) => {
      const key = issue.issue_type || 'other'
      counts[key] = (counts[key] || 0) + 1
    })
    return Object.entries(counts).sort((a, b) => b[1] - a[1])
  }, [issues])

  const byColumn = useMemo(() => {
    const counts = {}
    issues.forEach((issue) => {
      if (!issue.column) return
      counts[issue.column] = (counts[issue.column] || 0) + 1
    })
    return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 6)
  }, [issues])

  const visibleIssues = issueFilter ? issues.filter((i) => (i.issue_type || 'other') === issueFilter) : issues
  const pageIssues = visibleIssues.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)

  const canRun = selected && (selected !== UPLOAD || file) && !validating && !loadingDatasets
  const showPicker = !results || pickerOpen
  const sample = datasets.find((d) => d.filename === results?.filename)

  function showIssuesOfType(type) {
    setIssueFilter(type)
    setPage(0)
    setSection('issues')
  }
  const score = Number(results?.quality_score || 0)
  const verdict = scoreTone(score)
  const issueRate = results?.total_records ? (Number(results.total_issues || 0) / Number(results.total_records)) * 100 : 0

  return (
    <>
      <PageHeader
        title="Data Quality"
        actions={
          <>
            <RefreshButton loading={loadingDatasets} onClick={loadDatasets} />
            <Button variant="secondary" icon={FileSpreadsheet} onClick={downloadReport} loading={reporting}>
              Excel report
            </Button>
          </>
        }
      />

      {error && (
        <Alert onRetry={datasets.length ? runCheck : loadDatasets} onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      {!showPicker && (
        <div className="source-bar">
          <span className="source-bar-icon">
            <Database size={17} />
          </span>
          <div className="source-bar-text">
            <strong>{sample ? sample.name : 'Your uploaded file'}</strong>
            <span>{sample ? 'Sample dataset' : 'Uploaded CSV'}</span>
          </div>
          <Button variant="ghost" icon={RefreshCw} onClick={runCheck} loading={validating} disabled={!canRun}>
            Run again
          </Button>
          <Button variant="secondary" onClick={() => setPickerOpen(true)}>
            Change dataset
          </Button>
        </div>
      )}

      {showPicker && (
        <Card style={{ marginBottom: 16 }}>
          <CardHeader icon={Database} title="Choose a dataset" />

          {loadingDatasets ? (
            <div className="dataset-option-grid">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} style={{ height: 58, borderRadius: 14 }} />
              ))}
            </div>
          ) : (
            <div className="dataset-option-grid">
              {datasets.map((d) => (
                <button
                  key={d.id}
                  className={cx('dataset-option', selected === d.id && 'active')}
                  onClick={() => choose(d.id)}
                  disabled={validating}
                  aria-pressed={selected === d.id}
                >
                  <strong>{d.name}</strong>
                  <span>{d.filename}</span>
                </button>
              ))}
              <button
                className={cx('dataset-option', selected === UPLOAD && 'active')}
                onClick={() => choose(UPLOAD)}
                disabled={validating}
                aria-pressed={selected === UPLOAD}
              >
                <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Upload size={14} /> Upload CSV
                </strong>
                <span>Use your own file</span>
              </button>
            </div>
          )}

          {selected === UPLOAD && (
            <div style={{ marginTop: 14 }}>
              <FileDrop file={file} onFile={chooseFile} disabled={validating} hint="CSV with purchase records" />
            </div>
          )}

          <div className="card-footer">
            <Button variant="primary" icon={Play} onClick={runCheck} loading={validating} disabled={!canRun} title="Checks blanks, prices, non-numeric values, totals, duplicates and dates">
              {validating ? 'Running checks…' : 'Run quality check'}
            </Button>
          </div>
        </Card>
      )}

      {!results && !validating && (
        <Card>
          <EmptyState icon={ShieldCheck} title="No results yet">
            Choose a dataset above and run a quality check.
          </EmptyState>
        </Card>
      )}

      {validating && (
        <div className="stack">
          <Skeleton style={{ height: 170, borderRadius: 20 }} />
          <Skeleton style={{ height: 300, borderRadius: 20 }} />
        </div>
      )}

      {results && (
        <div className="stack">
          <div className="grid grid-2">
            <Card>
              <div className="score-summary">
                <ScoreRing score={score} />
                <div className="score-summary-text">
                  <Badge tone={verdict.tone}>{verdict.label}</Badge>
                  <h3 style={{ marginTop: 8 }}>{results.filename}</h3>
                  <p>
                    {Number(results.total_issues) === 0
                      ? 'Every record passed all checks.'
                      : `${formatNumber(results.total_issues)} issues across ${formatNumber(results.total_records)} records.`}
                  </p>
                </div>
              </div>
            </Card>
            <div className="stat-grid stat-grid-3" style={{ marginBottom: 0 }}>
              <StatTile tone="sky" icon={Rows3} label="Records" value={formatNumber(results.total_records)} />
              <StatTile tone={Number(results.total_issues) ? 'peach' : 'mint'} icon={TriangleAlert} label="Issues" value={formatNumber(results.total_issues)} />
              <StatTile tone="lavender" icon={Percent} label="Issue rate" value={`${issueRate.toFixed(1)}%`} tip="Issues per record" />
            </div>
          </div>

          {issues.length > 0 ? (
            <>
              <div>
                <Segmented
                  label="Result sections"
                  value={section}
                  onChange={setSection}
                  options={[
                    { value: 'summary', label: 'Summary' },
                    { value: 'issues', label: 'Issue details', count: formatNumber(issues.length) },
                  ]}
                />
              </div>

              {section === 'summary' && (
                <div className="grid grid-2">
                  <Card>
                    <CardHeader title="Issues by type" tip="Click a type to see those issues" />
                    <div className="breakdown">
                      {byType.map(([type, count]) => (
                        <button
                          key={type}
                          className="breakdown-row"
                          onClick={() => showIssuesOfType(type)}
                          style={{ border: 0, background: 'transparent', padding: 0, textAlign: 'left' }}
                        >
                          <span>{humanize(type)}</span>
                          <strong>{count}</strong>
                          <ProgressBar value={(count / issues.length) * 100} tone="amber" />
                        </button>
                      ))}
                    </div>
                  </Card>
                  <Card>
                    <CardHeader title="Most affected columns" />
                    <div className="breakdown">
                      {byColumn.length ? (
                        byColumn.map(([column, count]) => (
                          <div key={column} className="breakdown-row">
                            <span className="mono">{column}</span>
                            <strong>{count}</strong>
                            <ProgressBar value={(count / issues.length) * 100} tone="red" />
                          </div>
                        ))
                      ) : (
                        <p className="muted">No column information.</p>
                      )}
                    </div>
                  </Card>
                </div>
              )}

              {section === 'issues' && (
                <Card className="card-flush">
                  <CardHeader
                    title="Issue details"
                    subtitle={issueFilter ? `Showing ${humanize(issueFilter).toLowerCase()} issues` : undefined}
                    actions={
                      issueFilter && (
                        <Button size="sm" variant="ghost" onClick={() => setIssueFilter('')}>
                          Clear filter
                        </Button>
                      )
                    }
                  />
                  <div className="table-wrap table-wrap-fit" style={{ '--fit-offset': '686px', '--fit-min': '200px' }}>
                    <table className="table">
                      <thead>
                        <tr>
                          {columns.map((c) => (
                            <th key={c}>{humanize(c)}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {pageIssues.map((issue, i) => (
                          <tr key={`${issue.row_number}-${issue.column}-${i}`}>
                            {columns.map((c) => (
                              <td key={c} className={c === 'column' ? 'mono' : c === 'row_number' ? 'muted' : undefined}>
                                {c === 'issue_type' ? <Badge tone="amber">{humanize(issue[c])}</Badge> : renderCell(issue[c])}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Pagination page={page} pageSize={PAGE_SIZE} total={visibleIssues.length} onPageChange={setPage} />
                </Card>
              )}
            </>
          ) : (
            <Card>
              <EmptyState icon={CircleCheck} title="No issues found">
                This dataset passed every validation check.
              </EmptyState>
            </Card>
          )}
        </div>
      )}
    </>
  )
}
