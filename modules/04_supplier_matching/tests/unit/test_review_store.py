import sys
from pathlib import Path

import pandas as pd
import pytest

# Add Module 4 source directory to Python path
PROJECT_ROOT = Path(__file__).resolve().parents[2]
SRC_PATH = PROJECT_ROOT / "src"

sys.path.insert(0, str(SRC_PATH))

from review_store import (
    apply_decisions,
    filter_by_status,
    list_decisions,
    load_decisions,
    pair_key,
    save_decision,
)


@pytest.fixture
def pairs():
    return pd.DataFrame(
        {
            "supplier_name_1": ["ABB INC.", "BOEING", "LOCKHEED"],
            "uei_1": ["AAA", "CCC", "EEE"],
            "uei_2": ["BBB", "DDD", "FFF"],
            "review_status": ["Needs Human Review"] * 3,
        }
    )


def test_pair_key_ignores_order():
    assert pair_key("B", "A") == pair_key("A", "B") == "A|B"


def test_missing_file_means_no_decisions(tmp_path):
    df = load_decisions(tmp_path / "missing.csv")
    assert df.empty
    assert "decision" in df.columns


def test_save_and_apply_decisions(tmp_path, pairs):
    path = tmp_path / "reviews" / "decisions.csv"
    save_decision(path, "candidate", "AAA", "BBB", "same", "Same parent company")
    # Saved with the UEIs reversed: still the same pair.
    save_decision(path, "candidate", "DDD", "CCC", "different")

    result = apply_decisions(pairs, load_decisions(path), "candidate")

    assert list(result["decision"]) == ["same", "different", "pending"]
    assert list(result["review_status"]) == [
        "Confirmed Match",
        "Not a Match",
        "Needs Human Review",
    ]
    assert result.loc[0, "decision_note"] == "Same parent company"


def test_new_decision_replaces_old_one(tmp_path, pairs):
    path = tmp_path / "decisions.csv"
    save_decision(path, "candidate", "AAA", "BBB", "same")
    save_decision(path, "candidate", "AAA", "BBB", "different")

    saved = load_decisions(path)
    assert len(saved) == 1
    assert saved.loc[0, "decision"] == "different"


def test_pending_clears_a_decision(tmp_path, pairs):
    path = tmp_path / "decisions.csv"
    save_decision(path, "candidate", "AAA", "BBB", "same")
    save_decision(path, "candidate", "AAA", "BBB", "pending")

    assert load_decisions(path).empty


def test_decisions_are_kept_per_pair_type(tmp_path, pairs):
    path = tmp_path / "decisions.csv"
    save_decision(path, "collision", "AAA", "BBB", "same")

    result = apply_decisions(pairs, load_decisions(path), "candidate")
    assert result.loc[0, "decision"] == "pending"


def test_filter_by_status(tmp_path, pairs):
    path = tmp_path / "decisions.csv"
    save_decision(path, "candidate", "AAA", "BBB", "same")
    result = apply_decisions(pairs, load_decisions(path), "candidate")

    assert len(filter_by_status(result, "all")) == 3
    assert len(filter_by_status(result, "pending")) == 2
    assert len(filter_by_status(result, "reviewed")) == 1
    assert len(filter_by_status(result, "same")) == 1
    assert len(filter_by_status(result, "different")) == 0


@pytest.mark.parametrize(
    "pair_type, decision, uei_2",
    [
        ("unknown", "same", "BBB"),
        ("candidate", "maybe", "BBB"),
        ("candidate", "same", ""),
    ],
)
def test_invalid_input_is_rejected(tmp_path, pair_type, decision, uei_2):
    with pytest.raises(ValueError):
        save_decision(tmp_path / "d.csv", pair_type, "AAA", uei_2, decision)


def _report():
    return pd.DataFrame(
        {
            "supplier_name_1": ["ABB INC.", "BOEING"],
            "supplier_name_2": ["ABB INC", "BOEING CO"],
            "uei_1": ["AAA", "CCC"],
            "uei_2": ["BBB", "DDD"],
            "final_score": [98.0, 91.5],
            "match_category": ["Near-Exact Match", "Strong Fuzzy Match"],
        }
    )


def test_apply_decisions_adds_decided_at(tmp_path, pairs):
    path = tmp_path / "decisions.csv"
    saved = save_decision(path, "candidate", "AAA", "BBB", "same")

    result = apply_decisions(pairs, load_decisions(path), "candidate")

    assert result.loc[0, "decided_at"] == saved["decided_at"]
    assert result.loc[1, "decided_at"] == ""


def test_list_decisions_joins_supplier_details_newest_first(tmp_path):
    path = tmp_path / "decisions.csv"
    save_decision(path, "candidate", "AAA", "BBB", "same")
    save_decision(path, "candidate", "DDD", "CCC", "different")
    decisions = load_decisions(path)
    decisions.loc[decisions["pair_key"] == "AAA|BBB", "decided_at"] = "2026-01-01T09:00:00+00:00"
    decisions.loc[decisions["pair_key"] == "CCC|DDD", "decided_at"] = "2026-01-02T09:00:00+00:00"

    listed = list_decisions(decisions, {"candidate": _report()})

    assert list(listed["supplier_name_1"]) == ["BOEING", "ABB INC."]
    # The UEIs follow the report's order even though the decision was saved reversed.
    assert listed.loc[0, "uei_1"] == "CCC"
    assert listed.loc[0, "match_category"] == "Strong Fuzzy Match"
    assert listed["in_report"].all()


def test_list_decisions_filters_by_decision_and_search(tmp_path):
    path = tmp_path / "decisions.csv"
    save_decision(path, "candidate", "AAA", "BBB", "same")
    save_decision(path, "candidate", "CCC", "DDD", "different")
    decisions = load_decisions(path)
    reports = {"candidate": _report()}

    assert list(list_decisions(decisions, reports, "same")["uei_1"]) == ["AAA"]
    assert list(list_decisions(decisions, reports, search="boeing")["uei_1"]) == ["CCC"]
    assert list_decisions(decisions, reports, search="nothing-like-this").empty


def test_list_decisions_keeps_pairs_missing_from_the_report(tmp_path):
    path = tmp_path / "decisions.csv"
    save_decision(path, "collision", "XXX", "YYY", "same")

    listed = list_decisions(load_decisions(path), {"candidate": _report(), "collision": pd.DataFrame()})

    assert len(listed) == 1
    assert not listed.loc[0, "in_report"]
    assert listed.loc[0, "supplier_name_1"] is None


def test_list_decisions_rejects_unknown_filter():
    with pytest.raises(ValueError):
        list_decisions(load_decisions(Path("missing.csv")), {}, "pending")
