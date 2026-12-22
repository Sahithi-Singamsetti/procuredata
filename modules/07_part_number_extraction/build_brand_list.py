"""
Module 7: grow Method A's brand list from this project's own supplier names.

Three sources, joined into data/input/brand_list.csv:
  1. "original"      the 60 names used in the 300-description comparison
  2. "supplier"      Module 4's clean supplier names, when the name is also
                     written in that supplier's own contracts
  3. "first check"   brands read in the first 200 real NASA descriptions

A supplier name is kept only if at least half of the descriptions it appears in
are that supplier's own contracts. That drops everyday words: SPACE appears in
757 descriptions, QUINTRON only in Quintron's.

The 200 descriptions of the second check (data/input/nasa_second_sample.csv)
are left out, so that check stays fair.

Run from the project root:
    python modules/07_part_number_extraction/build_brand_list.py
"""

from collections import Counter
from pathlib import Path
import re
import sys

import pandas as pd


PROJECT_ROOT = Path(__file__).resolve().parents[2]
MODULE_DIR = PROJECT_ROOT / "modules" / "07_part_number_extraction"
INPUT_DIR = MODULE_DIR / "data" / "input"

if str(MODULE_DIR / "src") not in sys.path:
    sys.path.insert(0, str(MODULE_DIR / "src"))

from brand_names import KNOWN_BRANDS  # noqa: E402


DESCRIPTIONS = PROJECT_ROOT / "modules/05_product_classification/data/processed/labelled_descriptions.csv"
CONTRACTS = PROJECT_ROOT / "data/processed/spend_analytics/spend_cleaned.csv"
MASTER_NAMES = PROJECT_ROOT / "modules/04_supplier_matching/reports/supplier_master_names.csv"

MIN_OWN_SHARE = 0.5
MIN_LETTERS = 3
MAX_WORDS = 3

LEGAL_WORDS = {
    "INC", "LLC", "CORP", "CORPORATION", "CO", "COMPANY", "LTD", "LP", "THE", "LIMITED",
    "INCORPORATED", "GMBH", "L", "P", "C", "PLC", "USA", "US",
}

# Organisations that sell services, not branded products.
NOT_A_BRAND = {
    "UNIVERSITY", "INSTITUTE", "DEPARTMENT", "CITY", "SOCIETY", "DISTRICT", "ACADEMY", "LABORATORY",
    "ASSOCIATION", "AUTHORITY", "POWER", "GAS", "TRANSIT", "ACHIEVEMENT", "PARTNERSHIP", "SANITATION",
    "CONSULTING", "MANAGEMENT", "GROUP", "STATE", "SERVICES",
}

# Passed the rule, but are everyday or technical words in a purchase.
EVERYDAY = {
    "ADVANCED COOLING", "ASTRAL", "BRAYTON", "DROPLET", "DUKE", "ESSENCE", "FIBER OPTIC", "INFINITY", "KINETICS",
    "LIGHTHOUSE", "OPEN ASSEMBLY", "ORCHARD", "PARAGON", "PHASE", "PINNACLE", "POSIT", "PUMPKIN",
    "SPACE LAB", "STRATEGIC COMMUNICATIONS", "TOMORROW", "TRANSDATA",
}

# Read in the first 200 real descriptions (nasa_answer_key.csv). Left out: "AB",
# "MCC" (NASA also writes it for motor control center), and unclear names.
FIRST_CHECK = [
    "Silicon Expert", "SrinSoft", "Check Point", "Westlaw", "SciTools", "Flashpoint", "Julabo",
    "Oxford Instruments", "Physical Electronics", "Gulfstream", "Rhode & Schwarz", "Rohde & Schwarz", "Kodak",
    "VibroGo", "Quintron", "Freedom Photonics", "Avnet", "PolyWorks", "Garland", "Keyence", "EXFO", "PCB",
    "Xact Metal", "APC", "Green Hills", "Luna", "Compunetix", "Infotrend", "Toshiba", "Entrust", "Veritas",
    "Advanced Clustering", "Medeco", "A10", "Precision Filters", "RSA", "Wind River", "Kaye", "Jama", "Kron",
    "Verkada", "VPT", "Koolant Koolers", "Nextel", "MSE Pro", "Brocade", "Graid Technology", "TTTech", "Viasat",
    "Varonis", "HP", "Blackmagic", "Technogym", "Stahl",
]


def words(text):
    return re.findall(r"[A-Z0-9][A-Z0-9&'\-]*", str(text).upper())


def spelling(name):
    """KLA stays KLA, QUINTRON becomes Quintron."""

    parts = name.split()
    short = 4 if len(parts) == 1 else 2
    return " ".join(
        w if len(w) <= short or re.search(r"\d", w) or not re.search(r"[AEIOUY]", w) else w.capitalize() for w in parts
    )


def supplier_brands(descriptions, contracts, master_names):
    """Supplier names that are written in, and mostly only in, their own contracts."""

    suppliers = contracts.drop_duplicates("award_id_piid").merge(
        master_names.drop_duplicates("uei")[["uei", "master_name"]], left_on="recipient_uei", right_on="uei"
    )
    table = descriptions.merge(suppliers[["award_id_piid", "master_name"]], on="award_id_piid")
    texts = [f" {' '.join(words(t))} " for t in descriptions["description"]]
    own = Counter()

    for row in table.itertuples():
        name = [w for w in words(row.master_name) if w not in LEGAL_WORDS]
        text = f" {' '.join(words(row.description))} "
        # The longest start of the name that is written in the description.
        for length in range(len(name), 0, -1):
            candidate = " ".join(name[:length])
            if len(candidate) >= MIN_LETTERS and f" {candidate} " in text:
                own[candidate] += 1
                break

    kept = []
    for name, times in own.items():
        parts = name.split()
        if len(parts) > MAX_WORDS or name in EVERYDAY or set(parts) & NOT_A_BRAND:
            continue
        if times / sum(f" {name} " in text for text in texts) >= MIN_OWN_SHARE:
            kept.append(spelling(name))
    return sorted(kept)


def main():
    held_back = set(pd.read_csv(INPUT_DIR / "nasa_second_sample.csv", dtype=str)["award_id_piid"])
    descriptions = pd.read_csv(DESCRIPTIONS, usecols=["award_id_piid", "description"])
    descriptions = descriptions[~descriptions["award_id_piid"].isin(held_back)]
    contracts = pd.read_csv(CONTRACTS, usecols=["award_id_piid", "recipient_uei"])
    suppliers = supplier_brands(descriptions, contracts, pd.read_csv(MASTER_NAMES))

    rows, seen = [], set()
    for source, names in (("original", KNOWN_BRANDS), ("first check", FIRST_CHECK), ("supplier", suppliers)):
        for name in names:
            if name.upper() not in seen:
                seen.add(name.upper())
                rows.append({"brand": name, "source": source})

    brands = pd.DataFrame(rows)
    brands.to_csv(INPUT_DIR / "brand_list.csv", index=False, encoding="utf-8")
    print(brands["source"].value_counts().to_string())


if __name__ == "__main__":
    main()
