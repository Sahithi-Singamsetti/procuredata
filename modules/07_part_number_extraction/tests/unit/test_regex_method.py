from pathlib import Path
import sys

import pytest


SRC_DIR = Path(__file__).resolve().parents[2] / "src"

if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

from regex_method import extract  # noqa: E402


def answers(text):
    result = extract(text)
    return result["brand"], result["part_number"]


@pytest.mark.parametrize(
    "text, brand, part",
    [
        ("Bosch 20V drill BX771C2 with case", "Bosch", "BX771C2"),
        ("P/N: AA202-77-850A ALUMINUM HONEYCOMB PANEL QTY 10", "", "AA202-77-850A"),
        ("LINDE MODEL LR1620 HELIUM REFRIGERATOR", "Linde", "LR1620"),
        ("Dell monitor part no. 4532", "Dell", "4532"),
        ("Fluke multimeter 7111C", "Fluke", "7111C"),
        ("3M welding mask", "3M", ""),
        ("office chairs", "", ""),
        ("", "", ""),
    ],
)
def test_finds_brand_and_part_number(text, brand, part):
    assert answers(text) == (brand, part)


@pytest.mark.parametrize("spec", ["20V", "120VAC", "10mm", "500GB", "1/2in", "IP65", "M6x20", "USB2", "24VDC", "1550nm"])
def test_sizes_are_not_part_numbers(spec):
    assert answers(f"Siemens valve {spec}") == ("Siemens", "")


@pytest.mark.parametrize(
    "text",
    [
        "Nikon microscope PO 4512345678",
        "Nikon microscope S/N AB123456",
        "contract 80NSSC25AB123C Nikon microscope",
        "Nikon microscope FY25",
    ],
)
def test_other_codes_are_not_part_numbers(text):
    assert answers(text) == ("Nikon", "")


def test_picks_the_maker_not_the_brand_it_fits():
    assert extract("adapter for Dell rack: Siemens AB123C4")["brand"] == "Siemens"
    assert extract("Dell compatible relay, made by ABB, AB123C4")["brand"] == "ABB"


def test_everyday_words_are_not_always_brands():
    assert extract("Tool carrier for Linde relay F6367MA")["brand"] == "Linde"
    assert extract("replacement valve from Carrier (F6367MA)")["brand"] == "Carrier"


def test_spans_point_at_the_marked_text():
    text = "new Keysight power supply (E36312A)"
    result = extract(text)

    assert text[slice(*result["brand_span"])] == "Keysight"
    assert text[slice(*result["part_span"])] == "E36312A"
    assert result["part_reason"]
