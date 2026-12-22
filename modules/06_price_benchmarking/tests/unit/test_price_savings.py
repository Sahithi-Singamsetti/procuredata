import sys
from pathlib import Path

import pandas as pd
import pytest

SRC_PATH = Path(__file__).resolve().parents[2] / "src"

if str(SRC_PATH) not in sys.path:
    sys.path.insert(0, str(SRC_PATH))

from savings import calculate_savings, savings_by_target  # noqa: E402


def purchases(*rows, **common):
    """Rows of (price, quantity) or (price, quantity, pack size), all for one item unless changed."""

    base = {
        "purchase_ref": "A", "item_key": "GLOVES", "item": "Gloves", "base_unit": "each", "year": 2026,
        "purchase_date": "2026-01-01", "buyer": "B1", "supplier": "S1", "pack_size": 1.0, **common,
    }
    return pd.DataFrame(
        [
            {**base, "line_id": n, "order_price": float(row[0]), "order_quantity": float(row[1]), **({"pack_size": float(row[2])} if len(row) > 2 else {})}
            for n, row in enumerate(rows)
        ]
    )


def test_worked_example_from_the_brief():
    # $24 per box of 12 = $2.00 each; benchmark $1.50; 1,000 each -> $500.
    table = purchases((1.50, 10), (1.50, 10), (24, 1000 / 12, 12))

    row = calculate_savings(table)["savings"].iloc[0]

    assert row["price_each"] == 2.00
    assert row["benchmark_each"] == 1.50
    assert row["units"] == 1000
    assert row["savings"] == 500.00


def test_same_price_each_in_a_different_pack_is_not_overpaying():
    result = calculate_savings(purchases((2, 10), (24, 5, 12), (2, 3)))

    assert result["savings"].empty
    assert result["counts"]["savings"] == 0


def test_only_prices_above_the_benchmark_count():
    result = calculate_savings(purchases((1, 100), (2, 100), (3, 100)))

    assert result["savings"]["price_each"].tolist() == [3]
    assert result["counts"]["savings"] == 100


def test_items_bought_fewer_than_three_times_are_not_compared():
    result = calculate_savings(purchases((1, 1), (9, 1)))

    assert result["counts"]["compared"] == 0
    assert result["savings"].empty


def test_a_price_100_times_the_usual_is_set_aside():
    result = calculate_savings(purchases((4.5, 10), (4.6, 10), (5.0, 10), (460, 40)))

    assert result["outliers"]["order_price"].tolist() == [460]
    # The typo changes neither the benchmark nor the savings.
    assert result["savings"]["benchmark_each"].unique().tolist() == [4.6]
    assert result["counts"]["savings"] == 4.0


def test_a_price_100_times_too_low_is_set_aside():
    result = calculate_savings(purchases((4.5, 10), (4.6, 10), (5.0, 10), (0.046, 40)))

    assert result["outliers"]["order_price"].tolist() == [0.046]


def test_a_high_but_possible_price_is_kept():
    result = calculate_savings(purchases((1, 1), (1, 1), (1, 1), (9, 1)))

    assert result["outliers"].empty
    assert result["counts"]["savings"] == 8


def test_different_units_are_never_compared():
    table = pd.concat(
        [purchases((1, 1), (1, 1), (1, 1)), purchases((5, 1), (5, 1), (5, 1), base_unit="kg")],
        ignore_index=True,
    )

    assert calculate_savings(table)["savings"].empty


def test_different_years_are_never_compared():
    table = pd.concat(
        [purchases((1, 1), (1, 1), (1, 1), year=2025), purchases((5, 1), (5, 1), (5, 1), year=2026)],
        ignore_index=True,
    )

    assert calculate_savings(table)["savings"].empty


def test_purchases_without_a_date_are_still_compared():
    table = purchases((1, 1), (1, 1), (3, 1)).assign(year=pd.array([None] * 3, dtype="Int64"))

    assert calculate_savings(table)["counts"]["savings"] == 2


def test_benchmark_can_be_the_25th_percentile():
    table = purchases((1, 1), (2, 1), (3, 1), (4, 1), (5, 1))

    assert calculate_savings(table)["savings"]["benchmark_each"].iloc[0] == 3
    assert calculate_savings(table, quantile=0.25)["savings"]["benchmark_each"].iloc[0] == 2


def test_opportunities_are_ranked_and_add_up():
    table = pd.concat(
        [
            purchases((1, 1), (1, 1), (2, 5), (3, 5)),
            purchases((10, 1), (10, 1), (10, 1), (20, 9), item_key="LAMP", item="Lamp"),
        ],
        ignore_index=True,
    )
    result = calculate_savings(table)
    top = result["opportunities"]

    assert top["item_key"].tolist() == ["LAMP", "GLOVES"]
    assert top["rank"].tolist() == [1, 2]
    assert top["savings"].sum() == result["savings"]["savings"].sum() == result["counts"]["savings"]
    assert (top["paid"] - top["cost_at_benchmark"]).tolist() == top["savings"].tolist()


def test_missing_columns_and_bad_values_are_refused():
    with pytest.raises(ValueError, match="order_price"):
        calculate_savings(purchases((1, 1)).drop(columns="order_price"))

    with pytest.raises(ValueError, match="above zero"):
        calculate_savings(purchases((0, 1)))


def dated(*rows, **common):
    """Rows of (date, price, quantity)."""

    table = purchases(*[(price, quantity) for _, price, quantity in rows], **common)
    return table.assign(purchase_date=[date for date, _, _ in rows])


def test_a_price_drop_during_the_year_is_recognised():
    table = dated(("2026-01-05", 5, 1), ("2026-02-05", 5, 1), ("2026-10-01", 2, 1), ("2026-10-02", 2, 1), ("2026-10-03", 2, 1))
    top = calculate_savings(table)["opportunities"].iloc[0]

    assert (top["price_change"], top["price_change_date"], top["price_change_share"]) == ("dropped", "2026-10-01", 1)


def test_a_price_rise_during_the_year_is_recognised():
    table = dated(("2026-01-05", 2, 1), ("2026-02-05", 2, 1), ("2026-03-05", 2, 1), ("2026-10-01", 5, 1), ("2026-10-02", 5, 1))
    top = calculate_savings(table)["opportunities"].iloc[0]

    assert (top["price_change"], top["price_change_date"], top["price_change_share"]) == ("rose", "2026-03-05", 1)


def test_no_price_change_when_the_normal_price_was_there_all_year():
    table = dated(("2026-01-05", 2, 1), ("2026-02-05", 5, 1), ("2026-10-01", 2, 1), ("2026-10-02", 2, 1))

    assert pd.isna(calculate_savings(table)["opportunities"].iloc[0]["price_change"])


def test_price_points_group_purchases_by_day_and_price():
    table = dated(("2026-01-05", 2, 3), ("2026-01-05", 2, 4), ("2026-01-06", 2, 1), ("2026-02-05", 5, 1))
    points = calculate_savings(table)["price_points"]

    assert points["purchases"].tolist() == [2, 1, 1]
    assert points["units"].tolist() == [7, 1, 1]
    assert points["overpaid"].tolist() == [False, False, True]


def test_savings_by_target_agrees_with_the_full_calculation():
    table = purchases(*[(price, 2) for price in (1, 2, 3, 4, 5, 6, 7)])
    totals = savings_by_target(table, [0.5, 0.25])

    assert totals["savings"].tolist() == [
        calculate_savings(table, quantile=quantile)["counts"]["savings"] for quantile in (0.5, 0.25)
    ]
