# Module 7: Part Number Extraction

Finds the **brand** and the **part number** in a free-text description, like a highlighter pen:

> **Bosch** 20V drill **BX771C2** with case → Bosch, BX771C2

It does this in two ways and compares them fairly on the same 300 descriptions.

## The two methods

| | How it works |
|---|---|
| **A: Brand list + patterns** (`regex_method.py`) | Looks each brand up in a list. Finds part numbers by their shape: first after a label such as `P/N`, then any code that mixes letters and digits. Skips sizes (`20V`), order numbers, serial numbers and years |
| **B: Trained model** (`model_method.py`) | A small spaCy model (named-entity recognition). Nobody writes rules: it learns from 2,700 practice sentences where the answers are marked |

## Results

| | A: Brand list + patterns | B: Trained model |
|---|---:|---:|
| **Brand and part number both right** | **78.7%** (236 of 300) | **49.7%** (149 of 300) |
| Likely range (95%) | 73.7–82.9% | 44.1–55.3% |
| Brand right | 88.0% | 78.3% |
| Part number right | 89.0% | 64.3% |
| Time per description | about 0.04 ms | about 0.8 ms |
| Cost to run | Free | Free |
| Practice examples needed | None | 2,700 |
| Training time | None | about 45 seconds |
| Upkeep | Add new brands and patterns by hand | Label new examples and train again |

Only A was right on 109 rows, only B on 22. A gap that size is not luck (exact McNemar test, p < 0.001).

**Recommendation:** in `reports/recommendation.md`. In short: use Method A, keep its brand list up to date, and send descriptions with no brand found to a person.

## When each one fails

**Method A** (`reports/failure_reasons.csv`):

| Cause | Times | Example |
|---|---:|---|
| The brand is not on its list | 30 | `Charge amplifier spares, Ametek 3961F` |
| The part number is very short (under 4 characters) | 14 | `Instron T31 hydrocarbon analyzer` |
| It took a size it has no pattern for | 11 | `1080P` |
| The part number was typed with a space inside | 8 | `ZEISS 5N0 144` |
| Two brands: it picked the one the item is for | 6 | `ABB SYSTEM UPGRADE WITH INSTRON RCB934-7681…` |

**Method B** fails when the wording differs from its practice sentences. It misses the part number (58 times), takes an ordinary word as the brand (42), takes a size or another word as the part number (20), or marks extra words with the part number (17).

**Where B is better:** brands neither method had seen. B got 14 of 30 right, A got 0, because a list can't know a brand that isn't on it.

## On real NASA descriptions

The 300 are made up, so the methods were also run on random product purchases from NASA's FY2025 contracts (`check_real_data.py`). The right answers were written by reading each description before any method ran.

**First check (200 contracts), nothing changed:** Method A 62.5%, Method B 32.5%. Always leaving both blank would score 53.5%, because many real descriptions name no brand or part number. Method A was careful but its list of 60 brands was too short: it found 32 of 90 brands.

**So the brand list was grown from 60 to 407 names** (`build_brand_list.py`):

- **Module 4's clean supplier names** (293): a name is kept only if at least half of the descriptions it appears in are that supplier's own contracts. That keeps *Quintron* and drops everyday words like *Space*. Universities and similar were removed, and a short list of everyday words by hand.
- **Brands read in the first check** (54), such as HP and Kodak.

**Second check (200 other contracts).** The longer list was finished before these were read, and they were left out when it was built:

| | A: longer list (in the app) | A: first list | B: Trained model |
|---|---:|---:|---:|
| **Both right** | **73.5%** (147) | 67.0% (134) | 33.0% (66) |
| Brands found | 42 of 77 | 25 of 77 | 45 of 77 |
| Part numbers found | 30 of 35 | 30 of 35 | 19 of 35 |
| When it names a brand, it is right | 95% | 100% | 31% |
| Gave an answer where there is none | 14 times | 13 times | 91 times |

Always leaving both blank would score 55.5% here. The longer list was better on 13 descriptions and worse on none (exact McNemar test, p < 0.001).

**What is still missed:** brands not on the list yet, such as Nvidia, IBM and Andor. Compare lists only within the same check: the two samples are not equally hard.

The answers in both checks were written by Claude and should be checked by a person. Method A's equipment brands come from this same NASA data, so its brand score may be a little generous.

The 300-description comparison above still uses the first list. The longer one contains some of the brands that were held back there as "new", so it can't be tested fairly on those 300.

## The data

Everything is made up by `src/generate_descriptions.py`, so the right answer is always known.

- **300 test descriptions** (`data/generated/test_descriptions_300.csv`): 30 for each of 10 situations, such as simple, labelled, sizes that look like part numbers, only digits, two brands, messy typing, and brand or part number missing.
- **2,700 practice descriptions** (`practice_descriptions.csv`): Method B learned from these, and Method A's rules were adjusted on them. They use other sentence patterns and items, and 40% use invented brand names so the model can't just memorise a list.
- **Real brand names** from two places: equipment brands that appear in NASA's contracts (Module 5's data), and food brands from [Open Food Facts](https://openfoodfacts.org) (downloaded 22 December 2026) (Open Database License).

## How the comparison was kept fair

1. Same 300 rows, same scoring (`src/scoring.py`). Capitals, spaces and dashes are ignored.
2. Both methods start with the same known brands. 15 brands were held back as "new" for both.
3. **The first test was thrown away.** Method A's rules had been written after that test and knew some of its sizes, and Method B's practice sentences were too narrow. Those rows were moved into practice, both methods were improved and then locked.
4. Only then were the final 300 written, copying the wording of real NASA contracts. Each method was scored on them once, and nothing was tuned afterwards.

## Limits

- The descriptions are made up, and the same project wrote the practice sentences, the rules and the test. Accuracy on real purchases is lower: see the section above.
- The 10 situations are equally common here. Real data has more simple cases and fewer hard ones.
- Method B is a small model trained from scratch. A larger pre-trained model, or real labelled descriptions, could do better.
- Each method gives one brand and one part number per description, even if the text has more.

## Run it

From the project root (about 1 minute):

```powershell
python modules/07_part_number_extraction/compare_methods.py
```

Then, for the real NASA descriptions (a few seconds each):

```powershell
python modules/07_part_number_extraction/build_brand_list.py
python modules/07_part_number_extraction/check_real_data.py
```

The first script writes the data, trains Method B (saved to `models/part_number_model/`, not in Git) and rewrites every report. The speeds change a little on each run.

## In the app

**Part Numbers** page (`/part-numbers`):

- **Try it:** type descriptions and see the brand and part number marked in the text, with the rule that found the part number. Switch between the two methods and see where they differ.
- **Results:** the comparison and recommendation, accuracy by situation, when each method fails, all 300 descriptions, and the check on real NASA data.

API: `/api/part-number-extraction/` with `GET /summary`, `GET /predictions`, `GET /real-data` and `POST /extract`. Without the trained model, `/extract` still answers with Method A.

## Files

```
compare_methods.py             Makes the data, trains, scores and writes the reports
build_brand_list.py            Grows the brand list from Module 4's supplier names
check_real_data.py             The two checks on real NASA descriptions
data/input/                    brand_list, nasa_answer_key, nasa_second_sample
src/brand_names.py             Known and new brands, with their sources
src/practice_sentences.py      Building blocks for the practice descriptions
src/exam_sentences.py          Building blocks for the 300 test descriptions
src/generate_descriptions.py   Turns the building blocks into descriptions with answers
src/regex_method.py            Method A
src/model_method.py            Method B
src/scoring.py                 Right, missed, wrong or made up; likely range; luck check
src/failure_reasons.py         Why an answer was not right
reports/                       method_comparison, accuracy_by_situation, failure_reasons,
                               extraction_failures, extraction_predictions,
                               extraction_metrics, recommendation.md,
                               real_data_* (first check), real_data_second_*
tests/                         Unit and integration tests
```
