
import pandas as pd
from pathlib import Path
from itertools import combinations
from collections import Counter
import math
import sys


PROJECT_ROOT = Path(__file__).resolve().parents[3]

SRC_PATH = PROJECT_ROOT / "modules" / "04_supplier_matching" / "src"

if str(SRC_PATH) not in sys.path:
    sys.path.insert(0, str(SRC_PATH))

from matching import (
    calculate_similarity,
    normalize_matching_name,
    get_distinctive_tokens,
    classify_match
)


MODULE_DIR = PROJECT_ROOT / "modules" / "04_supplier_matching"

DEFAULT_DATA_PATH = (
    MODULE_DIR
    / "data"
    / "processed"
    / "supplier_records_normalized.csv"
)

DEFAULT_REPORT_DIR = MODULE_DIR / "reports"

SCORE_THRESHOLD = 80
MIN_SHARED_TOKENS = 2
MIN_WEIGHTED_OVERLAP = 0.25

ANALYSIS_GENERIC_TOKENS = {
    "SPACE",
    "ELECTRONICS"
}


# --------------------------------------------------
# TOKEN PROCESSING FUNCTIONS
# --------------------------------------------------

def get_meaningful_tokens(name):

    if not isinstance(name, str) or not name.strip():
        return set()

    tokens = get_distinctive_tokens(name)

    return {
        token
        for token in tokens
        if token not in ANALYSIS_GENERIC_TOKENS
    }


def calculate_idf_weights(names):

    document_frequency = Counter()

    for name in names:
        document_frequency.update(get_meaningful_tokens(name))

    total_documents = len(names)

    return {
        token: math.log(
            (1 + total_documents) / (1 + frequency)
        ) + 1
        for token, frequency in document_frequency.items()
    }


def calculate_weighted_overlap(tokens_a, tokens_b, weights):

    if not tokens_a or not tokens_b:
        return 0.0

    shared = tokens_a.intersection(tokens_b)
    combined = tokens_a.union(tokens_b)

    shared_weight = sum(
        weights.get(token, 1.0)
        for token in shared
    )

    total_weight = sum(
        weights.get(token, 1.0)
        for token in combined
    )

    if total_weight == 0:
        return 0.0

    return shared_weight / total_weight


def make_pair_key(uei_a, uei_b):

    return tuple(sorted((str(uei_a), str(uei_b))))


# --------------------------------------------------
# MAIN ANALYSIS FUNCTION
# --------------------------------------------------

def run_supplier_analysis(
    data_path=DEFAULT_DATA_PATH,
    report_dir=DEFAULT_REPORT_DIR
):

    data_path = Path(data_path)
    report_dir = Path(report_dir)

    if not data_path.exists():
        raise FileNotFoundError(
            f"Normalized supplier dataset not found: {data_path}"
        )

    df = pd.read_csv(data_path)

    required_columns = {
        "recipient_name",
        "recipient_uei",
        "normalized_name",
        "legal_suffix"
    }

    missing_columns = required_columns - set(df.columns)

    if missing_columns:
        raise ValueError(
            f"Missing required columns: {sorted(missing_columns)}"
        )

    df = df.dropna(
        subset=[
            "recipient_name",
            "recipient_uei",
            "normalized_name"
        ]
    ).copy()

    df["legal_suffix"] = df["legal_suffix"].fillna("")

    unique_suppliers = df.drop_duplicates(
        subset=[
            "normalized_name",
            "recipient_name",
            "recipient_uei"
        ]
    ).copy()

    records = unique_suppliers.to_dict("records")

    print("=" * 75)
    print("SUPPLIER MATCHING ANALYSIS")
    print("=" * 75)

    print("\nTotal supplier records:", len(df))
    print("Unique supplier records:", len(unique_suppliers))
    print("Unique UEIs:", unique_suppliers["recipient_uei"].nunique())

    # TOKEN WEIGHTS

    print("\n--- TOKEN IMPORTANCE ANALYSIS ---")

    token_weights = calculate_idf_weights(
        unique_suppliers["normalized_name"].tolist()
    )

    print("Unique distinctive tokens:", len(token_weights))

    common_tokens = sorted(
        token_weights.items(),
        key=lambda item: item[1]
    )[:15]

    print("\nMost common / lowest-weight distinctive tokens:")

    for token, weight in common_tokens:
        print(f"{token:<25} Weight: {weight:.3f}")

    # NORMALIZED NAME COLLISIONS

    collisions = (
        unique_suppliers.groupby("normalized_name")
        .agg(
            original_name_count=("recipient_name", "nunique"),
            uei_count=("recipient_uei", "nunique")
        )
        .reset_index()
    )

    collisions = collisions[
        collisions["uei_count"] > 1
    ]

    print("\n--- NORMALIZED NAME COLLISIONS ---")
    print("Total collision groups:", len(collisions))

    # EXACT COLLISION REPORT

    collision_groups = unique_suppliers[
        unique_suppliers["normalized_name"].isin(
            collisions["normalized_name"]
        )
    ]

    collision_pairs = []
    seen_collision_pairs = set()

    for normalized_name, group in collision_groups.groupby(
        "normalized_name"
    ):

        group_records = group.to_dict("records")

        for supplier_a, supplier_b in combinations(group_records, 2):

            uei_a = supplier_a["recipient_uei"]
            uei_b = supplier_b["recipient_uei"]

            if str(uei_a) == str(uei_b):
                continue

            pair_key = make_pair_key(uei_a, uei_b)

            if pair_key in seen_collision_pairs:
                continue

            seen_collision_pairs.add(pair_key)

            collision_pairs.append({
                "normalized_name": normalized_name,
                "supplier_name_1": supplier_a["recipient_name"],
                "legal_suffix_1": supplier_a["legal_suffix"],
                "uei_1": uei_a,
                "supplier_name_2": supplier_b["recipient_name"],
                "legal_suffix_2": supplier_b["legal_suffix"],
                "uei_2": uei_b,
                "same_uei": False,
                "match_category": "Exact Name Collision",
                "review_status": "Pending Human Review"
            })

    collision_pairs_df = pd.DataFrame(collision_pairs)

    report_dir.mkdir(
        parents=True,
        exist_ok=True
    )

    collision_output = report_dir / "collision_review_pairs.csv"

    collision_pairs_df.to_csv(
        collision_output,
        index=False
    )

    # FUZZY MATCHING

    print("\n--- FUZZY MATCHING ---")

    total_comparisons = len(records) * (len(records) - 1) // 2

    print("Total possible comparisons:", total_comparisons)
    print("Similarity threshold:", SCORE_THRESHOLD)
    print("Minimum shared distinctive tokens:", MIN_SHARED_TOKENS)
    print("Minimum weighted overlap:", MIN_WEIGHTED_OVERLAP)

    fuzzy_candidates = []

    seen_fuzzy_pairs = set()

    skipped_same_uei = 0
    skipped_exact_names = 0
    skipped_low_token_overlap = 0
    skipped_low_weighted_overlap = 0
    skipped_low_similarity = 0

    for supplier_a, supplier_b in combinations(records, 2):

        uei_a = supplier_a["recipient_uei"]
        uei_b = supplier_b["recipient_uei"]

        if str(uei_a) == str(uei_b):
            skipped_same_uei += 1
            continue

        pair_key = make_pair_key(uei_a, uei_b)

        if pair_key in seen_fuzzy_pairs:
            continue

        seen_fuzzy_pairs.add(pair_key)

        name_a = supplier_a["normalized_name"]
        name_b = supplier_b["normalized_name"]

        if name_a == name_b:
            skipped_exact_names += 1
            continue

        tokens_a = get_meaningful_tokens(name_a)
        tokens_b = get_meaningful_tokens(name_b)

        shared_tokens = tokens_a.intersection(tokens_b)

        meaningful_a = normalize_matching_name(name_a)
        meaningful_b = normalize_matching_name(name_b)

        same_meaningful_name = (
            bool(meaningful_a)
            and meaningful_a == meaningful_b
        )

        if (
            len(shared_tokens) < MIN_SHARED_TOKENS
            and not same_meaningful_name
        ):
            skipped_low_token_overlap += 1
            continue

        weighted_overlap = calculate_weighted_overlap(
            tokens_a,
            tokens_b,
            token_weights
        )

        if (
            weighted_overlap < MIN_WEIGHTED_OVERLAP
            and not same_meaningful_name
        ):
            skipped_low_weighted_overlap += 1
            continue

        scores = calculate_similarity(name_a, name_b)

        if scores is None:
            continue

        final_score = scores["final_score"]

        if final_score < SCORE_THRESHOLD:
            skipped_low_similarity += 1
            continue

        category = classify_match(
            name_a,
            name_b,
            final_score
        )

        fuzzy_candidates.append({
            "supplier_name_1": supplier_a["recipient_name"],
            "legal_suffix_1": supplier_a["legal_suffix"],
            "uei_1": uei_a,
            "supplier_name_2": supplier_b["recipient_name"],
            "legal_suffix_2": supplier_b["legal_suffix"],
            "uei_2": uei_b,
            "normalized_name_1": name_a,
            "normalized_name_2": name_b,
            "shared_meaningful_tokens": ", ".join(
                sorted(shared_tokens)
            ),
            "shared_token_count": len(shared_tokens),
            "weighted_overlap": round(weighted_overlap, 4),
            "ratio_score": scores["ratio"],
            "token_sort_score": scores["token_sort_score"],
            "token_set_score": scores["token_set_score"],
            "meaningful_score": scores["meaningful_score"],
            "meaningful_token_score": scores["meaningful_token_score"],
            "final_score": final_score,
            "match_category": category,
            "review_status": "Needs Human Review"
        })

    # SAVE FUZZY MATCH REPORT

    fuzzy_df = pd.DataFrame(fuzzy_candidates)

    if not fuzzy_df.empty:

        fuzzy_df = fuzzy_df.sort_values(
            by=["final_score", "weighted_overlap"],
            ascending=[False, False]
        ).reset_index(drop=True)

    fuzzy_output = report_dir / "supplier_match_candidates.csv"

    fuzzy_df.to_csv(
        fuzzy_output,
        index=False
    )

    # CATEGORY SUMMARY

    category_order = [
        "Near-Exact Match",
        "Strong Fuzzy Match",
        "Moderate Fuzzy Match",
        "Weak Match"
    ]

    category_summary = (
        fuzzy_df["match_category"]
        .value_counts()
        .reindex(category_order, fill_value=0)
        .rename_axis("match_category")
        .reset_index(name="candidate_count")
        if not fuzzy_df.empty
        else pd.DataFrame({
            "match_category": category_order,
            "candidate_count": [0, 0, 0, 0]
        })
    )

    summary_output = (
        report_dir / "supplier_match_category_summary.csv"
    )

    category_summary.to_csv(
        summary_output,
        index=False
    )

    # DISPLAY RESULTS

    print("\n--- FUZZY MATCHING RESULTS ---")
    print("Total possible comparisons:", total_comparisons)
    print("Exact name collision pairs:", len(collision_pairs_df))
    print("Fuzzy candidate pairs found:", len(fuzzy_df))

    print("\n--- FILTERING SUMMARY ---")
    print("Same UEI pairs skipped:", skipped_same_uei)
    print("Exact-name pairs handled separately:", skipped_exact_names)
    print("Low distinctive-token overlap rejected:", skipped_low_token_overlap)
    print("Low weighted overlap rejected:", skipped_low_weighted_overlap)
    print("Below similarity threshold:", skipped_low_similarity)

    print("\n--- MATCH CATEGORY SUMMARY ---")
    print(category_summary.to_string(index=False))

    print("\nCollision report:", collision_output)
    print("Fuzzy candidate report:", fuzzy_output)
    print("Category summary:", summary_output)

    if not fuzzy_df.empty:

        print("\nTop 20 candidate matches:")

        display_columns = [
            "supplier_name_1",
            "legal_suffix_1",
            "uei_1",
            "supplier_name_2",
            "legal_suffix_2",
            "uei_2",
            "shared_meaningful_tokens",
            "weighted_overlap",
            "final_score",
            "match_category",
            "review_status"
        ]

        print(
            fuzzy_df[display_columns]
            .head(20)
            .to_string(index=False)
        )

    else:
        print("\nNo fuzzy candidate pairs found at this threshold.")

    print("\n" + "=" * 75)
    print("SUPPLIER MATCHING ANALYSIS COMPLETED")
    print("=" * 75)

    return {
        "total_records": len(df),
        "unique_suppliers": len(unique_suppliers),
        "collision_groups": len(collisions),
        "collision_pairs": collision_pairs_df,
        "fuzzy_candidates": fuzzy_df,
        "category_summary": category_summary,
        "reports": {
            "collision": collision_output,
            "fuzzy": fuzzy_output,
            "summary": summary_output
        }
    }


if __name__ == "__main__":
    run_supplier_analysis()
