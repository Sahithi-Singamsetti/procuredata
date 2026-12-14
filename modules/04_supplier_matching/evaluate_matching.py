"""
Step 5-7: measure the supplier matcher against the hand-labelled answer key.

Reads the 200 labelled pairs in reports/supplier_evaluation_200_pairs.csv,
scores every pair with the current matcher and writes:

  reports/supplier_evaluation_results.csv   one row per labelled pair
  reports/supplier_evaluation_metrics.csv   precision and recall, overall and per group
  reports/supplier_cutoff_tradeoff.csv      precision and recall at every cut-off
  reports/supplier_evaluation_mistakes.csv  every mistake, with the reason
  reports/supplier_master_names.csv         original name -> one master name

Run from the project root:
    python modules/04_supplier_matching/evaluate_matching.py
"""

from pathlib import Path
import sys

import pandas as pd


PROJECT_ROOT = Path(__file__).resolve().parents[2]
MODULE_DIR = PROJECT_ROOT / "modules" / "04_supplier_matching"
SRC_DIR = MODULE_DIR / "src"

if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

from matching import (  # noqa: E402
    MATCH_THRESHOLD,
    REVIEW_THRESHOLD,
    calculate_idf_weights,
    score_supplier_pair,
)
from evaluation import (  # noqa: E402
    SAME,
    build_master_table,
    cutoff_sweep,
    explain_mistake,
    outcome_label,
    precision_recall,
    validate_answer_key,
)


SUPPLIER_FILE = MODULE_DIR / "data" / "processed" / "supplier_records_normalized.csv"
REPORT_DIR = MODULE_DIR / "reports"

ANSWER_KEY_FILE = REPORT_DIR / "supplier_evaluation_200_pairs.csv"
COLLISION_FILE = REPORT_DIR / "collision_review_pairs.csv"
CANDIDATE_FILE = REPORT_DIR / "supplier_match_candidates.csv"

RESULTS_FILE = REPORT_DIR / "supplier_evaluation_results.csv"
METRICS_FILE = REPORT_DIR / "supplier_evaluation_metrics.csv"
TRADEOFF_FILE = REPORT_DIR / "supplier_cutoff_tradeoff.csv"
MISTAKES_FILE = REPORT_DIR / "supplier_evaluation_mistakes.csv"
MASTER_FILE = REPORT_DIR / "supplier_master_names.csv"

# Targets from the project brief.
PRECISION_TARGET = 0.95
RECALL_TARGET = 0.85

# Cut-offs compared in the trade-off report.
SWEEP_CUTOFFS = list(range(50, 101))

# The cut-off used before the evaluation, kept for comparison.
ORIGINAL_CUTOFF = REVIEW_THRESHOLD


def _read_csv(path, **kwargs):
    if not path.exists():
        raise FileNotFoundError(f"Required file not found: {path}")
    return pd.read_csv(path, keep_default_na=False, **kwargs)


def score_answer_key(answer_key, suppliers):
    """Score every labelled pair the same way the pipeline does."""

    token_weights = calculate_idf_weights(suppliers["normalized_name"].tolist())
    results = []

    for _, row in answer_key.iterrows():
        pair = score_supplier_pair(
            row["normalized_name_1"], row["normalized_name_2"], token_weights
        )
        results.append(pair)

    return results


def metrics_table(scored, cutoffs):
    """Precision and recall per cut-off, overall and for each sample group."""

    rows = []

    for name, cutoff in cutoffs:
        predicted = scored["final_score"].map(
            lambda score, c=cutoff: pd.notna(score) and score >= c
        )

        scopes = [("All 200 pairs", scored.index)]
        scopes += [
            (group, scored.index[scored["sample_group"] == group])
            for group in scored["sample_group"].drop_duplicates().sort_values()
        ]

        for scope, index in scopes:
            stats = precision_recall(
                scored.loc[index, "actual_same"].tolist(),
                predicted.loc[index].tolist(),
            )
            rows.append({"setting": name, "cutoff": cutoff, "scope": scope, **stats})

    return pd.DataFrame(rows)


def mistakes_table(scored, pair_results, cutoffs):
    rows = []

    for name, cutoff in cutoffs:
        for index, row in scored.iterrows():
            score = row["final_score"]
            predicted = pd.notna(score) and score >= cutoff

            if predicted == row["actual_same"]:
                continue

            rows.append({
                "setting": name,
                "cutoff": cutoff,
                "pair_id": row["pair_id"],
                "supplier_name_1": row["supplier_name_1"],
                "supplier_name_2": row["supplier_name_2"],
                "sample_group": row["sample_group"],
                "human_label": row["human_label"],
                "final_score": score,
                "mistake": outcome_label(row["actual_same"], predicted),
                "why": explain_mistake(
                    row["normalized_name_1"],
                    row["normalized_name_2"],
                    pair_results[index],
                    row["actual_same"],
                    cutoff,
                ),
                "reviewer_notes": row["reviewer_notes"],
            })

    return pd.DataFrame(rows)


def best_cutoff(tradeoff):
    """Lowest cut-off that meets both targets (keeps the most recall)."""

    passing = tradeoff[
        (tradeoff["precision"] >= PRECISION_TARGET)
        & (tradeoff["recall"] >= RECALL_TARGET)
    ]
    return None if passing.empty else int(passing["cutoff"].min())


def master_links(answer_key):
    """Pairs that count as the same company when building master names."""

    collisions = _read_csv(COLLISION_FILE, dtype=str)
    candidates = _read_csv(CANDIDATE_FILE, dtype={"uei_1": str, "uei_2": str})

    links = [
        (row.uei_1, row.uei_2, "Exact name")
        for row in collisions.itertuples()
    ]

    strong = candidates[candidates["final_score"].astype(float) >= MATCH_THRESHOLD]
    links += [
        (row.uei_1, row.uei_2, f"Score {MATCH_THRESHOLD}+")
        for row in strong.itertuples()
    ]

    labelled_same = answer_key[answer_key["human_label"] == SAME]
    links += [
        (row.uei_1, row.uei_2, "Answer key")
        for row in labelled_same.itertuples()
    ]

    labelled_different = answer_key[answer_key["human_label"] != SAME]
    blocked = [(row.uei_1, row.uei_2) for row in labelled_different.itertuples()]

    return links, blocked


def run_evaluation():

    answer_key = validate_answer_key(
        _read_csv(ANSWER_KEY_FILE, dtype={"uei_1": str, "uei_2": str})
    )
    suppliers = _read_csv(SUPPLIER_FILE, dtype={"recipient_uei": str})

    # 1. Score each labelled pair with the current matcher.
    pair_results = score_answer_key(answer_key, suppliers)

    scored = answer_key.copy()
    scored["actual_same"] = scored["human_label"] == SAME
    scored["pipeline_step"] = [result["outcome"] for result in pair_results]
    scored["final_score"] = [result["final_score"] for result in pair_results]
    scored["match_category"] = [result["match_category"] for result in pair_results]
    scored["predicted_same"] = scored["final_score"].map(
        lambda score: pd.notna(score) and score >= MATCH_THRESHOLD
    )
    scored["result"] = [
        outcome_label(actual, predicted)
        for actual, predicted in zip(scored["actual_same"], scored["predicted_same"])
    ]

    # 2. Precision / recall and the cut-off trade-off.
    settings = [
        (f"Chosen cut-off ({MATCH_THRESHOLD})", MATCH_THRESHOLD),
        (f"Original cut-off ({ORIGINAL_CUTOFF})", ORIGINAL_CUTOFF),
    ]
    metrics = metrics_table(scored, settings)
    tradeoff = cutoff_sweep(
        scored["actual_same"].tolist(),
        [None if pd.isna(score) else score for score in scored["final_score"]],
        SWEEP_CUTOFFS,
    )
    mistakes = mistakes_table(scored, pair_results, settings)

    # 3. Master names.
    links, blocked = master_links(answer_key)
    master = build_master_table(
        suppliers[["recipient_uei", "recipient_name", "transaction_count"]],
        links,
        blocked,
    )

    # 4. Save.
    REPORT_DIR.mkdir(parents=True, exist_ok=True)

    scored.drop(columns=["actual_same"]).to_csv(RESULTS_FILE, index=False)
    metrics.round(4).to_csv(METRICS_FILE, index=False)
    tradeoff.round(4).to_csv(TRADEOFF_FILE, index=False)
    mistakes.to_csv(MISTAKES_FILE, index=False)
    master.to_csv(MASTER_FILE, index=False)

    # 5. Summary.
    overall = metrics[metrics["scope"] == "All 200 pairs"].set_index("cutoff")
    chosen = overall.loc[MATCH_THRESHOLD]
    original = overall.loc[ORIGINAL_CUTOFF]

    print("=" * 65)
    print("SUPPLIER MATCHING EVALUATION (200 labelled pairs)")
    print("=" * 65)
    print("Labelled SAME:", int(scored["actual_same"].sum()),
          "| DIFFERENT:", int((~scored["actual_same"]).sum()))

    for label, row in [("Original", original), ("Chosen", chosen)]:
        print(
            f"{label:<9} cut-off {int(row.name):>3}: "
            f"precision {row['precision']:.1%}  recall {row['recall']:.1%}  "
            f"(TP {row['true_positives']}, FP {row['false_positives']}, "
            f"FN {row['false_negatives']}, TN {row['true_negatives']})"
        )

    meets = (
        chosen["precision"] >= PRECISION_TARGET
        and chosen["recall"] >= RECALL_TARGET
    )
    print("Meets targets (precision >= 95%, recall >= 85%):", "YES" if meets else "NO")
    print("Lowest cut-off meeting both targets:", best_cutoff(tradeoff))

    groups = master[master["group_size"] > 1]
    print(
        f"\nMaster names: {master['master_id'].nunique()} companies from "
        f"{len(master)} supplier records "
        f"({groups['master_id'].nunique()} companies have more than one record)"
    )
    print("Mistakes at the chosen cut-off:",
          int((mistakes["cutoff"] == MATCH_THRESHOLD).sum()),
          "| at the original cut-off:",
          int((mistakes["cutoff"] == ORIGINAL_CUTOFF).sum()))

    for path in [RESULTS_FILE, METRICS_FILE, TRADEOFF_FILE, MISTAKES_FILE, MASTER_FILE]:
        print("Saved:", path.relative_to(PROJECT_ROOT))

    return {
        "results": scored,
        "metrics": metrics,
        "tradeoff": tradeoff,
        "mistakes": mistakes,
        "master": master,
        "meets_targets": bool(meets),
    }


if __name__ == "__main__":
    run_evaluation()
