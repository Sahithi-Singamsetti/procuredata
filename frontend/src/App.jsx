import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'

import AppLayout from './components/layout/AppLayout.jsx'
import { Spinner } from './components/ui.jsx'

// Each page loads on demand so the first screen stays fast.
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'))
const SpendAnalytics = lazy(() => import('./pages/SpendAnalytics.jsx'))
const DataQuality = lazy(() => import('./pages/DataQuality.jsx'))
const ColumnMapper = lazy(() => import('./pages/ColumnMapper.jsx'))
const SupplierMatching = lazy(() => import('./pages/SupplierMatching.jsx'))
const ProductClassification = lazy(() => import('./pages/ProductClassification.jsx'))
const PartNumbers = lazy(() => import('./pages/PartNumbers.jsx'))
const PriceBenchmarking = lazy(() => import('./pages/PriceBenchmarking.jsx'))
const NotFound = lazy(() => import('./pages/NotFound.jsx'))

function page(Component) {
  return (
    <Suspense fallback={<Spinner label="Loading page…" />}>
      <Component />
    </Suspense>
  )
}

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={page(Dashboard)} />
        <Route path="spend-analytics" element={page(SpendAnalytics)} />
        <Route path="data-quality" element={page(DataQuality)} />
        <Route path="column-mapper" element={page(ColumnMapper)} />
        <Route path="supplier-matching" element={page(SupplierMatching)} />
        <Route path="product-classification" element={page(ProductClassification)} />
        <Route path="part-numbers" element={page(PartNumbers)} />
        <Route path="price-benchmarking" element={page(PriceBenchmarking)} />
        <Route path="*" element={page(NotFound)} />
      </Route>
    </Routes>
  )
}
