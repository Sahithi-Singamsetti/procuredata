# Module 5: Product Classification

**In simple words:** like putting supermarket items on the right shelf just by reading the label.

**Goal:** put each purchase description into the right category, with a confidence level (High / Medium / Low), and judge the model honestly.

**Status:** done, bonus included. The model, its evaluation, the Product Classification page in the React app, and the bonus comparison with sentence embeddings are all complete.

## Results at a glance

Measured on **1,705 test descriptions** that the model never saw while it was being built.

| | Accuracy on the test set |
|---|---:|
| Keyword rules (baseline) | 43.7% |
| TF-IDF + logistic regression (model) | **68.1%** |

| Confidence | Model probability | Share of answers | Right |
|---|---|---:|---:|
| **High** | ≥ 80% | 34% | **92.8%** |
| Medium | 55% – 80% | 26% | 72.1% |
| Low | < 55% | 40% | 44.0% |

**Done when** (from the brief):
- ✅ The model clearly beats the keyword baseline: 68.1% vs 43.7%, which is 24 points higher.
- ✅ High-confidence answers are right much more often than low-confidence ones: 93% vs 44%.

## Data

- **Source:** the [USAspending](https://www.usaspending.gov/download_center/custom_award_data) NASA FY2025 contract transactions used by Module 1 (`data/raw/spend_analytics/All_Contracts_PrimeTransactions_*.csv`, 21,051 transactions, downloaded 2 November 2026).
- **Fields used:**

| Field | Use |
|---|---|
| `award_id_piid` | Contract ID: one example per contract |
| `prime_award_base_transaction_description` | The text the classifiers read |
| `product_or_service_code` | The official Product and Service Code (PSC): **the right answer** |
| `product_or_service_code_description` | The code's official name, used to explain mistakes |

The PSC manual explains each code. Codes starting with a letter are services (A = research, D = IT services, R = support …). Codes starting with digits are products; the first two digits are the supply group (66 = instruments, 7A–7K and the old group 70 = IT products …). Groups 71–79 are furniture, office supplies, books, sports and cleaning goods, not IT.

## How it works

### Step 1: Build the labelled set

1. **One row per contract** (9,365 contracts): its base description and its most common product code.
2. **Codes → 17 categories.** There are about 500 detailed codes, too many to learn from about 9,000 examples, so they are grouped by the PSC manual's own structure (`src/product_categories.py`). The grouping uses only the code, never the description.
3. **Clean the text** (`src/description_cleaning.py`):
   - make it uppercase
   - remove contract numbers, dates, amounts, `IGF::OT::IGF` tags and punctuation
   - remove paperwork words (TASK, ORDER, CONTRACT, FY …) and common words (THE, AND …)

   For example, `TASK ORDER 144- DELL PowerEdge R760XS server (FY25)` becomes `DELL POWEREDGE SERVER`.
4. **Drop unusable rows.** Descriptions with fewer than 2 words left are dropped (100). Identical cleaned descriptions are kept once (741 removed), so the same text can never appear in both training and test.

Result: **8,524 labelled descriptions**.

| Category | Official codes | Test items |
|---|---|---:|
| Research & development | A… | 563 |
| IT services | D… | 268 |
| IT hardware & software | 7A–7K, 70 | 140 |
| Professional & admin support | R…, B… (special studies) | 239 |
| Architecture & engineering | C… | 52 |
| Construction | Y… | 41 |
| Facility operations & repair | Z…, M… | 35 |
| Equipment repair & inspection | J…, H…, K…, L…, N… | 55 |
| Utilities, security & housekeeping | S… | 22 |
| Transport & launch | V… | 16 |
| Education & training | U… | 16 |
| Instruments & lab equipment | 65, 66, 67 | 113 |
| Aircraft & space parts | 15–18 | 24 |
| Electronics & communications | 58–63 | 26 |
| Materials, fuels & chemicals | 68, 80, 83, 91, 93–96 | 32 |
| Machinery, tools & other goods | other product groups (including 71–79: furniture, office supplies …) | 46 |
| Other services | other letters (environmental, medical, leases, printing …) | 17 |

### Step 2: Split 80% / 20%

- 6,819 training and 1,705 test descriptions, with a random seed of 42.
- The split is stratified, so every category has the same share in both parts.
- **The test set is used once, for the final scores.** Every setting is chosen with 5-fold cross-validation on the training data: the model strength C, and the confidence cut-offs.

### Step 3: Baseline (keyword rules)

- Each category has a short list of words (`src/keyword_baseline.py`). For example, HELIUM, FUEL and METAL mean *Materials, fuels & chemicals*; SERVER, LAPTOP and LICENSE mean *IT hardware & software*.
- A description gets the category whose words it contains most often. With no keyword at all, it gets the most common category (*Research & development*).
- The lists were written once from the category definitions and **not tuned on the test set**.

**Test accuracy: 43.7%.**

### Step 4: Model (TF-IDF + logistic regression)

- **TF-IDF** turns each description into numbers. Each word and two-word phrase gets a weight that is high when the word is frequent in this description but rare across all descriptions.
- **Logistic regression** learns how much each word pushes a description towards each category. It returns a probability for every category, and the highest one is the answer.
- **Settings** (`src/classifier.py`):
  - single words and two-word phrases
  - words seen at least twice
  - balanced class weights, so small categories count too
  - C = 10, chosen from 1 / 3 / 10 / 30 by cross-validation on the training data
- **Speed:** training takes a few seconds and predicting under 0.1 ms per description.

**Test accuracy: 68.1%.**

We also tried adding character pieces (*char n-grams*) and turning class balancing off. Cross-validated accuracy changed by less than 1 point, so we kept the simpler model.

### Step 5: Confidence levels

The model's top probability becomes a level:

| Level | Probability | Meaning |
|---|---|---|
| High | ≥ 80% | Trust it |
| Medium | 55% – 80% | Probably right; spot-check |
| Low | < 55% | Send to a person |

**Why these cut-offs.** They come from cross-validated predictions on the **training** data (`reports/product_confidence_cutoffs.csv`), using two targets:

- **High** is the lowest probability where answers at or above it are right **at least 90%** of the time. On the training data, everything at 80% or higher was right 91.6% of the time, but from 75% it was just under 90% (89.8%).
- **Medium** is the lowest probability where the band between it and 80% is right **at least 70%** of the time. That is 55%.

On the untouched test set, the levels held up: 92.8%, 72.1% and 44.0% right.

### Step 6: Look at the mistakes

The most common mix-ups on the test set (`reports/product_confusion_pairs.csv`):

| Right answer | Model said | Mistakes | Why they get mixed up |
|---|---|---:|---|
| Research & development | Professional & admin support | 47 | Research contracts are full of words like SUPPORT, MANAGEMENT and ANALYSIS |
| IT hardware & software | IT services | 37 | Software **renewals** and maintenance subscriptions look like services |
| IT services | IT hardware & software | 29 | "Dell PowerEdge **maintenance**" names a product but is coded as a service |
| Professional & admin support | Research & development | 25 | Support contracts for science missions mention SCIENCE, MISSION and STUDY |
| Research & development | Instruments & lab equipment | 22 | Building a science instrument is R&D, but it mentions spectrometers and detectors |

**The main reasons:**

- **The categories overlap in real life.** A software renewal is both a product and a service. A science-mission support contract is both research and support.
- **NASA's own codes are not always consistent.** Similar purchases are sometimes coded differently. For example, "Oxford Instruments WDS upgrade" is coded as IT, so some "mistakes" are arguable.
- **Small product groups** (Electronics, Machinery, Aircraft parts: 24–46 test items each) have too few examples, and their descriptions often name a brand or part number rather than a common word.

**Accuracy by category** (`reports/product_category_accuracy.csv`):

| Category | Test items | Baseline | Model |
|---|---:|---:|---:|
| Research & development | 563 | 71.8% | **79.8%** |
| IT services | 268 | 34.0% | **81.3%** |
| IT hardware & software | 140 | 29.3% | **46.4%** |
| Professional & admin support | 239 | 39.3% | **69.5%** |
| Architecture & engineering | 52 | 28.8% | **71.2%** |
| Construction | 41 | 19.5% | **68.3%** |
| Facility operations & repair | 35 | 31.4% | **74.3%** |
| Equipment repair & inspection | 55 | 29.1% | **43.6%** |
| Utilities, security & housekeeping | 22 | 68.2% | **72.7%** |
| Transport & launch | 16 | 25.0% | **62.5%** |
| Education & training | 16 | 37.5% | **81.3%** |
| Instruments & lab equipment | 113 | 13.3% | **49.6%** |
| Aircraft & space parts | 24 | 0.0% | **41.7%** |
| Electronics & communications | 26 | **19.2%** | 15.4% |
| Materials, fuels & chemicals | 32 | 31.3% | **56.3%** |
| Machinery, tools & other goods | 46 | 10.9% | **26.1%** |
| Other services | 17 | 29.4% | **52.9%** |

The model beats the baseline in **16 of 17** categories. The exception is Electronics & communications, where it gets 4 of 26 right against the keyword rules' 5. Small categories move a lot from one item: in a category with 16–46 test items, each description is worth 2–6 points.

**10 example mistakes:** `reports/product_example_mistakes.csv`. There is one example for each of the 10 most common mix-ups, using the most confident wrong answer each time. Each has a reason, such as:

> Words like "dell", "poweredge" point to IT hardware & software, but the official code DA01 (IT and Telecom – Application Development Support Services) is IT services.

## In the app

Open **Product Classification** in the sidebar (`/product-classification`). The page has two views.

- **Classify**
  - Type descriptions, one per line, or click an example. You can also upload a CSV: the description column is found automatically and can be changed, and the first 2,000 rows are classified.
  - Each description gets a category with a **High / Medium / Low** badge, the runner-up category (when it has at least 5%) and the words behind the answer.
  - Filter by confidence and download the results as CSV.
- **Results**
  - Model vs keyword-rule accuracy.
  - Four tabs: **By category**, **Confidence** (the training curve behind the cut-offs and how each level did on the test set), **Mistakes** (the mix-ups and the 10 examples) and **Compare models** (the bonus).

API (`backend/app/routers/product_classification.py`, prefix `/api/product-classification`):

| Endpoint | What it returns |
|---|---|
| `GET /summary` | Headline scores, cut-offs, confidence levels, accuracy by category, the cut-off sweep |
| `GET /mistakes` | The most common mix-ups and the 10 example mistakes |
| `GET /comparison` | Bonus: keyword rules vs TF-IDF vs embeddings (accuracy, speed, size, cost) |
| `POST /classify` | Category, confidence, level, words and runner-ups for up to 200 typed descriptions |
| `POST /classify-file` | The same for a CSV upload (5 MB, first 2,000 rows), with counts per level and category |

Classifying needs the trained model, so run `classify_products.py` once first. Until then, the API answers 503 with that instruction.

## Run it

From the project root, with `.venv` activated:

```powershell
python modules/05_product_classification/classify_products.py
```

Optional bonus comparison (needs `fastembed`, which is in `requirements.txt`; the first run downloads a 65 MB model):

```powershell
python modules/05_product_classification/compare_embeddings.py
```

It prints each step and writes:

| File | What it holds |
|---|---|
| `data/processed/labelled_descriptions.csv` | The labelled set with its train / test split (not committed) |
| `models/product_classifier.joblib` | The trained model and cut-offs (not committed) |
| `reports/product_classification_metrics.csv` | Headline numbers: sizes, accuracies, settings, speed |
| `reports/product_category_accuracy.csv` | Accuracy by category (baseline and model) and model precision |
| `reports/product_confidence_levels.csv` | How often each confidence level is right on the test set |
| `reports/product_confidence_cutoffs.csv` | The training sweep the cut-offs were chosen from |
| `reports/product_confusion_pairs.csv` | Every mix-up between two categories, most common first |
| `reports/product_classification_mistakes.csv` | Every test mistake with the words that misled the model |
| `reports/product_example_mistakes.csv` | The 10 example mistakes |
| `reports/product_test_predictions.csv` | Every test prediction (baseline, model, confidence) |

## Tests

```powershell
python -m pytest modules/05_product_classification/tests/ -v
```

There are 64 module tests, plus 10 API tests in `tests/integration/test_product_classification_api.py`:
- **Unit tests:** categories, cleaning, keyword rules, the model, confidence levels and cut-off choice, and the evaluation helpers.
- **Integration tests:** they check that the committed reports meet the brief. The model beats the baseline by at least 10 points, the split is 80/20, High is right more often than Medium and Medium more often than Low, and there are 10 real example mistakes.

## Folder layout

```
05_product_classification/
├── classify_products.py          Steps 1-6: build, train, evaluate, write reports
├── compare_embeddings.py         Bonus: TF-IDF vs embeddings (accuracy, speed, cost)
├── src/
│   ├── product_categories.py     17 categories and the PSC → category rules
│   ├── description_cleaning.py   Text cleaning
│   ├── keyword_baseline.py       Keyword rules (baseline)
│   ├── classifier.py             TF-IDF + logistic regression, confidence levels
│   ├── embeddings.py             Bonus: sentence embeddings with fastembed
│   └── classifier_evaluation.py  Accuracy, category table, mix-ups, mistakes
├── tests/unit/ and tests/integration/
├── reports/                      Generated reports (committed)
├── data/processed/               Labelled set (generated, not committed)
└── models/                       Trained model and embedding model cache (not committed)
```

## Key decisions

- **Labels come from official codes, not hand labelling.** NASA's codes are the "right answers" the brief asks for. They are not perfect (see Step 6), but there are thousands of them and they are independent of this project.
- **One description per contract.** Contract changes repeat the same base text, and keeping them would let the same text appear in both training and test.
- **Balanced class weights.** Research & development is a third of the data, so without balancing the model leans towards it. Balancing gives small categories a fair chance, and overall accuracy is almost the same either way.
- **Simple model first.** TF-IDF + logistic regression is fast, explainable (we can show which words drove each answer) and clearly beats the baseline.

## Bonus: embeddings vs TF-IDF

The brief's bonus: try embeddings or an approved AI model, and compare accuracy, speed and cost.

**What embeddings are.** An embedding model reads a whole description and turns it into 384 numbers that capture its *meaning*. So "laptop computers" and "notebook PCs" end up close together even though they share no words. TF-IDF only counts the exact words.

**Setup** (`compare_embeddings.py`, `src/embeddings.py`):
- **Model:** `BAAI/bge-small-en-v1.5`, a small open embedding model, run locally on the CPU through `fastembed`. It needs no API key and costs nothing per use. It is downloaded once (65 MB) into `models/fastembed_cache/`.
- **Text:** descriptions are only lightly cleaned for it: lower-cased, with tags and contract numbers removed. It reads whole sentences, so the words and their order are kept.
- **Fair comparison:** the same labelled set, the same 80/20 split and the same 1,705 test descriptions as the main model. Each approach chooses its setting C by cross-validation on the training data.
- **Approaches:** four were compared. The last one puts the TF-IDF words and the embedding numbers side by side in one model.

| Approach | Test accuracy | High confidence (≥ 80%) | Speed per description | Size | Cost |
|---|---:|---|---:|---:|---|
| Keyword rules | 43.7% | – | instant | – | Free |
| **TF-IDF** (in use) | 68.1% | 92.8% right, 34% of answers | under 0.1 ms | 2 MB | Free |
| Embeddings | 61.8% | 91.8% right, 27% of answers | 15.5 ms | 64 MB | Free |
| **TF-IDF + embeddings** | **71.0%** | 92.9% right, **43%** of answers | 15.5 ms | 66 MB | Free |

Speeds were measured on this project's laptop CPU. Most of the time for the embedding approaches is spent turning the text into numbers.

**What we learned:**
- **Embeddings alone are worse than TF-IDF** (61.8% vs 68.1%). NASA descriptions are full of exact technical terms ("SBIR", "custodial", "helium") that TF-IDF matches directly, and a general-purpose model blurs them.
- **Together they are best:** 71.0%, which is **+2.9 points**. More answers also reach High confidence (43% vs 34%) and stay as reliable. The meaning helps most where descriptions use brand names and varied wording. For example, Equipment repair rose from 44% to 53%, Machinery from 26% to 33%, and Education from 81% to 94% (`reports/product_model_comparison_by_category.csv`).
- **The cost is speed and setup.** Each description takes over 100× longer (about 15 ms vs under 0.1 ms), a 2,000-row CSV takes about 30 s instead of under 1 s, and every computer running the app would need the 65 MB model download.

**Decision:** the app keeps **TF-IDF + logistic regression**. It is fast, has no download, and can show the words behind each answer. If accuracy matters more than speed later on, the combined model is the next step: it is a drop-in change, already measured here. An approved hosted AI model (such as a Claude model through its API) was not tried. It would need mentor approval and an API key, and it costs money per description.

The app shows this comparison under **Results → Compare models**.

Reports:

| File | What it holds |
|---|---|
| `reports/product_model_comparison.csv` | One row per approach: accuracy, macro F1, confidence levels, speed, size, cost |
| `reports/product_model_comparison_by_category.csv` | Test accuracy per category for every approach |
