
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

**Streamlit (legacy):** `streamlit run app.py`

## Comparative Evaluation

Both matching approaches were evaluated using the same 20 generated procurement datasets, containing 160 source-header mappings in total.

### Performance Comparison

| Evaluation Metric | Original Method | Rule-Based Method |
|---|---:|---:|
| Total headers evaluated | 160 | 160 |
| Automatically mapped | 107 | 142 |
| Correct automatic mappings | 106 | 142 |
| Incorrect automatic mappings | 1 | 0 |
| Sent for human review | 53 | 18 |
| Automatic mapping accuracy | 99.07% | 100.00% |
| Mapping coverage | 66.88% | 88.75% |

### Evaluation Metrics

**Automatic mapping accuracy**

The percentage of automatically mapped headers that were mapped correctly.

**Mapping coverage**

The percentage of all evaluated headers that were automatically mapped.

### Key Findings

The improved rule-based method demonstrated the following improvements:

- Automatic mapping coverage increased from 66.88% to 88.75%, an improvement of 21.87 percentage points.
- The number of automatically mapped headers increased from 107 to 142.
- Incorrect automatic mappings decreased from 1 to 0.
- Headers requiring human review decreased from 53 to 18.
- Automatic mapping accuracy increased from 99.07% to 100%.

### Examples of Mapping Errors and Human Review

**Original method**

One incorrect automatic mapping was identified:

| Source Header | Actual Field | Predicted Field | Confidence Score |
|---|---|---|---:|
| Purchase Qty | quantity | date | 80 |

This demonstrates that a relatively high confidence score does not always guarantee a correct mapping.

Other headers, including `Amount`, `Individual Cost`, and `Produced By`, were sent for human review.

**Rule-based method**

No incorrect automatic mappings were observed in the 160-header evaluation.

The method successfully handled several headers that the original approach had sent for review, including:

| Source Header | Standard Field | Confidence Score |
|---|---|---:|
| Amount | total_spend | 95 |
| Stock Keeping Reference | part_number | 95 |
| Individual Cost | unit_price | 95 |
| Produced By | manufacturer | 95 |
| No. of Items | quantity | 95 |

Some inherently ambiguous headers remain flagged for human review, including `Code`, `Company`, `Name`, and `Count`.

This behavior is intentional: uncertain headers should not be assigned automatically without sufficient evidence.

### Evaluation Results

The detailed evaluation outputs are saved in:

- `results/evaluation_results.csv` — Original matching method.
- `results/rule_based_evaluation_results.csv` — Improved rule-based method.

**Important:** The rule-based method achieved 100% accuracy among automatically accepted mappings, not across all 160 headers. Its automatic mapping coverage was 88.75%, with 18 headers requiring human review.

These results apply to the generated test datasets and do not guarantee the same performance on unseen procurement datasets.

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

Run the Module 3 tests (7 tests) from the project root:

```powershell
.\.venv\Scripts\python.exe -m pytest modules/03_column_mapper/tests -v
```

Or run the full project test suite (67 tests across all modules):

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
|   |-- map_columns_rule_based.py
|   |-- evaluate_rule_based_mapper.py
|
|-- tests/
|   |-- test_rule_based_mapper.py
|
|-- README.md
```

## Current Limitations

- The current matching approach is rule-based and depends on predefined aliases and matching rules.
- Unseen or context-dependent headers may require manual review.
- Automatic mapping coverage on the generated evaluation dataset is currently 88.75%, below the project's 90% target.
- Generated-dataset evaluation does not guarantee performance on every real-world procurement dataset.
- Real-world validation has so far covered a focused four-column NASA sample rather than the complete dataset.
- The current schema is designed around the procurement fields defined for this project.

## Future Improvements

- Expand alias coverage using additional real-world procurement datasets.
- Improve contextual matching for ambiguous headers.
- Investigate ways to improve automatic mapping coverage while preserving accuracy.
- Add more diverse test cases and edge-case validation.
- Explore machine-learning-assisted suggestions.
- Improve the manual review workflow and user experience.
- Evaluate the mapper on larger and more diverse real-world datasets.
