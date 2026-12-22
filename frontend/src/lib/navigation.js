import {
  LayoutGrid,
  ChartColumnBig,
  ShieldCheck,
  Columns3,
  GitCompareArrows,
  Tags,
  Scale,
} from 'lucide-react'

// In the order of the work: each step uses the steps before it.
export const NAV_ITEMS = [
  {
    name: 'Dashboard',
    path: '/',
    icon: LayoutGrid,
    description: 'Overview of spend and review work',
  },
  {
    name: 'Data Quality',
    path: '/data-quality',
    icon: ShieldCheck,
    description: 'Validate purchase files and score their quality',
    keywords: 'validate check errors issues report excel',
    step: 'Check',
    question: 'Can we trust the data?',
    tone: 'mint',
  },
  {
    name: 'Column Mapper',
    path: '/column-mapper',
    icon: Columns3,
    description: 'Map messy CSV headers to the standard schema',
    keywords: 'csv headers schema mapping upload',
    step: 'Organise',
    question: 'Do the columns match our standard?',
    tone: 'sky',
  },
  {
    name: 'Supplier Matching',
    path: '/supplier-matching',
    icon: GitCompareArrows,
    description: 'Find duplicate supplier names for review',
    keywords: 'duplicates fuzzy collisions uei vendors',
    step: 'Clean up',
    question: 'Which names are the same supplier?',
    tone: 'lavender',
  },
  {
    name: 'Product Classification',
    path: '/product-classification',
    icon: Tags,
    description: 'Put purchase descriptions into categories',
    keywords: 'categories classify model machine learning psc confidence',
    step: 'Sort',
    question: 'What was bought?',
    tone: 'peach',
  },
  {
    name: 'Spend Analytics',
    path: '/spend-analytics',
    icon: ChartColumnBig,
    description: 'Spending trends, top suppliers and categories',
    keywords: 'spend money transactions suppliers categories export',
    step: 'Understand',
    question: 'Where did the money go?',
    tone: 'sky',
  },
  {
    name: 'Savings',
    path: '/price-benchmarking',
    icon: Scale,
    description: 'Find contracts and prices worth a better deal',
    keywords: 'price comparison benchmark nasa contracts competition offers savings overpaid median units outliers',
    step: 'Save',
    question: 'Where could we spend less?',
    tone: 'mint',
  },
]

// The six steps shown on the dashboard.
export const JOURNEY = NAV_ITEMS.filter((item) => item.step)
