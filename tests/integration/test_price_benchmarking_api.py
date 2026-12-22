"""Price Benchmarking endpoints, called directly (no HTTP server needed)."""

import asyncio
import io

import pytest
from fastapi import HTTPException
from starlette.datastructures import UploadFile

from backend.app.routers import price_benchmarking as api


def analyse(content: bytes, filename="purchases.csv"):
    return asyncio.run(api.analyse_file(UploadFile(file=io.BytesIO(content), filename=filename)))


def savings(**filters):
    return api.get_savings(**{"item_key": None, "year": None, "search": None, "limit": 10, "offset": 0, **filters})


def test_summary_has_the_top_20_and_one_chosen_benchmark():
    result = api.get_summary()

    assert len(result["opportunities"]) == 20
    assert sum(option["chosen"] for option in result["benchmarks"]) == 1
    assert result["metrics"]["savings"] > 0


def test_savings_rows_for_one_opportunity_add_up_to_it():
    first = api.get_summary()["opportunities"][0]
    result = savings(item_key=first["item_key"], year=first["year"], limit=1000)

    assert result["total"] == first["overpaid_purchases"]
    assert result["savings"] == pytest.approx(first["savings"], abs=0.10)


def test_savings_search_and_paging():
    page_1, page_2 = savings(search="heart"), savings(search="heart", offset=10)

    assert page_1["total"] == page_2["total"] > 20
    assert all("HEART" in row["item"] for row in page_1["rows"])
    assert page_1["rows"] != page_2["rows"]
    assert savings(search="no such item")["total"] == 0


def test_sample_file_gives_the_brief_example():
    result = analyse(api.SAMPLE_FILE.read_bytes(), "sample_purchases.csv")
    gloves = next(row for row in result["savings_rows"] if row["purchase_ref"] == "PO-1003")

    # $24 per box of 12 = $2.00 each, benchmark $1.50, 84 boxes = 1,008 gloves.
    assert (gloves["price_each"], gloves["benchmark_each"], gloves["units"]) == (2.0, 1.5, 1008)
    assert gloves["savings"] == 504.0
    assert result["currency"] == "$"
    # The $460 paper is a typo, and a box of unknown size is not compared.
    assert [row["purchase_ref"] for row in result["outliers"]] == ["PO-1010"]
    assert "PO-1018" not in [row["purchase_ref"] for row in result["savings_rows"]]


def test_a_module_2_file_can_be_analysed():
    path = api.PROJECT_ROOT / "modules" / "02_data_quality" / "data" / "input" / "purchases_01.csv"
    result = analyse(path.read_bytes())

    assert result["rows"] == 1000
    assert result["counts"]["items_compared"] == 15


@pytest.mark.parametrize(
    ("content", "filename", "message"),
    [
        (b"a,b\n1,2\n", "purchases.xlsx", "CSV"),
        (b"", "purchases.csv", "empty"),
        (b"item,quantity,unit_price\n", "purchases.csv", "no rows"),
        (b"item,quantity\nPen,1\n", "purchases.csv", "unit price"),
        (b"item,quantity,unit_price\nPen,0,1\n", "purchases.csv", "above zero"),
    ],
)
def test_bad_uploads_are_explained(content, filename, message):
    with pytest.raises(HTTPException) as error:
        analyse(content, filename)

    assert error.value.status_code == 400
    assert message in error.value.detail


def test_price_points_for_the_chart():
    first = api.get_summary()["opportunities"][0]
    points = api.get_price_points(first["item_key"], first["year"])["points"]

    assert sum(point["purchases"] for point in points) == first["purchases_compared"]

    with pytest.raises(HTTPException) as error:
        api.get_price_points("00000", 2011)
    assert error.value.status_code == 404


def test_uploaded_file_has_price_points_and_no_date_is_fine():
    dated = analyse(api.SAMPLE_FILE.read_bytes(), "sample_purchases.csv")
    undated = analyse(b"item,quantity,unit_price\nPen,1,2\nPen,1,2\nPen,1,3\n")

    assert len(dated["price_points"]) > 10
    assert undated["counts"]["savings"] == 1
    assert undated["price_points"] == []
    assert undated["opportunities"][0]["price_change"] is None


def test_nasa_summary_adds_up():
    summary = api.get_nasa_summary()

    assert summary["totals"]["spend"] == pytest.approx(sum(g["spend"] for g in summary["groups"].values()), abs=0.1)
    assert summary["totals"]["to_review"] == pytest.approx(sum(c["to_review"] for c in summary["categories"]), abs=0.1)
    assert len(summary["suppliers"]) == api.TOP_NASA_SUPPLIERS


def test_nasa_contract_filters():
    everything = api.get_nasa_contracts(None, None, None, 10, 0)
    boeing = api.get_nasa_contracts(None, "Not competed", "boeing", 100, 0)
    category = api.get_nasa_contracts("IT services", None, None, 5, 0)

    assert everything["total"] == api.get_nasa_summary()["totals"]["to_review_contracts"]
    assert 0 < boeing["total"] < everything["total"]
    assert {row["how_bought"] for row in boeing["rows"]} == {"Not competed"}
    assert {row["category"] for row in category["rows"]} == {"IT services"}
    assert api.get_nasa_contracts(None, None, "no such supplier", 10, 0)["rows"] == []
