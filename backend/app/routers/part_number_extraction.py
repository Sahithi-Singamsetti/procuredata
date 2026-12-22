"""
Module 7 API: find the brand and part number in a description, with both
methods, and show how they compare on the same 300 rows.

The model and reports are produced by
modules/07_part_number_extraction/compare_methods.py.
"""

import sys
from functools import lru_cache
from pathlib import Path

import pandas as pd
from fastapi import APIRouter, HTTPException

from backend.app.schemas.part_number_extraction import ExtractRequest


router = APIRouter(
    prefix="/api/part-number-extraction",
    tags=["Part Number Extraction"],
)


PROJECT_ROOT = Path(__file__).resolve().parents[3]
MODULE_DIR = PROJECT_ROOT / "modules" / "07_part_number_extraction"
REPORT_DIR = MODULE_DIR / "reports"
MODEL_DIR = MODULE_DIR / "models" / "part_number_model"
BRAND_LIST = MODULE_DIR / "data" / "input" / "brand_list.csv"

MODULE_SRC = MODULE_DIR / "src"

if str(MODULE_SRC) not in sys.path:
    sys.path.insert(0, str(MODULE_SRC))

import regex_method  # noqa: E402
from scoring import normalise  # noqa: E402

RUN_HINT = "Run python modules/07_part_number_extraction/compare_methods.py first."

MAX_LENGTH = 2000


# --------------------------------------------------
# Helpers
# --------------------------------------------------

def load_report(name: str) -> pd.DataFrame:
    path = REPORT_DIR / name
    if not path.exists():
        raise HTTPException(status_code=404, detail=f"Report not found: {name}. {RUN_HINT}")

    # Blank brands and part numbers are real answers here, not missing data.
    return pd.read_csv(path, keep_default_na=False)


@lru_cache(maxsize=1)
def _load_model(modified_time: float):
    import model_method  # spaCy is slow to import, so only when it is needed

    return model_method.load(MODEL_DIR)


@lru_cache(maxsize=1)
def _load_brands(modified_time: float):
    return regex_method.load_brand_list(BRAND_LIST)


def longer_brand_list():
    """The list made by build_brand_list.py, reloaded when the file changes."""

    return _load_brands(BRAND_LIST.stat().st_mtime)


def model_answers(texts: list[str]) -> list[dict] | None:
    """Method B's answers, or None if it has not been trained on this computer."""

    meta = MODEL_DIR / "meta.json"
    if not meta.exists():
        return None

    try:
        nlp = _load_model(meta.stat().st_mtime)
    except ImportError:
        return None

    import model_method

    return model_method.extract_many(nlp, texts)


# --------------------------------------------------
# Endpoints
# --------------------------------------------------

@router.get("/summary")
def get_summary():
    """The comparison, accuracy by situation, why each method fails, and the recommendation."""

    recommendation = REPORT_DIR / "recommendation.md"
    if not recommendation.exists():
        raise HTTPException(status_code=404, detail=f"Report not found: recommendation.md. {RUN_HINT}")

    metrics = load_report("extraction_metrics.csv").set_index("metric")["value"]

    return {
        "descriptions": int(metrics["descriptions"]),
        "chance_of_luck": float(metrics["chance_of_luck"]),
        "overlap": {
            key: int(metrics[key])
            for key in ("both_methods_right", "only_rules_right", "only_model_right", "neither_right")
        },
        "methods": load_report("method_comparison.csv").to_dict(orient="records"),
        "situations": load_report("accuracy_by_situation.csv").to_dict(orient="records"),
        "reasons": load_report("failure_reasons.csv").to_dict(orient="records"),
        "recommendation": recommendation.read_text(encoding="utf-8").strip(),
    }


@router.get("/predictions")
def get_predictions():
    """All 300 test descriptions with the right answer and what each method said."""

    rows = load_report("extraction_predictions.csv")
    return {"rows": rows.to_dict(orient="records")}


@router.get("/real-data")
def get_real_data():
    """Original and longer brand list, and the model, on 200 real NASA descriptions."""

    try:
        scores = load_report("real_data_second_scores.csv")
        rows = load_report("real_data_second_predictions.csv")
    except HTTPException as error:
        raise HTTPException(
            status_code=404,
            detail="Real data check not found. Run python modules/07_part_number_extraction/check_real_data.py first.",
        ) from error

    return {
        "scores": scores.set_index("method").to_dict(orient="index"),
        "rows": rows.to_dict(orient="records"),
    }


@router.post("/extract")
def extract(request: ExtractRequest):
    """Find the brand and part number in up to 200 descriptions, with both methods."""

    texts = [text[:MAX_LENGTH] for text in request.descriptions]
    rules = regex_method.extract_many(texts, longer_brand_list())
    model = model_answers(texts)

    results = []
    for index, text in enumerate(texts):
        a, b = rules[index], model[index] if model else None
        results.append(
            {
                "description": text,
                "rules": a,
                "model": b,
                "agree": None if b is None else all(
                    normalise(a[field]) == normalise(b[field]) for field in ("brand", "part_number")
                ),
            }
        )

    return {"results": results, "model_ready": model is not None}
