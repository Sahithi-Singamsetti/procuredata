# ProcureData — Web App

The React frontend for ProcureData. It talks to the FastAPI backend in `../backend` and gives one place to work with every module.

## Run it

The backend must be running first (from the project root, with `.venv` activated):

```powershell
python -m uvicorn backend.app.main:app --reload
```

Then, in a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:5173.

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server with hot reload |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Lint with oxlint |

**API address:** defaults to `http://127.0.0.1:8000`. To point at another backend, create `frontend/.env.local` with:

```
VITE_API_URL=http://your-host:8000
```

The backend only allows requests from `localhost:5173` (CORS), so run the dev server on that port.

## Pages

| Page | URL | Backend |
|---|---|---|
| Dashboard | `/` | Spend, supplier-matching and data-quality endpoints |
| Spend Analytics | `/spend-analytics` | `/api/spend-analytics/*` (needs PostgreSQL) |
| Data Quality | `/data-quality` | `/api/data-quality/*` |
| Column Mapper | `/column-mapper` | `/api/column-mapper/*`: `POST /map`, `POST /review`, `POST /export`, `GET /sample-file`, `GET /results` |
| Supplier Matching | `/supplier-matching` | `/api/supplier-matching/*`, including `GET /decisions`, `POST /review`, `GET /evaluation` and `GET /master-names` |
| Product Classification | `/product-classification` | `/api/product-classification/*`: `GET /summary`, `GET /mistakes`, `POST /classify`, `POST /classify-file`, `GET /comparison` |
| Part Numbers | `/part-numbers` | `/api/part-number-extraction/*`: `GET /summary`, `GET /predictions`, `GET /real-data`, `POST /extract` |
| Savings | `/price-benchmarking` (`?view=prices`, `?view=file`) | `/api/price-benchmarking/*`: `GET /nasa-summary`, `GET /nasa-contracts`, `GET /nasa-contracts/download`, `GET /summary`, `GET /savings`, `GET /savings/download`, `GET /outliers`, `GET /sample-file`, `POST /analyse-file` |

Any other URL shows a 404 page. Pages are lazy-loaded, so each one downloads only when it's first opened.

## Features

- Light and dark themes (the choice is remembered; it follows the system theme by default)
- Mobile-friendly layout, where the sidebar becomes a slide-out menu
- Collapsible sidebar: the button at the bottom of the sidebar or **Ctrl+B** switches to an icons-only rail with tooltips (the choice is remembered)
- **Ctrl+K** search to jump to any page, switch the theme or collapse the sidebar
- A personal dashboard greeting that changes with the time of day, and an admin profile menu (edit your name, switch theme, shortcuts, API docs)
- A live API status dot on the profile avatar, and **Alerts** for pending supplier reviews or an unreachable backend. Popups close when you click outside or press Esc
- A back-to-top button on long pages
- Spend Analytics charts: a spending trend you can switch between monthly (with average and peak), running total and fiscal quarters; a supplier concentration gauge; a ranked Top 10 suppliers leaderboard; Top 10 PSC category columns; and a category share donut
- Every Spend Analytics chart is clickable: a supplier, a category column, slice or legend row, a month or a quarter narrows the whole page (click again to remove the filter)
- The transactions table has its own Download button, which saves the rows it shows (search included) as CSV
- Supplier Matching: mark pairs as the same company or different (each with an **Undo** button in the confirmation), then find every decision under **My decisions**, newest first, to change or undo it
- Supplier Matching **Results**: precision and recall against the targets, a precision vs recall chart for every cut-off, the mistakes with their reasons, and a searchable master-name table
- Product Classification: type descriptions (with one-click examples) or upload a CSV, and see each one's category, a High / Medium / Low confidence badge, the runner-up category and the words behind the answer; filter by confidence and download the results as CSV. Its **Results** view shows model vs keyword-rule accuracy, accuracy by category, how the confidence cut-offs were chosen, the mix-ups with example mistakes, and a **Compare models** table (keyword rules vs TF-IDF vs embeddings: accuracy, speed, size, cost)
- Part Numbers: type descriptions and see the brand and part number highlighted, switching between the two methods. Its **Results** view compares them (accuracy, speed, cost), with accuracy by situation, the causes of every failure and all 300 test descriptions
- Dashboard: the seven steps from raw data to savings (`Journey.jsx`). The sidebar follows the project brief instead: Module 1 to Module 7
- Savings: opens on **NASA** contracts worth reviewing (bars by category or supplier that open their contracts). **Price check** shows the top 20 savings as a map or a table; click one for its **price story** (every purchase as a dot over time, with price drops and rises recognised) and its calculation. Also a **What if** slider for aiming at better prices, every overpaid purchase as a calculation you read from left to right, the benchmark options and the cleaning steps. **Check a file** runs the same analysis on an uploaded CSV
- Spend Analytics filters sit behind one **Filters** button, with the active filters shown as removable chips
- Uploads, results and filters are kept when you switch pages; each page fades in, and long tables keep their header row visible
- Little scrolling: Spend Analytics (Overview · Suppliers · Categories · Transactions), Supplier Matching Results (Cut-off · Mistakes · Master names), Product Classification Results (By category · Confidence · Mistakes · Compare models), Part Numbers Results (Compare · By situation · When they fail · All descriptions · Real NASA data), Savings (NASA: Where to look · Contracts · How it was bought; Price check: Top 20 · What if · All purchases · Benchmark · Data used), Data Quality (Summary · Issue details) and Column Mapper (Mapping · Data preview) show one section at a time. After a run, the dataset picker shrinks to one line and the mapper's upload card hides. Long tables scroll inside their card, sized to the window
- Loading skeletons, empty states, error messages with *Try again*, and toast confirmations

## Code structure

```
src/
├── main.jsx                  Entry point: router, theme and toast providers
├── App.jsx                   Routes (lazy-loaded pages)
├── pages/                    One file per page
├── components/
│   ├── layout/
│   │   ├── AppLayout.jsx     Sidebar, top bar, Alerts, profile menu, back-to-top
│   │   └── CommandPalette.jsx  Ctrl+K search
│   ├── charts/
│   │   └── SpendCharts.jsx   Spend Analytics charts: trend, concentration gauge, supplier leaderboard, PSC columns, category donut
│   ├── supplier/
│   │   └── MatchingResults.jsx  Supplier Matching Results view: scores, cut-off chart, mistakes, master names
│   ├── products/
│   │   ├── ClassificationResults.jsx  Product Classification Results view: scores, confidence chart, mix-ups
│   │   └── ModelComparison.jsx  Compare models tab: TF-IDF vs embeddings (accuracy, speed, cost)
│   ├── parts/
│   │   ├── HighlightedText.jsx  A description with its brand and part number marked
│   │   ├── ExtractionResults.jsx  Part Numbers Results view: the two methods compared
│   │   ├── RealData.jsx      The check on 200 real NASA descriptions: longer list, first list, model
│   │   └── RowsCard.jsx      Descriptions with each method's answer
│   ├── prices/
│   │   ├── RetailSavings.jsx  Savings view: top 20, all purchases, benchmark, data used
│   │   ├── FileSavings.jsx   Check a file view: upload a CSV and see its savings
│   │   ├── NasaReview.jsx    NASA contracts worth reviewing
│   │   ├── SavingsMap.jsx    Top savings as blocks (treemap)
│   │   ├── PriceStory.jsx    One item's purchases over time
│   │   ├── WhatIf.jsx        Slider: savings for better target prices
│   │   └── SavingsTables.jsx  The two savings tables both views share
│   ├── ui.jsx                Shared building blocks (see below)
│   ├── ThemeProvider.jsx     Light/dark theme provider
│   └── toast.jsx             Toast notification provider
├── lib/
│   ├── cx.js                 cx() for combining class names
│   ├── format.js             Currency, number, date and relative-time formatting
│   ├── greeting.js           Time-aware dashboard greeting
│   ├── categoryNames.js      Short names for product & service codes
│   ├── confidenceLevels.js   Badge colours for High / Medium / Low confidence
│   ├── download.js           downloadBlob() for CSV/Excel downloads
│   ├── navigation.js         Sidebar and search items
│   ├── partMethods.js        Names of the two part number methods
│   ├── pageState.js          usePageState(): state kept while you switch pages
│   ├── popover.js            usePopover(): popups that close on outside click or Esc
│   ├── profile.js            useProfile(): the admin's name and role (saved in the browser)
│   ├── theme.js              useTheme(), useChartTheme() (chart colours)
│   └── toast.js              useToast() notifications, optionally with an action button
├── services/api.js           Every backend call goes through here
└── styles/app.css            The whole design system
```

### Shared components (`components/ui.jsx`)

`PageHeader`, `Card` + `CardHeader`, `StatTile`, `Button`, `IconButton`, `RefreshButton`, `Badge`, `Alert`, `EmptyState`, `Skeleton`, `Spinner`, `ProgressBar`, `Field`, `Segmented`, `FileDrop`, `Pagination` and `ChartTooltip`. Combine class names with `cx()` from `lib/cx.js`.

### Design system (`styles/app.css`)

- Colours, radii and shadows are CSS variables on `:root`, redefined under `[data-theme='dark']`. Use the variables (`var(--text)`, `var(--surface)`, `var(--accent)`, …) instead of hard-coded colours, so dark mode keeps working.
- Look: light grey canvas, white rounded cards, a lime accent, pastel KPI tiles (`tone-lavender`, `tone-sky`, `tone-mint`, `tone-peach`) and the Plus Jakarta Sans font.
- Charts get their colours from `useChartTheme()`, because chart SVGs can't read CSS variables reliably.

## Adding a page

1. Create `src/pages/MyPage.jsx`, built from the components in `ui.jsx`.
2. Add a lazy route in `src/App.jsx`.
3. Add an entry to `src/lib/navigation.js`. It then appears in the sidebar and in Ctrl+K search.
4. Add any new API calls to `src/services/api.js`.
5. Handle loading, error, empty and mobile states, like the existing pages do.

## Code rules

- `npm run lint` reports no warnings. Keep it that way.
- Component files (`.jsx`) export only components. Put hooks, contexts and helpers in `src/lib/`, so fast refresh keeps working.
- Don't call `setState` synchronously inside `useEffect`. Start the request in the effect and set state in `.then()`, or set state in the event handler that caused the change.
- Use `usePageState(key, initial)` for anything the user would expect to still be there after visiting another page (uploads, results, filters). It lasts until the browser tab is refreshed.
