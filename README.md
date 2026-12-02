
# ProcureData

ProcureData is a procurement analytics platform designed to transform raw procurement data into reliable, structured, and actionable insights.

The platform combines data processing, spend analytics, data quality validation, and automated column mapping to support better procurement analysis and data-driven decision-making.

ProcureData currently includes three implemented modules, accessible through both the original Streamlit application and a newer unified React + FastAPI web application.

## Project Modules

| Module | Description | Status |
|---|---|---|
| 1 | Spend Analytics | Implemented |
| 2 | Data Quality Checker | Implemented |
| 3 | Smart Column Mapper | Implemented |
| 4 | Supplier Name Matching | Planned |
| 5 | Product Classification | Planned |
| 6 | Price Benchmarking | Planned |
| 7 | Part Number Extraction | Planned |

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

## Application Interfaces

ProcureData currently provides two application interfaces.

### 1. React + FastAPI Application

The newer unified web application provides a centralized dashboard for accessing all three implemented modules.

**Frontend:**
- React
- Vite
- JavaScript
- React Router
- Lucide React icons

**Backend:**
- FastAPI
- Python
- PostgreSQL integration

The React frontend communicates with the FastAPI backend through REST API endpoints.

### 2. Original Streamlit Application

The original Streamlit application is preserved in the repository.

It provides the earlier interfaces for the three implemented modules and their associated workflows.

## Technology Stack

| Category | Technologies |
|---|---|
| Programming | Python 3.11, JavaScript, SQL |
| Frontend | React, Vite, React Router |
| Backend | FastAPI, Uvicorn |
| Data Processing | Pandas, NumPy |
| Database | PostgreSQL, Psycopg |
| Visualization | Streamlit, Plotly |
| Machine Learning | Scikit-learn |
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
│       ├── main.py
│       └── routers/
│
├── frontend/
│   ├── src/
│   │   ├── pages/
│   │   ├── components/
│   │   └── services/
│   ├── package.json
│   └── vite.config.js
│
├── modules/
│   ├── 01_spend_analytics/
│   ├── 02_data_quality/
│   └── 03_column_mapper/
│
├── pages/
│   ├── 01_Spend_Analytics.py
│   ├── 02_Data_Quality_Checker.py
│   └── 03_Smart_Column_Mapper.py
│
├── shared/
├── data/
├── docs/
├── tests/
│
├── app.py
├── requirements.txt
├── package.json
├── .env.example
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
```

The previously recorded project test results include 32 passing tests. Run the commands above to verify the current test status.

## Documentation

Detailed documentation is maintained within each module:

- Module 1: `modules/01_spend_analytics/README.md`
- Module 2: `modules/02_data_quality/README.md`
- Module 3: `modules/03_column_mapper/README.md`

Additional project documentation:

- Architecture: `docs/architecture/README.md`
- Module 1 validation: `docs/data_dictionary/module1_validation.md`

## Development Roadmap

Future development will focus on expanding the platform with additional procurement analytics capabilities:

- **Module 4:** Supplier Name Matching
- **Module 5:** Product Classification
- **Module 6:** Price Benchmarking
- **Module 7:** Part Number Extraction

Further improvements will include expanded end-to-end testing, additional shared utilities, and enhanced cross-module functionality.

## Current Limitations

- Modules 4–7 are planned and have not yet been implemented.
- Module 1 transaction export is currently limited to the latest 500 matching records.
- Additional shared utilities and integration tests are planned.
- The application requires local backend, frontend, and database setup; deployment configuration is not currently included.

---

**ProcureData** — Building a structured, reliable foundation for procurement analytics and data-driven decision-making.
