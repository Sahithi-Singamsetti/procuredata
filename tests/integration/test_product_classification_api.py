"""
Product Classification endpoints, called directly (no HTTP server needed).
Summary and mistakes read the committed reports; classifying needs the
trained model, so those tests are skipped until classify_products.py has run.
"""

import asyncio
import io

import pytest
from fastapi import HTTPException
from starlette.datastructures import UploadFile

from backend.app.routers import product_classification as api
from backend.app.schemas.product_classification import ClassifyRequest


needs_model = pytest.mark.skipif(
    not api.MODEL_FILE.exists(),
    reason="run modules/05_product_classification/classify_products.py first",
)


def upload(content: bytes, filename="purchases.csv"):
    return UploadFile(file=io.BytesIO(content), filename=filename)


def test_summary_meets_the_brief():
    result = api.get_summary()

    assert result["done_when"] == {"beats_baseline": True, "confidence_separates": True}
    assert result["metrics"]["model_accuracy"] > result["metrics"]["baseline_accuracy"]
    assert [level["level"] for level in result["levels"]] == ["High", "Medium", "Low"]
    assert 10 <= len(result["categories"]) <= 20
    assert result["cutoffs"]["medium"] < result["cutoffs"]["high"]


def test_mistakes_lists_mix_ups_and_ten_examples():
    result = api.get_mistakes(limit=5)

    assert len(result["pairs"]) == 5
    assert result["pairs"][0]["mistakes"] >= result["pairs"][-1]["mistakes"]
    assert len(result["examples"]) == 10
    assert result["total"] > 0


@needs_model
def test_classify_text_returns_category_level_and_words():
    result = api.classify_text(
        ClassifyRequest(descriptions=["Liquid helium delivery for Stennis", "hi"])
    )
    helium, short = result["results"]

    assert helium["category"] == "Materials, fuels & chemicals"
    assert helium["level"] == "High"
    assert "helium" in helium["words"]
    assert len(helium["alternatives"]) == 2

    assert short["category"] is None
    assert short["level"] == "Low"
    assert result["levels"] == {"High": 1, "Medium": 0, "Low": 1}


@needs_model
def test_classify_file_finds_the_description_column():
    csv = b"id,what_was_bought,amount\n1,Cisco network switch,100\n2,Janitorial services for building 4,200\n"

    result = asyncio.run(api.classify_file(file=upload(csv), column=None))

    assert result["column"] == "what_was_bought"
    assert result["classified_rows"] == 2
    assert not result["truncated"]
    assert sum(result["levels"].values()) == 2
    assert result["results"][0]["category"] == "IT hardware & software"


@needs_model
def test_classify_file_uses_the_chosen_column():
    csv = b"a,b\nCisco network switch,Liquid helium supply\n"

    result = asyncio.run(api.classify_file(file=upload(csv), column="b"))

    assert result["column"] == "b"
    assert result["results"][0]["category"] == "Materials, fuels & chemicals"


@pytest.mark.parametrize(
    "content, filename, message",
    [
        (b"a,b\n1,2\n", "purchases.txt", "CSV"),
        (b"", "purchases.csv", "empty"),
        (b"a,b\n", "purchases.csv", "no rows"),
    ],
)
def test_classify_file_rejects_bad_uploads(content, filename, message):
    with pytest.raises(HTTPException) as error:
        asyncio.run(api.classify_file(file=upload(content, filename), column=None))

    assert error.value.status_code == 400
    assert message in error.value.detail


@needs_model
def test_classify_file_rejects_unknown_column():
    with pytest.raises(HTTPException) as error:
        asyncio.run(api.classify_file(file=upload(b"a\nCisco switch\n"), column="nope"))

    assert error.value.status_code == 400


def test_comparison_lists_every_approach_on_the_same_test_set():
    if not api.COMPARISON_FILE.exists():
        pytest.skip("run compare_embeddings.py first")

    result = api.get_comparison()
    approaches = {row["approach"]: row for row in result["approaches"]}

    assert set(approaches) == {"Keyword rules", "TF-IDF", "Embeddings", "TF-IDF + embeddings"}
    assert approaches["TF-IDF"]["test_accuracy"] > approaches["Keyword rules"]["test_accuracy"]
    assert all(row["cost"].startswith("Free") for row in result["approaches"])
    assert {"category", "TF-IDF", "Embeddings"} <= set(result["by_category"][0])
