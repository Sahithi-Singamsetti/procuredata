
from collections import Counter
import math

from rapidfuzz import fuzz


# --------------------------------------------------
# STEP 1: NORMALIZATION CONFIGURATION
# --------------------------------------------------

GENERIC_TERMS = {
    "THE", "OF", "AND", "FOR", "IN", "AT", "A", "AN",
    "INC", "INCORPORATED", "LLC", "CORP", "CORPORATION",
    "LTD", "LIMITED", "CO", "COMPANY"
}

ABBREVIATIONS = {
    "INTERNATIONAL": "INTL",
    "TECHNOLOGIES": "TECH",
    "TECHNOLOGY": "TECH",
    "SERVICES": "SVCS",
    "SYSTEMS": "SYS",
    "INDUSTRIES": "IND",
    "INDUSTRY": "IND",
    "MANUFACTURING": "MFG",
    "MANUFACTURERS": "MFG",
    "ASSOCIATES": "ASSOC",
    "ASSOCIATION": "ASSOC",
    "ENGINEERING": "ENG",
    "ENGINEERS": "ENG",
    "GROUP": "GRP",
}

NON_DISTINCTIVE_TOKENS = {
    "UNIVERSITY", "STATE", "TECH", "SOLUTIONS", "SVCS",
    "SYS", "IND", "MFG", "GRP", "ENG", "RESEARCH",
    "INSTITUTE", "INSTITUTES", "FOUNDATION", "FEDERAL",
    "GOVERNMENT", "NORTH", "AMERICA", "USA", "ASSOC",
    "SOCIETY", "TRUSTEES", "ADVANCED", "INTERNATIONAL",
    "INTL", "SPACE", "ELECTRONICS"
}

# Thresholds shared by the pipeline, the evaluation and the app.
REVIEW_THRESHOLD = 80   # lowest score shown to reviewers as a possible match
MATCH_THRESHOLD = 90    # cut-off where a pair is predicted to be the same company
MIN_SHARED_TOKENS = 2
MIN_WEIGHTED_OVERLAP = 0.25

# Extra words ignored by the pre-filter (blocking) step only.
ANALYSIS_GENERIC_TOKENS = {"SPACE", "ELECTRONICS"}

# --------------------------------------------------
# STEP 2: NAME NORMALIZATION
# --------------------------------------------------

def normalize_matching_name(name):
    """Normalize supplier names for similarity comparison."""

    if name is None:
        return ""

    text = str(name).upper().strip()

    if not text:
        return ""

    cleaned = "".join(
        character if character.isalnum() else " "
        for character in text
    )

    tokens = cleaned.split()
    normalized_tokens = []

    for token in tokens:

        if token in GENERIC_TERMS:
            continue

        token = ABBREVIATIONS.get(token, token)
        normalized_tokens.append(token)

    return " ".join(normalized_tokens)


def remove_generic_terms(name):
    """Remove legal and common generic terms."""

    if name is None:
        return ""

    tokens = str(name).upper().split()

    return " ".join(
        token for token in tokens
        if token not in GENERIC_TERMS
    )


def get_distinctive_tokens(name):
    """Return tokens useful for distinguishing suppliers."""

    normalized_name = normalize_matching_name(name)

    return {
        token
        for token in normalized_name.split()
        if token not in NON_DISTINCTIVE_TOKENS
    }


# --------------------------------------------------
# STEP 3: SHARED MATCH CLASSIFICATION
# --------------------------------------------------

def classify_match(name_a, name_b, final_score):
    """
    Apply consistent classification across the entire module.

    Near-Exact requires identical meaningful normalized names.
    Fuzzy categories are determined by similarity score.
    """

    meaningful_a = normalize_matching_name(name_a)
    meaningful_b = normalize_matching_name(name_b)

    if meaningful_a and meaningful_a == meaningful_b:
        return "Near-Exact Match"

    if final_score >= 90:
        return "Strong Fuzzy Match"

    if final_score >= 80:
        return "Moderate Fuzzy Match"

    return "Weak Match"


# --------------------------------------------------
# STEP 4: SIMILARITY CALCULATION
# --------------------------------------------------

def calculate_similarity(name_a, name_b):
    """Calculate supplier-name similarity with safeguards."""

    if name_a is None or name_b is None:
        return None

    if not str(name_a).strip() or not str(name_b).strip():
        return None

    name_a = str(name_a).upper().strip()
    name_b = str(name_b).upper().strip()

    ratio_score = fuzz.ratio(name_a, name_b)
    token_sort_score = fuzz.token_sort_ratio(name_a, name_b)
    token_set_score = fuzz.token_set_ratio(name_a, name_b)
    weighted_ratio = fuzz.WRatio(name_a, name_b)

    normalized_a = normalize_matching_name(name_a)
    normalized_b = normalize_matching_name(name_b)

    meaningful_score = fuzz.ratio(normalized_a, normalized_b)

    meaningful_token_score = fuzz.token_set_ratio(
        normalized_a,
        normalized_b
    )

    distinctive_a = get_distinctive_tokens(name_a)
    distinctive_b = get_distinctive_tokens(name_b)

    shared_distinctive_tokens = distinctive_a.intersection(
        distinctive_b
    )

    if normalized_a and normalized_a == normalized_b:
        final_score = 100.0

    else:
        final_score = (
            0.70 * meaningful_score
            + 0.30 * meaningful_token_score
        )

        # Generic wording alone cannot produce a strong match.
        if not shared_distinctive_tokens:
            final_score = min(final_score, 69.0)

        shared_tokens = set(normalized_a.split()).intersection(
            set(normalized_b.split())
        )

        total_tokens = set(normalized_a.split()).union(
            set(normalized_b.split())
        )

        if (
            len(shared_tokens) == 1
            and len(total_tokens) >= 3
            and meaningful_score < 60
            and meaningful_token_score < 65
        ):
            final_score = min(final_score, 69.0)

    final_score = round(final_score, 2)

    return {
        "ratio": round(ratio_score, 2),
        "token_sort_score": round(token_sort_score, 2),
        "token_set_score": round(token_set_score, 2),
        "weighted_ratio": round(weighted_ratio, 2),
        "meaningful_score": round(meaningful_score, 2),
        "meaningful_token_score": round(meaningful_token_score, 2),
        "shared_distinctive_tokens": ", ".join(
            sorted(shared_distinctive_tokens)
        ),
        "distinctive_token_count": len(shared_distinctive_tokens),
        "final_score": final_score,
        "match_category": classify_match(
            name_a,
            name_b,
            final_score
        )
    }


# --------------------------------------------------
# STEP 5: PRE-FILTER (BLOCKING) AND PIPELINE SCORE
# --------------------------------------------------

def get_meaningful_tokens(name):
    """Distinctive tokens used by the pre-filter."""

    if not isinstance(name, str) or not name.strip():
        return set()

    return {
        token
        for token in get_distinctive_tokens(name)
        if token not in ANALYSIS_GENERIC_TOKENS
    }


def calculate_idf_weights(names):
    """Weight each token by how rare it is across all supplier names."""

    document_frequency = Counter()

    for name in names:
        document_frequency.update(get_meaningful_tokens(name))

    total_documents = len(names)

    return {
        token: math.log((1 + total_documents) / (1 + frequency)) + 1
        for token, frequency in document_frequency.items()
    }


def calculate_weighted_overlap(tokens_a, tokens_b, weights):
    """Share of the combined token weight that both names have in common."""

    if not tokens_a or not tokens_b:
        return 0.0

    shared = tokens_a.intersection(tokens_b)
    combined = tokens_a.union(tokens_b)

    shared_weight = sum(weights.get(token, 1.0) for token in shared)
    total_weight = sum(weights.get(token, 1.0) for token in combined)

    if total_weight == 0:
        return 0.0

    return shared_weight / total_weight


def score_supplier_pair(name_a, name_b, token_weights):
    """
    Score two suffix-stripped supplier names exactly as the pipeline does.

    Returns a dict with ``outcome``:
      - "exact": identical names (an exact name collision, score 100)
      - "blocked_tokens": fewer than MIN_SHARED_TOKENS distinctive words shared
      - "blocked_overlap": weighted overlap below MIN_WEIGHTED_OVERLAP
      - "scored": passed the pre-filter and was scored 0-100
    ``final_score`` is None when the pair was blocked.
    """

    name_a = "" if name_a is None else str(name_a)
    name_b = "" if name_b is None else str(name_b)

    tokens_a = get_meaningful_tokens(name_a)
    tokens_b = get_meaningful_tokens(name_b)
    shared_tokens = tokens_a.intersection(tokens_b)
    weighted_overlap = calculate_weighted_overlap(
        tokens_a, tokens_b, token_weights
    )

    result = {
        "outcome": "scored",
        "final_score": None,
        "match_category": "Weak Match",
        "shared_meaningful_tokens": ", ".join(sorted(shared_tokens)),
        "shared_token_count": len(shared_tokens),
        "weighted_overlap": round(weighted_overlap, 4),
    }

    if name_a and name_a == name_b:
        result.update(
            outcome="exact",
            final_score=100.0,
            match_category="Exact Name Collision",
        )
        return result

    meaningful_a = normalize_matching_name(name_a)
    same_meaningful_name = (
        bool(meaningful_a) and meaningful_a == normalize_matching_name(name_b)
    )

    if not same_meaningful_name:
        if len(shared_tokens) < MIN_SHARED_TOKENS:
            result["outcome"] = "blocked_tokens"
            return result

        if weighted_overlap < MIN_WEIGHTED_OVERLAP:
            result["outcome"] = "blocked_overlap"
            return result

    scores = calculate_similarity(name_a, name_b)

    if scores is None:
        result["outcome"] = "blocked_tokens"
        return result

    result.update(scores)
    result["outcome"] = "scored"
    return result


def is_predicted_match(pair_result, cutoff=MATCH_THRESHOLD):
    """True when the pipeline would call this pair the same company."""

    score = pair_result.get("final_score")
    return score is not None and score >= cutoff


# --------------------------------------------------
# STEP 6: SUPPLIER CANDIDATE SEARCH
# --------------------------------------------------

def find_supplier_candidates(
    supplier_record,
    supplier_records,
    limit=5,
    score_cutoff=80
):
    """Find possible supplier matches for human review."""

    candidates = []

    source_uei = supplier_record.get("recipient_uei")
    source_name = supplier_record.get("recipient_name")

    for _, candidate in supplier_records.iterrows():

        candidate_uei = candidate.get("recipient_uei")
        candidate_name = candidate.get("recipient_name")

        if source_uei == candidate_uei:
            continue

        scores = calculate_similarity(
            source_name,
            candidate_name
        )

        if scores is None:
            continue

        if scores["final_score"] >= score_cutoff:

            candidates.append({
                "supplier_name": source_name,
                "candidate_name": candidate_name,
                "supplier_uei": source_uei,
                "candidate_uei": candidate_uei,
                **scores,
                "review_status": "Needs Review"
            })

    candidates.sort(
        key=lambda item: item["final_score"],
        reverse=True
    )

    return candidates[:limit]
