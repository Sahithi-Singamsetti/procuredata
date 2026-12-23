"""The word rules, the value checks and the 20 new files."""

from pathlib import Path
import sys

import pandas as pd
import pytest


MODULE_DIR = Path(__file__).resolve().parents[1]

if str(MODULE_DIR / "src") not in sys.path:
    sys.path.insert(0, str(MODULE_DIR / "src"))

from map_columns_rule_based import MIN_AUTO_MATCH_SCORE, map_columns_rule_based  # noqa: E402
from practice_headers import NOT_A_FIELD, PRACTICE_HEADERS  # noqa: E402
from rule_based_matcher import rule_based_match  # noqa: E402


def field_of(header):
    field, score, status = rule_based_match(header)
    return field if status == "matched" and score >= MIN_AUTO_MATCH_SCORE else None


@pytest.mark.parametrize("field", PRACTICE_HEADERS)
def test_practice_headers(field):
    assert {header: field_of(header) for header in PRACTICE_HEADERS[field]} == dict.fromkeys(PRACTICE_HEADERS[field], field)


def test_other_columns_are_left_alone():
    assert {h: field_of(h) for h in NOT_A_FIELD} == dict.fromkeys(NOT_A_FIELD)


def mapped(tmp_path, columns):
    path = tmp_path / "file.csv"
    pd.DataFrame(columns).to_csv(path, index=False)
    result = map_columns_rule_based(path)
    return dict(zip(result["original_header"], result["standard_field"].where(result["status"] == "matched", None)))


def test_count_is_a_quantity_only_when_the_numbers_agree(tmp_path):
    good = {"Count": range(1, 21), "Unit Price": [2.5] * 20, "Total Cost": [2.5 * n for n in range(1, 21)]}
    bad = {**good, "Total Cost": [7] * 20}

    assert mapped(tmp_path, good)["Count"] == "quantity"
    assert pd.isna(mapped(tmp_path, bad)["Count"])


def test_date_needs_dates_and_no_other_date_column(tmp_path):
    days = [f"2026-03-{n:02d}" for n in range(1, 21)]

    assert mapped(tmp_path, {"Date": days, "Qty": range(20)})["Date"] == "date"
    assert pd.isna(mapped(tmp_path, {"Date": ["soon"] * 20, "Qty": range(20)})["Date"])
    assert pd.isna(mapped(tmp_path, {"Date": days, "Delivery Date": days})["Date"])


def test_the_brief_target_is_met():
    results = pd.read_csv(MODULE_DIR / "results" / "rule_based_evaluation_results.csv")

    assert len(results) == 160
    assert results["correct"].mean() >= 0.90
    assert results.loc[results["status"] == "matched", "correct"].all()


def test_new_file_results_can_be_reproduced():
    key = pd.read_csv(MODULE_DIR / "data" / "new_test_answer_key.csv", keep_default_na=False)
    summary = pd.read_csv(MODULE_DIR / "results" / "new_test_summary.csv").set_index("method").loc["Rule-based"]
    right = wrong = 0

    for file_name, answers in key.groupby("file_name"):
        found = map_columns_rule_based(MODULE_DIR / "data" / "new_test" / file_name)
        expected = dict(zip(answers["original_header"], answers["standard_field"]))
        for row in found[found["status"] == "matched"].to_dict("records"):
            right += row["standard_field"] == expected[row["original_header"]]
            wrong += row["standard_field"] != expected[row["original_header"]]

    assert right == summary["mapped_correctly"]
    assert wrong == summary["mapped_wrong"] + summary["other_columns_wrongly_mapped"] == 0
