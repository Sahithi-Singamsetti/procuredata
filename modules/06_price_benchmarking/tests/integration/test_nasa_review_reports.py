"""The committed NASA reports agree with each other."""

from pathlib import Path

import pandas as pd
import pytest

REPORT_DIR = Path(__file__).resolve().parents[2] / "reports"


def read(name):
    return pd.read_csv(REPORT_DIR / name)


def test_review_list_matches_the_totals_everywhere():
    review = read("nasa_contracts_to_review.csv")
    reasons = read("nasa_reasons.csv")
    listed = reasons[reasons["how_bought"].isin(["Not competed", "One offer"])]

    assert len(review) == listed["contracts"].sum()
    assert review["spend"].sum() == pytest.approx(listed["spend"].sum(), abs=0.1)
    for name in ("nasa_spend_by_category.csv", "nasa_spend_by_supplier.csv"):
        assert read(name)["to_review"].sum() == pytest.approx(review["spend"].sum(), abs=0.1)


def test_review_list_is_ranked_and_can_be_checked():
    review = read("nasa_contracts_to_review.csv")

    assert (review["spend"] > 0).all()
    assert review["spend"].is_monotonic_decreasing
    assert review["source_url"].str.startswith("https://www.usaspending.gov/award/").all()
    assert review["source_url"].is_unique


def test_one_offer_contracts_have_one_offer():
    review = read("nasa_contracts_to_review.csv")
    assert (review.loc[review["how_bought"] == "One offer", "offers"] <= 1).all()


def test_categories_are_module_5s():
    assert len(read("nasa_spend_by_category.csv")) == 17
