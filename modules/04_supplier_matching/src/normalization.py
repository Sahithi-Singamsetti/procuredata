
import re
import pandas as pd


LEGAL_SUFFIXES = {
    "INC",
    "INCORPORATED",
    "LLC",
    "CORP",
    "CORPORATION",
    "LTD",
    "LIMITED",
    "CO",
    "COMPANY"
}


def _get_name_tokens(name):
    """Convert a supplier name into standardized tokens."""

    if pd.isna(name):
        return None

    name = str(name).upper()

    # Remove periods between letters, e.g. L.L.C. -> LLC
    name = re.sub(r"(?<=\w)\.(?=\w)", "", name)

    # Replace remaining punctuation with spaces
    name = re.sub(r"[^\w\s]", " ", name)

    # Standardize spaces
    name = re.sub(r"\s+", " ", name).strip()

    return name.split()


def extract_legal_suffix(name):
    """Extract legal suffixes from the end of a supplier name."""

    tokens = _get_name_tokens(name)

    if tokens is None:
        return pd.NA

    suffix_tokens = []

    while tokens and tokens[-1] in LEGAL_SUFFIXES:
        suffix_tokens.insert(0, tokens.pop())

    return " ".join(suffix_tokens)


def normalize_supplier_name(name):
    """Normalize a supplier name by removing trailing legal suffixes."""

    tokens = _get_name_tokens(name)

    if tokens is None:
        return pd.NA

    while tokens and tokens[-1] in LEGAL_SUFFIXES:
        tokens.pop()

    return " ".join(tokens)
