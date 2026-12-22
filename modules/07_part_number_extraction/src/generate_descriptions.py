"""
Create the fake purchase descriptions, with the right answers.

Two separate sets:
- test set:     300 descriptions, 30 for each of 10 situations. Both methods
                are scored on these and nothing else.
- practice set: Method B learns from these, and Method A's rules were adjusted
                on them. It has its own sentence patterns and items.

The test sentences (exam_sentences.py) were written after both methods were
finished, so neither could be fitted to them.
"""

import random

import pandas as pd

import practice_sentences
from brand_names import KNOWN_EQUIPMENT, KNOWN_FOOD, NEW_BRANDS, NEW_FOOD, TWO_MEANINGS


TEST_SEED = 2026
PRACTICE_SEED = 7
TEST_PER_SITUATION = 30
PRACTICE_PER_SITUATION = 300

# The key is stored in the answer key; the text is what people read.
SITUATIONS = {
    "simple": "Simple",
    "labelled": "Part number is labelled (P/N, Model)",
    "specs": "Sizes and specs that look like part numbers",
    "other_codes": "Other codes: orders, serials, contracts",
    "digits_only": "Part number is only digits",
    "new_brand": "Brand neither method has seen",
    "two_meanings": "Brand name is also an everyday word",
    "two_brands": "Two brands: the maker, and what it fits",
    "messy": "Messy typing",
    "missing": "Brand or part number is missing",
}


CAPITALS_SHARE = 0.5   # about half of NASA's descriptions are typed in capitals only
INVENTED_SHARE = 0.4   # practice only: made-up brand names, see invented_brand()

LETTERS = "ABCDEFGHJKLMNPRSTUVWX"


def fill_format(rng, pattern):
    return "".join(
        rng.choice("0123456789") if c == "#" else rng.choice(LETTERS) if c == "@" else c
        for c in pattern
    )


def invented_brand(rng):
    """
    A made-up brand name for practice. A model that only ever sees the names on
    the brand list learns the list; with invented names it has to learn what a
    brand looks like and which words stand around it.
    """

    starts = ["Ar", "Bel", "Cor", "Dex", "El", "Fen", "Gor", "Hal", "Ix", "Jor", "Kel", "Lum", "Mar", "Nor", "Or", "Pra", "Quo", "Ros", "Sten", "Tor", "Ul", "Ver", "Wex", "Zan"]
    middles = ["a", "e", "i", "o", "u", "ta", "ri", "lo", "ne", "mi"]
    ends = ["dyne", "tek", "co", "con", "lex", "mar", "nix", "ra", "ro", "son", "ton", "tron", "va", "well", "worth", "x", "ley", "man"]

    if rng.random() < 0.15:
        return "".join(rng.choice("ABCDEFGHJKLMNPRSTVWX") for _ in range(3))
    name = rng.choice(starts) + rng.choice([rng.choice(middles), ""]) + rng.choice(ends)
    if rng.random() < 0.15:
        name += " " + rng.choice(["Instruments", "Systems", "Tools", "Foods"])
    return name


def make_messy(rng, text, part):
    """
    Typing the way people do it: lower case, missing or extra spaces and commas.
    The answers stay the same; scoring ignores capitals, spaces and dashes.
    """

    style = rng.choice(["lower", "split_part", "glued", "hash"])

    if style == "lower":
        return text.lower()
    if style == "split_part":
        middle = max(2, len(part) // 2)
        return text.replace(part, f"{part[:middle].rstrip('-/')} {part[middle:].lstrip('-/')}").upper()
    if style == "glued":
        return text.replace(f" {part}", f",{part}").replace(", ", ",").upper()
    return text.replace(part, f"#{part}").lower()


# Which patterns each situation uses. A new brand can turn up in any sentence.
PATTERNS = {
    "simple": ["SIMPLE"],
    "labelled": ["LABELLED"],
    "specs": ["SPECS_TEXT"],
    "other_codes": ["OTHER_CODES"],
    "digits_only": ["DIGITS_ONLY"],
    "new_brand": ["SIMPLE", "LABELLED", "SPECS_TEXT"],
    "two_meanings": ["TWO_MEANINGS"],
    "two_brands": ["TWO_BRANDS"],
    "messy": ["SIMPLE"],
    "missing": ["NO_PART", "NO_BRAND"],
}


def make_description(rng, sentences, situation, invent):
    """One description with its answers. `sentences` is the practice or test module."""

    # About 1 description in 5 is a food brand.
    is_food = situation not in ("two_meanings", "two_brands") and rng.random() < 0.2

    if situation == "new_brand":
        brand = rng.choice(NEW_BRANDS)
        is_food = brand in NEW_FOOD
    elif invent and rng.random() < INVENTED_SHARE:
        brand = invented_brand(rng)
    else:
        brand = rng.choice(KNOWN_FOOD if is_food else KNOWN_EQUIPMENT)

    group = rng.choice(PATTERNS[situation])
    pattern = rng.choice(getattr(sentences, group))
    maker = brand

    if situation == "two_meanings":
        pattern, everyday_word_is_brand = pattern
        if everyday_word_is_brand:
            brand = rng.choice(TWO_MEANINGS)

    if situation == "digits_only":
        part = str(rng.randint(1, 9)) + fill_format(rng, "#" * rng.randint(3, 6))
    else:
        part = fill_format(rng, rng.choice(sentences.FORMATS))

    spec, spec2 = rng.sample(sentences.SPECS, 2)

    text = pattern.format(
        b=brand,
        k=maker,
        o=rng.choice([b for b in KNOWN_EQUIPMENT if b != brand]),
        p=part,
        i=rng.choice(sentences.FOOD if is_food else sentences.ITEMS),
        s=spec,
        s2=spec2,
        q=rng.randint(2, 40),
        y=rng.choice([24, 25, 26]),
        po=fill_format(rng, rng.choice(["45########", "PR-######"])),
        sn=fill_format(rng, rng.choice(["@@######", "########"])),
        c=fill_format(rng, "80NSSC25@@###@"),
    )
    text = text[0].upper() + text[1:]

    if situation == "messy":
        text = make_messy(rng, text, part)
    elif rng.random() < CAPITALS_SHARE:
        text = text.upper()

    return {
        "description": text,
        "brand": "" if group == "NO_BRAND" else brand,
        "part_number": "" if group == "NO_PART" else part,
        "situation": situation,
    }


def make_set(sentences, seed, per_situation, situations, invent):
    rng = random.Random(seed)
    rows, seen = [], set()

    for situation in situations:
        made = 0
        while made < per_situation:
            row = make_description(rng, sentences, situation, invent)
            if row["description"] in seen:
                continue
            seen.add(row["description"])
            rows.append(row)
            made += 1

    rng.shuffle(rows)
    table = pd.DataFrame(rows)
    table.insert(0, "id", range(1, len(table) + 1))
    return table


def make_test_set():
    import exam_sentences

    return make_set(exam_sentences, TEST_SEED, TEST_PER_SITUATION, list(SITUATIONS), invent=False)


def make_practice_set():
    """The real new brands are left out: they must stay unseen until the test."""

    situations = [s for s in SITUATIONS if s != "new_brand"]
    return make_set(practice_sentences, PRACTICE_SEED, PRACTICE_PER_SITUATION, situations, invent=True)
