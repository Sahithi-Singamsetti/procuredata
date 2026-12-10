
import sys
from pathlib import Path

import pytest

# Add Module 4 source directory to Python path
PROJECT_ROOT = Path(__file__).resolve().parents[2]
SRC_PATH = PROJECT_ROOT / "src"

sys.path.insert(0, str(SRC_PATH))

from matching import calculate_similarity


@pytest.mark.parametrize(
    "name_a, name_b, expected_category",
    [
        (
            "BOEING",
            "THE BOEING COMPANY",
            "Near-Exact Match",
        ),
        (
            "NORTHROP GRUMMAN SYSTEMS",
            "NORTHROP GRUMMAN SYSTEMS CORP",
            "Near-Exact Match",
        ),
        (
            "HONEYWELL INTERNATIONAL",
            "HONEYWELL INTL",
            "Near-Exact Match",
        ),
        (
            "LOCKHEED MARTIN",
            "LOCKHEED MARTIN CORPORATION",
            "Near-Exact Match",
        ),
        (
            "CALIFORNIA INSTITUTE OF TECHNOLOGY",
            "CITY OF COCOA",
            "Weak Match",
        ),
        (
            "LOCKHEED MARTIN",
            "GENERAL ELECTRIC",
            "Weak Match",
        ),
        (
            "UNIVERSITY OF WASHINGTON",
            "WASHINGTON STATE UNIVERSITY",
            "Weak Match",
        ),
        (
            "UNIVERSITY OF FLORIDA",
            "FLORIDA STATE UNIVERSITY",
            "Weak Match",
        ),
    ],
)
def test_supplier_match_classification(
    name_a,
    name_b,
    expected_category,
):
    result = calculate_similarity(name_a, name_b)

    assert result is not None
    assert result["match_category"] == expected_category


def test_exact_supplier_names_receive_perfect_score():
    result = calculate_similarity("BOEING", "BOEING")

    assert result["final_score"] == 100.0
    assert result["match_category"] == "Near-Exact Match"


def test_matching_is_symmetric():
    result_ab = calculate_similarity(
        "BOEING",
        "THE BOEING COMPANY",
    )

    result_ba = calculate_similarity(
        "THE BOEING COMPANY",
        "BOEING",
    )

    assert result_ab["final_score"] == result_ba["final_score"]
    assert result_ab["match_category"] == result_ba["match_category"]


@pytest.mark.parametrize(
    "name_a, name_b",
    [
        (None, "BOEING"),
        ("BOEING", None),
        ("", "BOEING"),
        ("BOEING", ""),
        (None, None),
    ],
)
def test_missing_or_empty_names_return_none(name_a, name_b):
    assert calculate_similarity(name_a, name_b) is None


def test_similarity_result_contains_expected_fields():
    result = calculate_similarity(
        "BOEING",
        "THE BOEING COMPANY",
    )

    expected_fields = {
        "ratio",
        "token_sort_score",
        "token_set_score",
        "weighted_ratio",
        "meaningful_score",
        "meaningful_token_score",
        "shared_distinctive_tokens",
        "distinctive_token_count",
        "final_score",
        "match_category",
    }

    assert expected_fields.issubset(result.keys())


def test_similarity_score_is_within_valid_range():
    result = calculate_similarity(
        "BOEING",
        "THE BOEING COMPANY",
    )

    assert 0 <= result["final_score"] <= 100
