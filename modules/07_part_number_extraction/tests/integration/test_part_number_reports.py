"""The committed 300 descriptions and reports: the brief's "Done when", checked."""

from pathlib import Path
import sys

import pandas as pd
import pytest


MODULE_DIR = Path(__file__).resolve().parents[2]
SRC_DIR = MODULE_DIR / "src"

if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

import regex_method  # noqa: E402
from brand_names import KNOWN_BRANDS, NEW_BRANDS  # noqa: E402
from generate_descriptions import SITUATIONS, make_practice_set, make_test_set  # noqa: E402
from scoring import judge, judge_any, normalise  # noqa: E402


def read(path):
    return pd.read_csv(MODULE_DIR / path, keep_default_na=False, dtype=str)


@pytest.fixture(scope="module")
def answer_key():
    return read("data/generated/test_descriptions_300.csv")


@pytest.fixture(scope="module")
def predictions():
    return read("reports/extraction_predictions.csv")


def test_300_different_descriptions_30_per_situation(answer_key):
    assert len(answer_key) == 300
    assert answer_key["description"].is_unique
    assert answer_key["situation"].value_counts().to_dict() == {s: 30 for s in SITUATIONS}


def test_the_files_match_the_generator(answer_key):
    assert make_test_set().astype(str).equals(answer_key.astype(str))
    assert make_practice_set().astype(str).equals(read("data/generated/practice_descriptions.csv").astype(str))


def test_every_answer_is_in_its_description(answer_key):
    for row in answer_key.to_dict("records"):
        text = normalise(row["description"])
        assert normalise(row["brand"]) in text
        assert normalise(row["part_number"]) in text


def test_practice_and_test_share_no_description_and_no_new_brand(answer_key):
    practice = read("data/generated/practice_descriptions.csv")

    assert not set(practice["description"].str.lower()) & set(answer_key["description"].str.lower())
    assert not set(practice["brand"]) & set(NEW_BRANDS)
    assert not set(KNOWN_BRANDS) & set(NEW_BRANDS)


def test_both_methods_scored_on_the_same_300_rows(answer_key, predictions):
    comparison = pd.read_csv(MODULE_DIR / "reports" / "method_comparison.csv").set_index("key")

    assert predictions["description"].tolist() == answer_key["description"].tolist()
    for method in ("rules", "model"):
        right = 0
        for row in predictions.to_dict("records"):
            right += (
                judge(row["brand"], row[f"{method}_brand"]) == "right"
                and judge(row["part_number"], row[f"{method}_part_number"]) == "right"
            )
        assert right == comparison.loc[method, "both_right"]
        assert comparison.loc[method, "accuracy"] == pytest.approx(right / 300, abs=0.0001)


def test_method_a_still_gives_the_reported_answers(predictions):
    for row in predictions.to_dict("records"):
        answer = regex_method.extract(row["description"])
        assert (answer["brand"], answer["part_number"]) == (row["rules_brand"], row["rules_part_number"])


def test_every_mistake_has_a_reason(predictions):
    failures = read("reports/extraction_failures.csv")

    for method in ("rules", "model"):
        wrong = set(predictions.loc[predictions[f"{method}_right"] == "False", "id"])
        assert set(failures.loc[failures["method"] == method, "id"]) == wrong
    assert failures["reason"].ne("").all()


def test_the_recommendation_matches_the_numbers():
    text = (MODULE_DIR / "reports" / "recommendation.md").read_text(encoding="utf-8")
    comparison = pd.read_csv(MODULE_DIR / "reports" / "method_comparison.csv").set_index("key")

    assert text.startswith("Use Method A")
    assert comparison.loc["rules", "accuracy"] > comparison.loc["model", "accuracy"]
    for method in ("rules", "model"):
        assert f"{comparison.loc[method, 'accuracy']:.1%}" in text
    assert len(text.strip().splitlines()) == 1


# --------------------------------------------------
# The check on real NASA descriptions
# --------------------------------------------------

@pytest.mark.parametrize(
    "key_file, report, methods",
    [
        ("nasa_answer_key.csv", "real_data", ["rules", "model"]),
        ("nasa_second_sample.csv", "real_data_second", ["longer", "rules", "model"]),
    ],
)
def test_real_data_scores_can_be_recalculated(key_file, report, methods):
    key = read(f"data/input/{key_file}")
    rows = read(f"reports/{report}_predictions.csv")
    scores = pd.read_csv(MODULE_DIR / "reports" / f"{report}_scores.csv").set_index("method")
    columns = ["id", "description", "brand", "part_number"]

    assert len(key) == 200
    assert rows[columns].equals(key[columns])

    for method in methods:
        right = sum(
            judge_any(r["brand"], r[f"{method}_brand"]) == "right"
            and judge_any(r["part_number"], r[f"{method}_part_number"]) == "right"
            for r in rows.to_dict("records")
        )
        assert right == scores.loc[method, "both_right"]

    blank = sum(judge_any(r["brand"], "") == judge_any(r["part_number"], "") == "right" for r in key.to_dict("records"))
    assert blank == scores.loc["nothing", "both_right"]
    # Leaving everything blank must not count as finding something.
    assert scores.loc["nothing", "brand_found"] == scores.loc["nothing", "part_found"] == 0


def test_the_two_real_samples_share_no_contract():
    first, second = read("data/input/nasa_answer_key.csv"), read("data/input/nasa_second_sample.csv")

    assert not set(first["award_id_piid"]) & set(second["award_id_piid"])


def test_the_longer_brand_list_helps_and_keeps_the_original_names():
    brands = read("data/input/brand_list.csv")
    scores = pd.read_csv(MODULE_DIR / "reports" / "real_data_second_scores.csv").set_index("method")

    assert brands["brand"].str.upper().is_unique
    assert set(KNOWN_BRANDS) <= set(brands["brand"])
    assert scores.loc["longer", "both_right"] > scores.loc["rules", "both_right"]


def test_several_answers_can_be_right():
    assert judge_any("Infotrend|Toshiba", "TOSHIBA") == "right"
    assert judge_any("C160|(blank)", "") == "right"
    assert judge_any("C160", "") == "missed"
    assert judge_any("", "C160") == "made_up"
