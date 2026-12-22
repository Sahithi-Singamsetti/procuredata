// Upload any purchase file (item, quantity, unit price) and get the same savings
// calculation. Files from Data Quality and the Column Mapper work as they are.
import { useState } from 'react'
import { ArrowLeft, CircleCheck, Download, FileSpreadsheet, PiggyBank, Scale, ShoppingCart, TriangleAlert, Upload } from 'lucide-react'

import { Alert, Badge, Button, Card, CardHeader, EmptyState, FileDrop, Pagination, Segmented, StatTile } from '../ui.jsx'
import { downloadBlob } from '../../lib/download.js'
import { formatMoney, formatNumber, formatPriceEach } from '../../lib/format.js'
import { usePageState } from '../../lib/pageState.js'
import { useToast } from '../../lib/toast.js'
import { analysePriceFile, getPriceSampleFile } from '../../services/api.js'
import PriceStory from './PriceStory.jsx'
import SavingsMap from './SavingsMap.jsx'
import { OpportunitiesTable, PurchasesTable } from './SavingsTables.jsx'

const PAGE_SIZE = 10

const CSV_COLUMNS = [
  'purchase_ref', 'purchase_date', 'item', 'supplier', 'buyer', 'order_quantity', 'pack_size', 'units', 'base_unit',
  'order_price', 'price_each', 'benchmark_each', 'difference_each', 'savings',
]

function toCsv(rows) {
  const escape = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`
  return [CSV_COLUMNS.join(','), ...rows.map((r) => CSV_COLUMNS.map((c) => escape(r[c])).join(','))].join('\r\n')
}

function Outliers({ rows, currency }) {
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>Purchase</th>
            <th style={{ width: 150 }}>Price each</th>
            <th style={{ width: 150 }}>Usual price</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, index) => (
            <tr key={`${r.purchase_ref}-${index}`}>
              <td>
                <div className="cell-stack">
                  <strong>{r.item}</strong>
                  <small>{[r.purchase_ref, r.supplier].filter(Boolean).join(' · ')}</small>
                </div>
              </td>
              <td className="mono">{formatPriceEach(r.price_each, currency)}</td>
              <td className="mono">{formatPriceEach(r.usual_price, currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Results({ result, onChangeFile }) {
  const notify = useToast()
  const [section, setSection] = usePageState('priceBenchmarking.fileSection', 'top')
  const [selected, setSelected] = usePageState('priceBenchmarking.fileSelected', null)
  const [topView, setTopView] = usePageState('priceBenchmarking.topView', 'map')
  const [detailView, setDetailView] = usePageState('priceBenchmarking.detailView', 'story')
  const [page, setPage] = useState(0)

  const { counts, currency } = result
  const skipped = Object.entries(result.skipped)
  const notCompared = counts.purchases - counts.repeated
  const sameItem = (r) => r.item_key === selected.item_key && r.base_unit === selected.base_unit && r.year === selected.year
  const rows = selected ? result.savings_rows.filter(sameItem) : result.savings_rows
  // Files without dates have no price story.
  const points = selected ? result.price_points.filter(sameItem) : []
  const showStory = points.length > 0 && detailView === 'story'

  function open(next) {
    setSection(next)
    setSelected(null)
    setPage(0)
  }

  function openItem(item) {
    setSelected(item)
    setPage(0)
  }

  function download() {
    downloadBlob(new Blob([toCsv(result.savings_rows)], { type: 'text/csv' }), `${result.filename.replace(/\.csv$/i, '')}_savings.csv`)
    notify('Savings table downloaded', 'success')
  }

  return (
    <>
      <div className="source-bar">
        <span className="source-bar-icon">
          <FileSpreadsheet size={17} />
        </span>
        <div className="source-bar-text">
          <strong>{result.filename}</strong>
          <span>
            {[
              `${formatNumber(result.rows)} rows`,
              ...skipped.map(([reason, count]) => `${formatNumber(count)} skipped: ${reason.toLowerCase()}`),
              notCompared > 0 && `${formatNumber(notCompared)} bought fewer than ${result.rules.min_purchases} times`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </div>
        <Button variant="secondary" icon={Upload} onClick={onChangeFile}>
          Change file
        </Button>
      </div>

      <div className="stat-grid stat-grid-3">
        <StatTile
          tone="mint"
          icon={PiggyBank}
          label="Possible savings"
          value={formatMoney(counts.savings, currency)}
          hint={`of ${formatMoney(counts.spend_compared, currency)} compared`}
          tip="What you would have saved by paying the normal price whenever you paid more"
        />
        <StatTile
          tone="peach"
          icon={ShoppingCart}
          label="Overpaid purchases"
          value={formatNumber(counts.overpaid_purchases)}
          hint={`of ${formatNumber(counts.compared)} compared`}
          tip="Purchases where the price each was above the normal price"
        />
        <StatTile
          tone="lavender"
          icon={TriangleAlert}
          label="Prices set aside"
          value={formatNumber(counts.outliers)}
          hint={`Over ${result.rules.outlier_factor}× off the usual price`}
          tip="Likely typos. They are left out of the calculation, so check them."
        />
      </div>

      <div className="section-tabs">
        <Segmented
          label="File results"
          value={section}
          onChange={open}
          options={[
            { value: 'top', label: 'Top items' },
            { value: 'purchases', label: 'All purchases' },
            { value: 'outliers', label: 'Prices set aside', count: counts.outliers },
          ]}
        />
      </div>

      <Card className="card-flush">
        {section === 'outliers' ? (
          <>
            <CardHeader title="Prices set aside" tip="Prices more than 10 times above or below the usual price for the same item" />
            {result.outliers.length ? <Outliers rows={result.outliers} currency={currency} /> : <EmptyState compact icon={CircleCheck} title="No unusual prices" />}
          </>
        ) : counts.overpaid_purchases === 0 ? (
          <EmptyState icon={CircleCheck} title={counts.compared ? 'Nothing was overpaid' : 'Nothing to compare'}>
            {!counts.compared && `An item must be bought at least ${result.rules.min_purchases} times in the same unit and year.`}
          </EmptyState>
        ) : section === 'top' && !selected ? (
          <>
            <CardHeader
              title="Biggest savings"
              tip="Paid − should cost = savings. Click an item to see its price story and the calculation."
              actions={
                <Segmented
                  label="Top items view"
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
              <SavingsMap rows={result.opportunities} currency={currency} onSelect={openItem} />
            ) : (
              <OpportunitiesTable rows={result.opportunities} currency={currency} fitOffset="590px" onSelect={openItem} />
            )}
          </>
        ) : (
          <>
            <CardHeader
              title={selected ? selected.item : 'Every overpaid purchase'}
              subtitle={
                selected
                  ? `Normal price ${formatPriceEach(selected.benchmark_each, currency)}, the median of ${formatNumber(selected.purchases_compared)} purchases`
                  : result.savings_total_rows > result.savings_rows.length && `Biggest ${formatNumber(result.savings_rows.length)} of ${formatNumber(result.savings_total_rows)}`
              }
              tip="Read across: price paid ÷ pack size = price each; − normal price = overpaid each; × units = savings."
              actions={
                selected ? (
                  <>
                    <Badge tone="green" icon={PiggyBank}>
                      {formatMoney(selected.savings, currency)}
                    </Badge>
                    {points.length > 0 && (
                      <Segmented
                        label="Item view"
                        value={detailView}
                        onChange={setDetailView}
                        options={[
                          { value: 'story', label: 'Price story' },
                          { value: 'purchases', label: 'Calculation' },
                        ]}
                      />
                    )}
                    <Button variant="secondary" icon={ArrowLeft} onClick={() => open('top')}>
                      Back
                    </Button>
                  </>
                ) : (
                  <Button variant="secondary" icon={Download} onClick={download}>
                    Download
                  </Button>
                )
              }
            />
            {showStory ? (
              <PriceStory item={selected} points={points} currency={currency} />
            ) : (
              <>
                <PurchasesTable rows={rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)} currency={currency} showItem={!selected} fitOffset="650px" />
                {rows.length > PAGE_SIZE && <Pagination page={page} pageSize={PAGE_SIZE} total={rows.length} onPageChange={setPage} />}
              </>
            )}
          </>
        )}
      </Card>
    </>
  )
}

export default function FileSavings() {
  const notify = useToast()
  const [file, setFile] = usePageState('priceBenchmarking.file', null)
  const [result, setResult] = usePageState('priceBenchmarking.fileResult', null)
  const [, setSelected] = usePageState('priceBenchmarking.fileSelected', null)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')

  async function analyse(chosen) {
    setRunning(true)
    setError('')
    try {
      const data = await analysePriceFile(chosen)
      setSelected(null)
      setResult(data)
    } catch (err) {
      setError(err.message || 'Unable to read the file.')
    } finally {
      setRunning(false)
    }
  }

  async function withSample(action) {
    try {
      action(await getPriceSampleFile())
    } catch (err) {
      notify(err.message || 'Unable to load the sample file.', 'error')
    }
  }

  if (result) return <Results result={result} onChangeFile={() => setResult(null)} />

  return (
    <Card>
      <CardHeader
        title="Check your own purchases"
        tip="A CSV with item, quantity and unit_price. Optional: unit (each, box of 12, 500 ml), date, supplier, order_id. Files from Data Quality and the Column Mapper work as they are."
        actions={
          <Button variant="ghost" icon={Download} onClick={() => withSample((blob) => downloadBlob(blob, 'sample_purchases.csv'))}>
            Sample file
          </Button>
        }
      />
      <FileDrop file={file} onFile={setFile} disabled={running} hint="CSV with item, quantity and unit price" />
      {error && (
        <div style={{ marginTop: 14 }}>
          <Alert onClose={() => setError('')}>{error}</Alert>
        </div>
      )}
      <div className="form-actions">
        <Button
          variant="ghost"
          disabled={running}
          onClick={() => withSample((blob) => analyse(new File([blob], 'sample_purchases.csv', { type: 'text/csv' })))}
        >
          Try the sample
        </Button>
        <Button variant="primary" icon={Scale} onClick={() => analyse(file)} loading={running} disabled={!file}>
          {running ? 'Comparing…' : 'Find savings'}
        </Button>
      </div>
    </Card>
  )
}
