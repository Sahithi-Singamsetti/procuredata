"""
The hand-in rules, checked on the committed reports:
  - anyone can check any row of the savings table with a calculator
  - no row compares different units
"""

from pathlib import Path

import pandas as pd
import pytest

REPORT_DIR = Path(__file__).resolve().parents[2] / "reports"


@pytest.fixture(scope="module")
def table():
    return pd.read_csv(REPORT_DIR / "savings_table.csv", dtype={"item_key": str, "purchase_ref": str, "buyer": str})


@pytest.fixture(scope="module")
def top():
    return pd.read_csv(REPORT_DIR / "top_20_savings.csv", dtype={"item_key": str})


def metric(name):
    return float(pd.read_csv(REPORT_DIR / "price_metrics.csv").set_index("metric")["value"][name])


def test_every_row_can_be_checked_by_hand(table):
    assert ((table["order_price"] / table["pack_size"]).sub(table["price_each"]).abs() < 1e-6).all()
    assert (table["order_quantity"] * table["pack_size"]).equals(table["units"])
    assert ((table["price_each"] - table["benchmark_each"]).sub(table["difference_each"]).abs() < 1e-6).all()
    assert ((table["difference_each"] * table["units"]).sub(table["savings"]).abs() < 0.0051).all()


def test_savings_only_where_the_price_is_above_the_benchmark(table):
    assert (table["price_each"] > table["benchmark_each"]).all()
    assert (table["purchases_compared"] >= 3).all()


def test_no_row_compares_different_units(table):
    groups = table.groupby(["item_key", "year"])

    assert (groups["base_unit"].nunique() == 1).all()
    assert (groups["pack_size"].nunique() == 1).all()
    assert (groups["benchmark_each"].nunique() == 1).all()


def test_no_typo_prices_are_left(table):
    assert (table["price_each"] <= table["benchmark_each"] * 11).all()


def test_top_20_is_ranked_and_matches_the_table(table, top):
    assert top["rank"].tolist() == list(range(1, 21))
    assert top["savings"].is_monotonic_decreasing
    assert ((top["paid"] - top["cost_at_benchmark"]).sub(top["savings"]).abs() < 0.0051).all()
    assert ((top["benchmark_each"] * top["overpaid_units"]).sub(top["cost_at_benchmark"]).abs() < 0.0051).all()

    totals = table.groupby(["item_key", "year"])["savings"].sum()
    for row in top.itertuples():
        # Rounding each purchase to a penny can move the total by a few pence.
        assert totals[(row.item_key, row.year)] == pytest.approx(row.savings, abs=0.10)


def test_headline_total_is_the_sum_of_the_table(table):
    assert table["savings"].sum() == pytest.approx(metric("savings"), abs=0.01)
    assert len(table) == metric("overpaid_purchases")


def test_cleaning_steps_add_up():
    steps = pd.read_csv(REPORT_DIR / "price_cleaning_steps.csv")

    assert (steps["left"].shift(1) - steps["removed"]).iloc[1:].tolist() == steps["left"].iloc[1:].tolist()
    assert steps["left"].iloc[-1] == metric("purchases")


def test_price_chart_shows_every_compared_purchase_of_the_top_20(top):
    points = pd.read_csv(REPORT_DIR / "top_20_price_points.csv", dtype={"item_key": str}).groupby(["item_key", "year"])

    for row in top.itertuples():
        item = points.get_group((row.item_key, row.year))
        assert item["purchases"].sum() == row.purchases_compared
        assert item.loc[item["overpaid"], "units"].sum() == row.overpaid_units


def test_slider_starts_at_the_headline_and_ends_at_the_25th_percentile():
    targets = pd.read_csv(REPORT_DIR / "savings_by_target.csv").set_index("percentile")["savings"]
    options = pd.read_csv(REPORT_DIR / "benchmark_comparison.csv").set_index("benchmark")["savings"]

    assert targets[50] == pytest.approx(metric("savings"), abs=0.01)
    assert targets[25] == pytest.approx(options["25th percentile, same year"], abs=0.01)
    assert targets.is_monotonic_increasing
