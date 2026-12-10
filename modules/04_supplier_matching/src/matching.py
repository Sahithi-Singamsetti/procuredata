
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
# STEP 5: SUPPLIER CANDIDATE SEARCH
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
