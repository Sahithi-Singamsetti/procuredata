# CLAUDE.md

Context for Claude Code working in this repo. Keep it short and current.

## What this is

**ProcureData** (repo folder `ProcureIQ`) is a procurement analytics platform. It turns raw procurement data into clean, structured insights. Owner: Sahithi Singamsetti. Platform: Windows, PowerShell.

| # | Module | Folder | Status |
|---|---|---|---|
| 1 | Spend Analytics (NASA FY2025, USAspending, PostgreSQL) | `modules/01_spend_analytics` | Done |
| 2 | Data Quality Checker (Faker data, planted errors, 0–100 score, Excel report) | `modules/02_data_quality` | Done |
| 3 | Smart Column Mapper (rule-based header → standard schema, human review) | `modules/03_column_mapper` | Done |
| 4 | Supplier Name Matching (normalize, fuzzy match, 200-pair answer key, precision/recall, master names, human review) | `modules/04_supplier_matching` | Done |
| 5 | Product Classification (USAspending descriptions → 17 categories from PSC codes, keyword baseline vs TF-IDF + logistic regression, High/Medium/Low confidence) | `modules/05_product_classification` | Done (bonus embeddings comparison included) |
| 6 | Price Comparison and Savings (NASA contracts with little competition, using Modules 4 and 5; price check on UCI Online Retail II: equal units, outliers, median benchmark, savings map, price story, what-if slider, check any purchase CSV) | `modules/06_price_benchmarking` | Done |
| 7 | Part Number Extraction (300 made-up descriptions with an answer key; brand list + regex vs a trained spaCy model on accuracy, speed and cost; failure causes; highlighter page) | `modules/07_part_number_extraction` | Done |

## Layout

```
backend/app/            FastAPI app (main.py, routers/, schemas/, services/)
frontend/               React 19 + Vite 8 app (the active UI)
modules/0X_*/           Core logic per module: src/, tests/, data/, reports/, README.md
shared/                 Shared code: database/connection.py, validation, visualization
app.py + pages/         Legacy Streamlit UI (kept working, not actively developed)
tests/                  Repo-level unit/integration tests
data/                   raw / interim / processed / reference / sample (gitkept)
docs/                   architecture, data dictionary, weekly reports
```

## Run

Two terminals, both from the repo root with `.venv` activated:

```powershell
python -m uvicorn backend.app.main:app --reload   # API on :8000, docs at /docs
```
```powershell
cd frontend; npm run dev                           # UI on :5173
```

- Legacy UI: `streamlit run app.py`
- Python tests: `python -m pytest` from the root runs all 366 tests. `pytest.ini` limits discovery to `modules/` and `tests/` and skips `notebooks/` (exploratory scripts, some named `test_*.py`). Keep test file names unique across modules, because duplicates break collection.
- Frontend: `npm run build` / `npm run lint` (oxlint) in `frontend/`
- Module 1 needs PostgreSQL configured through `.env` (copy `.env.example`: DB_HOST/PORT/NAME/USER/PASSWORD, DB `procureiq`). **Never commit `.env`.**

## Backend conventions

- One router per module in `backend/app/routers/`, prefixed with `/api/<module-name>` (for example `/api/spend-analytics`, `/api/column-mapper`, `/api/data-quality`, `/api/supplier-matching`, `/api/product-classification`, `/api/price-benchmarking`, `/api/part-number-extraction`). Register each new router in `main.py`.
- Module folders start with digits, so routers load module code through `sys.path.insert(...)` or `importlib.import_module(...)` relative to `PROJECT_ROOT = Path(__file__).resolve().parents[3]`. Follow the same pattern for new modules.
- Put DB access through `shared/database/connection.get_connection`.
- Supplier review decisions are saved to `modules/04_supplier_matching/data/reviews/review_decisions.csv` (git-ignored user data, separate from the generated reports).
- Module 4's answer key `reports/supplier_evaluation_200_pairs.csv` holds hand-made labels: never regenerate it (the sample script refuses without `--force`). Match thresholds live only in `src/matching.py` (`REVIEW_THRESHOLD`, `MATCH_THRESHOLD`). After changing matching logic, re-run `notebooks/supplier_analysis.py` and `evaluate_matching.py` and check precision stays ≥ 95% and recall ≥ 85%.
- Module 3: `src/new_test_files.py` was written after the rules were locked and scored once. Never tune on it; use `practice_headers.py`, then write new files. After changing a rule, re-run `evaluate_rule_based_mapper.py` (≥ 90% mapped correctly, nothing wrong) and `evaluate_new_files.py`.
- Module 5's labels come from each contract's official PSC code (`src/product_categories.py`). Confidence cut-offs live only in `src/classifier.py` (`HIGH_CONFIDENCE`, `MEDIUM_CONFIDENCE`) and are chosen on training data. After changing the model or categories, re-run `classify_products.py` (it also saves the model the API loads from `models/product_classifier.joblib`, git-ignored) and check that the model still clearly beats the keyword baseline and that High-confidence answers stay ≥ 90% right. Never tune anything on the test set.
- Module 6 uses UCI Online Retail II, because the NASA data has no quantities or unit prices. The rules (`MIN_PURCHASES`, `OUTLIER_FACTOR`, `BENCHMARK_QUANTILE`) live only in `src/savings.py`. Uploaded files run through the same `calculate_savings`. After changing a rule, re-run `find_savings.py`: the integration tests check that every row can be recalculated by hand and that no row compares different units.
- Module 6's NASA view (`src/competition.py`, `find_contracts_to_review.py`) labels how each contract was bought. Call the result "worth reviewing", never "savings": the data has no unit prices. Re-run it after changing Module 4's master names or Module 5's categories.
- Module 7's 300 test descriptions (`src/exam_sentences.py`) were written after both methods were locked, and scored once. Never change `regex_method.py`, `model_method.py`, `brand_names.py` or `practice_sentences.py` because of a mistake seen in the 300. To improve a method, tune on the practice set and then write a new test set. `compare_methods.py` retrains (about 1 minute) and saves the model to `models/part_number_model/` (git-ignored); the API still answers with Method A without it. `data/input/nasa_answer_key.csv` and `nasa_second_sample.csv` hold hand-written answers for 2 × 200 real NASA descriptions: never regenerate them. The app uses the longer `data/input/brand_list.csv` (`build_brand_list.py`, from Module 4's master names); both samples have now been read, so judge the next change on a new sample. After retraining or changing the list, re-run `check_real_data.py`.
- Pydantic schemas go in `backend/app/schemas/`.
- CORS only allows `localhost:5173` / `127.0.0.1:5173`.

## Frontend conventions

- **Design:** light grey canvas, white rounded cards, lime accent (`--accent`), pastel KPI tiles (lavender / sky / mint / peach), a teal highlight card, and Plus Jakarta Sans. Light and dark themes are both supported.
- **No clutter:** don't add filler text under titles. `CardHeader`'s `subtitle` is only for live information (counts, an active filter). Explanations go in `tip` (`CardHeader`, `StatTile`), which shows on hover.
- **One stylesheet:** `src/styles/app.css` holds every token (CSS variables on `:root` and `[data-theme='dark']`) and every component class. Use the tokens (`var(--text)`, `var(--surface)`, …) and never hard-code colours. Pages have no per-page CSS files.
- **Shared components** (`src/components/ui.jsx`): `PageHeader`, `Card`/`CardHeader`, `StatTile`, `Button`/`IconButton`/`RefreshButton`, `Badge`, `Alert`, `EmptyState`, `Skeleton`, `ProgressBar`, `Field`, `Segmented`, `FileDrop`, `Pagination`, `ChartTooltip`. Use these before building anything new. Combine class names with `cx()` from `src/lib/cx.js`.
- **Shell:** `src/components/layout/AppLayout.jsx` (sidebar, top bar, Alerts popup, profile menu with the API status dot, back-to-top) and `CommandPalette.jsx` (Ctrl+K). Nav items are in `src/lib/navigation.js`, in the order of the project brief (Module 1 to 7): keep that order. The dashboard's `Journey.jsx` has its own order, `STEP_ORDER`.
- **Pages:** `src/pages/*.jsx`. They are lazy-loaded routes in `App.jsx`: `/`, `/spend-analytics`, `/data-quality`, `/column-mapper`, `/supplier-matching`, `/product-classification`, `/part-numbers`, `/price-benchmarking`, plus a 404.
- **Helpers:** `src/lib/format.js` (currency, number and date formatting), `download.js` (`downloadBlob`), `theme.js` (`useTheme`, `useChartTheme` for recharts colours), `toast.js` (`useToast()`; `notify(msg, type, { action: { label, onClick } })` adds a button such as Undo), `popover.js` (`usePopover()`: closes on outside click, Esc or focus leaving), `profile.js` (`useProfile()`: name and role saved in localStorage, no login yet), `greeting.js` (dashboard greeting), `categoryNames.js` (short names for PSC codes), `supplierName.js` (`formatSupplierName`: "THE BOEING COMPANY" → "The Boeing Company", for display only; filters, API calls and exports keep the original name), `pageState.js` (`usePageState(key, initial)`: state that survives switching pages, used for uploads, results and filters). Providers live in `src/components/ThemeProvider.jsx` and `toast.jsx`.
- **Lint is clean (0 warnings).** Component files export only components, so hooks and contexts go in `src/lib/`. Don't call `setState` synchronously inside `useEffect`: fetch in the effect and set state in `.then()`, or set state in the event handler.
- **API:** every call goes through `src/services/api.js`. The base URL comes from `VITE_API_URL` (default `http://127.0.0.1:8000`). Add new endpoints there.
- Icons: `lucide-react`. Charts: `recharts`. Every page must handle loading (skeletons), error (`Alert` with retry), empty (`EmptyState`), and mobile widths.

## Working rules

- The default branch is `master`. Do feature work on a branch.
- Keep each module self-contained: logic in `modules/0X_*/src`, a thin API wrapper in the router, and display in the React page.
- When a module's status changes, update the module table in `README.md` and in this file.
- Don't commit generated data, `.env`, `node_modules` or `__pycache__`.
- Backup files (`frontend/*.before-boardui.*`) are temporary. Don't build on them.
- READMEs: when you change a module or the UI, update that module's README, the main `README.md` and `frontend/README.md` if they're affected (test counts, pages, endpoints, status).
