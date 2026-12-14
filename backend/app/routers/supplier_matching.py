
import sys
from pathlib import Path

import pandas as pd

from fastapi import APIRouter, HTTPException, Query

from backend.app.schemas.supplier_matching import ReviewDecisionRequest


router = APIRouter(
    prefix="/api/supplier-matching",
    tags=["Supplier Matching"],
)


# --------------------------------------------------
# Report locations
# --------------------------------------------------

PROJECT_ROOT = Path(__file__).resolve().parents[3]

REPORT_DIR = (
    PROJECT_ROOT
    / "modules"
    / "04_supplier_matching"
    / "reports"
)

COLLISION_FILE = REPORT_DIR / "collision_review_pairs.csv"
CANDIDATE_FILE = REPORT_DIR / "supplier_match_candidates.csv"
SUMMARY_FILE = REPORT_DIR / "supplier_match_category_summary.csv"

# Written by evaluate_matching.py (steps 5-7: answer key, metrics, master names).
METRICS_FILE = REPORT_DIR / "supplier_evaluation_metrics.csv"
TRADEOFF_FILE = REPORT_DIR / "supplier_cutoff_tradeoff.csv"
MISTAKES_FILE = REPORT_DIR / "supplier_evaluation_mistakes.csv"
MASTER_FILE = REPORT_DIR / "supplier_master_names.csv"

# Targets from the project brief.
PRECISION_TARGET = 0.95
RECALL_TARGET = 0.85

# Human decisions live apart from the generated reports, so re-running the
# pipeline never erases them. The data folder is git-ignored.
DECISIONS_FILE = (
    PROJECT_ROOT
    / "modules"
    / "04_supplier_matching"
    / "data"
    / "reviews"
    / "review_decisions.csv"
)

MODULE_SRC = PROJECT_ROOT / "modules" / "04_supplier_matching" / "src"

if str(MODULE_SRC) not in sys.path:
    sys.path.insert(0, str(MODULE_SRC))

import review_store  # noqa: E402  (module folder names start with digits)
from matching import MATCH_THRESHOLD, REVIEW_THRESHOLD  # noqa: E402

StatusFilter = Query(
    "all",
    pattern="^(all|pending|reviewed|same|different)$",
    description="all, pending, reviewed, same (confirmed) or different (rejected)",
)


# --------------------------------------------------
# Helper: Load report safely
# --------------------------------------------------

def load_report(file_path: Path) -> pd.DataFrame:

    if not file_path.exists():
        raise HTTPException(
            status_code=404,
            detail=f"Report not found: {file_path.name}. Run the supplier matching pipeline first.",
        )

    try:
        return pd.read_csv(file_path)

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Unable to read {file_path.name}: {str(error)}",
        )


# --------------------------------------------------
# Helper: Load a report with the saved review decisions applied
# --------------------------------------------------

def load_reviewed(file_path: Path, pair_type: str) -> pd.DataFrame:

    pairs = load_report(file_path)

    try:
        decisions = review_store.load_decisions(DECISIONS_FILE)
    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Unable to read saved review decisions: {str(error)}",
        )

    return review_store.apply_decisions(pairs, decisions, pair_type)


def count_decisions(df: pd.DataFrame) -> dict:

    counts = df["decision"].value_counts()

    return {
        "pending": int(counts.get("pending", 0)),
        "same": int(counts.get("same", 0)),
        "different": int(counts.get("different", 0)),
    }


# --------------------------------------------------
# Helper: Convert DataFrame to JSON-safe records
# --------------------------------------------------

def dataframe_to_records(df: pd.DataFrame):

    safe_df = df.astype(object).where(pd.notna(df), None)

    records = safe_df.to_dict(orient="records")

    cleaned_records = []

    for record in records:
        cleaned_record = {}

        for key, value in record.items():

            if pd.isna(value):
                value = None

            elif hasattr(value, "item"):
                value = value.item()

            cleaned_record[key] = value

        cleaned_records.append(cleaned_record)

    return cleaned_records


# --------------------------------------------------
# Helper: Search supplier records
# --------------------------------------------------

def apply_search(
    df: pd.DataFrame,
    search: str,
    columns: list,
):

    if not search:
        return df

    search = search.strip().lower()

    mask = pd.Series(False, index=df.index)

    for column in columns:

        if column in df.columns:
            mask |= (
                df[column]
                .fillna("")
                .astype(str)
                .str.lower()
                .str.contains(search, regex=False)
            )

    return df[mask]


# --------------------------------------------------
# 1. Dashboard summary
# --------------------------------------------------

@router.get("/summary")
def get_supplier_matching_summary():

    collisions = load_reviewed(COLLISION_FILE, "collision")
    candidates = load_reviewed(CANDIDATE_FILE, "candidate")
    categories = load_report(SUMMARY_FILE)

    total_collision_pairs = len(collisions)
    total_fuzzy_candidates = len(candidates)

    category_counts = {
        str(row["match_category"]): int(row["candidate_count"])
        for row in categories.to_dict(orient="records")
    }

    collision_counts = count_decisions(collisions)
    candidate_counts = count_decisions(candidates)

    return {
        "metrics": {
            "total_collision_pairs": total_collision_pairs,
            "total_fuzzy_candidates": total_fuzzy_candidates,
            "total_review_items": (
                total_collision_pairs + total_fuzzy_candidates
            ),
            "pending_collision_reviews": collision_counts["pending"],
            "pending_fuzzy_reviews": candidate_counts["pending"],
            "confirmed_matches": (
                collision_counts["same"] + candidate_counts["same"]
            ),
            "rejected_matches": (
                collision_counts["different"] + candidate_counts["different"]
            ),
        },
        "match_categories": category_counts,
    }


# --------------------------------------------------
# 2. Exact name collision pairs
# --------------------------------------------------

@router.get("/collisions")
def get_collision_pairs(
    search: str = Query(""),
    status: str = StatusFilter,
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
):

    df = review_store.filter_by_status(
        load_reviewed(COLLISION_FILE, "collision"),
        status,
    )

    filtered_df = apply_search(
        df,
        search,
        [
            "normalized_name",
            "supplier_name_1",
            "supplier_name_2",
            "uei_1",
            "uei_2",
        ],
    )

    total = len(filtered_df)

    page = filtered_df.iloc[offset:offset + limit]

    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "status": status,
        "collisions": dataframe_to_records(page),
    }


# --------------------------------------------------
# 3. Fuzzy match candidates
# --------------------------------------------------

@router.get("/candidates")
def get_fuzzy_candidates(
    search: str = Query(""),
    match_category: str = Query("All Categories"),
    min_score: float = Query(0, ge=0, le=100),
    status: str = StatusFilter,
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
):

    df = review_store.filter_by_status(
        load_reviewed(CANDIDATE_FILE, "candidate"),
        status,
    )

    filtered_df = apply_search(
        df,
        search,
        [
            "supplier_name_1",
            "supplier_name_2",
            "uei_1",
            "uei_2",
            "normalized_name_1",
            "normalized_name_2",
        ],
    )

    if match_category != "All Categories":
        filtered_df = filtered_df[
            filtered_df["match_category"] == match_category
        ]

    if "final_score" in filtered_df.columns:
        filtered_df = filtered_df[
            pd.to_numeric(
                filtered_df["final_score"],
                errors="coerce",
            ).fillna(0) >= min_score
        ]

    filtered_df = filtered_df.sort_values(
        by="final_score",
        ascending=False,
    )

    total = len(filtered_df)

    page = filtered_df.iloc[offset:offset + limit]

    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "filters": {
            "search": search,
            "match_category": match_category,
            "min_score": min_score,
            "status": status,
        },
        "candidates": dataframe_to_records(page),
    }


# --------------------------------------------------
# 4. Match category breakdown
# --------------------------------------------------

@router.get("/categories")
def get_match_categories():

    df = load_report(SUMMARY_FILE)

    return {
        "total_categories": len(df),
        "categories": dataframe_to_records(df),
    }


# --------------------------------------------------
# 5. Decisions made so far (newest first)
# --------------------------------------------------

@router.get("/decisions")
def get_review_decisions(
    decision: str = Query(
        "all",
        pattern="^(all|same|different)$",
        description="all, same (confirmed) or different (rejected)",
    ),
    search: str = Query(""),
    limit: int = Query(25, ge=1, le=500),
    offset: int = Query(0, ge=0),
):

    try:
        decisions = review_store.load_decisions(DECISIONS_FILE)
    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Unable to read saved review decisions: {str(error)}",
        )

    reports = {
        "candidate": load_report(CANDIDATE_FILE),
        "collision": load_report(COLLISION_FILE),
    }

    everything = review_store.list_decisions(decisions, reports)
    listed = review_store.list_decisions(decisions, reports, decision, search)
    page = listed.iloc[offset:offset + limit]

    return {
        "total": len(listed),
        "limit": limit,
        "offset": offset,
        "counts": {
            "all": len(everything),
            "same": int((everything["decision"] == "same").sum()),
            "different": int((everything["decision"] == "different").sum()),
        },
        "decisions": dataframe_to_records(page),
    }


# --------------------------------------------------
# 6. Save, change or undo a review decision
# --------------------------------------------------

@router.post("/review")
def save_review_decision(request: ReviewDecisionRequest):

    report = COLLISION_FILE if request.pair_type == "collision" else CANDIDATE_FILE
    pairs = load_report(report)

    wanted = review_store.pair_key(request.uei_1, request.uei_2)
    known = {
        review_store.pair_key(a, b)
        for a, b in zip(pairs["uei_1"], pairs["uei_2"])
    }

    # Undoing is always allowed, so a decision on a pair that has since left
    # the report (for example after a pipeline re-run) can still be cleared.
    if wanted not in known and request.decision != "pending":
        raise HTTPException(
            status_code=404,
            detail="That supplier pair is not in the current report.",
        )

    try:
        record = review_store.save_decision(
            DECISIONS_FILE,
            request.pair_type,
            request.uei_1,
            request.uei_2,
            request.decision,
            request.note,
        )

    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))

    except OSError as error:
        raise HTTPException(
            status_code=500,
            detail=f"Unable to save the decision: {str(error)}",
        )

    return {
        "message": "Decision cleared." if request.decision == "pending" else "Decision saved.",
        "decision": record,
        "review_status": review_store.DECISION_LABELS.get(
            request.decision,
            "Pending",
        ),
    }


# --------------------------------------------------
# 7. Evaluation against the hand-labelled answer key
# --------------------------------------------------

def _metric_summary(row: dict) -> dict:

    return {
        "cutoff": int(row["cutoff"]),
        "pairs": int(row["pairs"]),
        "precision": row["precision"],
        "recall": row["recall"],
        "f1": row["f1"],
        "true_positives": int(row["true_positives"]),
        "false_positives": int(row["false_positives"]),
        "false_negatives": int(row["false_negatives"]),
        "true_negatives": int(row["true_negatives"]),
    }


@router.get("/evaluation")
def get_matching_evaluation():

    metrics = load_report(METRICS_FILE)
    tradeoff = load_report(TRADEOFF_FILE)
    mistakes = load_report(MISTAKES_FILE)

    overall = metrics[metrics["scope"] == "All 200 pairs"]
    by_cutoff = {
        int(row["cutoff"]): row
        for row in dataframe_to_records(overall)
    }

    if MATCH_THRESHOLD not in by_cutoff or REVIEW_THRESHOLD not in by_cutoff:
        raise HTTPException(
            status_code=500,
            detail="Evaluation report is out of date. Re-run evaluate_matching.py.",
        )

    chosen = _metric_summary(by_cutoff[MATCH_THRESHOLD])
    original = _metric_summary(by_cutoff[REVIEW_THRESHOLD])

    groups = metrics[
        (metrics["cutoff"] == MATCH_THRESHOLD)
        & (metrics["scope"] != "All 200 pairs")
    ]

    return {
        "targets": {
            "precision": PRECISION_TARGET,
            "recall": RECALL_TARGET,
        },
        "meets_targets": bool(
            chosen["precision"] is not None
            and chosen["recall"] is not None
            and chosen["precision"] >= PRECISION_TARGET
            and chosen["recall"] >= RECALL_TARGET
        ),
        "chosen": chosen,
        "original": original,
        "labelled": {
            "same": chosen["true_positives"] + chosen["false_negatives"],
            "different": chosen["false_positives"] + chosen["true_negatives"],
        },
        "groups": [
            {"group": row["scope"], **_metric_summary(row)}
            for row in dataframe_to_records(groups)
        ],
        "tradeoff": dataframe_to_records(
            tradeoff[["cutoff", "precision", "recall", "true_positives",
                      "false_positives", "false_negatives"]]
        ),
        "mistakes": dataframe_to_records(
            mistakes.sort_values(["cutoff", "mistake", "final_score"],
                                 ascending=[False, True, False])
        ),
    }


# --------------------------------------------------
# 8. Master names: original name -> one master name
# --------------------------------------------------

@router.get("/master-names")
def get_master_names(
    search: str = Query(""),
    merged_only: bool = Query(True, description="Only companies with more than one supplier record"),
    limit: int = Query(20, ge=1, le=500),
    offset: int = Query(0, ge=0),
):

    df = load_report(MASTER_FILE)
    df["uei"] = df["uei"].astype(str)

    total_companies = int(df["master_id"].nunique())
    merged = df[df["group_size"] > 1]

    if merged_only:
        df = merged

    if search:
        matching_ids = apply_search(
            df, search, ["master_name", "original_name", "uei"]
        )["master_id"].unique()
        df = df[df["master_id"].isin(matching_ids)]

    company_ids = df["master_id"].drop_duplicates().sort_values().tolist()
    page_ids = company_ids[offset:offset + limit]

    companies = []

    for master_id in page_ids:
        rows = df[df["master_id"] == master_id]
        first = rows.iloc[0]
        companies.append({
            "master_id": master_id,
            "master_name": first["master_name"],
            "group_size": int(first["group_size"]),
            "group_transactions": int(first["group_transactions"]),
            "records": dataframe_to_records(
                rows[["original_name", "uei", "transaction_count", "linked_by"]]
            ),
        })

    return {
        "total": len(company_ids),
        "limit": limit,
        "offset": offset,
        "totals": {
            "supplier_records": int(len(load_report(MASTER_FILE))),
            "companies": total_companies,
            "merged_companies": int(merged["master_id"].nunique()),
            "merged_records": int(len(merged)),
        },
        "companies": companies,
    }

