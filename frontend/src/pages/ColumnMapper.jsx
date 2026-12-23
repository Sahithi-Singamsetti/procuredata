import { Fragment, useMemo, useState } from 'react'
import { ArrowRight, CircleAlert, CircleCheck, Columns3, Download, RotateCcw, Rows3, Table2, WandSparkles, Check } from 'lucide-react'

import MapperResults from '../components/mapper/MapperResults.jsx'
import { Alert, Badge, Button, Card, CardHeader, EmptyState, FileDrop, PageHeader, ProgressBar, Segmented, StatTile } from '../components/ui.jsx'
import { cx } from '../lib/cx.js'
import { useToast } from '../lib/toast.js'
import { downloadBlob } from '../lib/download.js'
import { usePageState } from '../lib/pageState.js'
import { formatNumber, humanize } from '../lib/format.js'
import { exportColumnMappings, getMapperSampleFile, mapColumnFile, reviewColumnMappings } from '../services/api.js'

const STANDARD_FIELDS = ['description', 'quantity', 'unit_price', 'total_spend', 'supplier', 'manufacturer', 'part_number', 'date']

const STEPS = ['Upload file', 'Auto-map', 'Review', 'Export']

function StatusBadge({ status }) {
  if (status === 'matched') return <Badge tone="green" icon={CircleCheck}>Auto-mapped</Badge>
  if (status === 'manually_mapped') return <Badge tone="blue" icon={Check}>Manual</Badge>
  return <Badge tone="amber" icon={CircleAlert}>Needs review</Badge>
}

function Steps({ current }) {
  return (
    <div className="steps" aria-label="Progress">
      {STEPS.map((label, i) => (
        <Fragment key={label}>
          {i > 0 && <span className="step-sep" />}
          <span className={cx('step', i === current && 'active', i < current && 'done')}>
            <span className="step-num">{i < current ? <Check size={13} /> : i + 1}</span>
            {label}
          </span>
        </Fragment>
      ))}
    </div>
  )
}

export default function ColumnMapper() {
  const notify = useToast()
  // Kept while you visit other pages, so an upload in progress isn't lost.
  const [file, setFile] = usePageState('columnMapper.file', null)
  const [data, setData] = usePageState('columnMapper.data', null)
  const [original, setOriginal] = usePageState('columnMapper.original', [])
  const [finalMappings, setFinalMappings] = usePageState('columnMapper.finalMappings', [])
  const [assignments, setAssignments] = usePageState('columnMapper.assignments', {})
  const [summary, setSummary] = usePageState('columnMapper.summary', null)
  const [applied, setApplied] = usePageState('columnMapper.applied', false)
  const [exported, setExported] = usePageState('columnMapper.exported', false)
  const [view, setView] = usePageState('columnMapper.view', 'mapping')
  const [page, setPage] = usePageState('columnMapper.page', 'map')

  const [mapping, setMapping] = useState(false)
  const [reviewing, setReviewing] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState('')

  const reviewRows = original.filter((m) => m.status === 'needs_review')
  const assignedCount = Object.values(assignments).filter(Boolean).length
  const pending = assignedCount > 0 && !applied

  const step = !data ? 0 : exported ? 3 : reviewRows.length === 0 || applied ? 3 : 2

  function chooseFile(next) {
    if (!next.name.toLowerCase().endsWith('.csv')) {
      notify('Please choose a .csv file.', 'error')
      return
    }
    reset()
    setFile(next)
  }

  function reset() {
    setFile(null)
    setData(null)
    setOriginal([])
    setFinalMappings([])
    setAssignments({})
    setSummary(null)
    setApplied(false)
    setExported(false)
    setError('')
  }

  async function runSample() {
    try {
      const blob = await getMapperSampleFile()
      const sample = new File([blob], 'sample_export.csv', { type: 'text/csv' })
      reset()
      setFile(sample)
      await runMapping(sample)
    } catch (err) {
      setError(err.message || 'Unable to load the sample file.')
    }
  }

  async function runMapping(chosen = file) {
    setMapping(true)
    setError('')
    try {
      const result = await mapColumnFile(chosen)
      const mappings = result.mappings || []
      setData(result)
      setOriginal(mappings)
      setFinalMappings(mappings)
      setSummary(result.summary)
      setAssignments(Object.fromEntries(mappings.filter((m) => m.status === 'needs_review').map((m) => [m.original_header, null])))
      setApplied(false)
      setExported(false)
      setView('mapping')
      notify(`Mapped ${result.summary?.automatically_mapped ?? 0} of ${result.summary?.total_columns ?? 0} columns automatically.`)
    } catch (err) {
      setError(err.message || 'Unable to map this file.')
    } finally {
      setMapping(false)
    }
  }

  const autoFields = useMemo(
    () => new Set(original.filter((m) => m.status === 'matched' && m.standard_field).map((m) => m.standard_field)),
    [original],
  )

  function availableFor(header) {
    const usedElsewhere = new Set(Object.entries(assignments).filter(([h, f]) => h !== header && f).map(([, f]) => f))
    return STANDARD_FIELDS.filter((f) => !autoFields.has(f) && !usedElsewhere.has(f))
  }

  function assign(header, field) {
    setAssignments((current) => ({ ...current, [header]: field || null }))
    setApplied(false)
    setExported(false)
  }

  async function applyReview() {
    setReviewing(true)
    setError('')
    try {
      const result = await reviewColumnMappings({ mappings: original, assignments })
      setFinalMappings(result.mappings || [])
      setSummary(result.summary)
      setApplied(true)
      notify('Manual assignments applied.')
    } catch (err) {
      setError(err.message || 'Unable to apply manual mappings.')
    } finally {
      setReviewing(false)
    }
  }

  async function exportResults() {
    setExporting(true)
    try {
      const blob = await exportColumnMappings({ mappings: finalMappings, assignments: {} })
      downloadBlob(blob, 'column_mapping_results.csv')
      setExported(true)
      notify('Mapping exported as CSV.')
    } catch (err) {
      notify(err.message || 'Unable to export mapping results.', 'error')
    } finally {
      setExporting(false)
    }
  }

  // The table always shows the latest state: applied results, with any pending edits on top.
  const finalByHeader = Object.fromEntries(finalMappings.map((m) => [m.original_header, m]))
  const rows = original.map((m) => (applied ? finalByHeader[m.original_header] || m : m))
  const previewColumns = Object.keys(data?.preview?.[0] || {})

  return (
    <>
      <PageHeader
        title="Column Mapper"
        actions={
          <>
            {page === 'map' && <Steps current={step} />}
            {page === 'map' && data && (
              <Button variant="secondary" icon={RotateCcw} onClick={reset}>
                Start over
              </Button>
            )}
            <Segmented
              label="Page view"
              value={page}
              onChange={setPage}
              options={[
                { value: 'map', label: 'Try it' },
                { value: 'results', label: 'Results' },
              ]}
            />
          </>
        }
      />

      {page === 'results' && <MapperResults />}

      {page === 'map' && error && (
        <Alert onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      {page === 'map' && !data && (
        <Card style={{ marginBottom: 16 }}>
          <CardHeader
            icon={Table2}
            title="Upload a CSV"
            tip={`Target fields: ${STANDARD_FIELDS.map(humanize).join(', ')}`}
          />
          <FileDrop file={file} onFile={chooseFile} disabled={mapping} hint="CSV files with a header row" />
          <div className="card-footer">
            <Button variant="ghost" onClick={runSample} disabled={mapping}>
              Try a sample
            </Button>
            <Button variant="primary" icon={WandSparkles} onClick={() => runMapping()} loading={mapping} disabled={!file || mapping || !!data}>
              {mapping ? 'Mapping…' : 'Map columns'}
            </Button>
          </div>
        </Card>
      )}

      {page === 'map' && !data && !mapping && (
        <Card>
          <EmptyState icon={Columns3} title="Nothing mapped yet">
            Upload a CSV to see how each of its columns lines up with the standard procurement schema.
          </EmptyState>
        </Card>
      )}

      {page === 'map' && data && (
        <div className="stack">
          <div className="stat-grid" style={{ marginBottom: 0 }}>
            <StatTile tone="sky" icon={Rows3} label="Rows" value={formatNumber(data.total_rows)} tip={data.filename} />
            <StatTile tone="lavender" icon={Columns3} label="Columns" value={formatNumber(summary?.total_columns)} />
            <StatTile tone="mint" icon={CircleCheck} label="Mapped" value={formatNumber((summary?.automatically_mapped || 0) + (summary?.manually_mapped || 0))} tip={`${summary?.manually_mapped || 0} assigned by you`} />
            <StatTile tone={summary?.needs_review ? 'peach' : 'mint'} icon={CircleAlert} label="Needs review" value={formatNumber(summary?.needs_review)} />
          </div>

          <Card className="card-flush">
            <CardHeader
              title={view === 'preview' ? 'Data preview' : 'Column mapping'}
              subtitle={
                view === 'preview'
                  ? `First ${data.preview?.length || 0} rows of ${data.filename}`
                  : reviewRows.length
                    ? `${data.filename} · ${reviewRows.length} column${reviewRows.length === 1 ? '' : 's'} need a decision`
                    : data.filename
              }
              actions={
                previewColumns.length > 0 && (
                  <Segmented
                    label="Mapper view"
                    value={view}
                    onChange={setView}
                    options={[
                      { value: 'mapping', label: 'Mapping' },
                      { value: 'preview', label: 'Data preview' },
                    ]}
                  />
                )
              }
            />
            {view === 'mapping' || previewColumns.length === 0 ? (
              <>
              <div className="table-wrap table-wrap-fit" style={{ '--fit-offset': '495px' }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Your column</th>
                      <th style={{ width: 24 }} />
                      <th>Standard field</th>
                      <th style={{ width: 160 }}>Match score</th>
                      <th>Confidence</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((m, i) => {
                      const needsDecision = original[i].status === 'needs_review'
                      const score = Number(m.score)
                      return (
                        <tr key={`${m.original_header}-${i}`}>
                          <td className="strong">{m.original_header}</td>
                          <td className="muted">
                            <ArrowRight size={15} />
                          </td>
                          <td style={{ minWidth: 190 }}>
                            {needsDecision ? (
                              <select
                                className="select"
                                style={{ height: 34 }}
                                value={assignments[m.original_header] || ''}
                                onChange={(e) => assign(m.original_header, e.target.value)}
                                aria-label={`Standard field for ${m.original_header}`}
                              >
                                <option value="">Leave unmapped</option>
                                {assignments[m.original_header] && !availableFor(m.original_header).includes(assignments[m.original_header]) && (
                                  <option value={assignments[m.original_header]}>{humanize(assignments[m.original_header])}</option>
                                )}
                                {availableFor(m.original_header).map((f) => (
                                  <option key={f} value={f}>
                                    {humanize(f)}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className="strong">{m.standard_field ? humanize(m.standard_field) : <span className="muted">Unmapped</span>}</span>
                            )}
                          </td>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <div style={{ flex: 1 }}>
                                <ProgressBar value={Number.isFinite(score) ? score : 0} tone={score >= 90 ? 'green' : score >= 70 ? 'amber' : 'red'} />
                              </div>
                              <span className="mono" style={{ minWidth: 24, textAlign: 'right' }}>{Number.isFinite(score) ? score.toFixed(0) : '—'}</span>
                            </div>
                          </td>
                          <td>{m.confidence ? humanize(m.confidence) : <span className="muted">—</span>}</td>
                          <td>
                            <StatusBadge status={m.status} />
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <div className="table-footer">
                <span>
                  {reviewRows.length > 0 ? `${assignedCount} of ${reviewRows.length} review columns assigned` : 'No review needed'}
                  {pending && ' · changes not applied yet'}
                </span>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {reviewRows.length > 0 && (
                    <Button variant="accent" icon={Check} onClick={applyReview} loading={reviewing} disabled={!pending}>
                      Apply assignments
                    </Button>
                  )}
                  <Button variant="primary" icon={Download} onClick={exportResults} loading={exporting} disabled={pending || !finalMappings.length}>
                    Export mapping
                  </Button>
                </div>
              </div>
              </>
            ) : (
              <div className="table-wrap table-wrap-fit" style={{ '--fit-offset': '425px' }}>
                <table className="table">
                  <thead>
                    <tr>
                      {previewColumns.map((c) => (
                        <th key={c}>{c}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.preview.map((row, i) => (
                      <tr key={i}>
                        {previewColumns.map((c) => (
                          <td key={c} className="clip" style={{ maxWidth: 220 }} title={row[c] == null ? '' : String(row[c])}>
                            {row[c] == null || row[c] === '' ? <span className="muted">—</span> : String(row[c])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}
    </>
  )
}
