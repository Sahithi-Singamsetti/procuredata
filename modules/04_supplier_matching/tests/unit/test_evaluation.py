import sys
from pathlib import Path

import pandas as pd
import pytest

MODULE_DIR = Path(__file__).resolve().parents[2]
SRC_PATH = MODULE_DIR / "src"

if str(SRC_PATH) not in sys.path:
    sys.path.insert(0, str(SRC_PATH))

from evaluation import (  # noqa: E402
    build_master_table,
    cutoff_sweep,
    explain_mistake,
    outcome_label,
    precision_recall,
    validate_answer_key,
)
from matching import (  # noqa: E402
    MATCH_THRESHOLD,
    REVIEW_THRESHOLD,
    calculate_idf_weights,
    is_predicted_match,
    score_supplier_pair,
)


# --------------------------------------------------
# Precision and recall
# --------------------------------------------------

def test_precision_and_recall_counts():
    actual = [True, True, True, False, False]
    predicted = [True, True, False, True, False]

    result = precision_recall(actual, predicted)

    assert result["true_positives"] == 2
    assert result["false_positives"] == 1
    assert result["false_negatives"] == 1
    assert result["true_negatives"] == 1
    assert result["precision"] == pytest.approx(2 / 3)
    assert result["recall"] == pytest.approx(2 / 3)
    assert result["f1"] == pytest.approx(2 / 3)


def test_precision_is_none_when_nothing_is_predicted():
    result = precision_recall([True, False], [False, False])

    assert result["precision"] is None
    assert result["recall"] == 0
    assert result["f1"] is None


def test_mismatched_lengths_raise():
    with pytest.raises(ValueError):
        precision_recall([True, False], [True])


def test_cutoff_sweep_trades_precision_for_recall():
    actual = [True, True, False, True]
    scores = [100, 85, 82, None]  # None = skipped by the pre-filter

    sweep = cutoff_sweep(actual, scores, [80, 90]).set_index("cutoff")

    assert sweep.loc[80, "precision"] == pytest.approx(2 / 3)
    assert sweep.loc[80, "recall"] == pytest.approx(2 / 3)
    assert sweep.loc[90, "precision"] == 1.0
    assert sweep.loc[90, "recall"] == pytest.approx(1 / 3)


@pytest.mark.parametrize(
    "actual, predicted, expected",
    [
        (True, True, "Correct match"),
        (False, True, "False match"),
        (True, False, "Missed match"),
        (False, False, "Correct non-match"),
    ],
)
def test_outcome_labels(actual, predicted, expected):
    assert outcome_label(actual, predicted) == expected


# --------------------------------------------------
# Answer key
# --------------------------------------------------

def test_answer_key_labels_are_cleaned():
    key = pd.DataFrame({"pair_id": ["P1", "P2"], "human_label": [" same", "Different "]})

    assert validate_answer_key(key)["human_label"].tolist() == ["SAME", "DIFFERENT"]


def test_answer_key_with_missing_labels_is_rejected():
    key = pd.DataFrame({"pair_id": ["P1", "P2"], "human_label": ["SAME", ""]})

    with pytest.raises(ValueError, match="P2"):
        validate_answer_key(key)


# --------------------------------------------------
# Pipeline score used by the evaluation
# --------------------------------------------------

NAMES = [
    "BLUE ORIGIN TEXAS",
    "BLUE ORIGIN",
    "BOEING AEROSPACE OPERATIONS",
    "THE BOEING",
    "MAGTECH & POWER CONVERSION",
    "T&C POWER CONVERSION",
    "ACME WIDGETS",
]
WEIGHTS = calculate_idf_weights(NAMES)


def test_identical_names_are_an_exact_collision():
    result = score_supplier_pair("ACME WIDGETS", "ACME WIDGETS", WEIGHTS)

    assert result["outcome"] == "exact"
    assert result["final_score"] == 100.0
    assert is_predicted_match(result)


def test_one_shared_word_is_skipped_by_the_pre_filter():
    result = score_supplier_pair("BOEING AEROSPACE OPERATIONS", "THE BOEING", WEIGHTS)

    assert result["outcome"] == "blocked_tokens"
    assert result["final_score"] is None
    assert not is_predicted_match(result, cutoff=0)


def test_moderate_pair_is_reviewed_but_not_a_predicted_match():
    result = score_supplier_pair("BLUE ORIGIN TEXAS", "BLUE ORIGIN", WEIGHTS)

    assert result["outcome"] == "scored"
    assert REVIEW_THRESHOLD <= result["final_score"] < MATCH_THRESHOLD
    assert is_predicted_match(result, cutoff=REVIEW_THRESHOLD)
    assert not is_predicted_match(result)


# --------------------------------------------------
# Mistake explanations
# --------------------------------------------------

def test_false_match_names_the_differing_words():
    result = score_supplier_pair("MAGTECH & POWER CONVERSION", "T&C POWER CONVERSION", WEIGHTS)

    why = explain_mistake("MAGTECH & POWER CONVERSION", "T&C POWER CONVERSION", result, False, 80)

    assert "MAGTECH" in why
    assert "different company" in why


def test_missed_match_explains_the_pre_filter():
    result = score_supplier_pair("BOEING AEROSPACE OPERATIONS", "THE BOEING", WEIGHTS)

    why = explain_mistake("BOEING AEROSPACE OPERATIONS", "THE BOEING", result, True, 90)

    assert "pre-filter" in why
    assert "BOEING" in why


def test_missed_match_below_cutoff_names_extra_words():
    result = score_supplier_pair("BLUE ORIGIN TEXAS", "BLUE ORIGIN", WEIGHTS)

    why = explain_mistake("BLUE ORIGIN TEXAS", "BLUE ORIGIN", result, True, 90)

    assert "TEXAS" in why
    assert "below the cut-off of 90" in why


# --------------------------------------------------
# Master names
# --------------------------------------------------

@pytest.fixture
def suppliers():
    return pd.DataFrame({
        "recipient_uei": ["U1", "U2", "U3", "U4", "U5"],
        "recipient_name": [
            "BLUE ORIGIN TEXAS, LLC",
            "BLUE ORIGIN, LLC",
            "SAGE ENERGY TRADING LLC",
            "UNITED ENERGY TRADING, LLC",
            "ACME WIDGETS INC",
        ],
        "transaction_count": [30, 10, 5, 4, 1],
    })


def test_linked_suppliers_share_one_master_name(suppliers):
    master = build_master_table(suppliers, [("U1", "U2", "Answer key")]).set_index("uei")

    assert master.loc["U1", "master_id"] == master.loc["U2", "master_id"]
    # The core name wins even though the Texas record has more transactions.
    assert master.loc["U1", "master_name"] == "BLUE ORIGIN, LLC"
    assert master.loc["U1", "group_size"] == 2
    assert master.loc["U1", "group_transactions"] == 40
    assert master.loc["U1", "linked_by"] == "Answer key"


def test_unlinked_supplier_keeps_its_own_name(suppliers):
    master = build_master_table(suppliers, []).set_index("uei")

    assert master.loc["U5", "master_name"] == "ACME WIDGETS INC"
    assert master.loc["U5", "group_size"] == 1
    assert master.loc["U5", "linked_by"] == "Own name"
    assert master["master_id"].nunique() == 5


def test_pairs_labelled_different_are_never_merged(suppliers):
    links = [("U3", "U4", "Score 90+")]

    master = build_master_table(suppliers, links, blocked_links=[("U4", "U3")]).set_index("uei")

    assert master.loc["U3", "master_id"] != master.loc["U4", "master_id"]


def test_every_record_appears_once_with_ids_by_size(suppliers):
    master = build_master_table(suppliers, [("U1", "U2", "Answer key")])

    assert sorted(master["uei"]) == ["U1", "U2", "U3", "U4", "U5"]
    # The biggest company (by transactions) gets the first ID.
    assert master.iloc[0]["master_id"] == "SUP-0001"
    assert master.iloc[0]["master_name"] == "BLUE ORIGIN, LLC"


def test_links_to_unknown_ueis_are_ignored(suppliers):
    master = build_master_table(suppliers, [("U1", "NOPE", "Score 90+")])

    assert master["group_size"].max() == 1
