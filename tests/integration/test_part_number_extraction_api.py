"""Part Number Extraction endpoints, called directly (no HTTP server needed)."""

import pytest
from pydantic import ValidationError

from backend.app.routers import part_number_extraction as api
from backend.app.schemas.part_number_extraction import ExtractRequest


def test_summary_compares_both_methods_on_300_rows():
    result = api.get_summary()

    assert result["descriptions"] == 300
    assert [m["key"] for m in result["methods"]] == ["rules", "model"]
    assert sum(result["overlap"].values()) == 300
    assert len(result["situations"]) == 10
    assert {r["method"] for r in result["reasons"]} == {"rules", "model"}
    assert result["recommendation"].startswith("Use Method A")


def test_predictions_keep_blank_answers_blank():
    rows = api.get_predictions()["rows"]

    assert len(rows) == 300
    assert any(row["brand"] == "" for row in rows)
    assert isinstance(rows[0]["rules_right"], bool)


def test_extract_finds_and_marks_the_brief_example():
    text = "Bosch 20V drill BX771C2 with case"
    [result] = api.extract(ExtractRequest(descriptions=[text]))["results"]

    assert result["rules"]["brand"] == "Bosch"
    assert result["rules"]["part_number"] == "BX771C2"
    assert text[slice(*result["rules"]["part_span"])] == "BX771C2"


def test_extract_works_without_the_trained_model(monkeypatch, tmp_path):
    monkeypatch.setattr(api, "MODEL_DIR", tmp_path)
    data = api.extract(ExtractRequest(descriptions=["Dell monitor AB123C4"]))

    assert data["model_ready"] is False
    assert data["results"][0]["rules"]["brand"] == "Dell"
    assert data["results"][0]["agree"] is None


@pytest.mark.skipif(not (api.MODEL_DIR / "meta.json").exists(), reason="run compare_methods.py first")
def test_extract_uses_both_methods():
    pytest.importorskip("spacy")
    data = api.extract(ExtractRequest(descriptions=["Siemens relay P/N AB123C4"]))

    assert data["model_ready"] is True
    assert data["results"][0]["model"]["part_number"] == "AB123C4"


def test_rejects_an_empty_list():
    with pytest.raises(ValidationError):
        ExtractRequest(descriptions=[])


def test_real_data_shows_the_score_for_doing_nothing():
    result = api.get_real_data()

    assert len(result["rows"]) == 200
    assert set(result["scores"]) == {"longer", "rules", "model", "nothing"}
    assert result["scores"]["rules"]["accuracy"] > result["scores"]["nothing"]["accuracy"]


def test_extract_uses_the_longer_brand_list():
    [result] = api.extract(ExtractRequest(descriptions=["QUINTRON KEYSET QT1234A"]))["results"]

    assert result["rules"]["brand"] == "Quintron"
