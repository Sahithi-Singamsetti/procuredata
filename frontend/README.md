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
| Column Mapper | `/column-mapper` | `/api/column-mapper/*` |
| Supplier Matching | `/supplier-matching` | `/api/supplier-matching/*` |

Any other URL shows a 404 page. Pages are lazy-loaded, so each one downloads only when it's first opened.

## Features

- Light and dark themes (the choice is remembered; it follows the system theme by default)
- Mobile-friendly layout, where the sidebar becomes a slide-out menu
- **Ctrl+K** search to jump to any page or switch the theme
- Live API status in the sidebar, and notifications for pending supplier reviews or an unreachable backend
- Loading skeletons, empty states, error messages with *Try again*, and toast confirmations

## Code structure

```
src/
├── main.jsx                  Entry point: router, theme and toast providers
├── App.jsx                   Routes (lazy-loaded pages)
├── pages/                    One file per page
├── components/
│   ├── layout/
│   │   ├── AppLayout.jsx     Sidebar, top bar, notifications, API status
│   │   └── CommandPalette.jsx  Ctrl+K search
│   ├── ui.jsx                Shared building blocks (see below)
│   └── toast.jsx             useToast() notifications
├── lib/
│   ├── format.js             Currency, number and date formatting
│   ├── download.js           downloadBlob() for CSV/Excel downloads
│   ├── navigation.js         Sidebar and search items
│   └── theme.jsx             useTheme(), useChartTheme() (chart colours)
├── services/api.js           Every backend call goes through here
└── styles/app.css            The whole design system
```

### Shared components (`components/ui.jsx`)

`PageHeader`, `Card` + `CardHeader`, `StatTile`, `Button`, `IconButton`, `RefreshButton`, `Badge`, `Alert`, `EmptyState`, `Skeleton`, `Spinner`, `ProgressBar`, `Field`, `Segmented`, `FileDrop`, `Pagination`, `ChartTooltip`, and `cx()` for combining class names.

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

## Not used

`src/components/base/`, `src/components/foundations/`, `src/components/dashboard/`, `src/utils/`, `src/redesign.css` and `AGENTS.md` are left over from an earlier BoardUI/Tailwind attempt. The current UI doesn't use them, and they can be deleted.
