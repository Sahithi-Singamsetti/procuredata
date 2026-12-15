import sys
from pathlib import Path

MODULE_DIR = Path(__file__).resolve().parents[2]
SRC_PATH = MODULE_DIR / "src"

if str(SRC_PATH) not in sys.path:
    sys.path.insert(0, str(SRC_PATH))

from keyword_baseline import KEYWORDS, keyword_scores, predict_keyword  # noqa: E402
from product_categories import (  # noqa: E402
    CATEGORIES,
    CONSTRUCTION,
    IT_PRODUCTS,
    MATERIALS,
    RESEARCH,
    UTILITIES,
)


def test_every_category_has_keywords():
    assert set(KEYWORDS) == set(CATEGORIES)
    assert all(KEYWORDS[category] for category in CATEGORIES)


def test_keywords_are_uppercase_single_words():
    for keywords in KEYWORDS.values():
        for keyword in keywords:
            assert keyword == keyword.upper()
            assert " " not in keyword


def test_most_keyword_hits_wins():
    assert predict_keyword("DELL POWEREDGE SERVER", RESEARCH) == IT_PRODUCTS
    assert predict_keyword("LIQUID HELIUM NITROGEN", RESEARCH) == MATERIALS
    assert predict_keyword("NATURAL GAS UTILITY", RESEARCH) == UTILITIES
    assert predict_keyword("BUILDING CHILLER REPLACEMENT CONSTRUCTION", RESEARCH) == CONSTRUCTION


def test_no_keyword_falls_back():
    assert predict_keyword("ANIMAL HOUSING", UTILITIES) == UTILITIES
    assert predict_keyword("", UTILITIES) == UTILITIES


def test_ties_go_to_the_category_listed_first():
    scores = keyword_scores("RESEARCH SERVER")

    assert scores[RESEARCH] == 1
    assert scores[IT_PRODUCTS] == 1
    assert predict_keyword("RESEARCH SERVER", UTILITIES) == RESEARCH
