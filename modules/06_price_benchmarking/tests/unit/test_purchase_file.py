import sys
from pathlib import Path

import pandas as pd
import pytest

SRC_PATH = Path(__file__).resolve().parents[2] / "src"

if str(SRC_PATH) not in sys.path:
    sys.path.insert(0, str(SRC_PATH))

from purchase_file import match_headers, prepare_purchases  # noqa: E402


def test_headers_from_modules_2_and_3_are_recognised():
    module_2 = match_headers(["date", "supplier", "item", "quantity", "unit_price", "total"])
    module_3 = match_headers(["date", "description", "part_number", "quantity", "supplier", "total_spend", "unit_price"])

    assert module_2["price"] == "unit_price"
    assert module_3["item"] == "description"
    assert module_3["item_code"] == "part_number"


def test_money_text_dates_and_units_are_read():
    table = pd.DataFrame(
        {"Item": ["Desk", "Desk"], "Qty": ["1,000", "2"], "Unit Price": ["$1,200.50", "$90"], "Date": ["2026-03-01", "31/12/2025"], "UOM": ["each", "box of 12"]}
    )
    rows, info = prepare_purchases(table)

    assert rows["order_quantity"].tolist() == [1000, 2]
    assert rows["order_price"].tolist() == [1200.5, 90]
    assert rows["year"].tolist() == [2026, 2025]
    assert rows["pack_size"].tolist() == [1, 12]
    assert info["currency"] == "$"


def test_bad_rows_are_skipped_and_counted():
    table = pd.DataFrame({"item": ["Desk", None, "Desk", "Desk"], "quantity": ["1", "1", "0", "abc"], "unit_price": ["5", "5", "5", "5"]})
    rows, info = prepare_purchases(table)

    assert len(rows) == 1
    assert info["skipped"] == {"No item": 1, "Quantity or price missing, zero or negative": 2}


def test_pack_size_column_gives_a_box_its_size():
    table = pd.DataFrame({"item": ["Pen"], "quantity": ["3"], "unit_price": ["6"], "unit": ["box"], "pack_size": ["12"]})
    rows, _ = prepare_purchases(table)

    assert rows["base_unit"].tolist() == ["each"]
    assert rows["pack_size"].tolist() == [12]


def test_pack_wording_in_the_name_is_used_when_there_is_no_unit():
    table = pd.DataFrame({"item": ["Gloves box of 12", "Gloves"], "quantity": ["1", "1"], "unit_price": ["24", "2"]})
    rows, _ = prepare_purchases(table)

    assert rows["item_key"].nunique() == 1
    assert rows["pack_size"].tolist() == [12, 1]


def test_a_missing_column_is_explained():
    with pytest.raises(ValueError, match="a unit price"):
        prepare_purchases(pd.DataFrame({"item": ["Pen"], "quantity": ["1"]}))
