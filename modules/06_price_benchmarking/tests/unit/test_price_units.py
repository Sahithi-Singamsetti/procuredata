import sys
from pathlib import Path

import pytest

SRC_PATH = Path(__file__).resolve().parents[2] / "src"

if str(SRC_PATH) not in sys.path:
    sys.path.insert(0, str(SRC_PATH))

from units import name_without_pack, pack_size_from_name, read_unit  # noqa: E402


@pytest.mark.parametrize(
    ("name", "size"),
    [
        ("PACK OF 12 SKULL TISSUES", 12),
        ("SET OF 6 SPICE TINS PANTRY DESIGN", 6),
        ("SET/10 PINK SPOTTY PARTY CANDLES", 10),
        ("S/4 FESTIVE GREEN DINNER CANDLES", 4),
        ("SET 10 CARDS DECK THE HALLS 16960", 10),
        ("PACK/12 XMAS FUN CARD", 12),
        ("BOX OF 24 COCKTAIL PARASOLS", 24),
        ("12 PACK BLUE PENS", 12),
        # A number that is not a pack size.
        ("PICNIC BASKET WICKER 60 PIECES", 1),
        ("RETRO SPOT TEA SET CERAMIC 11 PC", 1),
        ("RETRO PILL BOX , REVOLUTIONARY", 1),
        ("BATHROOM SET LOVE HEART DESIGN", 1),
        ("WORLD WAR 2 GLIDERS ASSTD DESIGNS", 1),
        ("", 1),
        (None, 1),
    ],
)
def test_pack_size_from_name(name, size):
    assert pack_size_from_name(name) == size


@pytest.mark.parametrize(
    ("unit", "expected"),
    [
        ("each", ("each", 1)),
        ("EA", ("each", 1)),
        ("", ("each", 1)),
        (None, ("each", 1)),
        ("box of 12", ("each", 12)),
        ("Box/12", ("each", 12)),
        ("12 pack", ("each", 12)),
        ("12 per box", ("each", 12)),
        ("dozen", ("each", 12)),
        ("kg", ("kg", 1)),
        ("500 g", ("kg", 0.5)),
        ("250ml", ("litre", 0.25)),
        ("cm", ("metre", 0.01)),
    ],
)
def test_read_unit(unit, expected):
    assert read_unit(unit) == expected


def test_a_box_of_unknown_size_is_not_treated_as_one_item():
    assert read_unit("box") == ("box", 1)


def test_packs_and_singles_of_the_same_item_share_a_name():
    assert name_without_pack("Nitrile gloves, box of 12") == name_without_pack("NITRILE GLOVES")
