# Module 4: Supplier Name Matching

**Status:** Done. All 200 evaluation pairs are labelled. At the chosen cut-off of 90 the matcher reaches **100% precision and 95.6% recall**, against targets of 95% and 85%. Every supplier record has one master name, and the results are shown in the app.

## Goal

Group different spellings of the same company into one supplier, the way a phone merges the contacts "Mom" and "Mother" into one person. For example:

| Supplier A | Supplier B | Why they match |
|---|---|---|
| THE BOEING COMPANY | BOEING COMPANY, THE | Same name once "THE" and the legal suffix are removed |
| AEROJET ROCKETDYNE OF DE, INC | AEROJET ROCKETDYNE, INC. | Strong fuzzy match (score 94.6) |
| ABB INC. | ABB INC | Identical name, but two different UEIs |

Merging two different companies by mistake is worse than missing a match. So the module favours precision, and nothing is merged without a reason that can be traced: the same cleaned name, a score of 90 or more, or a pair labelled by hand.

## Brief checklist

| Step from the brief | Where it is done | Result |
|---|---|---|
| 1. List unique supplier names and count how often each appears | `extract_suppliers.py` | 2,910 supplier records (name + UEI) covering 21,051 transactions |
| 2. Clean names: same case, no punctuation, no Inc/LLC/Corp/Ltd | `normalize_suppliers.py`, `src/normalization.py` | 2,839 names become 2,811 cleaned names |
| 3. Group names that are exactly the same after cleaning | `notebooks/supplier_analysis.py` | 228 exact-name collision pairs |
| 4. Find close matches with a similarity score, choose a cut-off and explain why | `src/matching.py`, `notebooks/supplier_analysis.py` | 33 fuzzy candidates; cut-off **90** ([why](#choosing-the-cut-off)) |
| 5. Hand-label 200 pairs as same or different | `reports/supplier_evaluation_200_pairs.csv` | 90 SAME, 110 DIFFERENT, each with a note |
| 6. Measure precision and recall | `evaluate_matching.py`, `src/evaluation.py` | Precision 100%, recall 95.6% |
| 7. Study the tricky cases | [Tricky cases](#tricky-cases) | Seven kinds of hard case explained |
| Hand-in: original name → one master name | `reports/supplier_master_names.csv` | 2,910 records → 2,802 companies |
| Hand-in: precision, recall and 10 mistakes with reasons | [Results](#results), [Ten mistakes](#ten-mistakes-and-why-they-happened) | See below |
| Done when: precision ≥ 95% and recall ≥ 85% | `reports/supplier_evaluation_metrics.csv` | **Met** |
| Bonus: how the cut-off trades precision against recall | `reports/supplier_cutoff_tradeoff.csv`, the chart in the app | See [the trade-off table](#choosing-the-cut-off) |

## Dataset

- **Source:** the cleaned NASA FY2025 contract transactions from Module 1 (`data/processed/spend_analytics/spend_cleaned.csv`), originally from [USAspending.gov](https://www.usaspending.gov/download_center/custom_award_data), downloaded 2 November 2026.
- **Fields used for matching:** `recipient_name` (supplier name) and `recipient_uei` (Unique Entity ID).

| Measure | Value |
|---|---:|
| Transactions represented | 21,051 |
| Supplier records (unique name + UEI pairs) | 2,910 |
| Unique UEIs | 2,910 |
| Unique supplier names (as written) | 2,839 |
| Unique names after cleaning | 2,811 |
| Records with a legal suffix (INC, LLC, CORP, …) | 2,644 |

Each UEI has exactly one name in this dataset, so every possible duplicate shows up across *different* UEIs.

## How it works

1. **Extract** (`extract_suppliers.py`): keep each unique supplier name + UEI pair and count its transactions. A missing name or UEI is an error.
2. **Clean** (`normalize_suppliers.py`, `src/normalization.py`):
   - Upper-case the name and remove periods inside abbreviations (`L.L.C.` → `LLC`).
   - Replace punctuation with spaces.
   - Strip trailing legal suffixes (INC, LLC, CORP, CO, COMPANY, LTD, …) into a separate `legal_suffix` column.

   The original name is always kept.
3. **Compare** (`notebooks/supplier_analysis.py`, `src/matching.py`):
   - **Exact name collisions:** suppliers with the same cleaned name but different UEIs.
   - **Fuzzy candidates:** every other pair (4.2 million) goes through a cheap pre-filter first. A pair must:
     - share at least **2 distinctive words** (common words such as UNIVERSITY, TECH, SOLUTIONS and SPACE don't count), and
     - have a **weighted word overlap of at least 0.25**, where rare words weigh more than common ones (IDF weights).

     Pairs that pass are scored 0–100 with RapidFuzz, after removing generic words (THE, AND, OF, legal suffixes) and standardising abbreviations (TECHNOLOGIES → TECH, SERVICES → SVCS, …):

     `score = 0.70 × character similarity + 0.30 × word-set similarity`

     Two safeguards cap the score at 69: when the names share no distinctive word, or when they share only one word and are otherwise unlike each other.
4. **Classify** each candidate:

   | Category | Rule | Meaning |
   |---|---|---|
   | Near-Exact Match | Identical after removing generic words and standardising abbreviations | Predicted same company |
   | Strong Fuzzy Match | Score ≥ 90 | Predicted same company |
   | Moderate Fuzzy Match | Score 80–89 | Shown to reviewers; not merged automatically |
   | Weak Match | Score < 80 | Not reported |
5. **Evaluate** (`evaluate_matching.py`, `src/evaluation.py`): score the 200 labelled pairs exactly as the pipeline does, measure precision and recall at every cut-off from 50 to 100, explain each mistake, and build the master-name table.

The thresholds live in one place, `src/matching.py` (`REVIEW_THRESHOLD = 80`, `MATCH_THRESHOLD = 90`), and are shared by the pipeline, the evaluation and the API.

## The answer key (200 labelled pairs)

`create_evaluation_sample.py` builds a fixed, reproducible sample (random seed 42):

| Sample group | Pairs | SAME | DIFFERENT | Purpose |
|---|---:|---:|---:|---|
| Exact name collisions | 67 | 67 | 0 | Are same-name, different-UEI records really one company? |
| Fuzzy candidates (all of them) | 33 | 21 | 12 | Are the matcher's suggestions right? |
| One-word hard negatives | 70 | 2 | 68 | Pairs sharing one word; finds matches the pre-filter misses |
| Random pairs | 30 | 0 | 30 | Unrelated baseline |
| **Total** | **200** | **90** | **110** | |

**Labelling rule.** SAME means the two records are the same organisation: the same company at another site, or a unit trading under the same core name with the same parent (for example *Aerojet Rocketdyne of DE* and *Aerojet Rocketdyne*). DIFFERENT means separate organisations, even when the names look alike.

**Evidence used.** The raw USAspending download (`data/raw/spend_analytics/…PrimeTransactions…csv`) has columns the matcher never sees: parent company (`recipient_parent_uei`, `recipient_parent_name`), street address, city and state. Each label was decided from that evidence, not from the matcher's score, and the reason is written in `reviewer_notes`. For example, *Mission Technology* and *Mission Technologies, Inc* share the same Cleveland suite address, so they are SAME. *Science Systems and Applications* (Lanham, MD) and *Science Applications International* (Reston, VA) are different contractors. The decisions saved in the app agree with the answer key.

The sample script will not overwrite a labelled file. To build a new, unlabelled sample on purpose, run it with `--force`.

## Results

At the chosen cut-off of **90**, on all 200 labelled pairs:

| Measure | Cut-off 80 (before) | Cut-off 90 (chosen) | Target |
|---|---:|---:|---:|
| **Precision** (when we say SAME, how often we are right) | 88.1% | **100%** | ≥ 95% |
| **Recall** (of all real matches, how many we found) | 98.9% | **95.6%** | ≥ 85% |
| Correct matches (true positives) | 89 | 86 | |
| Wrong merges (false positives) | 12 | **0** | |
| Missed matches (false negatives) | 1 | 4 | |
| Correct non-matches (true negatives) | 98 | 110 | |

By sample group, at cut-off 90:

| Group | Precision | Recall | Notes |
|---|---:|---:|---|
| Exact name collisions | 100% | 100% | All 67 are the same organisation at different sites |
| Fuzzy candidates | 100% | 85.7% | The 12 false candidates all score below 90 |
| One-word hard negatives | 100% | 50% | ABB (found) and Boeing Aerospace Operations (missed) |
| Random pairs | n/a | n/a | 30 of 30 correctly kept apart |

**What the recall figure means.** Recall is measured on the labelled pairs, as the brief asks. Most real matches in the sample came from the matcher's own candidates, so this recall is an upper estimate for the whole dataset. Matches that the pre-filter skips can only show up through the hard-negative group, and one did: *Boeing Aerospace Operations*.

### Choosing the cut-off

Pairs scoring at or above the cut-off are called the same company:

| Cut-off | Wrong merges | Missed | Precision | Recall |
|---:|---:|---:|---:|---:|
| 70–80 | 12 | 1 | 88.1% | 98.9% |
| 82 | 7 | 3 | 92.6% | 96.7% |
| 85 | 2 | 3 | 97.8% | 96.7% |
| 87 | 1 | 4 | 98.9% | 95.6% |
| 88 | 0 | 4 | 100% | 95.6% |
| **90** | **0** | **4** | **100%** | **95.6%** |
| 95 | 0 | 7 | 100% | 92.2% |
| 100 | 0 | 8 | 100% | 91.1% |

(Full table for every cut-off from 50 to 100: `reports/supplier_cutoff_tradeoff.csv`. The app draws it as a chart.)

**Why 90:**

- Wrongly merging two companies is worse than missing a match. 90 is the lowest round cut-off with **no wrong merges** in the sample.
- The highest-scoring false match is *Magtech & Power Conversion* vs *T&C Power Conversion* at 87.1. A cut-off of 88 would give the same numbers on this sample, but with almost no safety margin.
- It costs very little recall: 95.6%, well above the 85% target. Raising it to 95 or 100 loses three or four more real matches (such as *Aerojet Rocketdyne of DE* at 94.6) and gains nothing.
- 90 was already the Strong-match boundary. Moderate pairs (80–89) still go to the review queue, so a person can confirm the real ones, such as *Blue Origin Texas*.
- 85 would also meet both targets (97.8% / 96.7%), but it merges two pairs of different companies.

The cut-off was chosen on the same 200 pairs it is measured on, so the numbers may be a little optimistic for new data. The margin above the highest false match and the round, pre-existing boundary keep that risk low.

### Ten mistakes and why they happened

All mistakes, with reasons, are in `reports/supplier_evaluation_mistakes.csv`. At cut-off 90 there are 4 (all missed matches). At the old cut-off of 80 there were 13. Ten examples:

| # | Pair | Score | Mistake | Why it happened |
|---|---|---:|---|---|
| 1 | Boeing Aerospace Operations, Inc. / The Boeing Company | skipped | Missed (at 80 and 90) | A subsidiary with a different name. The names share one distinctive word (BOEING), so the pre-filter never compares them. Only parent-company data can link them. |
| 2 | Hamilton Sundstrand Space Systems International / Hamilton Sundstrand Corporation | 80.2 | Missed (at 90) | A unit of the same company. The extra words SPACE, SYSTEMS and INTERNATIONAL pull the score down. |
| 3 | Blue Origin Texas, LLC / Blue Origin, LLC | 85.0 | Missed (at 90) | A site-specific entity. The extra word TEXAS lowers the score below 90. |
| 4 | Magtech & Power Conversion / T&C Power Conversion | 87.1 | False match (at 80) | Two different companies with the same product words. The only different word is short, so character similarity stays high. |
| 5 | Physical Sciences Inc. / Applied Physical Sciences Corp | 86.7 | False match (at 80) | One name is contained in the other. The extra word APPLIED is the whole difference (Applied Physical Sciences belongs to General Dynamics). |
| 6 | Materials Design, Inc. / Materials Research & Design Inc | 84.6 | False match (at 80) | The same containment problem. One extra word, RESEARCH, makes a different company. |
| 7 | Science Systems and Applications / Science Applications International | 84.4 | False match (at 80) | SSAI and SAIC are different contractors whose names use the same generic words in a different order. |
| 8 | Touchstone Testing Laboratory / Touchstone Research Laboratory | 82.2 | False match (at 80) | Same brand word (TOUCHSTONE) and same state, but separate firms with different parents and addresses. |
| 9 | American Material Handling / Advanced Material Handling | 80.8 | False match (at 80) | AMERICAN and ADVANCED look alike letter by letter, and the rest of the name is a generic description. |
| 10 | Hawaii Dept. of Business, Economic Development & Tourism / Louisiana Dept. of Economic Development | 80.7 | False match (at 80) | Two state agencies with the same job title. The words that matter, the states, are a small part of a long name. |

## Tricky cases

What the labelling and mistakes show:

1. **Same name, different site.** Boeing, Northrop Grumman and Lockheed have up to 12 UEIs each under one name (a UEI is issued per site). All 67 sampled collisions are the same company, so same cleaned name means SAME.
2. **Word order and "THE".** *The Boeing Company* vs *Boeing Company, The*. Fixed by dropping generic words before scoring (score 100).
3. **Units and sites with extra words.** *Blue Origin Texas*, *Hamilton Sundstrand Space Systems International*, *Aerojet Rocketdyne of DE*. Extra words lower the score. The ones scoring 90+ are merged; the others go to human review.
4. **Subsidiaries with a different name.** *Boeing Aerospace Operations* vs *The Boeing Company*. Name similarity cannot catch these. The next step would be USAspending's parent-UEI field, but it is noisy: it lists *Rockwell Collins Australia* as the parent of Raytheon, and gives Northrop Grumman Systems several different parent UEIs.
5. **Same generic words, different company.** *SSAI* vs *SAIC*, *American* vs *Advanced Material Handling*, *Ideal* vs *T M Vacuum Products*. These made all 12 false matches at cut-off 80, and raising the cut-off to 90 removes them.
6. **Numbered entities.** *FireLake-Arrowhead NASA Services 2* is a follow-on joint venture of the same partners, so it is labelled SAME (score 97.5).
7. **Singular vs plural ("ABC Supply" vs "ABC Supplies Co").** This scores 81.8 today, so it reaches the review queue but is not merged at 90. We tested a rule that turns plurals into singulars (SUPPLIES → SUPPLY). On this data it created only one new match: *Composite Automation LLC* (Cape Coral, FL) vs *Composites Automation LLC* (Newark, DE). Their addresses and CAGE codes differ, so they are most likely different companies. The rule was left out, because a wrong merge is the worse mistake. Plural-only differences go to a person instead.

## Master names

`reports/supplier_master_names.csv` has one row per supplier record:

| Column | Meaning |
|---|---|
| `master_id` | Company ID, `SUP-0001` = largest by transactions |
| `master_name` | The one name used for the company |
| `original_name`, `uei`, `transaction_count` | The record as it appears in the data |
| `group_size`, `group_transactions` | Records and transactions in the company |
| `linked_by` | Why the record joined the group: `Exact name`, `Score 90+`, `Answer key` or `Own name` |

Records are linked when they have the same cleaned name, a fuzzy score of 90 or more, or a SAME label in the answer key. Pairs labelled DIFFERENT are never linked. The **master name** is the core name (the fewest meaningful words, so *Blue Origin, LLC* beats *Blue Origin Texas, LLC*), then the spelling with the most transactions.

Result: **2,910 records → 2,802 companies**. 61 companies have more than one record (169 records in total), for example *The Boeing Company* (12 records, 3 spellings) and *Northrop Grumman Systems Corporation* (12 records).

## Files

```
04_supplier_matching/
├── extract_suppliers.py          Step 1: supplier name + UEI list from cleaned transactions
├── normalize_suppliers.py        Step 2: add normalized_name and legal_suffix
├── create_evaluation_sample.py   Step 5: build the 200-pair sample (won't overwrite labels)
├── evaluate_matching.py          Steps 5-7: precision, recall, cut-off trade-off, mistakes, master names
├── src/
│   ├── normalization.py          Name cleaning and legal-suffix extraction
│   ├── matching.py               Scoring, pre-filter, thresholds and match categories
│   ├── evaluation.py             Metrics, mistake explanations and master-name grouping
│   └── review_store.py           Saves, applies and lists human review decisions
├── notebooks/
│   ├── supplier_analysis.py      Steps 3-4: collisions, fuzzy candidates, category summary
│   ├── uei_analysis.py           Checks whether any UEI has more than one name
│   └── test_matching.py          Manual scoring experiments
├── data/
│   ├── input/                    supplier_records.csv (generated, not committed)
│   ├── processed/                supplier_records_normalized.csv (generated, not committed)
│   └── reviews/                  review_decisions.csv (created when you review a pair, not committed)
├── reports/
│   ├── collision_review_pairs.csv          228 exact-name collision pairs
│   ├── supplier_match_candidates.csv       33 fuzzy candidates
│   ├── supplier_match_category_summary.csv
│   ├── supplier_evaluation_200_pairs.csv   The answer key (labels + notes)
│   ├── supplier_evaluation_results.csv     Each labelled pair with its score and result
│   ├── supplier_evaluation_metrics.csv     Precision / recall, overall and per group
│   ├── supplier_cutoff_tradeoff.csv        Precision / recall at every cut-off 50-100
│   ├── supplier_evaluation_mistakes.csv    Every mistake with the reason
│   └── supplier_master_names.csv           Original name -> master name
└── tests/
    ├── unit/                     test_normalization.py, test_matching.py, test_review_store.py, test_evaluation.py
    └── integration/              test_supplier_pipeline.py, test_supplier_answer_key.py
```

## How to run

Prerequisite: Module 1's cleaned dataset must exist at `data/processed/spend_analytics/spend_cleaned.csv`.

From the project root, with `.venv` activated:

```powershell
python modules/04_supplier_matching/extract_suppliers.py
python modules/04_supplier_matching/normalize_suppliers.py
python modules/04_supplier_matching/notebooks/supplier_analysis.py
python modules/04_supplier_matching/evaluate_matching.py
```

`create_evaluation_sample.py` only needs to run once. Its output is the labelled answer key, which is committed.

Run the tests (76 tests; 10 more API tests are in `tests/integration/test_supplier_review_api.py` and `test_supplier_evaluation_api.py` at the repo root):

```powershell
python -m pytest modules/04_supplier_matching/tests -v
```

## In the app

The **Supplier Matching** page has two views, switched at the top right:

- **Review:** the review workspace.
  - **To review:** pairs still waiting for a decision, with **Same** and **Different** buttons, match-strength filters, search and pagination. After each decision a message offers **Undo**.
  - **My decisions:** every pair you decided, newest first. Change or undo any decision.
- **Results:** precision and recall against the targets, then three tabs: **Cut-off** (a chart of how the cut-off trades precision against recall, before 80 and chosen 90), **Mistakes** (every mistake with the reason) and **Master names** (the searchable master-name table).

**API** (`backend/app/routers/supplier_matching.py`) reads the CSVs in `reports/` and applies the saved decisions:

| Endpoint | What it returns |
|---|---|
| `GET /api/supplier-matching/summary` | Counts, pending reviews, confirmed and rejected matches |
| `GET /api/supplier-matching/candidates` | Fuzzy candidates, filterable by `search`, `match_category`, `min_score` and `status`, paginated |
| `GET /api/supplier-matching/collisions` | Exact name collisions, filterable by `search` and `status`, paginated |
| `GET /api/supplier-matching/categories` | Candidate counts per category |
| `GET /api/supplier-matching/decisions` | Every saved decision, newest first. Filter with `decision` (`all`, `same`, `different`) and `search`; paginated. A decision whose pair has left the report is still listed (`in_report: false`) so it can be undone. |
| `POST /api/supplier-matching/review` | Save, change or undo a decision. Body: `pair_type` (`candidate` or `collision`), `uei_1`, `uei_2`, `decision` (`same`, `different` or `pending` to undo) and an optional `note`. |
| `GET /api/supplier-matching/evaluation` | Precision and recall at the chosen and original cut-offs, the targets, per-group results, the full cut-off trade-off and every mistake with its reason |
| `GET /api/supplier-matching/master-names` | Companies with their master name and original records. `search`, `merged_only` (default `true`), `limit`, `offset`. |

`status` is one of `all`, `pending`, `reviewed`, `same` or `different`. Decisions are saved in `data/reviews/review_decisions.csv`, keyed by pair type and the two UEIs. They are kept apart from `reports/`, so re-running the pipeline never erases them. The file is git-ignored because it is user data.

## Key decisions

- **Precision over recall.** A wrong merge hides a real supplier inside another one's spend, so the cut-off is set where the sample has no wrong merges.
- **Never merge without a traceable reason.** Every link in the master table says why it was made (`linked_by`).
- **Keep the original data.** Original names, UEIs and legal suffixes stay next to the cleaned name.
- **Legal suffixes don't decide a match.** "ABC INC" and "ABC LLC" are the same name for matching, but the suffix is shown to reviewers.
- **The answer key is protected.** The sample script refuses to overwrite labels.

## Possible extensions

- Use confirmed matches to roll up supplier spend by master name in Module 1.
- Add parent-company data (USAspending `recipient_parent_uei`) as a second signal for subsidiaries with different names, after cleaning its inconsistencies.
- Label a fresh sample of pairs to confirm the cut-off on data it wasn't chosen on.
