"""
Score an extraction against the answer key. The same rules for every method.
"""

import math
import re


RESULTS = ["right", "missed", "wrong", "made_up"]


def normalise(value):
    """Ignore capitals, spaces and dashes: "BX 771-c2" is the same part as "BX771C2"."""

    return re.sub(r"[\s\-_]+", "", str(value or "")).upper()


def judge(answer, found):
    """
    right:   same value, or correctly left blank
    missed:  there is an answer but the method found nothing
    wrong:   the method found something else
    made_up: the answer is blank but the method gave one anyway
    """

    answer, found = normalise(answer), normalise(found)

    if answer == found:
        return "right"
    if not found:
        return "missed"
    if not answer:
        return "made_up"
    return "wrong"


def likely_range(right, total):
    """
    95% range (Wilson) for the true accuracy: 300 rows is a sample, so a
    small gap between two methods can be luck.
    """

    if not total:
        return 0.0, 0.0

    z = 1.96
    share = right / total
    centre = share + z * z / (2 * total)
    spread = z * math.sqrt(share * (1 - share) / total + z * z / (4 * total * total))
    bottom = 1 + z * z / total
    return (centre - spread) / bottom, (centre + spread) / bottom


def chance_of_luck(only_a, only_b):
    """
    Exact McNemar test on the rows only one method got right: how often a gap
    this big would appear if both methods were equally good.
    """

    n = only_a + only_b
    if n == 0:
        return 1.0
    tail = sum(math.comb(n, k) for k in range(min(only_a, only_b) + 1)) / 2**n
    return min(1.0, 2 * tail)


def judge_any(answers, found):
    """
    Like judge(), for real descriptions where several answers can be right:
    "Infotrend|Toshiba", or "C160|(blank)" when leaving it empty is also fine.
    """

    options = ["" if a == "(blank)" else a for a in str(answers).split("|")]
    results = [judge(option, found) for option in options]
    return "right" if "right" in results else results[0]
