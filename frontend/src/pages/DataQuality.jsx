import { useEffect, useState } from 'react'
import {
  ShieldCheck,
  Database,
  AlertTriangle,
  Upload,
  FileSpreadsheet,
  Download,
  Play,
  RefreshCw,
  CheckCircle2,
  FileText,
  Info,
} from 'lucide-react'

import {
  getDataQualityDatasets,
  validateDataQuality,
  downloadDataQualityReport,
} from '../services/api'

import './DataQuality.css'

const UPLOAD_OPTION = '__upload__'

function formatScore(score) {
  const value = Number(score)
  return Number.isFinite(value) ? value.toFixed(1).replace(/\.0$/, '') : '—'
}

function DataQuality() {
  const [datasets, setDatasets] = useState([])
  const [selectedDataset, setSelectedDataset] = useState('')
  const [uploadedFile, setUploadedFile] = useState(null)

  const [results, setResults] = useState(null)
  const [validatedSelection, setValidatedSelection] = useState(null)

  const [loadingDatasets, setLoadingDatasets] = useState(true)
  const [validating, setValidating] = useState(false)
  const [generatingReport, setGeneratingReport] = useState(false)

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [reportReady, setReportReady] = useState(false)

  useEffect(() => {
    loadDatasets()
  }, [])

  async function loadDatasets() {
    setLoadingDatasets(true)
    setError('')

    try {
      const data = await getDataQualityDatasets()
      const availableDatasets = data.datasets || []

      setDatasets(availableDatasets)

      if (availableDatasets.length > 0) {
        setSelectedDataset((current) => current || availableDatasets[0].id)
      }
    } catch (err) {
      setError(err.message || 'Unable to load available datasets.')
    } finally {
      setLoadingDatasets(false)
    }
  }

  function handleDatasetChange(value) {
    setSelectedDataset(value)
    setUploadedFile(null)
    setResults(null)
    setValidatedSelection(null)
    setError('')
    setSuccess('')
    setReportReady(false)
  }

  function handleFileChange(event) {
    const file = event.target.files?.[0] || null

    setUploadedFile(file)
    setResults(null)
    setValidatedSelection(null)
    setError('')
    setSuccess('')
  }

  async function handleValidation() {
    if (!selectedDataset) {
      setError('Please select a dataset first.')
      return
    }

    if (selectedDataset === UPLOAD_OPTION && !uploadedFile) {
      setError('Please choose a CSV file to upload.')
      return
    }

    setValidating(true)
    setError('')
    setSuccess('')
    setResults(null)

    try {
      const data = await validateDataQuality({
        datasetId:
          selectedDataset === UPLOAD_OPTION ? null : selectedDataset,
        file: selectedDataset === UPLOAD_OPTION ? uploadedFile : null,
      })

      setResults(data.results)
      setValidatedSelection(
        selectedDataset === UPLOAD_OPTION
          ? UPLOAD_OPTION
          : selectedDataset,
      )

      setSuccess(data.message || 'Quality check completed successfully.')
    } catch (err) {
      setError(err.message || 'An error occurred during validation.')
    } finally {
      setValidating(false)
    }
  }

  async function handleReportDownload() {
    setGeneratingReport(true)
    setError('')
    setSuccess('')

    try {
      const blob = await downloadDataQualityReport()
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')

      link.href = url
      link.download = 'data_quality_report.xlsx'

      document.body.appendChild(link)
      link.click()
      link.remove()

      window.URL.revokeObjectURL(url)

      setReportReady(true)
      setSuccess('Excel report generated and downloaded successfully.')
    } catch (err) {
      setError(err.message || 'Unable to generate the Excel report.')
    } finally {
      setGeneratingReport(false)
    }
  }

  const isUploadMode = selectedDataset === UPLOAD_OPTION
  const hasValidSelection =
    selectedDataset &&
    (!isUploadMode || uploadedFile)

  const showResults =
    results &&
    validatedSelection === selectedDataset

  const issues = showResults && Array.isArray(results.issues)
    ? results.issues
    : []

  const issueColumns = issues.length > 0
    ? [...new Set(issues.flatMap((issue) => Object.keys(issue)))]
    : []

  const qualityScore = showResults
    ? Number(results.quality_score)
    : 0

  const scoreColor =
    qualityScore >= 90
      ? 'excellent'
      : qualityScore >= 70
        ? 'good'
        : 'needs-attention'

  return (
    <div className="dq-page">
      {/* Page heading */}
      <section className="dq-heading">
        <div>
          <p className="dq-eyebrow">DATA GOVERNANCE</p>
          <h1>Data Quality Checker</h1>
          <p className="dq-subtitle">
            Validate purchase datasets, identify data issues, and generate
            quality reports.
          </p>
        </div>

        <button
          className="dq-refresh"
          onClick={loadDatasets}
          disabled={loadingDatasets || validating}
        >
          <RefreshCw
            size={15}
            className={loadingDatasets ? 'dq-spin' : ''}
          />
          Refresh
        </button>
      </section>

      {/* Notifications */}
      {error && (
        <div className="dq-alert dq-alert-error">
          <AlertTriangle size={17} />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="dq-alert dq-alert-success">
          <CheckCircle2 size={17} />
          <span>{success}</span>
        </div>
      )}

      {/* Dataset selection */}
      <section className="dq-panel">
        <div className="dq-section-heading">
          <div className="dq-section-icon blue">
            <Database size={19} />
          </div>

          <div>
            <h3>Dataset Selection</h3>
            <p>Choose an existing dataset or upload your own CSV file.</p>
          </div>
        </div>

        <div className="dq-selection-grid">
          <label className="dq-field">
            <span>Purchase Dataset</span>

            <select
              value={selectedDataset}
              onChange={(event) => handleDatasetChange(event.target.value)}
              disabled={loadingDatasets || validating}
            >
              <option value="">
                {loadingDatasets
                  ? 'Loading datasets...'
                  : 'Select a dataset'}
              </option>

              {datasets.map((dataset) => (
                <option key={dataset.id} value={dataset.id}>
                  {dataset.name}
                </option>
              ))}

              <option value={UPLOAD_OPTION}>Upload a CSV file</option>
            </select>
          </label>

          <div className="dq-selection-info">
            {isUploadMode ? (
              <div className="dq-upload-area">
                <label className="dq-upload-button">
                  <Upload size={17} />
                  <span>Choose CSV File</span>

                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleFileChange}
                    disabled={validating}
                  />
                </label>

                {uploadedFile ? (
                  <div className="dq-file-selected">
                    <FileText size={16} />
                    <span title={uploadedFile.name}>
                      {uploadedFile.name}
                    </span>
                    <CheckCircle2 size={15} />
                  </div>
                ) : (
                  <p className="dq-field-hint">
                    CSV files only. Select a file to continue.
                  </p>
                )}
              </div>
            ) : selectedDataset ? (
              <div className="dq-selected-info">
                <CheckCircle2 size={17} />
                <div>
                  <strong>Dataset selected</strong>
                  <span>
                    {datasets.find((item) => item.id === selectedDataset)
                      ?.filename || 'Ready for validation'}
                  </span>
                </div>
              </div>
            ) : (
              <div className="dq-placeholder-info">
                <Info size={17} />
                <span>Select a dataset to begin.</span>
              </div>
            )}
          </div>
        </div>

        <div className="dq-selection-footer">
          <div className="dq-supported-format">
            <FileSpreadsheet size={15} />
            Supported format: CSV
          </div>

          <button
            className="dq-primary-button"
            onClick={handleValidation}
            disabled={!hasValidSelection || validating || loadingDatasets}
          >
            {validating ? (
              <>
                <RefreshCw size={16} className="dq-spin" />
                Running Checks...
              </>
            ) : (
              <>
                <Play size={16} />
                Run Quality Check
              </>
            )}
          </button>
        </div>
      </section>

      {/* Validation results */}
      {showResults && (
        <>
          <section className="dq-results-section">
            <div className="dq-results-heading">
              <div>
                <p className="dq-eyebrow">VALIDATION RESULTS</p>
                <h2>Quality Overview</h2>
                <p>
                  Analysis results for {results.filename}
                </p>
              </div>

              <span className="dq-completed-tag">
                <CheckCircle2 size={14} />
                Analysis complete
              </span>
            </div>

            <div className="dq-kpis">
              <div className="dq-kpi-card">
                <div className="dq-kpi-top">
                  <span>Quality Score</span>
                  <div className="dq-kpi-icon blue">
                    <ShieldCheck size={19} />
                  </div>
                </div>

                <h2 className={scoreColor}>
                  {formatScore(results.quality_score)}
                  <small>/100</small>
                </h2>

                <div className="dq-progress-track">
                  <div
                    className={`dq-progress-fill ${scoreColor}`}
                    style={{
                      width: `${Math.max(0, Math.min(100, qualityScore))}%`,
                    }}
                  />
                </div>

                <span className="dq-kpi-footnote">
                  Overall data quality
                </span>
              </div>

              <div className="dq-kpi-card">
                <div className="dq-kpi-top">
                  <span>Total Records</span>
                  <div className="dq-kpi-icon purple">
                    <Database size={19} />
                  </div>
                </div>

                <h2>{Number(results.total_records || 0).toLocaleString()}</h2>
                <span className="dq-kpi-footnote">
                  Records processed
                </span>
              </div>

              <div className="dq-kpi-card">
                <div className="dq-kpi-top">
                  <span>Issues Detected</span>
                  <div className="dq-kpi-icon orange">
                    <AlertTriangle size={19} />
                  </div>
                </div>

                <h2>{Number(results.total_issues || 0).toLocaleString()}</h2>
                <span className="dq-kpi-footnote">
                  Validation issues identified
                </span>
              </div>
            </div>
          </section>

          {/* Issue analysis */}
          <section className="dq-panel dq-issues-panel">
            <div className="dq-section-heading dq-issues-heading">
              <div>
                <h3>Issue Analysis</h3>
                <p>
                  Detailed breakdown of the issues detected during validation.
                </p>
              </div>

              <span className="dq-issue-count">
                {issues.length} {issues.length === 1 ? 'issue' : 'issues'}
              </span>
            </div>

            {issues.length > 0 ? (
              <div className="dq-table-wrapper">
                <table className="dq-table">
                  <thead>
                    <tr>
                      {issueColumns.map((column) => (
                        <th key={column}>
                          {column.replaceAll('_', ' ')}
                        </th>
                      ))}
                    </tr>
                  </thead>

                  <tbody>
                    {issues.map((issue, index) => (
                      <tr key={index}>
                        {issueColumns.map((column) => (
                          <td key={column}>
                            {issue[column] === null ||
                            issue[column] === undefined
                              ? '—'
                              : typeof issue[column] === 'object'
                                ? JSON.stringify(issue[column])
                                : String(issue[column])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="dq-no-issues">
                <div className="dq-no-issues-icon">
                  <CheckCircle2 size={25} />
                </div>
                <h4>No data quality issues found!</h4>
                <p>
                  The selected dataset passed all available validation checks.
                </p>
              </div>
            )}
          </section>
        </>
      )}

      {/* Report export */}
      <section className="dq-panel dq-report-panel">
        <div className="dq-report-content">
          <div className="dq-report-icon">
            <FileSpreadsheet size={23} />
          </div>

          <div>
            <h3>Export Quality Report</h3>
            <p>
              Generate an Excel report containing the predefined dataset
              validation results.
            </p>

            {reportReady && (
              <span className="dq-report-ready">
                <CheckCircle2 size={14} />
                Report downloaded successfully
              </span>
            )}
          </div>
        </div>

        <button
          className="dq-report-button"
          onClick={handleReportDownload}
          disabled={generatingReport}
        >
          {generatingReport ? (
            <>
              <RefreshCw size={16} className="dq-spin" />
              Generating...
            </>
          ) : (
            <>
              <Download size={16} />
              Generate Excel Report
            </>
          )}
        </button>
      </section>

      <p className="dq-footer">
        PROCUREDATA · DATA QUALITY VALIDATION
      </p>
    </div>
  )
}

export default DataQuality