"""
Evaluation helpers for supplier name matching.

Measures the matcher against the hand-labelled answer key, sweeps the
cut-off to show the precision / recall trade-off, explains mistakes and
groups confirmed matches into one master name per company.
"""

import pandas as pd

from matching import normalize_matching_name


SAME = "SAME"
DIFFERENT = "DIFFERENT"
VALID_LABELS = {SAME, DIFFERENT}


# --------------------------------------------------
# ANSWER KEY
# --------------------------------------------------

def validate_answer_key(answer_key):
    """Check that every pair has a SAME or DIFFERENT label."""

    labels = answer_key["human_label"].fillna("").astype(str).str.strip().str.upper()
    invalid = answer_key.loc[~labels.isin(VALID_LABELS), "pair_id"].tolist()

    if invalid:
        raise ValueError(
            f"{len(invalid)} pairs have no valid label (SAME or DIFFERENT): "
            f"{invalid[:5]}"
        )

    answer_key = answer_key.copy()
    answer_key["human_label"] = labels
    return answer_key


# --------------------------------------------------
# METRICS
# --------------------------------------------------

def confusion_counts(actual_same, predicted_same):
    """Count true/false positives and negatives for two boolean lists."""

    pairs = list(zip(actual_same, predicted_same))

    if len(pairs) != len(actual_same) or len(pairs) != len(predicted_same):
        raise ValueError("actual and predicted lists must be the same length")

    return {
        "true_positives": sum(a and p for a, p in pairs),
        "false_positives": sum((not a) and p for a, p in pairs),
        "false_negatives": sum(a and (not p) for a, p in pairs),
        "true_negatives": sum((not a) and (not p) for a, p in pairs),
    }


def precision_recall(actual_same, predicted_same):
    """
    Precision: when we say SAME, how often are we right?
    Recall: of all real SAME pairs, how many did we find?
    """

    counts = confusion_counts(actual_same, predicted_same)

    tp = counts["true_positives"]
    fp = counts["false_positives"]
    fn = counts["false_negatives"]

    precision = tp / (tp + fp) if (tp + fp) else None
    recall = tp / (tp + fn) if (tp + fn) else None

    if precision is None or recall is None or (precision + recall) == 0:
        f1 = None
    else:
        f1 = 2 * precision * recall / (precision + recall)

    return {
        **counts,
        "pairs": len(actual_same),
        "precision": precision,
        "recall": recall,
        "f1": f1,
    }


def cutoff_sweep(actual_same, scores, cutoffs):
    """
    Precision and recall at each cut-off.

    ``scores`` holds the pipeline score per pair, or None when the
    pre-filter never compared the pair (it can never be predicted SAME).
    """

    rows = []

    for cutoff in cutoffs:
        predicted = [score is not None and score >= cutoff for score in scores]
        rows.append({"cutoff": cutoff, **precision_recall(actual_same, predicted)})

    return pd.DataFrame(rows)


def outcome_label(actual_same, predicted_same):
    """TP / FP / FN / TN in words a reviewer understands."""

    if actual_same and predicted_same:
        return "Correct match"
    if predicted_same:
        return "False match"
    if actual_same:
        return "Missed match"
    return "Correct non-match"


# --------------------------------------------------
# MISTAKE EXPLANATIONS
# --------------------------------------------------

def _word_differences(name_a, name_b):
    tokens_a = set(normalize_matching_name(name_a).split())
    tokens_b = set(normalize_matching_name(name_b).split())
    return sorted(tokens_a - tokens_b), sorted(tokens_b - tokens_a)


def _join(words):
    return ", ".join(words) if words else "nothing"


def explain_mistake(name_a, name_b, pair_result, actual_same, cutoff):
    """Plain-language reason why the matcher got a pair wrong."""

    only_a, only_b = _word_differences(name_a, name_b)
    shared = pair_result.get("shared_meaningful_tokens") or "no distinctive words"
    outcome = pair_result.get("outcome")
    score = pair_result.get("final_score")

    if not actual_same:
        if outcome == "exact":
            return (
                "Identical names after cleaning, but they are different "
                "organizations; the name alone cannot tell them apart."
            )
        return (
            f"Shares {shared} and scores {score:.1f} (cut-off {cutoff}), but the "
            f"words that differ ({_join(only_a)} vs {_join(only_b)}) "
            "belong to a different company."
        )

    if outcome == "blocked_tokens":
        count = pair_result.get("shared_token_count", 0)
        return (
            f"Only {count} distinctive word in common ({shared}), so the "
            "pre-filter skipped the pair. Subsidiary names like this need "
            "parent-company data, not name similarity."
        )

    if outcome == "blocked_overlap":
        return (
            f"Weighted word overlap {pair_result.get('weighted_overlap', 0):.2f} "
            "is below 0.25, so the pre-filter skipped the pair."
        )

    extra = only_a or only_b
    return (
        f"Extra words ({_join(extra)}) pull the score down to {score:.1f}, "
        f"below the cut-off of {cutoff}."
    )


# --------------------------------------------------
# MASTER NAMES
# --------------------------------------------------

class _UnionFind:

    def __init__(self, items):
        self.parent = {item: item for item in items}

    def find(self, item):
        root = item
        while self.parent[root] != root:
            root = self.parent[root]
        while self.parent[item] != root:
            self.parent[item], item = root, self.parent[item]
        return root

    def union(self, a, b):
        root_a, root_b = self.find(a), self.find(b)
        if root_a != root_b:
            self.parent[max(root_a, root_b)] = min(root_a, root_b)


def build_master_table(suppliers, links, blocked_links=()):
    """
    Group suppliers into one master name per company.

    suppliers: DataFrame with recipient_uei, recipient_name, transaction_count.
    links: iterable of (uei_a, uei_b, source) pairs judged to be the same company.
    blocked_links: (uei_a, uei_b) pairs a person said are DIFFERENT; these
        links are never used, even if the matcher suggested them.

    The master name is the group's core name: the one with the fewest
    meaningful words (BLUE ORIGIN beats BLUE ORIGIN TEXAS), then the most
    transactions, then the shortest spelling.
    """

    suppliers = suppliers.copy()
    suppliers["recipient_uei"] = suppliers["recipient_uei"].astype(str)
    ueis = suppliers["recipient_uei"].tolist()
    known = set(ueis)

    blocked = {frozenset((str(a), str(b))) for a, b in blocked_links}
    groups = _UnionFind(ueis)
    sources = {}

    for uei_a, uei_b, source in links:
        uei_a, uei_b = str(uei_a), str(uei_b)

        if uei_a not in known or uei_b not in known or uei_a == uei_b:
            continue
        if frozenset((uei_a, uei_b)) in blocked:
            continue

        groups.union(uei_a, uei_b)
        for uei in (uei_a, uei_b):
            sources.setdefault(uei, set()).add(source)

    suppliers["_group"] = suppliers["recipient_uei"].map(groups.find)

    ranked = suppliers.assign(
        _words=suppliers["recipient_name"].map(
            lambda name: len(normalize_matching_name(name).split()) or 99
        ),
        _length=suppliers["recipient_name"].str.len(),
    )
    ranked = ranked.sort_values(
        ["_group", "_words", "transaction_count", "_length", "recipient_name"],
        ascending=[True, True, False, True, True],
    )
    master_names = ranked.drop_duplicates("_group").set_index("_group")["recipient_name"]

    suppliers["master_name"] = suppliers["_group"].map(master_names)
    suppliers["group_size"] = suppliers.groupby("_group")["recipient_uei"].transform("size")
    suppliers["group_transactions"] = suppliers.groupby("_group")["transaction_count"].transform("sum")
    suppliers["linked_by"] = suppliers["recipient_uei"].map(
        lambda uei: " + ".join(sorted(sources.get(uei, []))) or "Own name"
    )

    order = (
        suppliers.drop_duplicates("_group")
        .sort_values(["group_transactions", "master_name"], ascending=[False, True])["_group"]
        .tolist()
    )
    master_ids = {group: f"SUP-{index:04d}" for index, group in enumerate(order, start=1)}
    suppliers["master_id"] = suppliers["_group"].map(master_ids)

    result = suppliers.sort_values(
        ["master_id", "transaction_count", "recipient_name"],
        ascending=[True, False, True],
    )

    return result[[
        "master_id",
        "master_name",
        "recipient_name",
        "recipient_uei",
        "transaction_count",
        "group_size",
        "group_transactions",
        "linked_by",
    ]].rename(columns={
        "recipient_name": "original_name",
        "recipient_uei": "uei",
    }).reset_index(drop=True)
