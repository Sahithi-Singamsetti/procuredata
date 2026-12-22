"""
Module 6 API: where could we spend less?

NASA contracts with little competition come from the reports of
modules/06_price_benchmarking/find_contracts_to_review.py.

The reports for the UCI Online Retail II data are produced by
modules/06_price_benchmarking/find_savings.py. Uploaded purchase files run
through exactly the same calculation.
"""

import io
import sys
from functools import lru_cache
from pathlib import Path

import pandas as pd
from fastapi import APIRouter, File, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse


router = APIRouter(
    prefix="/api/price-benchmarking",
    tags=["Price Benchmarking"],
)


PROJECT_ROOT = Path(__file__).resolve().parents[3]
MODULE_DIR = PROJECT_ROOT / "modules" / "06_price_benchmarking"
REPORT_DIR = MODULE_DIR / "reports"

METRICS_FILE = REPORT_DIR / "price_metrics.csv"
TOP_FILE = REPORT_DIR / "top_20_savings.csv"
SAVINGS_FILE = REPORT_DIR / "savings_table.csv"
OUTLIERS_FILE = REPORT_DIR / "price_outliers.csv"
STEPS_FILE = REPORT_DIR / "price_cleaning_steps.csv"
COMPARISON_FILE = REPORT_DIR / "benchmark_comparison.csv"
TARGETS_FILE = REPORT_DIR / "savings_by_target.csv"
POINTS_FILE = REPORT_DIR / "top_20_price_points.csv"
NASA_REVIEW_FILE = REPORT_DIR / "nasa_contracts_to_review.csv"
NASA_CATEGORY_FILE = REPORT_DIR / "nasa_spend_by_category.csv"
NASA_SUPPLIER_FILE = REPORT_DIR / "nasa_spend_by_supplier.csv"
NASA_REASONS_FILE = REPORT_DIR / "nasa_reasons.csv"
SAMPLE_FILE = MODULE_DIR / "data" / "input" / "sample_purchases.csv"

MODULE_SRC = MODULE_DIR / "src"

if str(MODULE_SRC) not in sys.path:
    sys.path.insert(0, str(MODULE_SRC))

from competition import REVIEW_GROUPS  # noqa: E402
from purchase_file import prepare_purchases  # noqa: E402
from savings import MIN_PURCHASES, OUTLIER_FACTOR, TOP_N, calculate_savings  # noqa: E402

RUN_HINT = "Run find_savings.py and find_contracts_to_review.py in modules/06_price_benchmarking first."
TOP_NASA_SUPPLIERS = 20

MAX_FILE_BYTES = 5 * 1024 * 1024
MAX_FILE_ROWS = 50_000
MAX_RETURNED_LINES = 2_000
MAX_PRICE_POINTS = 20_000

# Codes and references stay text ("21108" is a name, not a number).
TEXT_COLUMNS = {"item_key": str, "purchase_ref": str, "buyer": str}


# --------------------------------------------------
# Helpers
# --------------------------------------------------

@lru_cache(maxsize=16)
def _read_report(file_path: Path, modified: float) -> pd.DataFrame:
    return pd.read_csv(file_path, dtype=TEXT_COLUMNS)


def load_report(file_path: Path) -> pd.DataFrame:
    """A report, read again only when the file changes."""

    if not file_path.exists():
        raise HTTPException(status_code=404, detail=f"Report not found: {file_path.name}. {RUN_HINT}")

    return _read_report(file_path, file_path.stat().st_mtime)


def to_records(df: pd.DataFrame) -> list[dict]:
    return df.astype(object).where(df.notna(), None).to_dict(orient="records")


def as_int_counts(counts: dict) -> dict:
    money = {"savings", "spend_compared"}
    return {name: float(value) if name in money else int(value) for name, value in counts.items()}


# --------------------------------------------------
# Endpoints
# --------------------------------------------------

@router.get("/nasa-summary")
def get_nasa_summary():
    """How NASA's FY2025 money was bought, and how much is worth reviewing."""

    reasons = load_report(NASA_REASONS_FILE)
    reasons = reasons.assign(to_review=reasons["how_bought"].isin(REVIEW_GROUPS))
    groups = reasons.groupby("how_bought")[["contracts", "spend"]].sum()
    to_review = reasons[reasons["to_review"]]

    return {
        "totals": {
            "spend": round(float(reasons["spend"].sum()), 2),
            "contracts": int(reasons["contracts"].sum()),
            "to_review": round(float(to_review["spend"].sum()), 2),
            "to_review_contracts": int(to_review["contracts"].sum()),
        },
        "groups": {
            name: {"contracts": int(row["contracts"]), "spend": round(float(row["spend"]), 2)}
            for name, row in groups.iterrows()
        },
        "categories": to_records(load_report(NASA_CATEGORY_FILE)),
        "suppliers": to_records(load_report(NASA_SUPPLIER_FILE).head(TOP_NASA_SUPPLIERS)),
        "reasons": to_records(reasons),
    }


@router.get("/nasa-contracts")
def get_nasa_contracts(
    category: str | None = None,
    how_bought: str | None = None,
    search: str | None = None,
    limit: int = Query(default=10, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
):
    """NASA contracts worth reviewing, most money first."""

    rows = load_report(NASA_REVIEW_FILE)

    if category:
        rows = rows[rows["category"] == category]

    if how_bought:
        rows = rows[rows["how_bought"] == how_bought]

    if search and search.strip():
        text = search.strip()
        found = [
            rows[column].str.contains(text, case=False, regex=False, na=False)
            for column in ("supplier", "contract", "description")
        ]
        rows = rows[found[0] | found[1] | found[2]]

    return {
        "total": len(rows),
        "spend": round(float(rows["spend"].sum()), 2),
        "rows": to_records(rows.iloc[offset:offset + limit]),
    }


@router.get("/nasa-contracts/download")
def download_nasa_contracts():
    """The full review list as CSV."""

    if not NASA_REVIEW_FILE.exists():
        raise HTTPException(status_code=404, detail=f"Report not found: {NASA_REVIEW_FILE.name}. {RUN_HINT}")

    return FileResponse(NASA_REVIEW_FILE, media_type="text/csv", filename="nasa_contracts_to_review.csv")


@router.get("/summary")
def get_summary():
    """Headline numbers, the top 20 opportunities, the rules used and how the data was cleaned."""

    metrics = load_report(METRICS_FILE).set_index("metric")["value"].to_dict()
    dates = {"first_date", "last_date"}

    return {
        "metrics": {name: value if name in dates else float(value) for name, value in metrics.items()},
        "opportunities": to_records(load_report(TOP_FILE)),
        "targets": to_records(load_report(TARGETS_FILE)),
        "benchmarks": to_records(load_report(COMPARISON_FILE)),
        "cleaning_steps": to_records(load_report(STEPS_FILE)),
    }


@router.get("/savings")
def get_savings(
    item_key: str | None = None,
    year: int | None = None,
    search: str | None = None,
    limit: int = Query(default=10, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
):
    """The savings table: one row per overpaid purchase, biggest saving first."""

    rows = load_report(SAVINGS_FILE)

    if item_key:
        rows = rows[rows["item_key"] == item_key]

    if year is not None:
        rows = rows[rows["year"] == year]

    if search and search.strip():
        text = search.strip()
        rows = rows[
            rows["item"].str.contains(text, case=False, regex=False, na=False)
            | rows["item_key"].str.contains(text, case=False, regex=False)
            | (rows["buyer"] == text)
            | (rows["purchase_ref"] == text)
        ]

    return {
        "total": len(rows),
        "savings": round(float(rows["savings"].sum()), 2),
        "rows": to_records(rows.iloc[offset:offset + limit]),
    }


@router.get("/price-points")
def get_price_points(item_key: str, year: int):
    """Every purchase of one top 20 item, by day and price, for the price chart."""

    rows = load_report(POINTS_FILE)
    rows = rows[(rows["item_key"] == item_key) & (rows["year"] == year)]

    if rows.empty:
        raise HTTPException(status_code=404, detail="Only the top 20 items have a price chart.")

    return {"points": to_records(rows.drop(columns=["item_key", "base_unit", "year"]))}


@router.get("/savings/download")
def download_savings():
    """The full savings table as CSV."""

    if not SAVINGS_FILE.exists():
        raise HTTPException(status_code=404, detail=f"Report not found: {SAVINGS_FILE.name}. {RUN_HINT}")

    return FileResponse(SAVINGS_FILE, media_type="text/csv", filename="savings_table.csv")


@router.get("/outliers")
def get_outliers():
    """Prices more than 10 times above or below the usual price, left out of the calculation."""

    rows = load_report(OUTLIERS_FILE)
    return {"total": len(rows), "factor": OUTLIER_FACTOR, "rows": to_records(rows)}


@router.get("/sample-file")
def download_sample():
    """A small purchase file with boxes, singles, litres and one typo, ready to upload."""

    return FileResponse(SAMPLE_FILE, media_type="text/csv", filename="sample_purchases.csv")


@router.post("/analyse-file")
async def analyse_file(file: UploadFile = File(...)):
    """Find the possible savings in an uploaded purchase file (CSV)."""

    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a CSV file.")

    content = await file.read()

    if not content:
        raise HTTPException(status_code=400, detail="The uploaded CSV file is empty.")

    if len(content) > MAX_FILE_BYTES:
        raise HTTPException(status_code=400, detail="The file is larger than 5 MB.")

    try:
        table = pd.read_csv(io.BytesIO(content), dtype=str, encoding_errors="replace")
    except Exception as error:  # pandas raises several parser error types
        raise HTTPException(status_code=400, detail=f"Could not read the CSV: {error}") from error

    if table.empty:
        raise HTTPException(status_code=400, detail="The CSV has no rows.")

    if len(table) > MAX_FILE_ROWS:
        raise HTTPException(status_code=400, detail=f"The file has more than {MAX_FILE_ROWS:,} rows. Split it by year and try again.")

    try:
        purchases, info = prepare_purchases(table)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error

    if purchases.empty:
        raise HTTPException(status_code=400, detail="No row has an item, a quantity and a price above zero.")

    result = calculate_savings(purchases)

    return {
        "filename": file.filename,
        "rows": len(table),
        **info,
        "counts": as_int_counts(result["counts"]),
        "rules": {"min_purchases": MIN_PURCHASES, "outlier_factor": OUTLIER_FACTOR},
        "opportunities": to_records(result["opportunities"].head(TOP_N)),
        "price_points": to_records(result["price_points"].head(MAX_PRICE_POINTS)),
        "savings_rows": to_records(result["savings"].head(MAX_RETURNED_LINES)),
        "savings_total_rows": len(result["savings"]),
        "outliers": to_records(result["outliers"].head(100)),
    }
