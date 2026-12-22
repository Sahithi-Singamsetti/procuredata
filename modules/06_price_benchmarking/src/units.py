"""
Step 2: make the units equal.

A price can only be compared with another price for the same amount of the
same thing. Two helpers work that out:

  pack_size_from_name("PACK OF 12 SKULL TISSUES")  -> 12
  read_unit("box of 12")                           -> ("each", 12)
  read_unit("500 g")                               -> ("kg", 0.5)

The first number returned is how many base units are in ONE ordered unit, so
    price per base unit = price paid / pack size
"""

import re


EACH = "each"

# "SET OF 6", "SET/6", "S/6", "SET 6", "PACK OF 12", "PACK/12", "BOX OF 24"
# and "12 PACK". Only wording that states a count of separate items is used:
# "60 PIECES" or "11 PC" usually describes the parts of ONE item (a picnic
# basket, a tea set), so it is left alone.
PACK_IN_NAME = re.compile(
    r"\b(?:SETS?|PACKS?|PK|BOX|BOXES|CASE|S)\s*(?:OF\s+|/\s*|\s)(\d{1,4})\b"
    r"|\b(\d{1,4})\s*-?\s*(?:PACK|PK)\b",
    re.IGNORECASE,
)

# Words that mean "one item".
EACH_WORDS = {"", "each", "ea", "unit", "units", "piece", "pieces", "pc", "pcs", "item", "items", "single"}

# Measures, converted to one base unit per kind. (base unit, how many base units)
MEASURES = {
    "kg": ("kg", 1.0), "kgs": ("kg", 1.0), "kilogram": ("kg", 1.0), "kilograms": ("kg", 1.0),
    "g": ("kg", 0.001), "gram": ("kg", 0.001), "grams": ("kg", 0.001),
    "l": ("litre", 1.0), "litre": ("litre", 1.0), "litres": ("litre", 1.0),
    "liter": ("litre", 1.0), "liters": ("litre", 1.0), "ml": ("litre", 0.001),
    "m": ("metre", 1.0), "metre": ("metre", 1.0), "metres": ("metre", 1.0),
    "meter": ("metre", 1.0), "meters": ("metre", 1.0), "cm": ("metre", 0.01),
}

PACK_WORDS = r"(?:box|boxes|pack|packs|pk|case|cases|set|sets|carton|cartons|bag|bags|bundle|bundles)"


def pack_size_from_name(name):
    """How many items the name says are in one pack (1 when it says nothing)."""

    match = PACK_IN_NAME.search(str(name or ""))

    if not match:
        return 1

    size = int(match.group(1) or match.group(2))
    return size if size > 0 else 1


def name_without_pack(name):
    """The item name with the pack wording removed, so packs and singles group together."""

    text = PACK_IN_NAME.sub(" ", str(name or "")).upper()
    text = re.sub(r"\bOF\s*$|^\s*OF\b", " ", text)
    return re.sub(r"[^A-Z0-9]+", " ", text).strip()


def read_unit(unit):
    """
    Turn a unit written by a person into (base unit, base units per ordered unit).

    A pack without a size ("box") cannot be converted, so it keeps its own
    base unit and is never compared with "each".
    """

    text = re.sub(r"\s+", " ", str(unit or "").strip().lower().rstrip("."))

    if text in EACH_WORDS:
        return EACH, 1.0

    if text in ("dozen", "doz", "dz"):
        return EACH, 12.0

    if text in ("pair", "pairs", "pr"):
        return EACH, 2.0

    if text in MEASURES:
        return MEASURES[text]

    # "box of 12", "box/12", "box 12", "pack (12)"
    match = re.fullmatch(rf"{PACK_WORDS}\s*(?:of|/|x|\()?\s*(\d+)\s*\)?(?:\s*(?:each|ea|pcs?|pieces|units))?", text)

    # "12 pack", "12-pack", "12/box", "12 per box"
    match = match or re.fullmatch(rf"(\d+)\s*(?:-|/|per )?\s*{PACK_WORDS}", text)

    if match and int(match.group(1)) > 0:
        return EACH, float(match.group(1))

    # "500 g", "2.5kg", "12 each"
    match = re.fullmatch(r"(\d+(?:\.\d+)?)\s*([a-z]+)", text)

    if match and float(match.group(1)) > 0:
        amount, word = float(match.group(1)), match.group(2)
        if word in EACH_WORDS:
            return EACH, amount
        if word in MEASURES:
            base, factor = MEASURES[word]
            return base, round(amount * factor, 6)

    return text, 1.0
