
import { useRef, useState } from 'react'
import {
  Upload,
  FileSpreadsheet,
  Play,
  Download,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Clock3,
  ArrowRight,
  Database,
  WandSparkles,
} from 'lucide-react'

import {
  mapColumnFile,
  reviewColumnMappings,
  exportColumnMappings,
} from '../services/api'

import './ColumnMapper.css'

const STANDARD_FIELDS = [
  'description',
  'quantity',
  'unit_price',
  'total_spend',
  'supplier',
  'manufacturer',
  'part_number',
  'date',
]

function formatLabel(value) {
  if (!value) return 'Not assigned'

  return value
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase())
}

function StatusBadge({ status }) {
  if (status === 'matched') {
    return (
      <span className="mapper-status mapper-status-matched">
        <CheckCircle2 size={13} />
        Matched
      </span>
    )
  }

  if (status === 'manually_mapped') {
    return (
      <span className="mapper-status mapper-status-manual">
        <CheckCircle2 size={13} />
        Manually mapped
      </span>
    )
  }

  return (
    <span className="mapper-status mapper-status-review">
      <AlertCircle size={13} />
      Needs review
    </span>
  )
}

function SummaryCard({ label, value, icon: Icon, type }) {
  return (
    <div className={`mapper-summary-card ${type || ''}`}>
      <div className="mapper-summary-top">
        <span>{label}</span>
        <Icon size={18} />
      </div>
      <div className="mapper-summary-value">{value ?? 0}</div>
    </div>
  )
}

export default function ColumnMapper() {
  const fileInputRef = useRef(null)

  const [file, setFile] = useState(null)
  const [mappingData, setMappingData] = useState(null)
  const [originalMappings, setOriginalMappings] = useState([])
  const [finalMappings, setFinalMappings] = useState([])
  const [assignments, setAssignments] = useState({})
  const [summary, setSummary] = useState(null)

  const [loading, setLoading] = useState(false)
  const [reviewLoading, setReviewLoading] = useState(false)
  const [exportLoading, setExportLoading] = useState(false)

  const [reviewApplied, setReviewApplied] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const reviewRows = originalMappings.filter(
    (mapping) => mapping.status === 'needs_review'
  )

  const selectedCount = Object.values(assignments).filter(Boolean).length

  const hasPendingSelections = selectedCount > 0 && !reviewApplied

  function handleFileChange(event) {
    const selectedFile = event.target.files?.[0]

    setError('')
    setSuccess('')
    setMappingData(null)
    setOriginalMappings([])
    setFinalMappings([])
    setAssignments({})
    setSummary(null)
    setReviewApplied(false)

    if (!selectedFile) {
      setFile(null)
      return
    }

    if (!selectedFile.name.toLowerCase().endsWith('.csv')) {
      setFile(null)
      setError('Please select a CSV file.')
      event.target.value = ''
      return
    }

    setFile(selectedFile)
  }

  async function handleAutomaticMapping() {
    if (!file) {
      setError('Please upload a CSV file first.')
      return
    }

    setLoading(true)
    setError('')
    setSuccess('')

    try {
      const result = await mapColumnFile(file)

      setMappingData(result)
      setOriginalMappings(result.mappings || [])
      setFinalMappings(result.mappings || [])

      const initialAssignments = {}

      ;(result.mappings || []).forEach((mapping) => {
        if (mapping.status === 'needs_review') {
          initialAssignments[mapping.original_header] = null
        }
      })

      setAssignments(initialAssignments)
      setSummary(result.summary)
      setReviewApplied(false)

      setSuccess('Automatic column mapping completed successfully.')
    } catch (err) {
      setError(err.message || 'Unable to map the uploaded CSV file.')
    } finally {
      setLoading(false)
    }
  }

  function handleAssignmentChange(header, selectedField) {
    setAssignments((previous) => ({
      ...previous,
      [header]: selectedField || null,
    }))

    setReviewApplied(false)
    setSuccess('')
    setError('')
  }

  function getAvailableFields(currentHeader) {
    const automaticallyAssigned = new Set(
      originalMappings
        .filter(
          (mapping) =>
            mapping.status === 'matched' &&
            mapping.standard_field
        )
        .map((mapping) => mapping.standard_field)
    )

    const manuallyAssignedElsewhere = new Set(
      Object.entries(assignments)
        .filter(
          ([header, field]) =>
            header !== currentHeader && field
        )
        .map(([, field]) => field)
    )

    return STANDARD_FIELDS.filter(
      (field) =>
        !automaticallyAssigned.has(field) &&
        !manuallyAssignedElsewhere.has(field)
    )
  }

  async function handleApplyReview() {
    if (reviewRows.length === 0) return

    setReviewLoading(true)
    setError('')
    setSuccess('')

    try {
      const result = await reviewColumnMappings({
        mappings: originalMappings,
        assignments,
      })

      setFinalMappings(result.mappings || [])
      setSummary(result.summary)
      setReviewApplied(true)

      setSuccess('Manual mapping assignments applied successfully.')
    } catch (err) {
      setError(err.message || 'Unable to apply manual mappings.')
    } finally {
      setReviewLoading(false)
    }
  }

  async function handleExport() {
    if (!finalMappings.length) return

    if (hasPendingSelections) {
      setError('Please apply your manual mapping selections before exporting.')
      return
    }

    setExportLoading(true)
    setError('')

    try {
      const blob = await exportColumnMappings({
        mappings: finalMappings,
        assignments: {},
      })

      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')

      link.href = url
      link.download = 'column_mapping_results.csv'

      document.body.appendChild(link)
      link.click()
      link.remove()

      window.URL.revokeObjectURL(url)

      setSuccess('Mapping results exported successfully.')
    } catch (err) {
      setError(err.message || 'Unable to export mapping results.')
    } finally {
      setExportLoading(false)
    }
  }

  function handleReset() {
    setFile(null)
    setMappingData(null)
    setOriginalMappings([])
    setFinalMappings([])
    setAssignments({})
    setSummary(null)
    setReviewApplied(false)
    setError('')
    setSuccess('')

    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  return (
    <div className="column-mapper-page">

      {/* Page heading */}
      <div className="mapper-page-heading">
        <div>
          <div className="mapper-eyebrow">
            MODULE 03 / PROCUREMENT ANALYTICS
          </div>
          <h1>Smart Column Mapper</h1>
          <p>
            Automatically standardize procurement data headers
            and review uncertain column assignments.
          </p>
        </div>

        {mappingData && (
          <button
            className="mapper-reset-button"
            onClick={handleReset}
          >
            <RefreshCw size={15} />
            Start New Mapping
          </button>
        )}
      </div>

      {/* Alerts */}
      {error && (
        <div className="mapper-alert mapper-alert-error">
          <AlertCircle size={17} />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="mapper-alert mapper-alert-success">
          <CheckCircle2 size={17} />
          <span>{success}</span>
        </div>
      )}

      {/* Upload section */}
      <section className="mapper-panel">
        <div className="mapper-section-heading">
          <div className="mapper-section-icon">
            <Upload size={18} />
          </div>
          <div>
            <h2>Upload Procurement Dataset</h2>
            <p>Select a CSV file to begin automatic column mapping.</p>
          </div>
        </div>

        <div
          className={`mapper-upload-area ${file ? 'has-file' : ''}`}
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              fileInputRef.current?.click()
            }
          }}
          role="button"
          tabIndex={0}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileChange}
            hidden
          />

          <div className="mapper-upload-icon">
            {file ? (
              <FileSpreadsheet size={27} />
            ) : (
              <Upload size={27} />
            )}
          </div>

          {file ? (
            <>
              <h3>{file.name}</h3>
              <p>
                {(file.size / 1024).toFixed(1)} KB · Click to replace file
              </p>
            </>
          ) : (
            <>
              <h3>Click to upload your CSV file</h3>
              <p>CSV files only · Select a procurement dataset</p>
            </>
          )}
        </div>

        <div className="mapper-upload-footer">
          <div className="mapper-file-note">
            <FileSpreadsheet size={15} />
            Supported format: CSV
          </div>

          <button
            className="mapper-primary-button"
            onClick={handleAutomaticMapping}
            disabled={!file || loading}
          >
            {loading ? (
              <>
                <RefreshCw size={16} className="mapper-spin" />
                Mapping...
              </>
            ) : (
              <>
                <WandSparkles size={16} />
                Run Automatic Mapping
              </>
            )}
          </button>
        </div>
      </section>

      {/* Results */}
      {mappingData && (
        <>
          {/* Dataset information */}
          <section className="mapper-panel">
            <div className="mapper-section-heading">
              <div className="mapper-section-icon">
                <Database size={18} />
              </div>
              <div>
                <h2>Uploaded Dataset</h2>
                <p>{mappingData.filename}</p>
              </div>
            </div>

            <div className="mapper-dataset-stats">
              <div>
                <span>Rows</span>
                <strong>
                  {Number(mappingData.total_rows || 0).toLocaleString()}
                </strong>
              </div>
              <div>
                <span>Columns</span>
                <strong>
                  {Number(mappingData.total_columns || 0).toLocaleString()}
                </strong>
              </div>
              <div>
                <span>File</span>
                <strong className="mapper-file-type">CSV</strong>
              </div>
            </div>

            <div className="mapper-table-wrapper">
              <table className="mapper-table mapper-preview-table">
                <thead>
                  <tr>
                    {Object.keys(mappingData.preview?.[0] || {}).map(
                      (column) => (
                        <th key={column}>{column}</th>
                      )
                    )}
                  </tr>
                </thead>
                <tbody>
                  {(mappingData.preview || []).map((row, index) => (
                    <tr key={index}>
                      {Object.keys(mappingData.preview?.[0] || {}).map(
                        (column) => (
                          <td key={column}>
                            {row[column] === null ||
                            row[column] === undefined
                              ? '—'
                              : String(row[column])}
                          </td>
                        )
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mapper-table-caption">
              Showing the first {mappingData.preview?.length || 0} rows
              of the uploaded dataset.
            </div>
          </section>

          {/* Automatic mapping summary */}
          <section className="mapper-panel">
            <div className="mapper-section-heading">
              <div className="mapper-section-icon">
                <WandSparkles size={18} />
              </div>
              <div>
                <h2>Automatic Mapping Results</h2>
                <p>
                  Results generated by the rule-based mapping engine.
                </p>
              </div>
            </div>

            <div className="mapper-summary-grid">
              <SummaryCard
                label="Total Columns"
                value={summary?.total_columns}
                icon={Database}
                type="summary-neutral"
              />
              <SummaryCard
                label="Automatically Mapped"
                value={summary?.automatically_mapped}
                icon={CheckCircle2}
                type="summary-success"
              />
              <SummaryCard
                label="Needs Review"
                value={summary?.needs_review}
                icon={AlertCircle}
                type="summary-warning"
              />
            </div>

            <div className="mapper-table-wrapper">
              <table className="mapper-table">
                <thead>
                  <tr>
                    <th>Original Header</th>
                    <th>Standard Field</th>
                    <th>Match Score</th>
                    <th>Confidence</th>
                    <th>Status</th>
                  </tr>
                </thead>

                <tbody>
                  {originalMappings.map((mapping, index) => (
                    <tr key={`${mapping.original_header}-${index}`}>
                      <td className="mapper-header-cell">
                        {mapping.original_header}
                      </td>
                      <td>{formatLabel(mapping.standard_field)}</td>
                      <td>
                        {Number(mapping.score).toFixed(3)}
                      </td>
                      <td>{mapping.confidence || '—'}</td>
                      <td>
                        <StatusBadge status={mapping.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Human review */}
          <section className="mapper-panel">
            <div className="mapper-section-heading">
              <div className="mapper-section-icon">
                <Clock3 size={18} />
              </div>
              <div>
                <h2>Human Review</h2>
                <p>
                  Review uncertain headers and assign the appropriate
                  procurement field.
                </p>
              </div>
            </div>

            {reviewRows.length === 0 ? (
              <div className="mapper-empty-success">
                <CheckCircle2 size={23} />
                <div>
                  <strong>All columns automatically mapped!</strong>
                  <p>No manual review is required for this dataset.</p>
                </div>
              </div>
            ) : (
              <>
                <div className="mapper-review-intro">
                  <AlertCircle size={17} />
                  <span>
                    {reviewRows.length} column(s) need your attention.
                    Each standard field can only be assigned once.
                  </span>
                </div>

                <div className="mapper-review-list">
                  {reviewRows.map((mapping, index) => {
                    const header = mapping.original_header
                    const availableFields = getAvailableFields(header)

                    return (
                      <div
                        className="mapper-review-row"
                        key={`${header}-${index}`}
                      >
                        <div className="mapper-review-header">
                          <span className="mapper-review-number">
                            {index + 1}
                          </span>
                          <div>
                            <strong>{header}</strong>
                            <span>
                              Original column · Score:{' '}
                              {Number(mapping.score).toFixed(3)}
                            </span>
                          </div>
                        </div>

                        <ArrowRight
                          size={17}
                          className="mapper-review-arrow"
                        />

                        <div className="mapper-review-select">
                          <label htmlFor={`field-${index}`}>
                            Assign standard field
                          </label>
                          <select
                            id={`field-${index}`}
                            value={assignments[header] || ''}
                            onChange={(event) =>
                              handleAssignmentChange(
                                header,
                                event.target.value
                              )
                            }
                          >
                            <option value="">Needs Review</option>

                            {assignments[header] &&
                              !availableFields.includes(assignments[header]) && (
                                <option value={assignments[header]}>
                                  {formatLabel(assignments[header])}
                                </option>
                              )}

                            {availableFields.map((field) => (
                              <option key={field} value={field}>
                                {formatLabel(field)}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )
                  })}
                </div>

                <div className="mapper-review-footer">
                  <span>
                    {selectedCount} of {reviewRows.length} columns assigned
                  </span>

                  <button
                    className="mapper-primary-button"
                    onClick={handleApplyReview}
                    disabled={reviewLoading || selectedCount === 0}
                  >
                    {reviewLoading ? (
                      <>
                        <RefreshCw size={15} className="mapper-spin" />
                        Applying...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={16} />
                        Apply Manual Mappings
                      </>
                    )}
                  </button>
                </div>
              </>
            )}
          </section>

          {/* Final mapping */}
          <section className="mapper-panel">
            <div className="mapper-section-heading">
              <div className="mapper-section-icon">
                <CheckCircle2 size={18} />
              </div>
              <div>
                <h2>Final Mapping</h2>
                <p>
                  Your final standardized procurement column assignments.
                </p>
              </div>
            </div>

            {hasPendingSelections && (
              <div className="mapper-pending-note">
                <AlertCircle size={16} />
                You have selected manual assignments that have not yet
                been applied. Apply them before exporting.
              </div>
            )}

            {reviewApplied && (
              <div className="mapper-alert mapper-alert-success">
                <CheckCircle2 size={16} />
                Manual assignments have been applied to the final mapping.
              </div>
            )}

            <div className="mapper-final-summary">
              <span>
                Automatically mapped:{' '}
                <strong>{summary?.automatically_mapped ?? 0}</strong>
              </span>
              <span>
                Manually mapped:{' '}
                <strong>{summary?.manually_mapped ?? 0}</strong>
              </span>
              <span>
                Needs review:{' '}
                <strong>{summary?.needs_review ?? 0}</strong>
              </span>
            </div>

            <div className="mapper-table-wrapper">
              <table className="mapper-table">
                <thead>
                  <tr>
                    <th>Original Header</th>
                    <th>Standard Field</th>
                    <th>Match Score</th>
                    <th>Confidence</th>
                    <th>Status</th>
                  </tr>
                </thead>

                <tbody>
                  {finalMappings.map((mapping, index) => (
                    <tr key={`${mapping.original_header}-${index}`}>
                      <td className="mapper-header-cell">
                        {mapping.original_header}
                      </td>
                      <td>{formatLabel(mapping.standard_field)}</td>
                      <td>
                        {Number(mapping.score).toFixed(3)}
                      </td>
                      <td>{mapping.confidence || '—'}</td>
                      <td>
                        <StatusBadge status={mapping.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mapper-export-footer">
              <div>
                <strong>Ready to export?</strong>
                <p>Download the final column mapping as a CSV file.</p>
              </div>

              <button
                className="mapper-export-button"
                onClick={handleExport}
                disabled={
                  exportLoading ||
                  !finalMappings.length ||
                  hasPendingSelections
                }
              >
                {exportLoading ? (
                  <>
                    <RefreshCw size={16} className="mapper-spin" />
                    Exporting...
                  </>
                ) : (
                  <>
                    <Download size={16} />
                    Download Mapping Results
                  </>
                )}
              </button>
            </div>
          </section>
        </>
      )}

      {!mappingData && !loading && (
        <div className="mapper-initial-state">
          <div className="mapper-initial-icon">
            <WandSparkles size={27} />
          </div>
          <h3>Ready to standardize your data?</h3>
          <p>
            Upload a procurement CSV file to automatically identify
            and map its column headers to the standard schema.
          </p>
        </div>
      )}
    </div>
  )
}
