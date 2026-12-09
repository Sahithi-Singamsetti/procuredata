
import { useEffect, useState } from 'react'
import {
  Building2,
  Users,
  GitCompareArrows,
  Search,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ShieldAlert,
  Info,
} from 'lucide-react'

import {
  getSupplierMatchingSummary,
  getSupplierCollisions,
  getSupplierCandidates,
  getSupplierMatchingCategories,
} from '../services/api'

import './SupplierMatching.css'

const PAGE_SIZE = 10

function formatNumber(value) {
  return Number(value || 0).toLocaleString('en-US')
}

function formatScore(value) {
  const score = Number(value)
  return Number.isFinite(score) ? score.toFixed(1) : '—'
}

function SupplierMatching() {
  const [summary, setSummary] = useState(null)
  const [categories, setCategories] = useState([])
  const [collisions, setCollisions] = useState([])
  const [candidates, setCandidates] = useState([])

  const [activeTab, setActiveTab] = useState('candidates')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [minimumScore, setMinimumScore] = useState('80')
  const [page, setPage] = useState(0)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [collisionTotal, setCollisionTotal] = useState(0)
  const [candidateTotal, setCandidateTotal] = useState(0)

  async function loadSummary() {
    const [summaryData, categoryData] = await Promise.all([
      getSupplierMatchingSummary(),
      getSupplierMatchingCategories(),
    ])

    setSummary(summaryData)
    setCategories(categoryData.categories || [])
  }

  async function loadTable() {
    const params = {
      search: search.trim(),
      limit: PAGE_SIZE,
      offset: page * PAGE_SIZE,
    }

    if (activeTab === 'collisions') {
      const data = await getSupplierCollisions(params)

      setCollisions(data.collisions || data.records || [])
      setCollisionTotal(Number(data.total || 0))
    } else {
      const data = await getSupplierCandidates({
        ...params,
        category,
        min_score: minimumScore,
      })

      setCandidates(data.candidates || data.records || [])
      setCandidateTotal(Number(data.total || 0))
    }
  }

  async function loadPage() {
    setLoading(true)
    setError('')

    try {
      await Promise.all([
        loadSummary(),
        loadTable(),
      ])
    } catch (err) {
      setError(err.message || 'Unable to load supplier matching data.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadPage()
  }, [activeTab, search, category, minimumScore, page])

  function changeTab(tab) {
    setActiveTab(tab)
    setPage(0)
    setSearch('')
  }

  const metrics = summary?.metrics || {}

  const collisionCount = Number(metrics.total_collision_pairs || 0)
  const candidateCount = Number(metrics.total_fuzzy_candidates || 0)
  const reviewCount = Number(metrics.total_review_items || 0)

  const pendingCount =
    Number(metrics.pending_collision_reviews || 0) +
    Number(metrics.pending_fuzzy_reviews || 0)

  const activeRecords =
    activeTab === 'collisions' ? collisions : candidates

  const totalRecords =
    activeTab === 'collisions' ? collisionTotal : candidateTotal

  const totalPages = Math.max(
    1,
    Math.ceil(totalRecords / PAGE_SIZE),
  )

  return (
    <div className="sm-page">

      <section className="sm-heading">
        <div>
          <p className="sm-eyebrow">SUPPLIER INTELLIGENCE</p>
          <h1>Supplier Matching</h1>
          <p className="sm-subtitle">
            Identify potential duplicate suppliers through name normalization,
            similarity scoring, and human review.
          </p>
        </div>

        <button
          className="sm-refresh"
          onClick={loadPage}
          disabled={loading}
        >
          <RefreshCw
            size={15}
            className={loading ? 'sm-spin' : ''}
          />
          Refresh
        </button>
      </section>

      {error && (
        <div className="sm-alert">
          <AlertTriangle size={17} />
          <span>{error}</span>
        </div>
      )}

      <section className="sm-stats-grid">

        <div className="sm-stat-card">
          <div className="sm-stat-top">
            <span>Supplier Collisions</span>
            <div className="sm-stat-icon blue">
              <Building2 size={19} />
            </div>
          </div>
          <h2>{loading && !summary ? '—' : formatNumber(collisionCount)}</h2>
          <p>Exact normalized-name collisions</p>
        </div>

        <div className="sm-stat-card">
          <div className="sm-stat-top">
            <span>Fuzzy Candidates</span>
            <div className="sm-stat-icon purple">
              <GitCompareArrows size={19} />
            </div>
          </div>
          <h2>{loading && !summary ? '—' : formatNumber(candidateCount)}</h2>
          <p>Potential name similarities</p>
        </div>

        <div className="sm-stat-card">
          <div className="sm-stat-top">
            <span>Total Review Items</span>
            <div className="sm-stat-icon orange">
              <Users size={19} />
            </div>
          </div>
          <h2>{loading && !summary ? '—' : formatNumber(reviewCount)}</h2>
          <p>Items requiring human review</p>
        </div>

        <div className="sm-stat-card">
          <div className="sm-stat-top">
            <span>Pending Review</span>
            <div className="sm-stat-icon green">
              <ShieldAlert size={19} />
            </div>
          </div>
          <h2>{loading && !summary ? '—' : formatNumber(pendingCount)}</h2>
          <p>Awaiting verification</p>
        </div>

      </section>

      <section className="sm-panel">

        <div className="sm-panel-heading">
          <div>
            <h3>Supplier Review Workspace</h3>
            <p>Examine exact-name collisions and fuzzy matching candidates.</p>
          </div>

          <span className="sm-review-tag">
            <Info size={14} />
            Human review required
          </span>
        </div>

        <div className="sm-tabs">
          <button
            className={activeTab === 'candidates' ? 'active' : ''}
            onClick={() => changeTab('candidates')}
          >
            Fuzzy Candidates
            <span>{formatNumber(candidateCount)}</span>
          </button>

          <button
            className={activeTab === 'collisions' ? 'active' : ''}
            onClick={() => changeTab('collisions')}
          >
            Name Collisions
            <span>{formatNumber(collisionCount)}</span>
          </button>
        </div>

        <div className="sm-toolbar">

          <div className="sm-search">
            <Search size={17} />
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(0)
              }}
              placeholder="Search supplier names or UEIs..."
            />
          </div>

          {activeTab === 'candidates' && (
            <div className="sm-filters">

              <select
                value={category}
                onChange={(event) => {
                  setCategory(event.target.value)
                  setPage(0)
                }}
              >
                <option value="">All match categories</option>

                {categories.map((item) => (
                  <option
                    key={item.match_category}
                    value={item.match_category}
                  >
                    {item.match_category}
                  </option>
                ))}
              </select>

              <select
                value={minimumScore}
                onChange={(event) => {
                  setMinimumScore(event.target.value)
                  setPage(0)
                }}
              >
                <option value="80">Minimum score: 80</option>
                <option value="85">Minimum score: 85</option>
                <option value="90">Minimum score: 90</option>
                <option value="95">Minimum score: 95</option>
              </select>

            </div>
          )}

        </div>

        {loading ? (
          <div className="sm-message">
            <RefreshCw size={20} className="sm-spin" />
            Loading supplier records...
          </div>
        ) : activeRecords.length === 0 ? (
          <div className="sm-empty">
            <CheckCircle2 size={25} />
            <h4>No matching records found</h4>
            <p>Try changing your search or filters.</p>
          </div>
        ) : (
          <div className="sm-table-wrapper">

            <table className="sm-table">

              {activeTab === 'candidates' ? (
                <>
                  <thead>
                    <tr>
                      <th>Supplier A</th>
                      <th>Supplier B</th>
                      <th>UEI A</th>
                      <th>UEI B</th>
                      <th>Similarity</th>
                      <th>Match Type</th>
                      <th>Review Status</th>
                    </tr>
                  </thead>

                  <tbody>
                    {candidates.map((item, index) => (
                      <tr key={`${item.uei_1}-${item.uei_2}-${index}`}>
                        <td>
                          <strong>{item.supplier_name_1}</strong>
                          <small>{item.legal_suffix_1 || 'No suffix'}</small>
                        </td>

                        <td>
                          <strong>{item.supplier_name_2}</strong>
                          <small>{item.legal_suffix_2 || 'No suffix'}</small>
                        </td>

                        <td>{item.uei_1}</td>
                        <td>{item.uei_2}</td>

                        <td>
                          <span className="sm-score">
                            {formatScore(item.final_score)}%
                          </span>
                        </td>

                        <td>
                          <span
                            className={`sm-category ${item.match_category?.toLowerCase().replaceAll(' ', '-')}`}
                          >
                            {item.match_category}
                          </span>
                        </td>

                        <td>
                          <span className="sm-pending">
                            {item.review_status || 'Needs Human Review'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </>
              ) : (
                <>
                  <thead>
                    <tr>
                      <th>Normalized Name</th>
                      <th>Supplier A</th>
                      <th>Supplier B</th>
                      <th>UEI A</th>
                      <th>UEI B</th>
                      <th>Review Status</th>
                    </tr>
                  </thead>

                  <tbody>
                    {collisions.map((item, index) => (
                      <tr key={`${item.uei_1}-${item.uei_2}-${index}`}>
                        <td>
                          <strong>{item.normalized_name}</strong>
                        </td>
                        <td>{item.supplier_name_1}</td>
                        <td>{item.supplier_name_2}</td>
                        <td>{item.uei_1}</td>
                        <td>{item.uei_2}</td>
                        <td>
                          <span className="sm-pending">
                            {item.review_status || 'Pending Human Review'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </>
              )}

            </table>
          </div>
        )}

        <div className="sm-pagination">
          <span>
            {totalRecords === 0
              ? 'No records'
              : `Showing ${page * PAGE_SIZE + 1}–${Math.min(
                  (page + 1) * PAGE_SIZE,
                  totalRecords,
                )} of ${formatNumber(totalRecords)}`}
          </span>

          <div>
            <button
              onClick={() => setPage((current) => Math.max(0, current - 1))}
              disabled={page === 0 || loading}
              aria-label="Previous page"
            >
              <ChevronLeft size={17} />
            </button>

            <span>
              Page {page + 1} of {totalPages}
            </span>

            <button
              onClick={() =>
                setPage((current) =>
                  Math.min(totalPages - 1, current + 1),
                )
              }
              disabled={page >= totalPages - 1 || loading}
              aria-label="Next page"
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </div>

      </section>

      <div className="sm-note">
        <Info size={16} />
        <p>
          Similarity scores identify potential matches, not confirmed duplicate
          legal entities. Supplier records are never automatically merged.
          Every candidate requires human verification.
        </p>
      </div>

      <p className="sm-footer">
        PROCUREDATA · SUPPLIER INTELLIGENCE
      </p>

    </div>
  )
}

export default SupplierMatching
  