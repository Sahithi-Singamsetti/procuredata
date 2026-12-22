"""
Module 7: pull the brand and part number out of a description, two ways, and
score both on the same 300 rows.

Output: data/generated/
          test_descriptions_300.csv      the 300 fake descriptions with the answer key
          practice_descriptions.csv      what Method B learned from
        models/part_number_model/        the trained Method B (git-ignored)
        reports/
          method_comparison.csv          accuracy, speed and cost, side by side
          accuracy_by_situation.csv      where each method does well or badly
          extraction_predictions.csv     all 300 rows with both answers
          extraction_metrics.csv         who got which rows right, and the luck check
          extraction_failures.csv        every wrong value with its cause
          failure_reasons.csv            the causes counted, with one example each
          recommendation.md              the one-paragraph recommendation

Run from the project root (about 1 minute; needs spaCy: pip install -r requirements.txt):
    python modules/07_part_number_extraction/compare_methods.py
"""

from pathlib import Path
import statistics
import sys
import time

import pandas as pd


MODULE_DIR = Path(__file__).resolve().parent
SRC_DIR = MODULE_DIR / "src"

if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

import model_method  # noqa: E402
import regex_method  # noqa: E402
from failure_reasons import list_failures  # noqa: E402
from generate_descriptions import SITUATIONS, make_practice_set, make_test_set  # noqa: E402
from scoring import chance_of_luck, judge, likely_range  # noqa: E402


DATA_DIR = MODULE_DIR / "data" / "generated"
REPORT_DIR = MODULE_DIR / "reports"
MODEL_DIR = MODULE_DIR / "models" / "part_number_model"

REPEATS = 7  # speed is the middle of 7 runs


def time_per_item(extract, texts):
    extract(texts)  # warm up
    runs = []
    for _ in range(REPEATS):
        started = time.perf_counter()
        extract(texts)
        runs.append(time.perf_counter() - started)
    return statistics.median(runs) / len(texts) * 1000


def add_answers(table, prefix, answers):
    table[f"{prefix}_brand"] = [a["brand"] for a in answers]
    table[f"{prefix}_part_number"] = [a["part_number"] for a in answers]
    table[f"{prefix}_brand_result"] = [judge(t, a["brand"]) for t, a in zip(table["brand"], answers)]
    table[f"{prefix}_part_result"] = [judge(t, a["part_number"]) for t, a in zip(table["part_number"], answers)]
    table[f"{prefix}_right"] = table[f"{prefix}_brand_result"].eq("right") & table[f"{prefix}_part_result"].eq("right")


def scores(table, prefix):
    right, total = int(table[f"{prefix}_right"].sum()), len(table)
    low, high = likely_range(right, total)
    return {
        "both_right": right,
        "accuracy": round(right / total, 4),
        "likely_low": round(low, 4),
        "likely_high": round(high, 4),
        "brand_accuracy": round(table[f"{prefix}_brand_result"].eq("right").mean(), 4),
        "part_accuracy": round(table[f"{prefix}_part_result"].eq("right").mean(), 4),
        "missed": int((table[f"{prefix}_brand_result"].eq("missed") | table[f"{prefix}_part_result"].eq("missed")).sum()),
        "wrong_or_made_up": int(
            (table[f"{prefix}_brand_result"].isin(["wrong", "made_up"]) | table[f"{prefix}_part_result"].isin(["wrong", "made_up"])).sum()
        ),
    }


def count_reasons(failures):
    return (
        failures.groupby(["method", "field", "reason"], sort=False)
        .agg(
            times=("id", "size"),
            example=("description", "first"),
            answer=("answer", "first"),
            found=("found", "first"),
        )
        .reset_index()
        .sort_values(["method", "times"], ascending=[False, False])
    )


def write_recommendation(comparison, by_situation, chance):
    a, b = comparison.set_index("key").loc["rules"], comparison.set_index("key").loc["model"]
    new = by_situation.set_index("situation").loc["new_brand"]
    luck = "The gap is too large to be luck" if chance < 0.01 else "The gap could still be luck"

    return (
        f"Use Method A, the brand list with patterns. On the same 300 descriptions it got both the brand and the "
        f"part number right in {a.accuracy:.1%}, against {b.accuracy:.1%} for the trained model. {luck}. It is also "
        f"about {b.ms_per_item / a.ms_per_item:.0f} times faster, needs no training examples, and can say why it gave each "
        f"answer. Both are free to run. Its one big weakness is a brand that is not on the list: it got "
        f"{new.rules_right} of {new.rows} of those rows right, and the model got {new.model_right}. So keep the list up to date, and "
        f"send descriptions with no brand found to a person. The model could be worth another look once there are "
        f"real, hand-checked descriptions to train it on: it learned from made-up sentences and struggled "
        f"when the wording changed.\n"
    )


def main():
    test, practice = make_test_set(), make_practice_set()
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    REPORT_DIR.mkdir(parents=True, exist_ok=True)
    test.to_csv(DATA_DIR / "test_descriptions_300.csv", index=False, encoding="utf-8")
    practice.to_csv(DATA_DIR / "practice_descriptions.csv", index=False, encoding="utf-8")

    print(f"Training Method B on {len(practice):,} practice descriptions...")
    started = time.perf_counter()
    nlp = model_method.train(practice.to_dict("records"))
    train_seconds = time.perf_counter() - started
    nlp.to_disk(MODEL_DIR)

    texts = test["description"].tolist()
    table = test.copy()
    add_answers(table, "rules", regex_method.extract_many(texts))
    add_answers(table, "model", model_method.extract_many(nlp, texts))

    comparison = pd.DataFrame(
        [
            {
                "key": "rules",
                "method": "A: Brand list + patterns",
                **scores(table, "rules"),
                "ms_per_item": round(time_per_item(regex_method.extract_many, texts), 4),
                "train_seconds": 0,
                "examples_needed": 0,
                "size_mb": round(sum((SRC_DIR / f).stat().st_size for f in ("regex_method.py", "brand_names.py")) / 1e6, 3),
                "running_cost_usd": 0,
                "upkeep": "Add each new brand and new pattern by hand",
            },
            {
                "key": "model",
                "method": "B: Trained model (spaCy)",
                **scores(table, "model"),
                "ms_per_item": round(time_per_item(lambda t: model_method.extract_many(nlp, t), texts), 4),
                "train_seconds": round(train_seconds, 1),
                "examples_needed": len(practice),
                "size_mb": round(sum(f.stat().st_size for f in MODEL_DIR.rglob("*") if f.is_file()) / 1e6, 1),
                "running_cost_usd": 0,
                "upkeep": "Label new examples and train again",
            },
        ]
    )

    by_situation = (
        table.groupby("situation")
        .agg(rows=("id", "size"), rules_right=("rules_right", "sum"), model_right=("model_right", "sum"))
        .reindex(SITUATIONS)
        .reset_index()
    )
    by_situation.insert(1, "label", by_situation["situation"].map(SITUATIONS))

    rules, model = table["rules_right"], table["model_right"]
    only_rules, only_model = int((rules & ~model).sum()), int((model & ~rules).sum())
    metrics = pd.DataFrame(
        {
            "metric": ["descriptions", "both_methods_right", "only_rules_right", "only_model_right", "neither_right", "chance_of_luck"],
            "value": [len(table), int((rules & model).sum()), only_rules, only_model, int((~rules & ~model).sum()), round(chance_of_luck(only_rules, only_model), 6)],
        }
    )

    failures = pd.DataFrame(list_failures(table, "rules") + list_failures(table, "model"))
    failures.to_csv(REPORT_DIR / "extraction_failures.csv", index=False, encoding="utf-8")
    reasons = count_reasons(failures)
    reasons.to_csv(REPORT_DIR / "failure_reasons.csv", index=False, encoding="utf-8")
    recommendation = write_recommendation(comparison, by_situation, chance_of_luck(only_rules, only_model))
    (REPORT_DIR / "recommendation.md").write_text(recommendation, encoding="utf-8")

    comparison.to_csv(REPORT_DIR / "method_comparison.csv", index=False)
    by_situation.to_csv(REPORT_DIR / "accuracy_by_situation.csv", index=False)
    table.to_csv(REPORT_DIR / "extraction_predictions.csv", index=False, encoding="utf-8")
    metrics.to_csv(REPORT_DIR / "extraction_metrics.csv", index=False)

    print(comparison.set_index("method").T.to_string())
    print(by_situation.drop(columns="situation").to_string(index=False))
    print(metrics.to_string(index=False))
    print(reasons[["method", "reason", "times"]].to_string(index=False))
    print(recommendation)


if __name__ == "__main__":
    main()
