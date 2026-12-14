"""Checks on the committed answer key and evaluation reports (steps 5-7)."""

from pathlib import Path

import pandas as pd

REPORT_DIR = Path(__file__).resolve().parents[2] / "reports"


def read(name):
    return pd.read_csv(REPORT_DIR / name, keep_default_na=False)


def test_answer_key_has_200_labelled_pairs():
    key = read("supplier_evaluation_200_pairs.csv")

    assert len(key) == 200
    assert key["pair_id"].is_unique
    assert set(key["human_label"]) == {"SAME", "DIFFERENT"}
    assert (key["reviewer_notes"].str.strip() != "").all()


def test_answer_key_pairs_are_distinct():
    key = read("supplier_evaluation_200_pairs.csv")
    pairs = key.apply(lambda r: tuple(sorted((r["uei_1"], r["uei_2"]))), axis=1)

    assert pairs.is_unique
    assert (key["uei_1"] != key["uei_2"]).all()


def test_chosen_cutoff_meets_the_project_targets():
    metrics = read("supplier_evaluation_metrics.csv")
    overall = metrics[(metrics["scope"] == "All 200 pairs") & (metrics["cutoff"] == 90)].iloc[0]

    assert float(overall["precision"]) >= 0.95
    assert float(overall["recall"]) >= 0.85
    assert int(overall["pairs"]) == 200


def test_tradeoff_covers_every_cutoff():
    tradeoff = read("supplier_cutoff_tradeoff.csv")

    assert tradeoff["cutoff"].tolist() == list(range(50, 101))
    # Raising the cut-off can only lose matches, never find new ones.
    assert tradeoff["true_positives"].is_monotonic_decreasing


def test_master_table_covers_every_supplier_once():
    master = read("supplier_master_names.csv")

    assert master["uei"].is_unique
    assert len(master) == master.groupby("master_id")["group_size"].first().sum()
    assert master.groupby("master_id")["master_name"].nunique().max() == 1
