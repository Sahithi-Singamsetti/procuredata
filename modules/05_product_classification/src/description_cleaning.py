"""
Clean a purchase description before it is classified.

USAspending descriptions are written by contracting officers, so they mix
the useful words ("SERVER", "CHILLER", "HELIUM") with paperwork: contract
numbers, dates, "TASK ORDER 12", "IGF::OT::IGF" tags and so on. Cleaning
keeps the words and drops the paperwork, so both the keyword rules and the
model look at the same text.
"""

import re


# Inherently-governmental-function tags, for example "IGF::OT::IGF".
IGF_TAG = re.compile(r"\bIGF\s*::\s*\w+\s*::\s*IGF\b")

# Any token that contains a digit: contract numbers (80NSSC25PB157),
# dates (09/27/25), amounts ($1,000), years (FY25), part numbers.
TOKEN_WITH_DIGIT = re.compile(r"\S*\d\S*")

NON_LETTER = re.compile(r"[^A-Z]+")

# Paperwork words that say nothing about WHAT was bought. Kept short on
# purpose: words like RENEWAL or PURCHASE are left in because they do hint
# at the category (software renewals, goods purchases).
PAPERWORK_WORDS = {
    "NASA", "JPL", "TASK", "ORDER", "ORDERS", "CONTRACT", "CONTRACTOR",
    "CONTRACTS", "BASE", "POP", "PERIOD", "PERFORMANCE", "MODIFICATION",
    "MOD", "IGF", "OT", "CT", "CL", "FY", "BPA", "CALL", "IDIQ", "PO",
    "REQUISITION", "AWARD", "DATED", "QUOTE", "PER", "ATTACHED",
}

# Common English words that carry no meaning on their own.
STOP_WORDS = {
    "A", "AN", "AND", "ARE", "AS", "AT", "BE", "BY", "FOR", "FROM", "IN",
    "INTO", "IS", "IT", "ITS", "OF", "ON", "OR", "SHALL", "THAT", "THE",
    "THEIR", "THIS", "TO", "WILL", "WITH", "MAY", "WHICH", "ALL", "ANY",
    "BEEN", "HAS", "HAVE", "NO", "NOT", "ONE", "TWO", "THREE", "ALSO",
    "SUCH", "THESE", "THOSE", "WERE", "WAS", "WE", "OUR", "YOU", "YOUR",
}

MIN_WORDS = 2  # descriptions shorter than this are too vague to classify


def clean_description(text):
    """
    Uppercase, remove tags, numbers and punctuation, drop paperwork and
    stop words. Returns a single-spaced string (possibly empty).

    "TASK ORDER 144- DELL POWEREDGE R760XS SERVER (FY25)"
        -> "DELL POWEREDGE SERVER"
    """

    if text is None:
        return ""

    upper = str(text).upper()

    if upper == "NAN":
        return ""

    upper = IGF_TAG.sub(" ", upper)
    upper = TOKEN_WITH_DIGIT.sub(" ", upper)
    upper = NON_LETTER.sub(" ", upper)

    words = [
        word
        for word in upper.split()
        if len(word) > 1
        and word not in STOP_WORDS
        and word not in PAPERWORK_WORDS
    ]

    return " ".join(words)


def is_usable(cleaned_text):
    """True when a cleaned description has enough words to classify."""

    return len(str(cleaned_text).split()) >= MIN_WORDS
