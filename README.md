
# ProcureData

ProcureData is a procurement analytics platform designed to transform raw procurement data into reliable, structured, and actionable insights.

The platform combines data processing, spend analytics, data quality validation, and automated column mapping to support better procurement analysis and data-driven decision-making.

ProcureData currently includes seven implemented modules. All seven are available in the unified React + FastAPI web application; the original Streamlit application covers Modules 1–3.

## Project Modules

| Module | Description | Status |
|---|---|---|
| 1 | Spend Analytics | Implemented |
| 2 | Data Quality Checker | Implemented |
| 3 | Smart Column Mapper | Implemented |
| 4 | Supplier Name Matching | Implemented |
| 5 | Product Classification | Implemented |
| 6 | Price Comparison and Savings (NASA contracts to review + price check) | Implemented |
| 7 | Part Number Extraction | Implemented |

## Implemented Modules

### Module 1: Spend Analytics

Analyzes procurement transaction data to identify spending patterns and generate actionable insights.

**Key features:**
- Procurement spend analysis
- Monthly spend trends
- Top supplier analysis
- Product and service category breakdown
- Interactive date, supplier, and category filters
- Transaction-level details
- Filtered CSV export

The module uses PostgreSQL to store and retrieve procurement transaction data.

**Dataset:** NASA FY2025 contract transaction data obtained from USAspending.gov.

**Documentation:** `modules/01_spend_analytics/README.md`

### Module 2: Data Quality Checker

A Python-based validation tool that identifies common data quality issues in procurement purchase records.

**Key features:**
- Synthetic purchase-data generation using Faker
- Controlled error injection across five test datasets
- Blank-value detection
- Zero and negative price detection
- Non-numeric value detection
- Incorrect total validation with a one-cent tolerance
- Duplicate record detection
- Invalid and future date detection
- Data quality scoring on a scale of 0–100
- Automated Excel report generation

**Validation results:**
- 1,000 clean synthetic purchase records
- Five corrupted datasets
- 19 deliberately introduced data quality issues
- All 19 planted issues detected correctly
- Zero false alarms on the clean dataset

**Documentation:** `modules/02_data_quality/README.md`

### Module 3: Smart Column Mapper

An automated column-mapping tool that identifies and maps inconsistent procurement CSV headers to a standardized procurement schema.

**Standardized fields:**
- Description
- Quantity
- Unit price
- Total spend
- Supplier
- Manufacturer
- Part number
- Date

**Key features:**
- Header normalization and alias matching
- Rule-based matching using phrases and contextual keywords
- Confidence scoring
- Contextual validation to reduce incorrect mappings
- One-to-one field assignment
- Human review for ambiguous headers
- Manual mapping through the application interface
- CSV export of finalized mappings

**Evaluation results:**

The original matching approach was compared with the improved rule-based approach using the same generated evaluation dataset.

| Metric | Original Method | Rule-Based Method |
|---|---:|---:|
| Total headers evaluated | 160 | 160 |
| Automatically mapped | 107 | 142 |
| Correct automatic mappings | 106 | 142 |
| Incorrect automatic mappings | 1 | 0 |
| Sent for human review | 53 | 18 |
| Automatic mapping accuracy | 99.07% | 100.00% |
| Mapping coverage | 66.88% | 88.75% |

The improved approach achieved 100% accuracy among automatically accepted mappings, while increasing mapping coverage to 88.75%. Ambiguous headers are retained for human review rather than being assigned potentially incorrect fields.

The mapper was also validated using a sample of NASA procurement transaction data.

**Documentation:** `modules/03_column_mapper/README.md`

### Module 4: Supplier Name Matching

Groups different spellings of the same company into one supplier. It favours precision: a wrong merge is worse than a missed match, so nothing is merged without a traceable reason.

**Key features:**
- Supplier extraction from the Module 1 NASA FY2025 dataset (2,910 supplier name + UEI records)
- Name cleaning and legal-suffix extraction (INC, LLC, CORP, …)
- Detection of exact name collisions (same name, different UEI)
- Fuzzy matching with RapidFuzz, distinctive-word and IDF-weighted pre-filters, and score caps to limit false matches
- Match categories: Near-Exact, Strong Fuzzy (≥ 90) and Moderate Fuzzy (80–89)
- A hand-labelled answer key of 200 pairs (90 same, 110 different), labelled using parent-company and address evidence
- Precision and recall at every cut-off from 50 to 100, every mistake explained, and a master-name table (original name → one master name)
- A review workspace in the React app (mark pairs **Same** or **Different**, undo, *My decisions*) and a **Results** view with the scores, a cut-off trade-off chart, the mistakes and the master names

**Evaluation results (200 labelled pairs):**

| Metric | Cut-off 80 (before) | Cut-off 90 (chosen) | Target |
|---|---:|---:|---:|
| Precision | 88.1% | **100%** | ≥ 95% |
| Recall | 98.9% | **95.6%** | ≥ 85% |
| Wrong merges | 12 | **0** | |
| Missed matches | 1 | 4 | |

**Master names:** 2,910 supplier records → 2,802 companies (61 companies have more than one record).

**Documentation:** `modules/04_supplier_matching/README.md`

### Module 5: Product Classification

Puts each purchase description into one of 17 categories, with a High / Medium / Low confidence level, and judges the model honestly on descriptions it never saw.

**Key features:**
- A labelled set built from NASA's own product codes: 8,524 unique contract descriptions, each with the category of its official Product and Service Code (PSC)
- An 80% / 20% training / test split; settings and confidence cut-offs are chosen on the training data only
- A keyword-rule baseline and a TF-IDF + logistic regression model (scikit-learn)
- Confidence levels from the model's probability: High ≥ 80%, Medium 55–80%, Low < 55%
- Accuracy by category, the most common mix-ups and 10 explained example mistakes
- A Product Classification page: classify typed descriptions or a CSV (with confidence and the words behind each answer, downloadable), plus a **Results** view of the scores
- Bonus: a comparison with local sentence embeddings (`fastembed`, `bge-small-en-v1.5`). Combining them with TF-IDF reaches 71.0% but is over 100× slower, so the app keeps TF-IDF

**Results (1,705 test descriptions):**

| | Accuracy |
|---|---:|
| Keyword rules (baseline) | 43.7% |
| TF-IDF + logistic regression | **68.1%** |
| Model, High-confidence answers (34% of answers) | **92.8%** |
| Model, Low-confidence answers (40% of answers) | 44.0% |
| Bonus: TF-IDF + embeddings combined | 71.0% |

**Documentation:** `modules/05_product_classification/README.md`

### Module 6: Price Comparison and Savings

Answers "Where could we spend less?" in two ways: NASA contracts where suppliers did not really compete, and items bought above their normal price.

**NASA contracts worth reviewing:** $3.55 billion (22% of $15.84 billion) went to contracts that were not competed ($2.54 billion) or got only one offer ($1.01 billion). It uses the same NASA file as Module 1, the clean supplier names from Module 4 and the categories from Module 5. Contracts with a special reason, such as a law or a sponsored research centre, are set apart. The list shows where to look, not proven savings.

**Price check:** finds items bought at very different prices and estimates how much could be saved, with every calculation step visible.

**Key features:**
- Uses UCI Online Retail II (1,067,371 invoice lines), because NASA publishes contract totals but no unit prices
- Units made equal first: a box of 12 at $24 is $2.00 each, and different units are never compared
- Unusual prices (over 10× above or below the usual price) set aside
- Benchmark: the median price for the same item in the same year, compared with three other rules
- Savings = (price paid − benchmark) × quantity, only when the price is above the benchmark; calculated in readable DuckDB SQL steps
- A Savings page: the NASA review list, the top 20 savings, every overpaid purchase with its calculation, and a **Check a file** view that runs the same steps on any purchase CSV

**Price check results:** £106,704 of possible savings (0.65% of £16.4 million) on 17,244 of 767,922 purchases compared. £46,655 of it comes from items whose price changed during the year, which the page marks.

**Documentation:** `modules/06_price_benchmarking/README.md`

### Module 7: Part Number Extraction

Finds the brand and the part number in a free-text description ("**Bosch** 20V drill **BX771C2** with case"), and compares two ways of doing it on the same 300 descriptions.

**Key features:**
- 300 made-up descriptions with an answer key, 30 for each of 10 situations, using real brand names from NASA's contracts and Open Food Facts
- Method A: a brand list plus regex patterns. Method B: a spaCy model trained on 2,700 separate practice sentences
- Both methods were locked before the test descriptions were written, then scored once
- A Part Numbers page: highlights the brand and part number in any text, and a **Results** view with the comparison, accuracy by situation and every failure with its cause

| | Brand list + patterns | Trained model |
|---|---:|---:|
| Brand and part number both right | **78.7%** | 49.7% |
| Brands neither had seen (30 rows) | 0 right | **14 right** |
| Time per description | about 0.04 ms | about 0.8 ms |
| Cost to run | Free | Free |
| Both right on 200 real NASA descriptions, with a longer brand list (all blank would score 55.5%) | **73.5%** | 33.0% |

The brand list grew from 60 to 407 names using Module 4's clean supplier names. On the same 200 real descriptions, the first list gets 67.0%.

**Recommendation:** use the brand list with patterns, keep the list up to date, and send descriptions with no brand found to a person.

**Documentation:** `modules/07_part_number_extraction/README.md`

## Application Interfaces

ProcureData currently provides two application interfaces.

### 1. React + FastAPI Application

The newer unified web application provides a centralized dashboard for accessing the seven implemented modules.

**Pages:**

| Page | URL | What it does |
|---|---|---|
| Dashboard | `/` | Spend KPIs, monthly spend chart, top suppliers, category mix, supplier review queue, and the seven steps from raw data to savings (Check → Organise → Clean up → Sort → Identify → Understand → Save), each linking to its page |
| Spend Analytics | `/spend-analytics` | Four tabs (Overview, Suppliers, Categories, Transactions), so each section fits on one screen. Date, supplier and category filters; spending trend (monthly, running total or quarters); supplier concentration gauge; Top 10 suppliers and Top 10 PSC categories; category share donut; searchable transactions table with CSV download |
| Data Quality | `/data-quality` | Pick a sample dataset or drop in a CSV (the picker shrinks to one line after a run); quality score, then Summary and Issue details tabs; Excel report |
| Column Mapper | `/column-mapper` | Upload a CSV, automatic mapping, assign unclear columns in the table, export the mapping; Mapping and Data preview share one card |
| Supplier Matching | `/supplier-matching` | **Review:** confirm or reject each fuzzy candidate and name collision; *My decisions* lists every decision, newest first, to change or undo it. **Results:** precision and recall against the targets, then tabs for a cut-off trade-off chart, every mistake with its reason, and the searchable master-name table |
| Product Classification | `/product-classification` | **Classify:** type descriptions (or try an example) or upload a CSV; each gets a category, a High / Medium / Low confidence badge, the runner-up and the words behind the answer; filter by confidence and download the results. **Results:** model vs keyword-rule accuracy, then tabs for accuracy by category, how the confidence levels were chosen, the mix-ups with 10 example mistakes, and a bonus comparison of TF-IDF with sentence embeddings (accuracy, speed, cost) |
| Part Numbers | `/part-numbers` | **Try it:** type descriptions and see the brand and part number highlighted, by either method. **Results:** the two methods compared on accuracy, speed and cost with a recommendation, accuracy by situation, when each one fails, all 300 test descriptions, and a check on 200 real NASA descriptions |
| Savings | `/price-benchmarking` | **NASA:** contracts worth reviewing by category or supplier, a searchable and downloadable list with NASA's reason and a link to the source, and how all the money was bought. **Price check:** possible savings, then tabs for the top 20 items as a savings map (click one for its price story, every purchase as a dot over time, and its calculation), a **What if** slider for aiming at better prices, a searchable and downloadable table of every overpaid purchase, the benchmark options, and the data cleaning steps. **Check a file:** upload any purchase CSV (or try the sample) to get the same analysis |

**Interface features:** light and dark themes, a mobile-friendly layout, a collapsible sidebar (Ctrl+B), Ctrl+K search to jump between pages, a personal greeting and admin profile menu (with a live API status dot on the avatar), clickable Spend Analytics charts that filter the page, compact filter chips, tabbed sections and tables that scroll inside their card (so pages need little scrolling), results and filters that are kept when you switch pages, alerts for pending reviews, Undo on review decisions, a back-to-top button, and loading, empty and error states with retry.

**Frontend:**
- React 19 and Vite
- JavaScript
- React Router (lazy-loaded pages)
- Recharts for charts
- Lucide React icons
- One CSS design system (`frontend/src/styles/app.css`) with light and dark tokens

**Backend:**
- FastAPI
- Python
- PostgreSQL integration

The React frontend communicates with the FastAPI backend through REST API endpoints. The API address defaults to `http://127.0.0.1:8000` and can be changed with the `VITE_API_URL` environment variable. More detail is in `frontend/README.md`.

### 2. Original Streamlit Application

The original Streamlit application is preserved in the repository.

It provides the earlier interfaces for the three implemented modules and their associated workflows.

## Technology Stack

| Category | Technologies |
|---|---|
| Programming | Python 3.11, JavaScript, SQL |
| Frontend | React, Vite, React Router, Recharts, Lucide |
| Backend | FastAPI, Uvicorn |
| Data Processing | Pandas, NumPy |
| Database | PostgreSQL, Psycopg |
| Visualization | Streamlit, Plotly |
| Machine Learning | Scikit-learn, spaCy |
| Data Generation | Faker |
| Reporting | OpenPyXL |
| Testing | Pytest |
| Version Control | Git, GitHub |

## Project Architecture

```text
ProcureData/
│
├── backend/
│   └── app/
│       ├── main.py                 FastAPI app and CORS setup
│       ├── routers/                One router per module (/api/<module>)
│       └── schemas/
│
├── frontend/
│   ├── src/
│   │   ├── pages/                  Dashboard and one page per module
│   │   ├── components/
│   │   │   ├── layout/             Sidebar, top bar, Ctrl+K search
│   │   │   └── ui.jsx              Shared UI components
│   │   ├── lib/                    Formatting, theme, navigation helpers
│   │   ├── services/api.js         All backend API calls
│   │   └── styles/app.css          Design system (light and dark)
│   ├── package.json
│   └── vite.config.js
│
├── modules/
│   ├── 01_spend_analytics/
│   ├── 02_data_quality/
│   ├── 03_column_mapper/
│   ├── 04_supplier_matching/
│   ├── 05_product_classification/
│   ├── 06_price_benchmarking/
│   └── 07_part_number_extraction/
│
├── pages/                          Streamlit pages (legacy interface)
│   ├── 01_Spend_Analytics.py
│   ├── 02_Data_Quality_Checker.py
│   ├── 03_Smart_Column_Mapper.py
│   ├── 04_Supplier_Name_Matching.py
│   └── 05–07_*.py                  Short pages that point to the React app
│
├── shared/                         Shared database, validation, visualization code
├── data/
├── docs/
├── tests/                          Repo-level tests
│
├── app.py                          Streamlit entry point
├── pytest.ini                      Test discovery settings
├── requirements.txt
├── .env.example
├── CLAUDE.md                       Project context for Claude Code
└── README.md
```

Each module maintains its own source code, tests, data, results, and documentation wherever applicable.

## Prerequisites

- Python 3.11
- Node.js and npm
- PostgreSQL (required for Module 1)
- Git
- Access to USAspending.gov data (required for preparing the Module 1 dataset)

## Installation and Setup

### 1. Clone the repository

```powershell
git clone https://github.com/Sahithi-Singamsetti/procuredata.git
cd procuredata
```

### 2. Create a Python virtual environment

```powershell
python -m venv .venv
```

Activate it in PowerShell:

```powershell
.\.venv\Scripts\Activate.ps1
```

### 3. Install Python dependencies

```powershell
python -m pip install --upgrade pip
pip install -r requirements.txt
```

### 4. Install frontend dependencies

```powershell
cd frontend
npm install
cd ..
```

### 5. Configure environment variables

Create a local `.env` file using the provided template:

```powershell
Copy-Item .env.example .env
```

Update the database credentials in `.env` with your local PostgreSQL settings.

Never commit `.env` files or database credentials.

## Running the React + FastAPI Application

The frontend and backend must run in separate terminals.

### 1. Start the FastAPI backend

From the project root, activate the Python virtual environment and run:

```powershell
python -m uvicorn backend.app.main:app --reload
```

Backend API:

`http://127.0.0.1:8000`

Interactive API documentation:

`http://127.0.0.1:8000/docs`

### 2. Start the React frontend

Open a second terminal:

```powershell
cd frontend
npm run dev
```

Open the application at:

`http://localhost:5173`

The React frontend communicates with the FastAPI backend to access the implemented modules.

**Note:** Module 1 requires a configured PostgreSQL database and prepared procurement dataset.

## Running the Original Streamlit Application

From the project root:

```powershell
streamlit run app.py
```

The original Streamlit application remains available independently of the React + FastAPI application.

## Module 1: Database and Dataset Preparation

Create a PostgreSQL database named `procureiq`:

```powershell
psql -U <YOUR_POSTGRES_USER> -d postgres -c "CREATE DATABASE procureiq;"
```

Run the database schema:

```powershell
psql -U <YOUR_POSTGRES_USER> -d procureiq -f modules/01_spend_analytics/schema.sql
```

Download the NASA FY2025 contract transaction dataset from USAspending.gov.

Dataset parameters:
- Agency: NASA
- Award type: Contracts
- Fiscal year: 2025
- Action date range: October 1, 2024 to September 30, 2025

Place the downloaded CSV in:

`data/raw/spend_analytics/`

Run the preparation, cleaning, and loading scripts from the project root:

```powershell
python modules/01_spend_analytics/prepare_data.py
python modules/01_spend_analytics/clean_data.py
python modules/01_spend_analytics/load_data.py
```

## Module 2: Data Quality Checker

Generate the clean synthetic purchase dataset:

```powershell
python -m modules.02_data_quality.src.generate_data
```

Introduce controlled data quality issues and generate the answer key:

```powershell
python -m modules.02_data_quality.src.introduce_errors
```

Generate the Excel data quality report:

```powershell
python -m modules.02_data_quality.src.generate_report
```

Generated datasets, answer keys, and reports are stored within the Module 2 directory.

## Module 3: Smart Column Mapper

The module includes scripts for generating test data, normalizing headers, matching columns, and evaluating mapping performance.

Run the rule-based evaluation:

```powershell
python modules/03_column_mapper/src/evaluate_rule_based_mapper.py
```

The evaluation results are saved in:

`modules/03_column_mapper/results/rule_based_evaluation_results.csv`

For details about the original matching approach, improved rule-based method, evaluation methodology, and results, refer to the Module 3 documentation.

## Module 4: Supplier Name Matching

Requires the Module 1 cleaned dataset (`data/processed/spend_analytics/spend_cleaned.csv`). Run the pipeline from the project root:

```powershell
python modules/04_supplier_matching/extract_suppliers.py
python modules/04_supplier_matching/normalize_suppliers.py
python modules/04_supplier_matching/notebooks/supplier_analysis.py
python modules/04_supplier_matching/evaluate_matching.py
```

The reports are saved in `modules/04_supplier_matching/reports/`: the review pairs, the hand-labelled answer key, the precision / recall and cut-off reports, the explained mistakes and the master-name table. The API and the Supplier Matching page read them from there.

## Module 5: Product Classification

Uses the raw USAspending file from Module 1 (`data/raw/spend_analytics/`). Run from the project root:

```powershell
python modules/05_product_classification/classify_products.py
```

Optional bonus: compare with sentence embeddings (the first run downloads a 65 MB model):

```powershell
python modules/05_product_classification/compare_embeddings.py
```

This builds the labelled set, trains and evaluates both classifiers (a few minutes) and writes the reports to `modules/05_product_classification/reports/`. The trained model is saved to `modules/05_product_classification/models/` (not committed). The Product Classification page needs this model: until the script has run, its Classify tab shows an error asking you to run it.

## Module 6: Price Comparison and Savings

Download [Online Retail II](https://archive.ics.uci.edu/dataset/502/online+retail+ii) from UCI, put `online_retail_II.xlsx` in `data/raw/price_benchmarking/`, then run from the project root:

```powershell
python modules/06_price_benchmarking/find_savings.py
```

For the NASA contracts, with Module 1's raw file in place:

```powershell
python modules/06_price_benchmarking/find_contracts_to_review.py
```

The reports are saved in `modules/06_price_benchmarking/reports/` and are committed, so the Savings page works without this step.

## Running Tests

Run the complete project test suite from the project root:

```powershell
python -m pytest -v
```

Run individual module tests:

```powershell
python -m pytest modules/01_spend_analytics/tests/ -v
python -m pytest modules/02_data_quality/tests/ -v
python -m pytest modules/03_column_mapper/tests/ -v
python -m pytest modules/04_supplier_matching/tests/ -v
python -m pytest modules/05_product_classification/tests/ -v
python -m pytest modules/06_price_benchmarking/tests/ -v
python -m pytest modules/07_part_number_extraction/tests/ -v
```

Current status: **350 tests, all passing**.

| Module | Tests |
|---|---:|
| 1 · Spend Analytics | 14 |
| 2 · Data Quality Checker | 11 |
| 3 · Smart Column Mapper | 7 |
| 4 · Supplier Name Matching | 76 |
| 5 · Product Classification | 64 |
| 6 · Price Comparison and Savings | 86 |
| 7 · Part Number Extraction | 49 |
| Repo-level (`tests/`: supplier review, supplier evaluation, product classification, price comparison and part number API) | 42 |

Test discovery is configured in `pytest.ini`. It skips the `notebooks/` folders, which hold exploratory scripts rather than automated tests.

Check the frontend with lint (currently 0 warnings) and a production build:

```powershell
cd frontend
npm run lint
npm run build
```

## Documentation

Detailed documentation is maintained within each module:

- Module 1: `modules/01_spend_analytics/README.md`
- Module 2: `modules/02_data_quality/README.md`
- Module 3: `modules/03_column_mapper/README.md`
- Module 4: `modules/04_supplier_matching/README.md`
- Module 5: `modules/05_product_classification/README.md`
- Module 6: `modules/06_price_benchmarking/README.md`

Additional project documentation:

- Architecture: `docs/architecture/README.md`
- Module 1 validation: `docs/data_dictionary/module1_validation.md`

## Development Roadmap

Future development will focus on expanding the platform with additional procurement analytics capabilities:

- **Module 4:** use the master names to roll up supplier spend in Module 1
- **Module 5:** optionally switch the app to the TF-IDF + embeddings model if accuracy matters more than speed
- **Module 6:** compare prices across several sellers, and allow for bulk discounts
- **Module 7:** Part Number Extraction

Further improvements will include expanded end-to-end testing, additional shared utilities, and enhanced cross-module functionality.

## Current Limitations

- Module 4's precision and recall are measured on the same 200 pairs used to choose the cut-off, and subsidiaries with a different name (such as *Boeing Aerospace Operations*) are not found by name matching.
- Module 5's labels are NASA's own product codes, which are sometimes inconsistent (similar purchases coded differently), so some "mistakes" are arguable.
- Module 6 uses public retail data from one seller, not NASA data, and its savings are possible savings: bulk discounts explain part of them.
- Module 7 is planned and has not yet been implemented.
- Module 1 transaction export is currently limited to the latest 500 matching records.
- Additional shared utilities and integration tests are planned.
- The application requires local backend, frontend, and database setup; deployment configuration is not currently included.

---

**ProcureData** — Building a structured, reliable foundation for procurement analytics and data-driven decision-making.
