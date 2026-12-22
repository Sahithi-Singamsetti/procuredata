"""Rules that decide which NASA contracts are worth reviewing."""

from pathlib import Path
import sys

import pandas as pd
import pytest

SRC_DIR = Path(__file__).resolve().parents[2] / "src"
if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

from competition import how_bought, one_row_per_contract, review_list, spend_by, tidy_description  # noqa: E402

OPEN = "FULL AND OPEN COMPETITION"


@pytest.mark.parametrize("extent, order_rule, contract_rule, offers, expected", [
    ("NOT COMPETED", None, "ONLY ONE SOURCE-OTHER (FAR 6.302-1 OTHER)", 1, "Not competed"),
    ("NOT COMPETED UNDER SAP", None, "SAP NON-COMPETITION (FAR 13)", 1, "Not competed"),
    ("NOT COMPETED", None, None, None, "Not competed"),
    ("NOT COMPETED", None, "MOBILIZATION, ESSENTIAL R&D (FAR 6.302-3)", 1, "Special reason"),
    ("NOT AVAILABLE FOR COMPETITION", None, "UTILITIES (FAR 6.302-1(B)(3))", 1, "Special reason"),
    ("NOT AVAILABLE FOR COMPETITION", None, None, None, "Special reason"),
    # The shared contract was competed, but this order went to one supplier.
    (OPEN, "ONLY ONE SOURCE - OTHER", None, 5, "Not competed"),
    (OPEN, "FAIR OPPORTUNITY GIVEN", None, 1, "One offer"),
    (OPEN, None, None, 1, "One offer"),
    (OPEN, None, None, 3, "Competed"),
    (OPEN, None, None, None, "Not recorded"),
])
def test_each_contract_gets_the_right_label(extent, order_rule, contract_rule, offers, expected):
    assert how_bought(extent, order_rule, contract_rule, offers)[0] == expected


def transactions(*rows):
    """Rows of (contract, dollars, date, supplier name, supplier id, offers)."""

    return pd.DataFrame([
        {
            "contract_award_unique_key": key, "award_id_piid": key, "federal_action_obligation": dollars,
            "action_date": date, "recipient_name": name, "recipient_uei": uei, "product_or_service_code": "AR11",
            "extent_competed": OPEN, "fair_opportunity_limited_sources": None,
            "other_than_full_and_open_competition": None, "number_of_offers_received": offers,
            "period_of_performance_current_end_date": "2027-01-31 00:00:00",
            "prime_award_base_transaction_description": "IGF::OT::IGF  ROCKET   PARTS", "usaspending_permalink": f"link/{key}",
        }
        for key, dollars, date, name, uei, offers in rows
    ])


def test_payments_are_added_up_and_suppliers_share_one_name():
    table = transactions(
        ("A", 100.0, "2025-01-01", "BOEING CO", "U1", 1),
        ("A", -30.0, "2025-02-01", "BOEING CO", "U1", 1),
        ("B", 50.0, "2025-01-01", "THE BOEING COMPANY", "U2", 1),
        ("C", 500.0, "2025-01-01", "OTHER INC", "U3", 4),
        ("D", -10.0, "2025-01-01", "OTHER INC", "U3", 1),
    )
    contracts = one_row_per_contract(table, lambda code: "Research", {"U1": "BOEING", "U2": "BOEING"})
    review = review_list(contracts)

    # C had four offers; D's money was taken back.
    assert review[["rank", "contract", "supplier", "spend"]].values.tolist() == [[1, "A", "BOEING", 70.0], [2, "B", "BOEING", 50.0]]
    assert review["end_date"].tolist() == ["2027-01-31", "2027-01-31"]

    suppliers = spend_by(contracts, "supplier").set_index("supplier")
    assert suppliers.loc["BOEING", "to_review"] == 120.0
    assert suppliers.loc["OTHER INC", ["to_review", "total"]].tolist() == [0.0, 500.0]


def test_description_is_tidied():
    assert tidy_description("IGF::OT::IGF  ROCKET   PARTS") == "ROCKET PARTS"
    assert tidy_description(None) == ""


def test_missing_columns_are_named():
    with pytest.raises(ValueError, match="extent_competed"):
        one_row_per_contract(transactions(("A", 1.0, "2025-01-01", "X", "U", 1)).drop(columns="extent_competed"), str, {})
