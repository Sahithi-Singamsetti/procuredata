"""
Method A: a list of brand names, plus patterns (regex) for part numbers.

No training. Every answer can be traced to one rule, and `reason` says which.
The rules were adjusted by reading mistakes on the practice set only.
"""

import csv
import re

from brand_names import KNOWN_BRANDS, TWO_MEANINGS


# --------------------------------------------------
# Brand: look every name up in the list
# --------------------------------------------------

class BrandList:
    """The names to look for. The default is the list used in the 300-description test."""

    def __init__(self, names):
        longest_first = sorted(names, key=len, reverse=True)
        self.pattern = re.compile(
            r"(?<![\w-])(" + "|".join(re.escape(b) for b in longest_first) + r")(?![\w-])", re.IGNORECASE
        )
        self.official_spelling = {b.lower(): b for b in names}


ORIGINAL_LIST = BrandList(KNOWN_BRANDS)
EVERYDAY_WORDS = {b.lower() for b in TWO_MEANINGS}

# "for Dell", "Dell compatible", "replaces Dell": Dell is what the item
# fits, not who made it.
FITS_BEFORE = re.compile(r"\b(?:for|fits?|with|replaces?)\s+$", re.IGNORECASE)
FITS_AFTER = re.compile(r"^\s+compatible\b", re.IGNORECASE)


def find_brand(text, brands=ORIGINAL_LIST):
    """Returns (brand, start, end, reason) or None."""

    has_capitals = text != text.upper() and text != text.lower()
    matches = [
        match for match in brands.pattern.finditer(text)
        # In normal typing a brand has a capital: "tool carrier" is not Carrier.
        if not (has_capitals and match.group().islower() and match.group() in EVERYDAY_WORDS)
    ]
    if not matches:
        return None

    def rank(match):
        # Lower is better: skip "for Dell" first, then everyday words, then take the first.
        return (
            bool(FITS_BEFORE.search(text[:match.start()]) or FITS_AFTER.search(text[match.end():])),
            match.group().lower() in EVERYDAY_WORDS,
            match.start(),
        )

    best = min(matches, key=rank)
    return brands.official_spelling[best.group().lower()], best.start(), best.end(), "on the brand list"


# --------------------------------------------------
# Part number: patterns
# --------------------------------------------------

# 1. A label says it: P/N BX771C2, part no. 4532, model 87V.
LABELLED = re.compile(
    r"(?:\bP/N|\bPN|\bpart\s+(?:no|number|num)|\bmodel(?:\s+(?:no|number))?|\bMPN|\bitem\s+(?:no|number))\b"
    r"[\s.:#]*(?P<part>[A-Z0-9][A-Z0-9/\-]*\d[A-Z0-9/\-]*|\d[A-Z0-9/\-]*)",
    re.IGNORECASE,
)

# 2. Codes that are not part numbers. They are blanked out before looking further.
OTHER_CODES = re.compile(
    r"(?:\b(?:PO|purchase\s+order|order|requisition|contract|S/N|SN|serial(?:\s+(?:no|number))?)\b[\s.:#]*)"
    r"(?=[A-Z0-9\-]*\d)[A-Z0-9\-]+"
    r"|\b80NSSC\w+|\bPR-\d+|\bFY\s?\d{2,4}\b",
    re.IGNORECASE,
)

# 3. Sizes, voltages, ratings: 20V, 10mm, 500GB, 1/2in, IP65, M6x20, USB2.
# A one-letter unit needs a short number: 20V is a voltage, 7111C is a part.
UNITS = "VAC|VDC|MA|KW|HP|HZ|KHZ|MHZ|GHZ|MM|CM|NM|UM|IN|FT|KG|LB|LBS|OZ|ML|GAL|MB|GB|TB|PSI|BAR|RPM|EA|PK|CT"
SHORT_UNITS = "VAWMGLKCFX"
SPEC = re.compile(
    rf"(?:\d+(?:[./]\d+)?(?:{UNITS})|\d{{1,3}}(?:[./]\d+)?[{SHORT_UNITS}]|IP\d{{2}}|M\d+X\d+|USB\d|CAT\d[A-Z]?|DDR\d|RJ\d+|\d{{3}}SS)",
    re.IGNORECASE,
)

TOKEN = re.compile(r"[A-Z0-9][A-Z0-9/\-]*[A-Z0-9]", re.IGNORECASE)
MIN_LENGTH = 4


def find_part(text, brand_span=None):
    """Returns (part_number, start, end, reason) or None."""

    label = LABELLED.search(text)
    if label:
        return label["part"], label.start("part"), label.end("part"), "has a label such as P/N"

    # Blank out other codes and the brand (3M has a digit too), keeping positions.
    visible = OTHER_CODES.sub(lambda m: " " * len(m.group()), text)
    if brand_span:
        start, end = brand_span
        visible = visible[:start] + " " * (end - start) + visible[end:]

    mixed, digits = [], []
    for match in TOKEN.finditer(visible):
        token = match.group()
        if len(token) < MIN_LENGTH or not re.search(r"\d", token) or SPEC.fullmatch(token):
            continue
        (mixed if re.search(r"[A-Z]", token, re.IGNORECASE) or "-" in token else digits).append(match)

    if mixed:
        best, reason = mixed[0], "mixes letters and digits"
    elif digits:
        best, reason = digits[0], "a long number with no unit"
    else:
        return None

    return best.group(), best.start(), best.end(), reason


def extract(text, brands=ORIGINAL_LIST):
    text = str(text or "")
    brand = find_brand(text, brands)
    part = find_part(text, brand[1:3] if brand else None)
    return {
        "brand": brand[0] if brand else "",
        "part_number": part[0] if part else "",
        "brand_span": list(brand[1:3]) if brand else None,
        "part_span": list(part[1:3]) if part else None,
        "brand_reason": brand[3] if brand else "",
        "part_reason": part[3] if part else "",
    }


def extract_many(texts, brands=ORIGINAL_LIST):
    return [extract(text, brands) for text in texts]


def load_brand_list(path):
    """The longer list made by build_brand_list.py."""

    with open(path, encoding="utf-8", newline="") as file:
        return BrandList([row["brand"] for row in csv.DictReader(file)])
