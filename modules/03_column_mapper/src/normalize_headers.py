import re

def normalize_header(header):
    """
    Standardize a column header for easier comparison.
    """

    # "UnitPrice" -> "Unit Price", "Part #" -> "Part number"
    header = re.sub(r"([a-z])([A-Z])", r"\1 \2", header)
    header = header.replace("#", " number ")

    header = header.lower()

    header = re.sub(r"[^a-z0-9\s]", " ", header)

    header = re.sub(r"\s+", " ", header)

    return header.strip()
