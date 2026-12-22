"""Which supplier names are good enough for the brand list."""

from pathlib import Path
import sys

import pandas as pd


MODULE_DIR = Path(__file__).resolve().parents[2]

if str(MODULE_DIR) not in sys.path:
    sys.path.insert(0, str(MODULE_DIR))

from build_brand_list import spelling, supplier_brands  # noqa: E402


def test_keeps_real_names_and_drops_everyday_words():
    descriptions = pd.DataFrame(
        {
            "award_id_piid": ["1", "2", "3", "4", "5"],
            "description": [
                "QUINTRON KEYSETS",
                "SPACE HEATER",
                "DEEP SPACE STUDY",
                "SPACE SUIT",
                "OHIO UNIVERSITY STUDY",
            ],
        }
    )
    contracts = pd.DataFrame({"award_id_piid": ["1", "2", "3", "4", "5"], "recipient_uei": ["A", "B", "C", "C", "D"]})
    names = pd.DataFrame(
        {"uei": ["A", "B", "C", "D"], "master_name": ["QUINTRON SYSTEMS INC", "SPACE CO", "ACME LLC", "OHIO UNIVERSITY"]}
    )

    # SPACE is in three descriptions but only one is Space Co's; universities sell no brands.
    assert supplier_brands(descriptions, contracts, names) == ["Quintron"]


def test_spelling():
    assert spelling("QUINTRON") == "Quintron"
    assert spelling("KLA") == "KLA"
    assert spelling("NORTH STAR") == "North Star"
    assert spelling("TA INSTRUMENTS") == "TA Instruments"
