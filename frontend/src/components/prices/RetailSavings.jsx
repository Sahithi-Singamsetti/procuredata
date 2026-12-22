// Results of Module 6 on the UCI Online Retail II data: the top 20 savings, every
// overpaid purchase with its calculation, and how the benchmark was chosen.
import { useEffect, useState } from 'react'
import { ArrowLeft, Download, PackageSearch, PiggyBank, SearchX, ShoppingCart, TriangleAlert } from 'lucide-react'

import { Alert, Badge, Button, Card, CardHeader, EmptyState, Pagination, ProgressBar, Segmented, Skeleton, StatTile } from '../ui.jsx'
import { downloadBlob } from '../../lib/download.js'
import { formatDate, formatMoney, formatNumber, formatPercent, formatPriceEach } from '../../lib/format.js'
import { usePageState } from '../../lib/pageState.js'
import { useToast } from '../../lib/toast.js'
import { downloadPriceSavings, getPriceOutliers, getPricePoints, getPriceSavings, getPriceSummary } from '../../services/api.js'
import PriceStory from './PriceStory.jsx'
import SavingsMap from './SavingsMap.jsx'
import { OpportunitiesTable, PurchasesTable } from './SavingsTables.jsx'
import WhatIf from './WhatIf.jsx'

const CURRENCY = '£'
const PAGE_SIZE = 10

/* Loads one page of purchases; remembers which request the answer belongs to. */
function usePurchases(params) {
  const query = JSON.stringify(params)
  const [state, setState] = useState({ query: null, data: null, error: '' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    getPriceSavings(JSON.parse(query))
      .then((data) => active && setState({ query, data, error: '' }))
      .catch((err) => active && setState({ query, data: null, error: err.message || 'Unable to load the purchases.' }))
    return () => {
      active = false
    }
  }, [query, attempt])

  return { ...state, loading: state.query !== query, retry: () => setAttempt((n) => n + 1) }
}

function Purchases({ params, showItem, page, onPageChange, emptyTitle }) {
  const { data, error, loading, retry } = usePurchases({ ...params, limit: PAGE_SIZE, offset: page * PAGE_SIZE })

  if (error) {
    return (
      <div style={{ padding: '0 20px 20px' }}>
        <Alert onRetry={retry}>{error}</Alert>
      </div>
    )
  }
  if (!data) return <Skeleton style={{ height: 320, margin: '0 20px 20px' }} />
  if (data.total === 0) return <EmptyState compact icon={SearchX} title={emptyTitle} />

  return (
    <>
      <PurchasesTable rows={data.rows} currency={CURRENCY} showItem={showItem} fitOffset="570px" />
      <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPageChange={onPageChange} disabled={loading} />
    </>
  )
}

function Story({ item }) {
  const [state, setState] = useState({ points: null, error: '' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    getPricePoints(item.item_key, item.year)
      .then((data) => active && setState({ points: data.points, error: '' }))
      .catch((err) => active && setState({ points: null, error: err.message || 'Unable to load the prices.' }))
    return () => {
      active = false
    }
  }, [item, attempt])

  if (state.error) {
    return (
      <div style={{ padding: '0 20px 20px' }}>
        <Alert onRetry={() => setAttempt((n) => n + 1)}>{state.error}</Alert>
      </div>
    )
  }
  if (!state.points) return <Skeleton style={{ height: 340, margin: '0 20px 20px' }} />
  return <PriceStory item={item} points={state.points} currency={CURRENCY} />
}

function OpportunityDetail({ item, onBack }) {
  const [page, setPage] = useState(0)
  const [view, setView] = usePageState('priceBenchmarking.detailView', 'story')

  return (
    <Card className="card-flush">
      <CardHeader
        title={item.item}
        subtitle={`${item.year} · normal price ${formatPriceEach(item.benchmark_each, CURRENCY)} each, the median of ${formatNumber(item.purchases_compared)} purchases`}
        actions={
          <>
            <Badge tone="green" icon={PiggyBank}>
              {formatMoney(item.savings, CURRENCY)}
            </Badge>
            <Segmented
              label="Item view"
              value={view}
              onChange={setView}
              options={[
                { value: 'story', label: 'Price story' },
                { value: 'purchases', label: 'Calculation' },
              ]}
            />
            <Button variant="secondary" icon={ArrowLeft} onClick={onBack}>
              Back
            </Button>
          </>
        }
      />
      {view === 'story' ? (
        <Story item={item} />
      ) : (
        <Purchases params={{ item_key: item.item_key, year: item.year }} showItem={false} page={page} onPageChange={setPage} emptyTitle="No overpaid purchases" />
      )}
    </Card>
  )
}

function AllPurchases() {
  const notify = useToast()
  const [text, setText] = usePageState('priceBenchmarking.search', '')
  const [search, setSearch] = useState(text)
  const [page, setPage] = useState(0)
  const [saving, setSaving] = useState(false)

  // Wait for a pause in typing before asking the API.
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(text.trim())
      setPage(0)
    }, 300)
    return () => clearTimeout(timer)
  }, [text])

  async function download() {
    setSaving(true)
    try {
      downloadBlob(await downloadPriceSavings(), 'savings_table.csv')
      notify('Savings table downloaded', 'success')
    } catch (err) {
      notify(err.message || 'Download failed.', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card className="card-flush">
      <CardHeader
        title="Every overpaid purchase"
        tip="One row per purchase above the normal price. Read across: price paid ÷ pack size = price each; − normal price = overpaid each; × units = savings."
        actions={
          <>
            <input
              className="input"
              type="search"
              style={{ width: 230 }}
              placeholder="Item, code, buyer or invoice"
              aria-label="Search purchases"
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
            <Button variant="secondary" icon={Download} onClick={download} loading={saving}>
              Download
            </Button>
          </>
        }
      />
      <Purchases params={{ search }} showItem page={page} onPageChange={setPage} emptyTitle={`Nothing found for “${search}”`} />
    </Card>
  )
}

function Benchmark({ summary }) {
  const max = Math.max(...summary.benchmarks.map((b) => b.savings), 0)

  return (
    <Card className="card-flush">
      <CardHeader
        title="Choosing the normal price"
        tip="The same purchases under four rules. We use the median of the same year: a price that half of the purchases already got, not affected by a few extreme prices or by price rises between years."
      />
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Benchmark</th>
              <th>What it means</th>
              <th style={{ width: 260 }}>Possible savings</th>
              <th style={{ width: 120 }}>Of spend</th>
            </tr>
          </thead>
          <tbody>
            {summary.benchmarks.map((b) => (
              <tr key={b.benchmark}>
                <td>
                  <strong>{b.benchmark}</strong> {b.chosen && <Badge tone="lavender">In use</Badge>}
                </td>
                <td className="cell-wrap">{b.meaning}</td>
                <td>
                  <div className="bar-cell">
                    <ProgressBar value={max ? (b.savings / max) * 100 : 0} />
                    <span className="mono">{formatMoney(b.savings, CURRENCY, 0)}</span>
                  </div>
                </td>
                <td className="mono">{formatPercent(b.share_of_spend * 100, 2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

function DataUsed({ summary }) {
  const [view, setView] = usePageState('priceBenchmarking.dataView', 'steps')
  const [state, setState] = useState({ rows: null, error: '' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    getPriceOutliers()
      .then((data) => active && setState({ rows: data.rows, error: '' }))
      .catch((err) => active && setState({ rows: null, error: err.message || 'Unable to load the prices.' }))
    return () => {
      active = false
    }
  }, [attempt])

  return (
    <Card className="card-flush">
      <CardHeader
        title={view === 'steps' ? 'From raw file to fair comparison' : 'Prices set aside'}
        tip={
          view === 'steps'
            ? 'UCI Online Retail II: two years of sales from a UK gift wholesaler. Each step removes rows that would make the comparison unfair.'
            : 'Prices more than 10 times above or below the usual price for the same item and year. High ones are likely typos; low ones are mostly clearance lots. None of them count.'
        }
        actions={
          <Segmented
            label="Data view"
            value={view}
            onChange={setView}
            options={[
              { value: 'steps', label: 'Cleaning steps' },
              { value: 'outliers', label: 'Prices set aside', count: formatNumber(summary.metrics.outliers) },
            ]}
          />
        }
      />
      {view === 'steps' ? (
        <div className="table-wrap table-wrap-fit" style={{ '--fit-offset': '510px' }}>
          <table className="table">
            <thead>
              <tr>
                <th>Step</th>
                <th>Why</th>
                <th style={{ width: 120 }}>Removed</th>
                <th style={{ width: 120 }}>Left</th>
              </tr>
            </thead>
            <tbody>
              {summary.cleaning_steps.map((s) => (
                <tr key={s.step}>
                  <td>
                    <strong>{s.step}</strong>
                  </td>
                  <td className="cell-wrap">{s.why}</td>
                  <td className="mono">{s.removed ? `−${formatNumber(s.removed)}` : '—'}</td>
                  <td className="mono">{formatNumber(s.left)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : state.error ? (
        <div style={{ padding: '0 20px 20px' }}>
          <Alert onRetry={() => setAttempt((n) => n + 1)}>{state.error}</Alert>
        </div>
      ) : !state.rows ? (
        <Skeleton style={{ height: 320, margin: '0 20px 20px' }} />
      ) : (
        <div className="table-wrap table-wrap-fit" style={{ '--fit-offset': '510px' }}>
          <table className="table">
            <thead>
              <tr>
                <th>Item</th>
                <th style={{ width: 130 }}>Price each</th>
                <th style={{ width: 130 }}>Usual price</th>
                <th style={{ width: 150 }}>Difference</th>
              </tr>
            </thead>
            <tbody>
              {state.rows.map((r, index) => (
                <tr key={`${r.purchase_ref}-${r.item_key}-${index}`}>
                  <td>
                    <div className="cell-stack">
                      <strong>{r.item}</strong>
                      <small>
                        {r.purchase_ref} · {formatDate(r.purchase_date)} · Buyer {r.buyer}
                      </small>
                    </div>
                  </td>
                  <td className="mono">{formatPriceEach(r.price_each, CURRENCY)}</td>
                  <td className="mono">{formatPriceEach(r.usual_price, CURRENCY)}</td>
                  <td>
                    <Badge tone={r.price_each > r.usual_price ? 'red' : 'blue'}>
                      {r.price_each > r.usual_price
                        ? `${Math.round(r.price_each / r.usual_price)}× higher`
                        : `${Math.round(r.usual_price / r.price_each)}× lower`}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}

export default function RetailSavings() {
  const [state, setState] = useState({ summary: null, error: '' })
  const [reload, setReload] = useState(0)
  const [section, setSection] = usePageState('priceBenchmarking.section', 'top')
  const [selected, setSelected] = usePageState('priceBenchmarking.selected', null)
  const [topView, setTopView] = usePageState('priceBenchmarking.topView', 'map')

  useEffect(() => {
    let active = true
    getPriceSummary()
      .then((summary) => active && setState({ summary, error: '' }))
      .catch((err) => active && setState({ summary: null, error: err.message || 'Unable to load the savings.' }))
    return () => {
      active = false
    }
  }, [reload])

  if (state.error) {
    return (
      <Alert
        onRetry={() => {
          setState({ summary: null, error: '' })
          setReload((n) => n + 1)
        }}
      >
        {state.error}
      </Alert>
    )
  }

  const { summary } = state
  const loading = !summary
  const m = summary?.metrics

  return (
    <>
      <div className="stat-grid">
        <StatTile
          tone="mint"
          icon={PiggyBank}
          label="Possible savings"
          value={formatMoney(m?.savings, CURRENCY, 0)}
          hint={m && `${formatPercent((m.price_change_savings / m.savings) * 100, 0)} from price changes`}
          tip={
            m &&
            `What buyers would have saved by paying the normal price whenever they paid more: ${formatPercent(m.share_of_spend * 100, 2)} of ${formatMoney(m.spend_compared, CURRENCY, 0)} spent. ${formatMoney(m.price_change_savings, CURRENCY, 0)} comes from items that became cheaper or dearer during the year, so those buyers had little chance to pay less.`
          }
          loading={loading}
        />
        <StatTile
          tone="peach"
          icon={ShoppingCart}
          label="Overpaid purchases"
          value={formatNumber(m?.overpaid_purchases)}
          hint={m && `of ${formatNumber(m.compared)} compared`}
          tip="Purchases where the price each was above the normal price"
          loading={loading}
        />
        <StatTile
          tone="sky"
          icon={PackageSearch}
          label="Items compared"
          value={formatNumber(m?.items_compared)}
          hint={m && `${formatNumber(m.items_overpaid)} had overpaid purchases`}
          tip={m && `Items bought at least ${m.min_purchases} times in the same year`}
          loading={loading}
        />
        <StatTile
          tone="lavender"
          icon={TriangleAlert}
          label="Prices set aside"
          value={formatNumber(m?.outliers)}
          hint={m && `Over ${m.outlier_factor}× off the usual price`}
          tip="Left out so that a typo or a clearance lot can't distort the result"
          loading={loading}
        />
      </div>

      <div className="section-tabs">
        <Segmented
          label="Savings sections"
          value={section}
          onChange={(value) => {
            setSection(value)
            setSelected(null)
          }}
          options={[
            { value: 'top', label: 'Top 20' },
            { value: 'whatif', label: 'What if' },
            { value: 'purchases', label: 'All purchases' },
            { value: 'benchmark', label: 'Benchmark' },
            { value: 'data', label: 'Data used' },
          ]}
        />
      </div>

      {loading ? (
        <Card>
          <Skeleton style={{ height: 320 }} />
        </Card>
      ) : section === 'purchases' ? (
        <AllPurchases />
      ) : section === 'whatif' ? (
        <WhatIf targets={summary.targets} currency={CURRENCY} />
      ) : section === 'benchmark' ? (
        <Benchmark summary={summary} />
      ) : section === 'data' ? (
        <DataUsed summary={summary} />
      ) : selected ? (
        <OpportunityDetail item={selected} onBack={() => setSelected(null)} />
      ) : (
        <Card className="card-flush">
          <CardHeader
            title="Top 20 savings opportunities"
            subtitle={`${formatMoney(m.top_n_savings, CURRENCY, 0)} of the ${formatMoney(m.savings, CURRENCY, 0)}`}
            tip="A retail example (UCI Online Retail II), because NASA publishes no item prices. Paid − should cost = savings. Click an item to see its price story and the calculation."
            actions={
              <Segmented
                label="Top 20 view"
                value={topView}
                onChange={setTopView}
                options={[
                  { value: 'map', label: 'Map' },
                  { value: 'table', label: 'Table' },
                ]}
              />
            }
          />
          {topView === 'map' ? (
            <SavingsMap rows={summary.opportunities} currency={CURRENCY} onSelect={setSelected} />
          ) : (
            <OpportunitiesTable rows={summary.opportunities} currency={CURRENCY} onSelect={setSelected} />
          )}
        </Card>
      )}
    </>
  )
}
