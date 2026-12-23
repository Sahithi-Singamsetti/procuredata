
import numpy as np
import pandas as pd

from normalize_headers import normalize_header
from rule_based_matcher import rule_based_match
from match_headers import get_confidence_level


# Minimum score required for automatic mapping
MIN_AUTO_MATCH_SCORE = 70


def get_unique_mapped_column(candidates, standard_field):
    """
    Return a supporting column only when exactly one
    confidently recognized candidate exists for that field.
    """

    matches = [
        candidate
        for candidate in candidates
        if candidate["standard_field"] == standard_field
        and candidate["status"] == "matched"
        and candidate["score"] >= MIN_AUTO_MATCH_SCORE
    ]

    if len(matches) != 1:
        return None

    return matches[0]["original_header"]


def relationship_is_valid(df, quantity_col, value_col, total_col):
    """
    Check whether quantity * value approximately equals total.

    Require at least 90% valid rows and at least 95%
    of those rows to satisfy the arithmetic relationship.
    """

    quantity = pd.to_numeric(df[quantity_col], errors="coerce")
    value = pd.to_numeric(df[value_col], errors="coerce")
    total = pd.to_numeric(df[total_col], errors="coerce")

    valid = (
        quantity.notna()
        & value.notna()
        & total.notna()
        & (quantity != 0)
    )

    minimum_valid_rows = max(10, int(np.ceil(len(df) * 0.90)))

    if valid.sum() < minimum_valid_rows:
        return False

    expected_total = quantity[valid] * value[valid]

    matches = np.isclose(
        expected_total,
        total[valid],
        rtol=0.001,
        atol=0.01
    )

    return matches.mean() >= 0.95


def looks_like_dates(column):
    """At least 95% of the filled values are dates such as 2026-03-14 or 14/03/2026."""

    values = column.dropna().astype(str).str.strip()

    if len(values) < 10:
        return False

    date_shaped = values.str.match(r"\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}")
    parsed = pd.to_datetime(values, errors="coerce", format="mixed")

    return (date_shaped & parsed.notna()).mean() >= 0.95


def apply_contextual_matching(df, candidates):
    """
    Resolve selected ambiguous headers using relationships
    between already recognized procurement columns.
    """

    for candidate in candidates:

        if candidate["status"] != "needs_review":
            continue

        header = candidate["original_header"].strip().lower()

        # Resolve Amount -> total_spend
        if header == "amount":

            quantity_col = get_unique_mapped_column(
                candidates, "quantity"
            )

            unit_price_col = get_unique_mapped_column(
                candidates, "unit_price"
            )

            if quantity_col and unit_price_col:

                valid = relationship_is_valid(
                    df,
                    quantity_col,
                    unit_price_col,
                    candidate["original_header"]
                )

                if valid:
                    candidate["standard_field"] = "total_spend"
                    candidate["score"] = 95
                    candidate["status"] = "matched"

        # Resolve Price -> unit_price
        elif header == "price":

            quantity_col = get_unique_mapped_column(
                candidates, "quantity"
            )

            total_spend_col = get_unique_mapped_column(
                candidates, "total_spend"
            )

            if quantity_col and total_spend_col:

                valid = relationship_is_valid(
                    df,
                    quantity_col,
                    candidate["original_header"],
                    total_spend_col
                )

                if valid:
                    candidate["standard_field"] = "unit_price"
                    candidate["score"] = 95
                    candidate["status"] = "matched"

        # Resolve Count -> quantity
        elif header == "count":

            unit_price_col = get_unique_mapped_column(
                candidates, "unit_price"
            )

            total_spend_col = get_unique_mapped_column(
                candidates, "total_spend"
            )

            if unit_price_col and total_spend_col:

                valid = relationship_is_valid(
                    df,
                    candidate["original_header"],
                    unit_price_col,
                    total_spend_col
                )

                if valid:
                    candidate["standard_field"] = "quantity"
                    candidate["score"] = 95
                    candidate["status"] = "matched"

        # Resolve Date -> date, when it holds dates and is the only date column
        elif header == "date":

            other_dates = [
                other for other in candidates
                if other is not candidate
                and "date" in normalize_header(other["original_header"]).split()
            ]

            if not other_dates and looks_like_dates(df[candidate["original_header"]]):
                candidate["standard_field"] = "date"
                candidate["score"] = 95
                candidate["status"] = "matched"

    return candidates


def map_columns_rule_based(file_path):
    """
    Map CSV columns using rule-based and contextual matching.

    Only mappings with scores of 70 or above are
    automatically accepted.

    Lower-confidence mappings are sent for human review.
    One-to-one field assignment is enforced.
    """

    df = pd.read_csv(file_path)
    original_headers = df.columns.tolist()

    candidates = []

    # Step 1: Generate header-based matching results
    for header in original_headers:

        standard_field, score, status = rule_based_match(header)

        # Step 2: Apply the automatic matching threshold
        if status == "matched" and score < MIN_AUTO_MATCH_SCORE:
            standard_field = None
            status = "needs_review"

        candidates.append({
            "original_header": header,
            "standard_field": standard_field,
            "score": score,
            "status": status
        })

    # Step 3: Resolve eligible ambiguous headers using data context
    candidates = apply_contextual_matching(df, candidates)

    # Step 4: Process higher-scoring matches first
    candidates.sort(
        key=lambda item: item["score"],
        reverse=True
    )

    assigned_fields = set()
    mapping_results = []

    # Step 5: Enforce one-to-one field assignment
    for candidate in candidates:

        standard_field = candidate["standard_field"]
        score = candidate["score"]
        status = candidate["status"]

        if status == "needs_review":
            final_field = None
            final_status = "needs_review"

        elif standard_field in assigned_fields:
            final_field = None
            final_status = "needs_review"

        else:
            final_field = standard_field
            final_status = "matched"
            assigned_fields.add(standard_field)

        if final_status == "needs_review":
            confidence = "Review"
        else:
            confidence = get_confidence_level(score)

        mapping_results.append({
            "original_header": candidate["original_header"],
            "standard_field": final_field,
            "score": score,
            "status": final_status,
            "confidence": confidence
        })

    results = pd.DataFrame(mapping_results)

    # Step 6: Restore original CSV column order
    results["original_order"] = results["original_header"].map(
        {
            header: index
            for index, header in enumerate(original_headers)
        }
    )

    results = results.sort_values("original_order")
    results = results.drop(columns=["original_order"])

    return results.reset_index(drop=True)
