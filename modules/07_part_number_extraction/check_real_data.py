"""
Module 7 extra: how well do both methods work on real NASA descriptions?

Two checks, each on 200 random product purchases from NASA's FY2025 contracts:

  1. first    data/input/nasa_answer_key.csv
              Both methods exactly as in the 300-description test. It showed
              that Method A's brand list was too short.
  2. second   data/input/nasa_second_sample.csv
              Other contracts. Compares the original brand list with the longer
              one (build_brand_list.py), which was finished before this sample
              was read.

The answers were written by reading each description BEFORE any method ran.
"|" separates answers that all count as right, and "(blank)" means leaving it
empty is also fine. Hand-made: never regenerate these files.

Output: reports/real_data_scores.csv, real_data_predictions.csv,
        real_data_second_scores.csv, real_data_second_predictions.csv

Run after compare_methods.py, from the project root (a few seconds):
    python modules/07_part_number_extraction/check_real_data.py
"""

from pathlib import Path
import sys

import pandas as pd


MODULE_DIR = Path(__file__).resolve().parent
SRC_DIR = MODULE_DIR / "src"

if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

import model_method  # noqa: E402
import regex_method  # noqa: E402
from scoring import chance_of_luck, judge_any, likely_range  # noqa: E402


INPUT_DIR = MODULE_DIR / "data" / "input"
BRAND_LIST = INPUT_DIR / "brand_list.csv"
MODEL_DIR = MODULE_DIR / "models" / "part_number_model"
REPORT_DIR = MODULE_DIR / "reports"


def score(table, method):
    brand, part = table[f"{method}_brand_result"], table[f"{method}_part_result"]
    # Rows that clearly name one: where blank is also accepted, finding nothing is no success.
    has_brand, has_part = (table[c].ne("") & ~table[c].str.contains("(blank)", regex=False) for c in ("brand", "part_number"))
    gave_brand, gave_part = table[f"{method}_brand"].ne(""), table[f"{method}_part_number"].ne("")
    right = int(table[f"{method}_right"].sum())
    low, high = likely_range(right, len(table))

    return {
        "method": method,
        "descriptions": len(table),
        "both_right": right,
        "accuracy": round(right / len(table), 4),
        "likely_low": round(low, 4),
        "likely_high": round(high, 4),
        "with_brand": int(has_brand.sum()),
        "brand_found": int((brand.eq("right") & has_brand).sum()),
        "with_part": int(has_part.sum()),
        "part_found": int((part.eq("right") & has_part).sum()),
        "brand_given": int(gave_brand.sum()),
        "brand_given_right": int((brand.eq("right") & gave_brand).sum()),
        "part_given": int(gave_part.sum()),
        "part_given_right": int((part.eq("right") & gave_part).sum()),
        "made_up": int((brand.eq("made_up") | part.eq("made_up")).sum()),
    }


def check(key_file, methods, report_name):
    """methods: name -> a function from texts to answers."""

    table = pd.read_csv(key_file, keep_default_na=False, dtype=str)
    texts = table["description"].tolist()

    for method, extract_many in methods.items():
        found = extract_many(texts)
        table[f"{method}_brand"] = [a["brand"] for a in found]
        table[f"{method}_part_number"] = [a["part_number"] for a in found]
        table[f"{method}_brand_result"] = [judge_any(k, a["brand"]) for k, a in zip(table["brand"], found)]
        table[f"{method}_part_result"] = [judge_any(k, a["part_number"]) for k, a in zip(table["part_number"], found)]
        table[f"{method}_right"] = table[f"{method}_brand_result"].eq("right") & table[f"{method}_part_result"].eq("right")

    scores = pd.DataFrame([score(table, method) for method in methods])
    scores.to_csv(REPORT_DIR / f"{report_name}_scores.csv", index=False)
    table.drop(columns=[c for c in table if c.startswith("nothing")]).to_csv(
        REPORT_DIR / f"{report_name}_predictions.csv", index=False, encoding="utf-8"
    )
    print(f"\n{key_file.name}\n{scores.set_index('method').T.to_string()}")
    return table


def main():
    if not (MODEL_DIR / "meta.json").exists():
        raise SystemExit("Run compare_methods.py first: it trains Method B.")

    nlp = model_method.load(MODEL_DIR)
    longer_list = regex_method.load_brand_list(BRAND_LIST)

    original = {
        "rules": regex_method.extract_many,
        "model": lambda texts: model_method.extract_many(nlp, texts),
        # Always leaving both blank: the score a useless method would get.
        "nothing": lambda texts: [{"brand": "", "part_number": ""}] * len(texts),
    }
    check(INPUT_DIR / "nasa_answer_key.csv", original, "real_data")

    longer = {"longer": lambda texts: regex_method.extract_many(texts, longer_list), **original}
    second = check(INPUT_DIR / "nasa_second_sample.csv", longer, "real_data_second")
    only_longer = int((second["longer_right"] & ~second["rules_right"]).sum())
    only_original = int((second["rules_right"] & ~second["longer_right"]).sum())
    print(f"\nOnly the longer list right: {only_longer}, only the original: {only_original}, "
          f"chance of luck {chance_of_luck(only_longer, only_original):.4f}")


if __name__ == "__main__":
    main()
