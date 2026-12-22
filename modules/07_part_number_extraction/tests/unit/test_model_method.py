"""Method B: marking the practice answers and learning from them."""

from pathlib import Path
import sys

import pytest

pytest.importorskip("spacy")

SRC_DIR = Path(__file__).resolve().parents[2] / "src"

if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

from generate_descriptions import make_practice_set  # noqa: E402
from model_method import extract_many, locate, train  # noqa: E402


def test_locate_ignores_capitals_spaces_and_dashes():
    text = "FLUKE METER BX 771C2, QTY 3"

    assert text[slice(*locate(text, "Fluke"))] == "FLUKE"
    assert text[slice(*locate(text, "BX-771C2"))] == "BX 771C2"
    assert locate(text, "Dell") is None
    assert locate(text, "") is None


def test_learns_from_examples():
    rows = make_practice_set().head(400).to_dict("records")
    nlp = train(rows, epochs=4)
    [answer] = extract_many(nlp, ["Siemens pressure sensor P/N AB123C4"])

    assert set(answer) == {"brand", "part_number", "brand_span", "part_span"}
    assert answer["part_number"] == "AB123C4"
