"""
Method B: a spaCy model that learns from examples (named-entity recognition).

Nobody writes rules. The model reads the practice sentences, where the brand
and part number are marked, and learns what they look like and which words
stand around them.
"""

import random
import re

import spacy
from spacy.tokenizer import Tokenizer
from spacy.training import Example
from spacy.util import compile_infix_regex, compile_prefix_regex, compile_suffix_regex, fix_random_seed, minibatch


BRAND = "BRAND"
PART = "PART_NUMBER"
SEED = 7
EPOCHS = 5  # chosen on held-out practice rows: more rounds did not help


def make_tokenizer(nlp):
    """Split on punctuation, but keep part numbers such as ABC-1234/X in one piece."""

    marks = [r"[(),:;#\"\[\]]"]
    return Tokenizer(
        nlp.vocab,
        prefix_search=compile_prefix_regex(marks).search,
        suffix_search=compile_suffix_regex([*marks, r"\."]).search,
        infix_finditer=compile_infix_regex(marks).finditer,
    )


def locate(text, value):
    """Where the answer stands in the text, ignoring capitals, spaces and dashes."""

    if not value:
        return None

    letters = [re.escape(c) for c in value if c not in " -/"]
    match = re.search(r"(?<!\w)" + r"[\s\-/]*".join(letters) + r"(?!\w)", text, re.IGNORECASE)
    return match.span() if match else None


def to_example(nlp, row):
    text = row["description"]
    marks = []
    for column, label in (("brand", BRAND), ("part_number", PART)):
        if not row[column]:
            continue
        span = locate(text, row[column])
        if span is None:
            raise ValueError(f"{row[column]!r} is not in {text!r}")
        marks.append((*span, label))
    return Example.from_dict(nlp.make_doc(text), {"entities": marks})


def train(rows, epochs=EPOCHS):
    """rows: dicts with description, brand and part_number. Returns the trained model."""

    fix_random_seed(SEED)
    rng = random.Random(SEED)

    nlp = spacy.blank("en")
    nlp.tokenizer = make_tokenizer(nlp)
    ner = nlp.add_pipe("ner")
    ner.add_label(BRAND)
    ner.add_label(PART)

    examples = [to_example(nlp, row) for row in rows]
    optimizer = nlp.initialize(lambda: examples)

    for _ in range(epochs):
        rng.shuffle(examples)
        for batch in minibatch(examples, size=32):
            nlp.update(batch, drop=0.3, sgd=optimizer)

    return nlp


def load(folder):
    nlp = spacy.load(folder)
    nlp.tokenizer = make_tokenizer(nlp)
    return nlp


def extract_many(nlp, texts):
    results = []
    for doc in nlp.pipe([str(text or "") for text in texts]):
        first = {}
        for entity in doc.ents:
            first.setdefault(entity.label_, entity)
        brand, part = first.get(BRAND), first.get(PART)
        results.append(
            {
                "brand": brand.text if brand else "",
                "part_number": part.text if part else "",
                "brand_span": [brand.start_char, brand.end_char] if brand else None,
                "part_span": [part.start_char, part.end_char] if part else None,
            }
        )
    return results
