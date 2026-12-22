import sys
from pathlib import Path

import pandas as pd

SRC_PATH = Path(__file__).resolve().parents[2] / "src"

if str(SRC_PATH) not in sys.path:
    sys.path.insert(0, str(SRC_PATH))

from retail_data import clean_purchases  # noqa: E402

COLUMNS = ["Invoice", "StockCode", "Description", "Quantity", "InvoiceDate", "Price", "Customer ID", "Country"]


def raw(*rows):
    table = pd.DataFrame(rows, columns=COLUMNS[:7])
    table["InvoiceDate"] = pd.to_datetime(table["InvoiceDate"])
    table["Customer ID"] = table["Customer ID"].astype(float)
    return table.assign(Country="United Kingdom")


def line(invoice="1", code="10001", name="MUG", quantity=5, date="2011-01-01", price=2.0, buyer=7):
    return (invoice, code, name, quantity, date, price, buyer)


def test_rows_that_are_not_real_purchases_are_removed_and_counted():
    good = line()
    table, steps = clean_purchases(
        raw(
            good,
            good,                                   # the same line twice
            line("2", code="POST", name="POSTAGE"),
            line("3", quantity=-5),                 # stock correction
            line("4", price=0),                     # free item
            line("5", buyer=None),                  # unknown buyer
        )
    )

    assert table["purchase_ref"].tolist() == ["1"]
    assert steps["left"].iloc[-1] == 1
    assert steps["removed"].sum() == 5


def test_an_order_cancelled_in_full_is_removed_once():
    table, _ = clean_purchases(
        raw(
            line("1", date="2011-01-01"),
            line("2", date="2011-02-01"),
            line("C3", quantity=-5, date="2011-03-01"),
        )
    )

    # Two identical orders, one cancelled: one is left.
    assert len(table) == 1


def test_another_buyers_cancellation_changes_nothing():
    table, _ = clean_purchases(raw(line("1"), line("C2", quantity=-5, buyer=8)))

    assert len(table) == 1


def test_one_pack_size_per_product_even_when_names_differ():
    table, _ = clean_purchases(
        raw(
            line("1", name="36 DOILIES SPACEBOY DESIGN"),
            line("2", name="SET OF 36 SPACEBOY DOILIES"),
            line("3", name="SET OF 36 SPACEBOY DOILIES", quantity=6),
        )
    )

    assert table["pack_size"].unique().tolist() == [36]
    assert table["item"].unique().tolist() == ["SET OF 36 SPACEBOY DOILIES"]


def test_product_codes_ignore_letter_case():
    table, _ = clean_purchases(raw(line("1", code="85123a"), line("2", code="85123A")))

    assert table["item_key"].unique().tolist() == ["85123A"]
