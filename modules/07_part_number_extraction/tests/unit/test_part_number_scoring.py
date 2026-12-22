from pathlib import Path
import sys

import pytest


SRC_DIR = Path(__file__).resolve().parents[2] / "src"

if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

from failure_reasons import explain_brand, explain_part  # noqa: E402
from scoring import chance_of_luck, judge, likely_range  # noqa: E402


@pytest.mark.parametrize(
    "answer, found, result",
    [
        ("BX771C2", "bx 771-c2", "right"),
        ("", "", "right"),
        ("BX771C2", "", "missed"),
        ("BX771C2", "20V", "wrong"),
        ("", "20V", "made_up"),
    ],
)
def test_judge(answer, found, result):
    assert judge(answer, found) == result


def test_likely_range_surrounds_the_score():
    low, high = likely_range(240, 300)

    assert low < 0.8 < high
    assert high - low < 0.1


def test_chance_of_luck():
    assert chance_of_luck(0, 0) == 1
    assert chance_of_luck(10, 10) == 1
    assert chance_of_luck(5, 0) == pytest.approx(0.0625)
    assert chance_of_luck(100, 20) < 0.001


def test_reasons_are_specific():
    assert explain_brand("Trane", "", "missed") == "New brand not recognised"
    assert explain_brand("ABB", "Dell", "wrong").startswith("Two brands")
    assert explain_part("Zeiss valve K45", "K45", "", "missed") == "Very short part number"
    assert explain_part("Zeiss valve 5N0 144", "5N0144", "", "missed") == "Part number typed with a space inside"
