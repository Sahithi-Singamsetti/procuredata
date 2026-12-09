
import sys
from pathlib import Path

import pandas as pd
import pytest

# Add Module 4 source directory to Python path
PROJECT_ROOT = Path(__file__).resolve().parents[2]
SRC_PATH = PROJECT_ROOT / "src"

sys.path.insert(0, str(SRC_PATH))

from normalization import (
    normalize_supplier_name,
    extract_legal_suffix,
)


@pytest.mark.parametrize(
    "original, expected",
    [
        ("Boeing Company, Inc.", "BOEING"),
        ("THE BOEING COMPANY", "THE BOEING"),
        ("ABC Supply, L.L.C.", "ABC SUPPLY"),
        ("Amentum Services, LLC", "AMENTUM SERVICES"),
        ("Lockheed Martin Corporation", "LOCKHEED MARTIN"),
        ("Honeywell International", "HONEYWELL INTERNATIONAL"),
        ("General Electric Co.", "GENERAL ELECTRIC"),
    ],
)
def test_normalize_supplier_name(original, expected):
    assert normalize_supplier_name(original) == expected


@pytest.mark.parametrize(
    "original, expected",
    [
        ("Boeing Company, Inc.", "COMPANY INC"),
        ("ABC Supply, L.L.C.", "LLC"),
        ("Amentum Services, LLC", "LLC"),
        ("Lockheed Martin Corporation", "CORPORATION"),
        ("Honeywell International", ""),
        ("General Electric Co.", "CO"),
    ],
)
def test_extract_legal_suffix(original, expected):
    assert extract_legal_suffix(original) == expected


def test_normalization_handles_missing_values():
    assert pd.isna(normalize_supplier_name(None))
    assert pd.isna(normalize_supplier_name(pd.NA))


def test_suffix_extraction_handles_missing_values():
    assert pd.isna(extract_legal_suffix(None))
    assert pd.isna(extract_legal_suffix(pd.NA))


def test_normalization_removes_extra_spaces():
    assert normalize_supplier_name(
        "  Boeing   Company, Inc.  "
    ) == "BOEING"


def test_normalization_preserves_non_suffix_words():
    assert normalize_supplier_name(
        "Honeywell International"
    ) == "HONEYWELL INTERNATIONAL"
