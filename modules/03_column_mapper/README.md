
# Smart Column Mapper

## Overview

The Smart Column Mapper is a procurement data standardization module developed as part of the ProcureData project.

Procurement datasets from different organizations often use inconsistent column names for the same business concept. This module identifies and maps those variations to a predefined standard schema, making datasets easier to consolidate and analyze.

The mapper also identifies ambiguous or uncertain headers and flags them for human review rather than making potentially incorrect assumptions.

## Objectives

- Identify variations in procurement column names.
- Map source columns to a consistent standard schema.
- Use rule-based matching and contextual validation.
- Prevent multiple source columns from being assigned to the same standard field.
- Flag uncertain mappings for manual review.
- Evaluate mapping accuracy and coverage using generated test datasets.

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

## Matching Approach

The module uses a rule-based matching pipeline.

### 1. Header Normalization

Source column names are normalized to reduce differences in formatting, punctuation, and capitalization.

### 2. Exact Alias Matching

A predefined alias dictionary identifies known variations of standard procurement fields.

### 3. Phrase and Keyword Matching

Phrase-based and keyword-based rules identify additional header variations that are not covered by exact aliases.

### 4. Contextual Validation

Certain ambiguous headers can be mapped using relationships between columns.

For example:
- An `Amount` column may represent `total_spend` when its values are consistent with `quantity × unit_price`.
- A `Price` column may represent `unit_price` when its values are consistent with `total_spend ÷ quantity`.

### 5. Confidence and Human Review

Mappings are assigned scores and confidence levels.

Headers that do not meet the automatic matching threshold, or that are inherently ambiguous, are flagged for human review.

### 6. One-to-One Assignment

Each standard field can be assigned to at most one source column within a dataset.

## Evaluation

The rule-based mapper was evaluated using 20 generated procurement datasets containing 160 source headers in total.

| Metric | Result |
|---|---:|
| Total headers evaluated | 160 |
| Automatically mapped | 142 |
| Correct automatic mappings | 142 |
| Incorrect automatic mappings | 0 |
| Sent for human review | 18 |
| Automatic mapping accuracy | 100.00% |
| Mapping coverage | 88.75% |

**Automatic mapping accuracy:** Percentage of automatically mapped headers that were mapped correctly.

**Mapping coverage:** Percentage of all evaluated headers that were automatically mapped.

The evaluation results are saved in:

`results/rule_based_evaluation_results.csv`

These results apply to the current generated test datasets and do not guarantee the same performance on unseen procurement datasets.

## Testing

The module includes automated tests covering:

- Contextual mapping of ambiguous `Amount` and `Price` headers.
- Protection of ambiguous headers from automatic assignment.
- One-to-one standard field assignment.
- Accuracy across all 20 generated datasets.
- High-confidence phrase-based matching rules.

Run the test suite from the project root:

```powershell
.\.venv\Scripts\python.exe -m pytest modules/03_column_mapper/tests/ -v
```

## Running the Evaluation

From the project root:

```powershell
.\.venv\Scripts\python.exe modules/03_column_mapper/src/evaluate_rule_based_mapper.py
```

## Project Structure

```text
03_column_mapper/
│
├── data/
│   ├── generated/
│   └── answer_key.csv
│
├── results/
│   └── rule_based_evaluation_results.csv
│
├── src/
│   ├── header_aliases.py
│   ├── normalize_headers.py
│   ├── rule_based_matcher.py
│   ├── map_columns_rule_based.py
│   └── evaluate_rule_based_mapper.py
│
├── tests/
│   └── test_rule_based_mapper.py
│
└── README.md
```

## Current Limitations

- The current matching approach is rule-based and depends on predefined aliases and matching rules.
- Unseen or context-dependent headers may require manual review.
- Evaluation has been performed on generated test datasets; further validation on real-world procurement files is necessary.
- The current schema is designed around the procurement fields defined for this project.

## Future Improvements

- Expand alias coverage using real-world procurement datasets.
- Improve contextual matching for ambiguous headers.
- Add more diverse test cases and edge-case validation.
- Explore fuzzy matching and machine-learning-assisted suggestions.
- Improve the manual review workflow and user experience.
