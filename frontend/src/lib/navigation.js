import {
  LayoutGrid,
  ChartColumnBig,
  ShieldCheck,
  Columns3,
  GitCompareArrows,
  Tags,
  Scale,
} from 'lucide-react'

export const NAV_ITEMS = [
  {
    name: 'Dashboard',
    path: '/',
    icon: LayoutGrid,
    description: 'Overview of spend and review work',
  },
  {
    name: 'Spend Analytics',
    path: '/spend-analytics',
    icon: ChartColumnBig,
    description: 'Spending trends, top suppliers and categories',
    keywords: 'spend money transactions suppliers categories export',
  },
  {
    name: 'Data Quality',
    path: '/data-quality',
    icon: ShieldCheck,
    description: 'Validate purchase files and score their quality',
    keywords: 'validate check errors issues report excel',
  },
  {
    name: 'Column Mapper',
    path: '/column-mapper',
    icon: Columns3,
    description: 'Map messy CSV headers to the standard schema',
    keywords: 'csv headers schema mapping upload',
  },
  {
    name: 'Supplier Matching',
    path: '/supplier-matching',
    icon: GitCompareArrows,
    description: 'Find duplicate supplier names for review',
    keywords: 'duplicates fuzzy collisions uei vendors',
  },
  {
    name: 'Product Classification',
    path: '/product-classification',
    icon: Tags,
    description: 'Put purchase descriptions into categories',
    keywords: 'categories classify model machine learning psc confidence',
  },
  {
    name: 'Price Comparison',
    path: '/price-benchmarking',
    icon: Scale,
    description: 'Find overpriced purchases and possible savings',
    keywords: 'price benchmark savings overpaid median units outliers',
  },
]
