# Module 4: Supplier Name Matching

**Status:** In progress. The matching pipeline, review reports, API and web page work. Human labelling of the evaluation sample has not been done yet.

## Goal

Find supplier records that may belong to the same company, even when they are listed under different names or different UEIs, **without merging anything automatically**. Every possible match goes to a person for review.

Examples the module flags:

| Supplier A | Supplier B | Why |
|---|---|---|
| THE BOEING COMPANY | BOEING COMPANY, THE | Same name after removing "THE" and the legal suffix |
| ABB INC. | ABB INC. | Identical name, but two different UEIs |

## Dataset

- **Source:** the cleaned NASA FY2025 contract transactions from Module 1 (`data/processed/spend_analytics/spend_cleaned.csv`), originally from USAspending.gov.
- **Fields used:** `recipient_name` (supplier name) and `recipient_uei` (Unique Entity ID).

| Measure | Value |
|---|---:|
| Transactions represented | 21,051 |
| Supplier records (unique name + UEI pairs) | 2,910 |
| Unique UEIs | 2,910 |
| Unique supplier names (as written) | 2,839 |
| Unique names after normalization | 2,811 |
| Records with a legal suffix (INC, LLC, CORP, …) | 2,644 |

## How it works

The pipeline has four steps:

1. **Extract** (`extract_suppliers.py`): read the cleaned transactions, keep each unique supplier name + UEI pair and count its transactions. Rows with a missing or blank name or UEI cause an error.
2. **Normalize** (`normalize_suppliers.py`, `src/normalization.py`):
   - Upper-case the name.
   - Remove periods inside abbreviations (`L.L.C.` → `LLC`).
   - Replace punctuation with spaces.
   - Strip trailing legal suffixes (INC, LLC, CORP, CO, COMPANY, LTD, …) and store them in a separate `legal_suffix` column.

   The original name is always kept.
3. **Compare** (`notebooks/supplier_analysis.py`, `src/matching.py`):
   - **Exact name collisions:** suppliers with the same normalized name but different UEIs.
   - **Fuzzy candidates:** every pair of suppliers with different UEIs is checked. To keep false matches down, a pair must first pass two filters:
     - It shares at least **2 distinctive words**. Common words such as UNIVERSITY, TECH, SOLUTIONS and SPACE don't count.
     - Its words have a **weighted overlap of at least 0.25**, using IDF weights so rare words count more than common ones.

     Pairs that pass are scored 0–100 with RapidFuzz:

     `final score = 0.70 × character similarity + 0.30 × token-set similarity`

     Two safeguards cap the score at 69 (below the threshold): when the names share no distinctive word, or when they share only one word and are otherwise dissimilar. Only pairs scoring **80 or more** are kept.
4. **Classify**:

   | Category | Rule |
   |---|---|
   | Near-Exact Match | Names are identical after removing generic words (THE, AND, OF, legal suffixes) and standardizing abbreviations (TECHNOLOGIES → TECH, SERVICES → SVCS, …) |
   | Strong Fuzzy Match | Score ≥ 90 |
   | Moderate Fuzzy Match | Score 80–89 |
   | Weak Match | Score < 80 (not reported as a candidate) |

## Current results

| Output | Count |
|---|---:|
| Exact name collision pairs (same name, different UEI) | 228 |
| Fuzzy match candidates | 33 |
| · Near-Exact Match | 14 |
| · Strong Fuzzy Match | 4 |
| · Moderate Fuzzy Match | 15 |
| **Total items for human review** | **261** |

Each supplier has exactly one name per UEI in this dataset, so every possible duplicate shows up across *different* UEIs. All 261 items are currently marked *Pending / Needs Human Review*.

> A high score means two names look alike. It does **not** prove they are the same legal entity. Companies can share a name and still be different entities (e.g. subsidiaries or regional offices), so each pair should be checked against UEI and company details.

## Evaluation (in progress)

`create_evaluation_sample.py` builds a fixed, reproducible sample of **200 pairs** (random seed 42) for measuring precision:

| Sample group | Pairs | Purpose |
|---|---:|---|
| Exact name collisions | 67 | Are same-name, different-UEI pairs real duplicates? |
| Existing fuzzy candidates | 33 | Are the algorithm's matches correct? |
| One-token hard negatives | 70 | Pairs sharing one word, which should *not* match |
| Random negatives | 30 | Unrelated pairs, as a baseline |

The `human_label` and `reviewer_notes` columns in `reports/supplier_evaluation_200_pairs.csv` are **still empty**. Once they are filled in, precision and false-positive rates can be calculated.

## Files

```
04_supplier_matching/
├── extract_suppliers.py          Step 1: supplier name + UEI list from cleaned transactions
├── normalize_suppliers.py        Step 2: add normalized_name and legal_suffix
├── create_evaluation_sample.py   Build the 200-pair labelled evaluation sample
├── src/
│   ├── normalization.py          Name cleaning and legal-suffix extraction
│   └── matching.py               Similarity scoring, safeguards and match categories
├── notebooks/
│   ├── supplier_analysis.py      Step 3–4: collisions, fuzzy candidates, category summary
│   ├── uei_analysis.py           Checks whether any UEI has more than one name
│   └── test_matching.py          Manual scoring experiments
├── data/
│   ├── input/                    supplier_records.csv (generated, not committed)
│   └── processed/                supplier_records_normalized.csv (generated, not committed)
├── reports/
│   ├── collision_review_pairs.csv
│   ├── supplier_match_candidates.csv
│   ├── supplier_match_category_summary.csv
│   └── supplier_evaluation_200_pairs.csv
└── tests/
    ├── unit/                     test_normalization.py, test_matching.py
    └── integration/              test_supplier_pipeline.py
```

## How to run

Prerequisite: Module 1's cleaned dataset must exist at `data/processed/spend_analytics/spend_cleaned.csv`.

From the project root, with `.venv` activated:

```powershell
python modules/04_supplier_matching/extract_suppliers.py
python modules/04_supplier_matching/normalize_suppliers.py
python modules/04_supplier_matching/notebooks/supplier_analysis.py
python modules/04_supplier_matching/create_evaluation_sample.py
```

Run the tests (35 tests, all passing):

```powershell
python -m pytest modules/04_supplier_matching/tests -v
```

## In the app

- **API** (`backend/app/routers/supplier_matching.py`) reads the CSVs in `reports/`:
  - `GET /api/supplier-matching/summary`: counts and pending reviews
  - `GET /api/supplier-matching/candidates`: fuzzy candidates, filterable by `search`, `match_category` and `min_score`, paginated
  - `GET /api/supplier-matching/collisions`: exact name collisions, searchable and paginated
  - `GET /api/supplier-matching/categories`: candidate counts per category
- **Web page:** the **Supplier Matching** page in the React app. It has summary tiles, match-strength filters, a searchable review table and pagination.

## Key decisions

- **Never auto-merge.** The module only suggests pairs; a person decides.
- **Precision over recall.** The distinctive-word and weighted-overlap filters plus the score caps deliberately miss some weak matches, so reviewers aren't flooded with false ones.
- **Keep the original data.** Original names, UEIs and legal suffixes are kept next to the normalized name, so every decision can be traced.
- **Legal suffixes don't decide a match.** "ABC INC" and "ABC LLC" are treated as the same name for matching, but the suffix is shown to the reviewer because it may mean a different legal entity.

## Next steps

- [ ] Label the 200-pair evaluation sample and report precision per category.
- [ ] Let reviewers confirm or reject pairs in the app and save the decisions (status is read-only today).
- [ ] Tune thresholds (80 / 90) and the generic-word lists based on labelled results.
- [ ] Use confirmed matches to roll up supplier spend in Module 1.
