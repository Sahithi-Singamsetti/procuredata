// The two tables of Module 6, used for the retail data and for uploaded files.
import { ChevronRight } from 'lucide-react'

import { ProgressBar } from '../ui.jsx'
import { formatDate, formatMoney, formatNumber, formatPriceEach } from '../../lib/format.js'

const plural = (count, word) => `${formatNumber(count)} ${word}${count === 1 ? '' : 's'}`

/* One row per item and year, biggest possible saving first. */
export function OpportunitiesTable({ rows, currency, onSelect, fitOffset = '510px' }) {
  const max = Math.max(...rows.map((r) => r.savings), 0)

  return (
    <div className="table-wrap table-wrap-fit" style={{ '--fit-offset': fitOffset }}>
      <table className="table">
        <thead>
          <tr>
            <th style={{ width: 44 }}>#</th>
            <th style={{ minWidth: 280 }}>Item</th>
            <th title="The benchmark: the median price each for this item in this year">Normal price</th>
            <th title="Items bought above the normal price">Overpaid units</th>
            <th title="What those units cost">Paid</th>
            <th title="The same units at the normal price">Should cost</th>
            <th style={{ width: 170 }} title="Paid − should cost">
              Savings
            </th>
            <th style={{ width: 40 }} aria-label="Open" />
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={`${r.item_key}-${r.base_unit}-${r.year}`} className="row-link" onClick={() => onSelect(r)}>
              <td className="mono muted">{r.rank}</td>
              <td>
                <div className="cell-stack">
                  <button
                    type="button"
                    className="row-link-button"
                    onClick={(event) => {
                      event.stopPropagation()
                      onSelect(r)
                    }}
                  >
                    {r.item}
                  </button>
                  <small>{[r.year, plural(r.overpaid_purchases, 'overpaid purchase')].filter(Boolean).join(' · ')}</small>
                </div>
              </td>
              <td className="mono">{formatPriceEach(r.benchmark_each, currency)}</td>
              <td className="mono">
                {formatNumber(r.overpaid_units)}
                {r.base_unit !== 'each' && ` ${r.base_unit}`}
              </td>
              <td className="mono">{formatMoney(r.paid, currency)}</td>
              <td className="mono">{formatMoney(r.cost_at_benchmark, currency)}</td>
              <td>
                <div className="cell-stack">
                  <strong className="mono">{formatMoney(r.savings, currency)}</strong>
                  <ProgressBar value={max ? (r.savings / max) * 100 : 0} />
                </div>
              </td>
              <td className="muted">
                <ChevronRight size={16} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/* One row per overpaid purchase. Read left to right, the headers are the calculation. */
export function PurchasesTable({ rows, currency, showItem = true, fitOffset = '510px' }) {
  return (
    <div className="table-wrap table-wrap-fit" style={{ '--fit-offset': fitOffset }}>
      <table className="table">
        <thead>
          <tr>
            <th>{showItem ? 'Purchase' : 'Order'}</th>
            <th title="Price of one ordered unit, as on the invoice">Price paid</th>
            <th title="Items in one ordered unit">÷ Pack size</th>
            <th>= Price each</th>
            <th title="The benchmark: the median price each for this item in this year">− Normal price</th>
            <th>= Overpaid each</th>
            <th title="Quantity ordered × pack size">× Units</th>
            <th>= Savings</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, index) => {
            const who = r.supplier || (r.buyer && `Buyer ${r.buyer}`)
            const order = [r.purchase_ref, r.purchase_date && formatDate(r.purchase_date), who].filter(Boolean).join(' · ')
            return (
              <tr key={`${r.purchase_ref}-${r.item_key}-${index}`}>
                <td>
                  {showItem ? (
                    <div className="cell-stack">
                      <strong>{r.item}</strong>
                      <small>{order}</small>
                    </div>
                  ) : (
                    order
                  )}
                </td>
                <td className="mono">{formatMoney(r.order_price, currency)}</td>
                <td className="mono muted">{formatNumber(r.pack_size)}</td>
                <td className="mono">{formatPriceEach(r.price_each, currency)}</td>
                <td className="mono">{formatPriceEach(r.benchmark_each, currency)}</td>
                <td className="mono">{formatPriceEach(r.difference_each, currency)}</td>
                <td className="mono" title={`${formatNumber(r.order_quantity)} ordered × ${formatNumber(r.pack_size)}`}>
                  {formatNumber(r.units)}
                  {r.base_unit !== 'each' && ` ${r.base_unit}`}
                </td>
                <td className="mono">
                  <strong>{formatMoney(r.savings, currency)}</strong>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
