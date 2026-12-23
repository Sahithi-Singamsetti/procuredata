
# Smart Column Mapper

## Overview

The Smart Column Mapper is a procurement data standardization module developed as part of the ProcureData project.

Procurement datasets from different organizations often use inconsistent column names for the same business concept. This module identifies and maps those variations to a predefined standard schema, making datasets easier to consolidate and analyze.

It combines header normalization, alias matching, phrase-based rules, contextual validation, confidence scoring, and human review to produce reliable mappings. Users can upload datasets, inspect suggested mappings, manually resolve ambiguous columns, and export reviewed results. This works in the **Column Mapper** page of the React web app, and in the legacy Streamlit interface.

## Objectives

- Identify variations in procurement column names.
- Map source columns to a consistent standard schema.
- Apply matching rules and contextual validation.
- Prevent multiple source columns from being assigned to the same standard field.
- Flag uncertain mappings for manual review.
- Allow users to correct suggested mappings through an interactive interface.
- Export reviewed mapping results.
- Evaluate mapping accuracy and coverage using generated test datasets.
- Compare two matching approaches and validate behavior on real-world data.

## Standard Schema

The mapper currently supports eight standard procurement fields:

| Standard Field | Description |
|---|---|
| description | Description of the purchased item |
| quantity | Quantity of items purchased |
| unit_price | Price per individual unit |
| total_spend | Total expenditure for the line item |
| supplier | Supplier or vendor associated with the transaction |
| manufacturer | Manufacturer of the purchased item |
| part_number | Manufacturer or product identification number |
| date | Procurement or transaction date |

## Matching Approaches

Two matching approaches were implemented and evaluated.

### 1. Original Matching Method

The original method uses header normalization and similarity-based matching to identify potential standard fields.

It assigns confidence scores to candidate matches and sends headers below the acceptance threshold for human review.

Although this method achieved high accuracy among accepted mappings, it left a relatively large number of headers unresolved.

### 2. Improved Rule-Based Method

The improved method uses a structured matching pipeline.

#### Header Normalization

Source column names are normalized to reduce differences in formatting, punctuation, and capitalization.

#### Exact Alias Matching

A predefined alias dictionary identifies known variations of standard procurement fields.

#### Phrase and Keyword Matching

Phrase-based and keyword-based rules identify additional header variations that are not covered by exact aliases.

#### Contextual Validation

Certain ambiguous headers can be mapped using relationships between columns.

For example:

- An `Amount` column may represent `total_spend` when its values are consistent with `quantity × unit_price`.
- A `Price` column may represent `unit_price` when its values are consistent with `total_spend ÷ quantity`.

#### Confidence and Human Review

Mappings are assigned confidence scores and categorized into confidence levels.

Headers that do not meet the automatic matching threshold, or that are inherently ambiguous, are flagged for human review rather than being assigned potentially incorrect fields.

#### One-to-One Assignment

Each standard field can be assigned to at most one source column within a dataset. Fields already assigned automatically are excluded from the available options during manual review.

#### Manual Review and Export

Both interfaces allow users to:

- Upload procurement CSV files.
- Inspect automatically suggested mappings.
- Review ambiguous or unmatched headers.
- Manually assign available standard fields.
- Download the reviewed mapping results as a CSV file.

**React web app.** Start the API (`python -m uvicorn backend.app.main:app --reload`) and the frontend (`cd frontend; npm run dev`), then open http://localhost:5173 and go to **Column Mapper**. The page shows progress as four steps (Upload → Auto-map → Review → Export) in its header. Once a file is mapped, the upload card hides (**Start over** brings it back) and one card switches between **Mapping** and **Data preview**. All mappings are in one table with a match-score bar, confidence and status. Each unclear column gets a dropdown that only offers the fields that are still free. Export is disabled until the manual assignments have been applied.

The page is backed by these API endpoints (`backend/app/routers/column_mapper.py`):

| Endpoint | Purpose |
|---|---|
| `POST /api/column-mapper/map` | Upload a CSV; returns a preview, automatic mappings and a summary |
| `POST /api/column-mapper/review` | Apply manual assignments to the mappings |
| `POST /api/column-mapper/export` | Download the final mapping as CSV |
| `GET /api/column-mapper/sample-file` | The small sample behind "Try a sample" (`data/input/sample_export.csv`) |
| `GET /api/column-mapper/results` | Accuracy of both methods on both sets of 20 files, for the Results view |

**Streamlit (legacy):** `streamlit run app.py`

## Results

### The 20 test files from the brief

20 generated files, 160 headers. The brief asks for at least 90% of headers mapped correctly.

| | Original method | Rule-based method |
|---|---:|---:|
| **Headers mapped correctly** | 66.9% (107) | **95.0% (152)** |
| Mapped wrong | 1 | 0 |
| Sent to a person | 52 | 8 |

The rules were improved while looking at these files, so 95% alone is not a fair test of new files.

### 20 new files (the fair test)

`src/new_test_files.py` holds 20 more files with the kind of headers different purchasing systems export (`EXT_COST`, `PricePerUnit`, `Bought from`). They were written **after** the rules were locked and scored **once**. Nothing was changed afterwards. Each file also has two other columns, such as `Vendor ID` or `Tax Code`, that must be left alone.

| | Original method | Rule-based method |
|---|---:|---:|
| **Headers mapped correctly** | 50.6% (81 of 160) | **81.9% (131 of 160)** |
| Mapped wrong | 7 | **0** |
| Sent to a person | 72 | 29 |
| Other columns wrongly mapped | 1 of 40 | **0 of 40** |

So on unseen headers the tool maps about 8 in 10 by itself and asks a person about the rest. It did not guess wrong once.

### Examples of mistakes, and why

| Header | Should be | What happened | Why |
|---|---|---|---|
| Purchase Qty | quantity | Original method said date (80) | Its spelling is close to "Purchase Date" |
| Code, Name, Company, Details | part_number, supplier, manufacturer, description | Sent to a person | One general word can mean several fields |
| Price and Amount in one file | unit_price, total_spend | Sent to a person | Each needs the other to be known first |
| PO_DT, ASIN, PPU | date, part_number, unit_price | Sent to a person | Abbreviations the rules don't know |
| Store, Distributor, Provider | supplier | Sent to a person | Words for "supplier" the rules don't know |

### How the last gap was closed

The first version mapped 88.75%. Its headers were tested on a practice list (`src/practice_headers.py`), where it got 39 of 80. Two things were added:

- **Word rules** (`src/word_rules.py`): decide from what the words mean. A part word plus a number word is a part number, so `Mfr Part #` is no longer read as manufacturer. Columns about something else (`Supplier ID`, `Tax Amount`, `Delivery Date`) are never mapped.
- **Looking at the values:** `Count` is a quantity when count x unit price = total. `Date` is the date when it holds dates and is the only date column.

Files: `results/evaluation_results.csv`, `rule_based_evaluation_results.csv`, `new_test_results.csv`, `new_test_summary.csv`.

## Real-World Validation

The mapper was additionally tested using a 1,000-row sample extracted from a NASA USAspending procurement dataset.

Four source columns were selected to represent different procurement concepts:

| NASA Source Column | Mapped Standard Field |
|---|---|
| federal_action_obligation | total_spend |
| action_date | date |
| recipient_name | supplier |
| transaction_description | description |

All four columns were successfully mapped during the validation test.

This demonstrates that the mapper can recognize selected real-world procurement headers beyond the generated test datasets.

This validation is separate from the generated-dataset evaluation metrics. It represents a focused four-column sample test, not a comprehensive evaluation of the full NASA dataset.

## Testing

The module includes automated tests covering:

- Contextual mapping of ambiguous `Amount` and `Price` headers.
- Protection of ambiguous headers from automatic assignment.
- One-to-one standard field assignment.
- Accuracy across all 20 generated datasets.
- High-confidence phrase-based matching rules.

The Streamlit interface was also manually tested for:

- CSV upload and mapping preview.
- Automatic mapping and human-review behavior.
- Prevention of duplicate standard-field assignments.
- Manual correction of ambiguous mappings.
- CSV export of reviewed results.

Run the Module 3 tests (20 tests) from the project root:

```powershell
.\.venv\Scripts\python.exe -m pytest modules/03_column_mapper/tests -v
```

Or run the full project test suite:

```powershell
.\.venv\Scripts\python.exe -m pytest -v
```

## Running the Evaluation

From the project root:

Run the original matching method evaluation:

```powershell
.\.venv\Scripts\python.exe modules/03_column_mapper/src/evaluate_mapper.py
```

Run the improved rule-based method evaluation:

```powershell
.\.venv\Scripts\python.exe modules/03_column_mapper/src/evaluate_rule_based_mapper.py
```

Score both methods on the 20 new files:

```powershell
.\.venv\Scripts\python.exe modules/03_column_mapper/src/evaluate_new_files.py
```

## Project Structure

```text
03_column_mapper/
|
|-- data/
|   |-- generated/
|   |-- input/
|   |-- answer_key.csv
|
|-- notebooks/
|
|-- reports/
|
|-- results/
|   |-- evaluation_results.csv
|   |-- rule_based_evaluation_results.csv
|
|-- src/
|   |-- __init__.py
|   |-- header_aliases.py
|   |-- generate_data.py
|   |-- normalize_headers.py
|   |-- match_headers.py
|   |-- map_columns.py
|   |-- evaluate_mapper.py
|   |-- rule_based_matcher.py
|   |-- word_rules.py
|   |-- practice_headers.py
|   |-- new_test_files.py
|   |-- evaluate_new_files.py
|   |-- map_columns_rule_based.py
|   |-- evaluate_rule_based_mapper.py
|
|-- tests/
|   |-- test_rule_based_mapper.py
|
|-- README.md
```

## Current Limitations

- Headers with one general word, unusual abbreviations or words the rules don't know go to a person.
- The new test files were written by the same author as the rules (Claude), so files from a real company may score differently.
- The new files were scored once and must not be used for tuning. To improve the mapper, use the practice headers, then write new files.

## Future Improvements

- Settle `Price` and `Amount` together when both are unclear, using quantity x price = amount.
- Collect real headers from more purchasing systems.
- Remember a person's choices and suggest them next time.
