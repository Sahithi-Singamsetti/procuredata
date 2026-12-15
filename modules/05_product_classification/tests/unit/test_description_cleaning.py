import sys
from pathlib import Path

import pytest

MODULE_DIR = Path(__file__).resolve().parents[2]
SRC_PATH = MODULE_DIR / "src"

if str(SRC_PATH) not in sys.path:
    sys.path.insert(0, str(SRC_PATH))

from description_cleaning import clean_description, is_usable  # noqa: E402


def test_removes_paperwork_numbers_and_punctuation():
    text = "TASK ORDER 144- DELL PowerEdge R760XS server (FY25)"

    assert clean_description(text) == "DELL POWEREDGE SERVER"


def test_removes_igf_tags_and_contract_numbers():
    text = "IGF::OT::IGF 80NSSC25PB157 Lodging and meals for training"

    assert clean_description(text) == "LODGING MEALS TRAINING"


def test_removes_dates_and_amounts():
    text = "Helium delivery 09/27/25 - $1,000 minimum"

    assert clean_description(text) == "HELIUM DELIVERY MINIMUM"


@pytest.mark.parametrize("value", [None, "", float("nan"), "   ", "123 456"])
def test_empty_or_numeric_input_gives_empty_text(value):
    assert clean_description(value) == ""


def test_usable_needs_at_least_two_words():
    assert is_usable("HELIUM DELIVERY")
    assert not is_usable("HELIUM")
    assert not is_usable("")
