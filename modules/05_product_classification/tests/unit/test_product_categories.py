import sys
from pathlib import Path

import pytest

MODULE_DIR = Path(__file__).resolve().parents[2]
SRC_PATH = MODULE_DIR / "src"

if str(SRC_PATH) not in sys.path:
    sys.path.insert(0, str(SRC_PATH))

from product_categories import (  # noqa: E402
    CATEGORIES,
    INSTRUMENTS,
    IT_PRODUCTS,
    IT_SERVICES,
    MACHINERY,
    MATERIALS,
    OTHER_SERVICES,
    PROFESSIONAL,
    RESEARCH,
    category_for_code,
)


def test_brief_asks_for_10_to_20_categories():
    assert 10 <= len(CATEGORIES) <= 20
    assert len(set(CATEGORIES)) == len(CATEGORIES)


@pytest.mark.parametrize(
    "code, expected",
    [
        ("AR22", RESEARCH),
        ("DA01", IT_SERVICES),
        ("7B22", IT_PRODUCTS),
        ("7030", IT_PRODUCTS),
        ("7110", MACHINERY),  # office furniture is not IT
        ("7510", MACHINERY),  # office supplies are not IT
        ("R425", PROFESSIONAL),
        ("B544", PROFESSIONAL),
        ("6640", INSTRUMENTS),
        ("9135", MATERIALS),
        ("4140", MACHINERY),
        ("F108", OTHER_SERVICES),
        ("W099", OTHER_SERVICES),
        (" ar12 ", RESEARCH),
    ],
)
def test_codes_map_to_expected_category(code, expected):
    assert category_for_code(code) == expected


@pytest.mark.parametrize("code", [None, "", "  ", "nan"])
def test_empty_codes_have_no_category(code):
    assert category_for_code(code) is None


def test_every_mapped_category_is_listed():
    codes = ["A1", "B1", "C1", "D1", "F1", "H1", "J1", "K1", "L1", "M1", "N1",
             "R1", "S1", "U1", "V1", "Y1", "Z1", "15", "58", "66", "91", "41", "7A"]

    assert {category_for_code(code) for code in codes} <= set(CATEGORIES)
