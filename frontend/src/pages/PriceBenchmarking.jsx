// Module 6: Price Comparison and Savings. Shows items bought at very different prices
// and what could be saved, on public retail data or on an uploaded purchase file.
import FileSavings from '../components/prices/FileSavings.jsx'
import RetailSavings from '../components/prices/RetailSavings.jsx'
import { PageHeader, Segmented } from '../components/ui.jsx'
import { usePageState } from '../lib/pageState.js'

export default function PriceBenchmarking() {
  const [view, setView] = usePageState('priceBenchmarking.view', 'savings')

  return (
    <>
      <PageHeader
        title="Price Comparison"
        actions={
          <Segmented
            label="Page view"
            value={view}
            onChange={setView}
            options={[
              { value: 'savings', label: 'Savings' },
              { value: 'file', label: 'Check a file' },
            ]}
          />
        }
      />
      {view === 'file' ? <FileSavings /> : <RetailSavings />}
    </>
  )
}
