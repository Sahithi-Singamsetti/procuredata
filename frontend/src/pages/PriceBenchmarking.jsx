// Module 6: where could we spend less? NASA contracts with little competition, item prices
// compared on public retail data (NASA publishes no item prices), or an uploaded purchase file.
import { useSearchParams } from 'react-router-dom'

import FileSavings from '../components/prices/FileSavings.jsx'
import NasaReview from '../components/prices/NasaReview.jsx'
import RetailSavings from '../components/prices/RetailSavings.jsx'
import { PageHeader, Segmented } from '../components/ui.jsx'

const VIEWS = { nasa: NasaReview, prices: RetailSavings, file: FileSavings }

export default function PriceBenchmarking() {
  // In the address, so the sidebar can name the dataset and a view can be linked to.
  const [params, setParams] = useSearchParams()
  const view = params.get('view') in VIEWS ? params.get('view') : 'nasa'
  const View = VIEWS[view]

  return (
    <>
      <PageHeader
        title="Savings"
        actions={
          <Segmented
            label="Page view"
            value={view}
            onChange={(next) => setParams(next === 'nasa' ? {} : { view: next }, { replace: true })}
            options={[
              { value: 'nasa', label: 'NASA' },
              { value: 'prices', label: 'Price check' },
              { value: 'file', label: 'Check a file' },
            ]}
          />
        }
      />
      <View />
    </>
  )
}
