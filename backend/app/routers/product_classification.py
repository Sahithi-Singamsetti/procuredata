"""
Module 5 API: classify purchase descriptions and show how good the model is.

The model and reports are produced by
modules/05_product_classification/classify_products.py.
"""

import io
import sys
from functools import lru_cache
from pathlib import Path

import joblib
import pandas as pd
from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from backend.app.schemas.product_classification import ClassifyRequest


router = APIRouter(
    prefix="/api/product-classification",
    tags=["Product Classification"],
)


PROJECT_ROOT = Path(__file__).resolve().parents[3]
MODULE_DIR = PROJECT_ROOT / "modules" / "05_product_classification"
REPORT_DIR = MODULE_DIR / "reports"
MODEL_FILE = MODULE_DIR / "models" / "product_classifier.joblib"

METRICS_FILE = REPORT_DIR / "product_classification_metrics.csv"
CATEGORY_FILE = REPORT_DIR / "product_category_accuracy.csv"
LEVELS_FILE = REPORT_DIR / "product_confidence_levels.csv"
CUTOFFS_FILE = REPORT_DIR / "product_confidence_cutoffs.csv"
CONFUSION_FILE = REPORT_DIR / "product_confusion_pairs.csv"
EXAMPLES_FILE = REPORT_DIR / "product_example_mistakes.csv"
COMPARISON_FILE = REPORT_DIR / "product_model_comparison.csv"
COMPARISON_CATEGORY_FILE = REPORT_DIR / "product_model_comparison_by_category.csv"

MODULE_SRC = MODULE_DIR / "src"

if str(MODULE_SRC) not in sys.path:
    sys.path.insert(0, str(MODULE_SRC))

from classifier import CONFIDENCE_LEVELS, classify_descriptions  # noqa: E402

RUN_HINT = "Run python modules/05_product_classification/classify_products.py first."

MAX_FILE_BYTES = 5 * 1024 * 1024
MAX_FILE_ROWS = 2000

# Column names that usually hold a purchase description, best first.
DESCRIPTION_HINTS = ("description", "desc", "item", "product", "title", "text", "name")


# --------------------------------------------------
# Helpers
# --------------------------------------------------

def load_report(file_path: Path) -> pd.DataFrame:
    if not file_path.exists():
        raise HTTPException(status_code=404, detail=f"Report not found: {file_path.name}. {RUN_HINT}")

    return pd.read_csv(file_path)


def to_records(df: pd.DataFrame) -> list[dict]:
    safe = df.astype(object).where(pd.notna(df), None)
    return [
        {key: (value.item() if hasattr(value, "item") else value) for key, value in row.items()}
        for row in safe.to_dict(orient="records")
    ]


@lru_cache(maxsize=1)
def _load_bundle(modified_time: float):
    return joblib.load(MODEL_FILE)


def load_bundle():
    """The trained model, reloaded automatically when the file changes."""

    if not MODEL_FILE.exists():
        raise HTTPException(status_code=503, detail=f"The model has not been trained yet. {RUN_HINT}")

    return _load_bundle(MODEL_FILE.stat().st_mtime)


def classify(descriptions: list[str]) -> list[dict]:
    bundle = load_bundle()
    return classify_descriptions(
        bundle["model"],
        descriptions,
        high=bundle["high_confidence"],
        medium=bundle["medium_confidence"],
    )


def level_counts(results: list[dict]) -> dict:
    counts = {level: 0 for level in CONFIDENCE_LEVELS}
    for result in results:
        counts[result["level"]] += 1
    return counts


def pick_description_column(df: pd.DataFrame) -> str | None:
    """The column most likely to hold descriptions: by name, else the longest text."""

    # Text columns: mostly not numbers (the CSV is read as text throughout).
    text_columns = [
        column
        for column in df.columns
        if pd.to_numeric(df[column], errors="coerce").notna().mean() < 0.5
    ]

    for hint in DESCRIPTION_HINTS:
        for column in text_columns:
            if hint in str(column).lower():
                return column

    if not text_columns:
        return None

    lengths = {column: df[column].fillna("").astype(str).str.len().mean() for column in text_columns}
    return max(lengths, key=lengths.get)


# --------------------------------------------------
# Endpoints
# --------------------------------------------------

@router.get("/summary")
def get_summary():
    """Headline scores, confidence levels and accuracy by category (test set)."""

    metrics = load_report(METRICS_FILE).set_index("metric")["value"].to_dict()
    levels = load_report(LEVELS_FILE)
    categories = load_report(CATEGORY_FILE)
    sweep = load_report(CUTOFFS_FILE)

    level_accuracy = levels.set_index("level")["accuracy"]
    baseline = float(metrics["baseline_accuracy"])
    model = float(metrics["model_accuracy"])

    return {
        "metrics": {
            "contracts": int(metrics["contracts"]),
            "descriptions": int(metrics["unique_descriptions"]),
            "categories": int(metrics["categories"]),
            "training_items": int(metrics["training_items"]),
            "test_items": int(metrics["test_items"]),
            "baseline_accuracy": baseline,
            "model_accuracy": model,
            "model_cv_accuracy": float(metrics["model_cv_accuracy"]),
            "train_seconds": float(metrics["train_seconds"]),
            "predict_ms_per_item": float(metrics["predict_ms_per_item"]),
        },
        "cutoffs": {
            "high": float(metrics["high_confidence_cutoff"]),
            "medium": float(metrics["medium_confidence_cutoff"]),
        },
        "done_when": {
            "beats_baseline": model >= baseline + 0.10,
            "confidence_separates": bool(level_accuracy["High"] > level_accuracy["Medium"] > level_accuracy["Low"]),
        },
        "levels": to_records(levels),
        "categories": to_records(categories),
        "cutoff_sweep": to_records(sweep),
    }


@router.get("/mistakes")
def get_mistakes(limit: int = 12):
    """The most common mix-ups between categories and the 10 example mistakes."""

    pairs = load_report(CONFUSION_FILE)
    examples = load_report(EXAMPLES_FILE)

    return {
        "total": int(pairs["mistakes"].sum()) if len(pairs) else 0,
        "pairs": to_records(pairs.head(max(1, min(limit, 50)))),
        "examples": to_records(examples),
    }


@router.get("/comparison")
def get_comparison():
    """Bonus: keyword rules vs TF-IDF vs embeddings on accuracy, speed and cost."""

    if not COMPARISON_FILE.exists():
        raise HTTPException(
            status_code=404,
            detail="Comparison not found. Run python modules/05_product_classification/compare_embeddings.py first.",
        )

    comparison = pd.read_csv(COMPARISON_FILE)
    by_category = load_report(COMPARISON_CATEGORY_FILE)

    return {
        "approaches": to_records(comparison),
        "by_category": to_records(by_category),
    }


@router.post("/classify")
def classify_text(request: ClassifyRequest):
    """Classify up to 200 descriptions sent as text."""

    descriptions = [text[:5000] for text in request.descriptions]
    results = classify(descriptions)

    return {"results": results, "levels": level_counts(results)}


@router.post("/classify-file")
async def classify_file(
    file: UploadFile = File(...),
    column: str | None = Form(default=None),
):
    """Classify the descriptions in an uploaded CSV (first 2,000 rows)."""

    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a CSV file.")

    content = await file.read()

    if not content:
        raise HTTPException(status_code=400, detail="The uploaded CSV file is empty.")

    if len(content) > MAX_FILE_BYTES:
        raise HTTPException(status_code=400, detail="The file is larger than 5 MB.")

    try:
        df = pd.read_csv(io.BytesIO(content), dtype=str, encoding_errors="replace")
    except Exception as error:  # pandas raises several parser error types
        raise HTTPException(status_code=400, detail=f"Could not read the CSV: {error}") from error

    if df.empty:
        raise HTTPException(status_code=400, detail="The CSV has no rows.")

    chosen = column if column else pick_description_column(df)

    if chosen is None or chosen not in df.columns:
        raise HTTPException(status_code=400, detail="Choose the column that holds the descriptions.")

    total_rows = len(df)
    df = df.head(MAX_FILE_ROWS)
    results = classify(df[chosen].fillna("").tolist())

    by_category = (
        pd.Series([r["category"] for r in results if r["category"]], dtype=object)
        .value_counts()
        .rename_axis("category")
        .reset_index(name="items")
    )

    return {
        "filename": file.filename,
        "column": chosen,
        "columns": [str(c) for c in df.columns],
        "total_rows": total_rows,
        "classified_rows": len(results),
        "truncated": total_rows > MAX_FILE_ROWS,
        "levels": level_counts(results),
        "by_category": to_records(by_category),
        "results": results,
    }
