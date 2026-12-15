import sys
from pathlib import Path

import pandas as pd
import pytest

MODULE_DIR = Path(__file__).resolve().parents[2]
SRC_PATH = MODULE_DIR / "src"

if str(SRC_PATH) not in sys.path:
    sys.path.insert(0, str(SRC_PATH))

from classifier import (  # noqa: E402
    HIGH,
    HIGH_CONFIDENCE,
    LOW,
    MEDIUM,
    MEDIUM_CONFIDENCE,
    build_model,
    choose_confidence_cutoffs,
    confidence_level,
    predict_with_confidence,
    top_words,
)
from classifier_evaluation import (  # noqa: E402
    accuracy,
    category_table,
    confidence_table,
    confusion_pairs,
    explain_mistake,
    pick_example_mistakes,
)


TEXTS = [
    "DELL SERVER PURCHASE", "CISCO SERVER SWITCH", "SERVER STORAGE LICENSE",
    "LAPTOP SERVER DELL", "HELIUM GAS DELIVERY", "LIQUID HELIUM SUPPLY",
    "NITROGEN GAS SUPPLY", "HELIUM NITROGEN TANK",
]
LABELS = ["IT", "IT", "IT", "IT", "Gas", "Gas", "Gas", "Gas"]


@pytest.fixture(scope="module")
def tiny_model():
    return build_model(c=10.0).fit(TEXTS, LABELS)


# --------------------------------------------------
# Model and confidence
# --------------------------------------------------

def test_model_learns_obvious_words(tiny_model):
    predicted, confidence, levels = predict_with_confidence(
        tiny_model, ["NEW DELL SERVER", "HELIUM SUPPLY"]
    )

    assert predicted == ["IT", "Gas"]
    assert all(0.5 < value <= 1.0 for value in confidence)
    assert all(level in (HIGH, MEDIUM, LOW) for level in levels)


def test_cutoffs_are_ordered():
    assert 0 < MEDIUM_CONFIDENCE < HIGH_CONFIDENCE < 1


@pytest.mark.parametrize(
    "probability, expected",
    [(0.99, HIGH), (HIGH_CONFIDENCE, HIGH), (HIGH_CONFIDENCE - 0.01, MEDIUM),
     (MEDIUM_CONFIDENCE, MEDIUM), (MEDIUM_CONFIDENCE - 0.01, LOW), (0.0, LOW)],
)
def test_confidence_level_boundaries(probability, expected):
    assert confidence_level(probability) == expected


def test_choose_cutoffs_finds_where_answers_become_reliable():
    # 0.90+ is always right; 0.60-0.65 is right 3 times in 4; 0.10-0.30
    # is mostly wrong.
    confidence = [0.95, 0.92, 0.91, 0.90, 0.65, 0.62, 0.61, 0.60, 0.30, 0.20, 0.10]
    correct = [True, True, True, True, True, True, True, False, False, False, True]

    high, medium, rows = choose_confidence_cutoffs(confidence, correct, step=0.1)

    # Lowest threshold where everything above is >= 90% right: 0.7
    # (0.6 would add the 0.60-0.65 group and drop to 7 in 8).
    assert high == pytest.approx(0.7)
    # Lowest threshold where the band below High is >= 70% right: 0.4
    # (0.3 would add a wrong answer: 3 in 5).
    assert medium == pytest.approx(0.4)
    assert rows[0]["answers_at_or_above"] == len(confidence)


def test_top_words_explain_the_prediction(tiny_model):
    words = top_words(tiny_model, "DELL SERVER HELIUM", "IT")

    assert words
    assert "helium" not in words
    assert top_words(tiny_model, "UNKNOWNWORD", "IT") == []


# --------------------------------------------------
# Evaluation helpers
# --------------------------------------------------

def test_accuracy():
    assert accuracy(["a", "b", "c", "d"], ["a", "b", "x", "x"]) == 0.5
    assert accuracy([], []) is None


def test_category_table_gives_accuracy_and_precision():
    table = category_table(
        actual=["A", "A", "B", "B"],
        baseline=["A", "B", "A", "A"],
        model=["A", "A", "B", "A"],
        categories=["A", "B", "C"],
    ).set_index("category")

    assert table.loc["A", "items"] == 2
    assert table.loc["A", "baseline_accuracy"] == 0.5
    assert table.loc["A", "model_accuracy"] == 1.0
    assert table.loc["A", "model_precision"] == pytest.approx(2 / 3)
    assert table.loc["B", "model_accuracy"] == 0.5
    assert pd.isna(table.loc["C", "model_accuracy"])


def test_confidence_table_counts_each_level():
    table = confidence_table(
        ["High", "High", "Low", "Medium"], [True, True, False, True], 0.8, 0.55
    ).set_index("level")

    assert table.loc["High", "answers"] == 2
    assert table.loc["High", "accuracy"] == 1.0
    assert table.loc["Low", "accuracy"] == 0.0
    assert table.loc["Medium", "probability"] == "55% - 80%"


def test_confusion_pairs_most_common_first():
    pairs = confusion_pairs(["A", "A", "A", "B", "B"], ["B", "B", "A", "A", "B"])

    assert list(pairs.iloc[0][["actual", "predicted", "mistakes"]]) == ["A", "B", 2]
    assert pairs.iloc[0]["share_of_actual"] == pytest.approx(2 / 3)
    assert confusion_pairs(["A"], ["A"]).empty


def test_explain_mistake_mentions_words_and_code():
    text = explain_mistake("IT", "Research", ["server", "dell"], "AR12", "SPACE R&D")

    assert '"server"' in text and "AR12" in text and "Research" in text
    assert "No strong words" in explain_mistake("IT", "Research", [], "AR12", "X")


def test_example_mistakes_take_one_per_mix_up_most_confident_first():
    mistakes = pd.DataFrame(
        {
            "actual": ["A", "A", "A", "B"],
            "predicted": ["B", "B", "C", "A"],
            "confidence": [0.4, 0.9, 0.8, 0.7],
        }
    )

    picks = pick_example_mistakes(mistakes, count=2)

    assert len(picks) == 2
    assert picks.iloc[0]["confidence"] == 0.9
