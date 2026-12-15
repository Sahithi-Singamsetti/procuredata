"""
Checks the committed reports meet the brief's "done when" rules:
  - the model clearly beats the keyword baseline on the test set
  - High-confidence answers are right much more often than Low ones
"""

from pathlib import Path

import pandas as pd
import pytest

MODULE_DIR = Path(__file__).resolve().parents[2]
REPORT_DIR = MODULE_DIR / "reports"

METRICS_FILE = REPORT_DIR / "product_classification_metrics.csv"
LEVELS_FILE = REPORT_DIR / "product_confidence_levels.csv"
CATEGORY_FILE = REPORT_DIR / "product_category_accuracy.csv"
EXAMPLES_FILE = REPORT_DIR / "product_example_mistakes.csv"
PREDICTIONS_FILE = REPORT_DIR / "product_test_predictions.csv"

pytestmark = pytest.mark.skipif(
    not METRICS_FILE.exists(), reason="run classify_products.py first"
)


def metric(name):
    metrics = pd.read_csv(METRICS_FILE).set_index("metric")["value"]
    return float(metrics[name])


def test_model_clearly_beats_keyword_baseline():
    assert metric("model_accuracy") >= metric("baseline_accuracy") + 0.10


def test_split_is_80_20():
    total = metric("training_items") + metric("test_items")

    assert metric("test_items") / total == pytest.approx(0.20, abs=0.01)


def test_high_confidence_is_right_much_more_often_than_low():
    levels = pd.read_csv(LEVELS_FILE).set_index("level")["accuracy"]

    assert levels["High"] > levels["Medium"] > levels["Low"]
    assert levels["High"] - levels["Low"] >= 0.30


def test_category_table_covers_every_test_item():
    categories = pd.read_csv(CATEGORY_FILE)
    predictions = pd.read_csv(PREDICTIONS_FILE)

    assert 10 <= len(categories) <= 20
    assert categories["items"].sum() == len(predictions) == metric("test_items")


def test_ten_example_mistakes_are_really_mistakes():
    examples = pd.read_csv(EXAMPLES_FILE)

    assert len(examples) == 10
    assert (examples["actual"] != examples["predicted"]).all()
    assert examples["reason"].str.len().gt(0).all()
