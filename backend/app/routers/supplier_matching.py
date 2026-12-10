
from pathlib import Path

import pandas as pd

from fastapi import APIRouter, HTTPException, Query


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

    collisions = load_report(COLLISION_FILE)
    candidates = load_report(CANDIDATE_FILE)
    categories = load_report(SUMMARY_FILE)

    total_collision_pairs = len(collisions)
    total_fuzzy_candidates = len(candidates)

    category_counts = {
        str(row["match_category"]): int(row["candidate_count"])
        for row in categories.to_dict(orient="records")
    }

    return {
        "metrics": {
            "total_collision_pairs": total_collision_pairs,
            "total_fuzzy_candidates": total_fuzzy_candidates,
            "total_review_items": (
                total_collision_pairs + total_fuzzy_candidates
            ),
            "pending_collision_reviews": (
                int(
                    collisions["review_status"]
                    .eq("Pending Human Review")
                    .sum()
                )
                if "review_status" in collisions.columns
                else 0
            ),
            "pending_fuzzy_reviews": (
                int(
                    candidates["review_status"]
                    .eq("Needs Human Review")
                    .sum()
                )
                if "review_status" in candidates.columns
                else 0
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
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
):

    df = load_report(COLLISION_FILE)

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
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
):

    df = load_report(CANDIDATE_FILE)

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
